"""Live price rules. Pure Python, no Home Assistant imports.

Hearth reacts to each new price (every 5 minutes on a dynamic plan) instead of waiting for the next
planned window. Three built-in rules cover the cases that matter most, and the owner can add their
own "when the price is above X, do Y" rules. Every decision carries the rule that made it and why.

Battery rules: the first match wins, the owner's own rules before the built-ins.
  spike     feed-in at or above the spike price: export down to the floor
  negative  import price below zero: charge from the grid, you are paid to use power
  curtail   feed-in below zero: stop sending solar to the grid
Load rules (switch a device on or off) all apply, so a pool pump and a hot water rule can both run.

The ladder in ladder.py still has the last word: reserve, the house's share and peak grid charging
stop a rule's dispatch the same way they stop any other.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

# battery actions
EXPORT = "export"
CHARGE = "charge"
CURTAIL = "curtail"
NORMAL = "normal"
# load actions
LOAD_ON = "load_on"
LOAD_OFF = "load_off"
BATTERY_ACTIONS = (EXPORT, CHARGE, CURTAIL, NORMAL)
LOAD_ACTIONS = (LOAD_ON, LOAD_OFF)
ACTIONS = BATTERY_ACTIONS + LOAD_ACTIONS

CONDITIONS = ("buy_above", "buy_below", "sell_above", "sell_below", "soc_above", "soc_below")
HOLD_S = 300        # a rule's dispatch runs at least one price interval before it can end
SPIKE_EXIT = 0.8    # a spike export ends when feed-in falls under this share of the spike price
MAX_RULES = 20

BUILTIN_SPIKE = "spike"
BUILTIN_NEGATIVE = "negative"
BUILTIN_CURTAIL = "curtail"


@dataclass(frozen=True)
class Now:
    buy: float | None          # import price, c/kWh
    sell: float | None         # feed-in price, c/kWh, positive when you are paid
    soc: float | None          # battery level, %
    hour: float                # local hour, fractional
    floor: float = 30.0        # lowest level an export may reach (reserve plus the house's share)


@dataclass(frozen=True)
class Settings:
    spike_c: float = 100.0     # feed-in at or above this is a spike; 0 turns the spike rule off
    negative_charge: bool = True
    curtail_negative: bool = True
    charge_to: float = 100.0   # charge target for a negative-price charge


@dataclass(frozen=True)
class Decision:
    action: str
    rule: str
    reason: str
    entity: str | None = None  # the device a load rule switches
    kw: float | None = None


@dataclass
class Result:
    battery: Decision | None = None
    loads: list[Decision] = field(default_factory=list)


def _num(value: Any) -> float | None:
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    return v if math.isfinite(v) else None


def clean_rule(raw: dict[str, Any]) -> dict[str, Any] | None:
    """A rule as stored: known fields only, numbers as numbers. None when it can never act."""
    if not isinstance(raw, dict):
        return None
    action = str(raw.get("do") or "")
    if action not in ACTIONS:
        return None
    entity = str(raw.get("entity") or "").strip() or None
    if action in LOAD_ACTIONS and not entity:
        return None
    rule: dict[str, Any] = {
        "id": str(raw.get("id") or "").strip()[:40] or None,
        "name": str(raw.get("name") or "").strip()[:60],
        "enabled": raw.get("enabled", True) is not False,
        "do": action,
    }
    for key in CONDITIONS:
        if (v := _num(raw.get(key))) is not None:
            rule[key] = v
    for key in ("from_hour", "to_hour"):
        if (v := _num(raw.get(key))) is not None and 0 <= v <= 24:
            rule[key] = v
    if entity and action in LOAD_ACTIONS:
        rule["entity"] = entity
    if action in (EXPORT, CHARGE) and (kw := _num(raw.get("kw"))) is not None and kw > 0:
        rule["kw"] = kw
    if not any(k in rule for k in (*CONDITIONS, "from_hour")):
        return None  # a rule with no condition would run all day
    return rule


def clean_rules(raw: Any) -> list[dict[str, Any]]:
    out, seen = [], set()
    for i, r in enumerate(raw if isinstance(raw, list) else []):
        rule = clean_rule(r)
        if rule is None:
            continue
        rid = rule["id"] or f"r{i + 1}"
        while rid in seen:
            rid += "_"
        rule["id"] = rid
        seen.add(rid)
        out.append(rule)
        if len(out) >= MAX_RULES:
            break
    return out


def _in_hours(hour: float, start: float | None, end: float | None) -> bool:
    if start is None and end is None:
        return True
    start = 0.0 if start is None else start
    end = 24.0 if end is None else end
    return start <= hour < end if start <= end else hour >= start or hour < end


def matches(rule: dict[str, Any], now: Now) -> bool:
    """Every condition the rule names holds. A condition on a price or level that is unknown fails."""
    checks = (
        ("buy_above", now.buy, lambda v, x: v >= x), ("buy_below", now.buy, lambda v, x: v < x),
        ("sell_above", now.sell, lambda v, x: v >= x), ("sell_below", now.sell, lambda v, x: v < x),
        ("soc_above", now.soc, lambda v, x: v >= x), ("soc_below", now.soc, lambda v, x: v < x),
    )
    for key, value, ok in checks:
        if key in rule and (value is None or not ok(value, rule[key])):
            return False
    return _in_hours(now.hour, rule.get("from_hour"), rule.get("to_hour"))


def _label(rule: dict[str, Any]) -> str:
    if rule.get("name"):
        return rule["name"]
    parts = []
    for key, text in (("buy_above", "price ≥ {}c"), ("buy_below", "price < {}c"),
                      ("sell_above", "feed-in ≥ {}c"), ("sell_below", "feed-in < {}c"),
                      ("soc_above", "battery ≥ {}%"), ("soc_below", "battery < {}%")):
        if key in rule:
            parts.append(text.format(f"{rule[key]:g}"))
    if "from_hour" in rule or "to_hour" in rule:
        parts.append(f"{rule.get('from_hour', 0):g}:00–{rule.get('to_hour', 24):g}:00")
    return " and ".join(parts) or "your rule"


_DOES = {EXPORT: "export", CHARGE: "charge from the grid", CURTAIL: "stop solar export",
         NORMAL: "battery back to normal", LOAD_ON: "switch on", LOAD_OFF: "switch off"}


def _builtins(now: Now, s: Settings, active: str | None) -> Decision | None:
    sell, buy, soc = now.sell, now.buy, now.soc
    if s.spike_c > 0 and sell is not None:
        # once exporting, keep going until feed-in drops clearly below the spike price
        level = s.spike_c * (SPIKE_EXIT if active == BUILTIN_SPIKE else 1.0)
        if sell >= level and (soc is None or soc > now.floor + 1):
            return Decision(EXPORT, BUILTIN_SPIKE, f"feed-in spike {sell:.0f}c/kWh: exporting down to {now.floor:.0f}%")
    if s.negative_charge and buy is not None and buy < 0 and (soc is None or soc < s.charge_to - 1):
        return Decision(CHARGE, BUILTIN_NEGATIVE, f"import price {buy:.1f}c/kWh: you are paid to charge")
    if s.curtail_negative and sell is not None and sell < 0:
        return Decision(CURTAIL, BUILTIN_CURTAIL, f"feed-in {sell:.1f}c/kWh: solar export stopped so you don't pay to export")
    return None


def decide(now: Now, rules: list[dict[str, Any]], settings: Settings, active: str | None = None) -> Result:
    """What the price rules want right now. ``active`` is the rule whose dispatch is running."""
    out = Result()
    for rule in rules:
        if not rule.get("enabled", True) or not matches(rule, now):
            continue
        reason = f"{_label(rule)}: {_DOES[rule['do']]}"
        if rule["do"] in LOAD_ACTIONS:
            out.loads.append(Decision(rule["do"], rule["id"], reason, entity=rule["entity"]))
        elif out.battery is None:
            if rule["do"] == EXPORT and now.soc is not None and now.soc <= now.floor + 1:
                continue  # nothing above the floor to export: let a later rule have a go
            out.battery = Decision(rule["do"], rule["id"], reason, kw=rule.get("kw"))
    if out.battery is None:
        out.battery = _builtins(now, settings, active)
    return out


def should_end(active: str | None, started_s: float | None, wanted: Decision | None, now_s: float) -> bool:
    """A running rule dispatch ends when no rule wants it any more, after it has held one interval."""
    if active is None:
        return False
    if wanted is not None and wanted.rule == active:
        return False
    return started_s is None or now_s - started_s >= HOLD_S


# ---- replay ---------------------------------------------------------------
@dataclass(frozen=True)
class Battery:
    capacity_kwh: float = 50.0
    efficiency: float = 0.9
    reserve_pct: float = 20.0
    max_kw: float = 10.0


def replay(rows: list[dict[str, Any]], rules: list[dict[str, Any]], settings: Settings, battery: Battery,
           *, soc0: float = 50.0, floor: float | None = None, step_h: float = 0.5) -> dict[str, Any]:
    """Replay past slots with and without the price rules and score both in cents.

    Each row: {t: hour of day, buy, sell (c/kWh), load, pv (kWh in the slot)}. Without rules the
    battery does self-consumption: solar first, then the battery, then the grid. Load rules are not
    scored (Hearth doesn't know what a device draws). Figures compare the two; they are not a bill."""
    floor = battery.reserve_pct if floor is None else floor
    half = math.sqrt(battery.efficiency)
    cap = battery.capacity_kwh
    lim = battery.max_kw * step_h

    def run(with_rules: bool) -> tuple[float, dict[str, int], float]:
        stored, cost, fired, active, low = soc0 / 100 * cap, 0.0, {}, None, 100.0
        for r in rows:
            buy, sell = _num(r.get("buy")), _num(r.get("sell"))
            load, pv = max(_num(r.get("load")) or 0.0, 0.0), max(_num(r.get("pv")) or 0.0, 0.0)
            soc = stored / cap * 100
            action = None
            if with_rules and buy is not None:
                d = decide(Now(buy, sell, soc, float(r.get("t") or 0), floor), rules, settings, active).battery
                action, active = (d.action, d.rule) if d else (None, None)
                if d:
                    fired[d.rule] = fired.get(d.rule, 0) + 1
            net = load - pv  # positive: the house needs power
            lo = max(battery.reserve_pct, floor if action == EXPORT else battery.reserve_pct) / 100 * cap
            grid = 0.0
            if action == EXPORT:
                out = min(lim, max(stored - lo, 0.0))
                stored -= out
                grid = net - out * half
            elif action == CHARGE:
                inp = min(lim, max(cap - stored, 0.0) / half)
                stored += inp * half
                grid = net + inp
            else:
                if net > 0:
                    out = min(lim, max(stored - battery.reserve_pct / 100 * cap, 0.0) * half, net)
                    stored -= out / half
                    grid = net - out
                else:
                    inp = min(lim, -net, max(cap - stored, 0.0) / half)
                    stored += inp * half
                    grid = net + inp
            if action == CURTAIL and grid < 0:
                grid = 0.0  # solar that would have gone to the grid is held back
            b, s = buy or 0.0, sell or 0.0
            cost += grid * b if grid > 0 else grid * s
            low = min(low, stored / cap * 100)
        return cost, fired, low

    base, _, _ = run(False)
    ruled, fired, low = run(True)
    return {
        "slots": len(rows),
        "days": round(len(rows) * step_h / 24, 1),
        "self_use_c": round(base, 1),
        "rules_c": round(ruled, 1),
        "saved_c": round(base - ruled, 1),
        "fired": fired,
        "min_soc": round(low, 1),
    }


def to_slots(buy: list[tuple[float, float]], sell: list[tuple[float, float]], load_by_hour: list[float],
             pv_by_day: dict[str, float], start_ts: float, end_ts: float, tz_offset_h: float = 0.0,
             step_h: float = 0.5) -> list[dict[str, Any]]:
    """Build replay rows from price history ((timestamp, c/kWh), sorted) and the house's averages.

    A slot's price is the last price seen at or before its start. Load comes from the average hour
    shape; solar spreads each day's total over daylight."""
    from .planner import (
        solar_shape,  # local import keeps the module light for tests that skip it
    )

    rows, step = [], step_h * 3600
    bi = si = 0
    b_now = s_now = None
    t = start_ts
    day_pv: dict[str, list[float]] = {}
    hours = [i * step_h for i in range(int(24 / step_h))]
    while t < end_ts:
        while bi < len(buy) and buy[bi][0] <= t:
            b_now = buy[bi][1]
            bi += 1
        while si < len(sell) and sell[si][0] <= t:
            s_now = sell[si][1]
            si += 1
        local = t + tz_offset_h * 3600
        day = _date(local)
        hod = (local % 86400) / 3600
        if day not in day_pv:
            day_pv[day] = solar_shape(float(pv_by_day.get(day) or 0.0), hours)
        idx = min(int(hod / step_h), len(hours) - 1)
        load = (load_by_hour[int(hod) % 24] if load_by_hour else 0.0) * step_h
        rows.append({"t": round(hod, 2), "buy": b_now, "sell": s_now, "load": load, "pv": day_pv[day][idx]})
        t += step
    return rows


def _date(ts: float) -> str:
    days = int(ts // 86400)
    # civil date from days since 1970-01-01 (Howard Hinnant's algorithm), no datetime needed
    z = days + 719468
    era = (z if z >= 0 else z - 146096) // 146097
    doe = z - era * 146097
    yoe = (doe - doe // 1460 + doe // 36524 - doe // 146096) // 365
    y = yoe + era * 400
    doy = doe - (365 * yoe + yoe // 4 - yoe // 100)
    mp = (5 * doy + 2) // 153
    d = doy - (153 * mp + 2) // 5 + 1
    m = mp + 3 if mp < 10 else mp - 9
    return f"{y + (m <= 2):04d}-{m:02d}-{d:02d}"
