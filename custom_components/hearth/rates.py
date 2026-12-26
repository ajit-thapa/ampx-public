"""Keep the rates right without anyone typing them: read them from the retailer's own sensors, and fall back on a saved copy.

Pure Python. `rates_feature` hands in plain data and carries out the answer."""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from .const import CONF_HIGH_MONTHS, CONF_RATE_HIGH_PEAK, CONF_RATE_LOW_PEAK, CONF_SUPPLY, DEFAULTS
from .repair import FEED_KEYS, IMPORT_KEYS, RATE_NAMES

GONE = ("unknown", "unavailable", "", "none")
SAME = 0.005  # cents: closer than this is the same price


def _cents(value: str, unit: str) -> float | None:
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    return round(v if unit.lower().startswith(("c", "¢")) else v * 100, 3)


def from_sensors(sensors: Iterable[tuple[str, str, str]]) -> dict[str, float]:
    """The peak rate and the daily supply charge, in cents, from (entity id, state, unit) of the retailer's sensors."""
    peak: dict[str, float] = {}
    supply: dict[str, float] = {}
    for eid, state, unit in sensors:
        name = eid.lower()
        if state.lower() in GONE:
            continue
        per_day, per_kwh = "/day" in unit.lower() or unit.lower()[-2:] == "/d", "/kwh" in unit.lower()
        if per_day and "supply" in name:
            if (c := _cents(state, unit)) is not None and 10 <= c <= 1000:
                supply[eid] = c
        elif per_kwh and "peak" in name and "off" not in name and "shoulder" not in name:
            if (c := _cents(state, unit)) is not None and 1 <= c <= 300:
                peak[eid] = c
    out: dict[str, float] = {}
    if peak:
        out["peak"] = peak[sorted(peak)[0]]
    if supply:
        out["supply"] = supply[sorted(supply)[0]]
    return out


def wanted(opts: dict[str, Any], found: dict[str, float], saved: dict[str, float], month: int) -> dict[str, float]:
    """What the settings should change to. The sensors win; a saved copy fills what is still an example."""
    default = lambda k: float(DEFAULTS[k])
    now = lambda k: float(opts.get(k, DEFAULTS[k]))
    out: dict[str, float] = {}
    if "supply" in found and abs(now(CONF_SUPPLY) - found["supply"]) > SAME:
        out[CONF_SUPPLY] = found["supply"]
    if "peak" in found:
        months = {int(m) for m in opts.get(CONF_HIGH_MONTHS) or DEFAULTS[CONF_HIGH_MONTHS]}
        here, other = (CONF_RATE_HIGH_PEAK, CONF_RATE_LOW_PEAK) if month in months else (CONF_RATE_LOW_PEAK, CONF_RATE_HIGH_PEAK)
        if abs(now(here) - found["peak"]) > SAME:
            out[here] = found["peak"]
        if abs(now(other) - default(other)) <= SAME and other not in saved:
            out[other] = found["peak"]  # the other season is not on show yet: the same price until its own turn comes
    for key in (*IMPORT_KEYS, *FEED_KEYS, CONF_SUPPLY):
        if key not in out and key in saved and abs(now(key) - default(key)) <= SAME and abs(saved[key] - default(key)) > SAME:
            out[key] = saved[key]
    return out


def words(changes: dict[str, float]) -> str:
    return ", ".join(f"{RATE_NAMES[k]} {changes[k]:g}c" for k in (*IMPORT_KEYS, *FEED_KEYS, CONF_SUPPLY) if k in changes)
