"""The orb's repair rules: find dead integrations, broken links, lost settings and wrong rates, and say what fixes them.

Pure Python. Nothing here touches Home Assistant: `repair_feature` hands in plain data and carries out what these
functions decide. Fixes that change saved settings or dashboards are only ever *proposed*; a person taps them."""

from __future__ import annotations

import difflib
import re
from collections import Counter
from collections.abc import Callable, Iterable
from datetime import date, datetime
from typing import Any

from . import tariff
from .const import (
    CONF_FIT_EVENING,
    CONF_FIT_MORNING,
    CONF_FIT_OTHER,
    CONF_RATE_HIGH_PEAK,
    CONF_RATE_LOW_PEAK,
    CONF_RATE_OFF_PEAK,
    CONF_RATE_SHOULDER,
    CONF_SUPPLY,
    CONF_TARIFF_TYPE,
    DEFAULTS,
)

IMPORT_KEYS = (CONF_RATE_SHOULDER, CONF_RATE_OFF_PEAK, CONF_RATE_HIGH_PEAK, CONF_RATE_LOW_PEAK)
FEED_KEYS = (CONF_FIT_EVENING, CONF_FIT_MORNING, CONF_FIT_OTHER)
RATE_NAMES = {
    CONF_RATE_SHOULDER: "cheap window", CONF_RATE_OFF_PEAK: "off-peak", CONF_RATE_HIGH_PEAK: "peak (summer)",
    CONF_RATE_LOW_PEAK: "peak (rest of year)", CONF_FIT_EVENING: "evening export", CONF_FIT_MORNING: "morning export",
    CONF_FIT_OTHER: "other export", CONF_SUPPLY: "daily supply",
}

# Entity domains that can be linked to. A service call such as `light.turn_on` looks the same, so callers skip those keys.
DOMAINS = (
    "alarm_control_panel|automation|binary_sensor|button|calendar|camera|climate|conversation|counter|cover|device_tracker|event|fan|"
    "humidifier|image|input_boolean|input_button|input_datetime|input_number|input_select|input_text|light|lock|media_player|"
    "number|person|remote|scene|script|select|sensor|siren|sun|switch|text|timer|todo|update|vacuum|valve|water_heater|weather|zone"
)
ENTITY = re.compile(rf"^(?:{DOMAINS})\.[a-z0-9_]+$")
IN_TEMPLATE = re.compile(rf"""['"]((?:{DOMAINS})\.[a-z0-9_]+)['"]""")
NOT_LINKS = {"action", "service", "perform_action", "tap_service", "type", "unique_id"}
OLD_NAMES = ("ampx_", "cortex_")
SECRET = re.compile(r"key|token|password|secret|user|influx|login|email|phone|address|latitude|longitude", re.IGNORECASE)

DEAD_SHARE = 1.0          # reload only when an integration has gone completely quiet: one offline bulb is not a fault
DEAD_MIN = 2
RETRY_MINUTES = (0, 30, 120)  # wait before the 1st, 2nd and 3rd reload
LOST_MIN = 3              # one emptied setting is a choice, three at once is an accident
AGREE_MIN = 24            # comparisons before a sensor is trusted as a stand-in
AGREE_SHARE = 0.9


# ---- wrong rates ------------------------------------------------------------------
def example_rates(opts: dict[str, Any]) -> bool:
    """True when a time-of-use plan still holds the example rates Hearth ships with: nobody's real bill."""
    if (opts.get(CONF_TARIFF_TYPE) or "tou") != "tou":
        return False
    try:
        return all(float(opts.get(k, DEFAULTS[k])) == float(DEFAULTS[k]) for k in (*IMPORT_KEYS, *FEED_KEYS))
    except (TypeError, ValueError):
        return False


def left_examples(opts: dict[str, Any]) -> list[str]:
    """Prices still at the shipped example although others have been entered: easy to overlook, and they count in every sum."""
    if (opts.get(CONF_TARIFF_TYPE) or "tou") != "tou" or example_rates(opts):
        return []
    try:
        return [k for k in (*IMPORT_KEYS, CONF_SUPPLY) if float(opts.get(k, DEFAULTS[k])) == float(DEFAULTS[k])]
    except (TypeError, ValueError):
        return []


def saved_rates(options: dict[str, Any]) -> dict[str, float]:
    """The rates in a saved copy of the settings, or nothing when it only holds the examples or is incomplete."""
    keys = (*IMPORT_KEYS, *FEED_KEYS)
    if any(k not in options for k in keys) or example_rates(options):
        return {}
    return {k: float(options[k]) for k in (*keys, CONF_SUPPLY) if k in options}


def _settled(values: list[float], default: float) -> float | None:
    """The figure most of these hours agree on, leaving out hours that already used the example rate."""
    seen = Counter(round(v, 3) for v in values if abs(v - default) > 0.0005 and 0 <= v <= 200)
    if not seen:
        return None
    value, count = seen.most_common(1)[0]
    return value if count >= 3 and count / sum(seen.values()) >= 0.6 else None


def recover_rates(imports: Iterable[tuple[datetime, float]], feeds: Iterable[tuple[datetime, float]], plan: tariff.Plan,
                  holiday: Callable[[date], bool] = lambda _d: False) -> dict[str, float]:
    """Read the old rates back from the hourly history of Hearth's own price sensors (local times).

    Each hour belongs to one period of the plan, so the figure those hours share is that period's rate."""
    by_key: dict[str, list[float]] = {}
    for ts, value in imports:
        period = tariff.period(ts, plan, holiday(ts.date()))
        key = {tariff.SHOULDER: CONF_RATE_SHOULDER, tariff.OFF_PEAK: CONF_RATE_OFF_PEAK}.get(
            period, CONF_RATE_HIGH_PEAK if tariff.is_high_season(ts.date(), plan) else CONF_RATE_LOW_PEAK)
        by_key.setdefault(key, []).append(value)
    for ts, value in feeds:
        key = (CONF_FIT_EVENING if tariff._in(ts.hour, plan.fit_evening_window)
               else CONF_FIT_MORNING if tariff._in(ts.hour, plan.fit_morning_window) else CONF_FIT_OTHER)
        by_key.setdefault(key, []).append(value)
    out = {k: _settled(v, float(DEFAULTS[k])) for k, v in by_key.items()}
    return {k: v for k, v in out.items() if v is not None}


def rates_text(rates: dict[str, float]) -> str:
    return ", ".join(f"{RATE_NAMES[k]} {rates[k]:g}c" for k in (*IMPORT_KEYS, *FEED_KEYS, CONF_SUPPLY) if k in rates)


# ---- links ------------------------------------------------------------------------
def links(node: Any) -> set[str]:
    """Every entity a settings tree, dashboard or automation points to, templates included."""
    found: set[str] = set()
    stack = [node]
    while stack:
        item = stack.pop()
        if isinstance(item, dict):
            for key, value in item.items():
                if key in NOT_LINKS:
                    continue
                if isinstance(key, str) and ENTITY.match(key):
                    found.add(key)
                stack.append(value)
        elif isinstance(item, list | tuple | set):
            stack.extend(item)
        elif isinstance(item, str):
            if ENTITY.match(item):
                found.add(item)
            elif "{{" in item or "{%" in item:
                found.update(IN_TEMPLATE.findall(item))
    return found


def swap(node: Any, names: dict[str, str]) -> Any:
    """A copy of the tree with renamed entities. Only whole ids change, never part of a longer one."""
    if isinstance(node, dict):
        return {names.get(k, k) if isinstance(k, str) else k: v if k in NOT_LINKS else swap(v, names) for k, v in node.items()}
    if isinstance(node, list):
        return [swap(v, names) for v in node]
    if isinstance(node, str):
        if node in names:
            return names[node]
        if "{{" in node or "{%" in node:
            return IN_TEMPLATE.sub(lambda m: m.group(0).replace(m.group(1), names.get(m.group(1), m.group(1))), node)
    return node


def renamed(entity_id: str, known: set[str]) -> str | None:
    """The new id of an entity that used one of Hearth's old names. Certain, so it may be fixed without asking."""
    domain, _, name = entity_id.partition(".")
    for old in OLD_NAMES:
        if name.startswith(old) and (new := f"{domain}.hearth_{name[len(old):]}") in known:
            return new
    return None


def lookalike(entity_id: str, known: set[str]) -> str | None:
    """The one entity that clearly looks like a missing one. A guess, so a person confirms it."""
    domain = entity_id.split(".", 1)[0] + "."
    pool = [k for k in known if k.startswith(domain)]
    numbers = re.findall(r"\d+", entity_id)
    close = [c for c in difflib.get_close_matches(entity_id, pool, n=2, cutoff=0.88) if re.findall(r"\d+", c) == numbers]
    if not close:
        return None
    if len(close) == 2:
        a, b = (difflib.SequenceMatcher(None, entity_id, c).ratio() for c in close)
        if a - b < 0.04:
            return None  # two equally good answers is no answer
    return close[0]


# ---- dead integrations ------------------------------------------------------------
def dead(states: list[str]) -> bool:
    """An integration is down when every one of its entities is unavailable."""
    return len(states) >= DEAD_MIN and sum(s == "unavailable" for s in states) >= DEAD_SHARE * len(states)


def reload_due(tries: int, last: float, now: float) -> bool:
    """Up to three reloads with longer waits, then leave it to a person."""
    return tries < len(RETRY_MINUTES) and now - last >= RETRY_MINUTES[tries] * 60


# ---- stand-in sensors -------------------------------------------------------------
def agrees(a: float, b: float, percent: bool = False) -> bool | None:
    """Do two live readings say the same, sign included? None when both are too small to tell."""
    if percent:
        return abs(a - b) <= 4
    if max(abs(a), abs(b)) < 0.3:
        return None
    return abs(a - b) <= max(0.35, 0.2 * max(abs(a), abs(b)))


def tally(row: list[int] | None, same: bool) -> list[int]:
    """[agreed, compared], halved now and then so a sensor that changes its ways loses its standing."""
    good, total = row or [0, 0]
    good, total = good + int(same), total + 1
    return [good // 2, total // 2] if total >= 400 else [good, total]


def trusted(row: list[int] | None) -> bool:
    return bool(row) and row[1] >= AGREE_MIN and row[0] / row[1] >= AGREE_SHARE


def stand_in(tallies: dict[str, list[int]], alive: set[str]) -> str | None:
    """The live sensor with the best record of matching the one that died."""
    fit = [(t[0] / t[1], t[1], e) for e, t in tallies.items() if e in alive and trusted(t)]
    return max(fit)[2] if fit else None


# ---- settings snapshot ------------------------------------------------------------
def _empty(value: Any) -> bool:
    return value in (None, "", [], {})


def snapshot(options: dict[str, Any]) -> dict[str, Any]:
    """The saved settings worth restoring, with anything secret or personal left out."""
    return {k: v for k, v in options.items() if not SECRET.search(k) and not _empty(v)}


def lost_settings(snap: dict[str, Any], options: dict[str, Any]) -> dict[str, Any]:
    """Settings that had a value of their own and are now empty or back at the default, when several went at once."""
    lost = {}
    for key, was in snap.items():
        base = DEFAULTS.get(key)
        now = options.get(key, base)
        if was != base and now != was and (_empty(now) or now == base):
            lost[key] = was
    return lost if len(lost) >= LOST_MIN else {}
