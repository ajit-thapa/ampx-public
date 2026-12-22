"""Do the chosen energy sensors look alive and sane?

`sensor_check` asks whether two sensors disagree. This asks the questions one sensor can answer about
itself: has it shown the same number for hours, is it measuring the wrong thing (kWh or % picked as
power), does it show an impossible sign or size, is it a forecast standing in for a meter. Each answer
names the sensor and the value, so the person knows what to look at.

Pure Python apart from the state objects it is handed. Freshness comes from `last_changed`, which Home
Assistant moves only when the value itself changes, so no history is kept here."""

from __future__ import annotations

import re
from datetime import datetime, timedelta
from typing import Any

from .const import CONF_SOC, CONF_ST_BATT, CONF_ST_GRID, CONF_ST_PV

FORECAST = re.compile(r"forecast|solcast|predict|estimat", re.IGNORECASE)
POWER_UNITS = {"W", "kW", "MW"}
FROZEN_AFTER = timedelta(hours=6)          # grid and battery power move constantly; the same figure for 6 h is a stuck feed
PV_ZERO_AFTER = timedelta(hours=72)        # night is long, three days at 0 W is not night
MAX_KW = 100.0                             # no home runs a hundred kilowatts
NEGATIVE_PV_KW = 0.1                       # a few watts of inverter standby draw is normal
NEAR_ZERO_KW = 0.02

LABELS = {CONF_ST_PV: "Solar power", CONF_ST_GRID: "Grid power", CONF_ST_BATT: "Battery power", CONF_SOC: "Battery level"}


def _number(state: Any) -> float | None:
    try:
        return float(state.state)
    except (AttributeError, TypeError, ValueError):
        return None


def _kw(value: float, unit: str) -> float:
    return value / 1000 if unit == "W" else value * 1000 if unit == "MW" else value


def _age(state: Any, now: datetime) -> timedelta:
    return now - state.last_changed


def _span(age: timedelta) -> str:
    hours = age.total_seconds() / 3600
    return f"{hours / 24:.0f} days" if hours >= 48 else f"{hours:.0f} h"


def problems(states: dict[str, Any], opts: dict[str, Any], now: datetime, ignore: set[str] | frozenset[str] = frozenset()) -> list[str]:
    """One plain sentence per chosen sensor that looks wrong. `states` maps entity id to its state object."""
    out: list[str] = []
    for key, label in LABELS.items():
        eid = opts.get(key)
        st = states.get(eid) if eid else None
        if not eid or st is None or eid in ignore or "placeholder" in eid:
            continue
        value = _number(st)
        if value is None:                      # unavailable or unknown is reported by the dropout watch
            continue
        unit = str(st.attributes.get("unit_of_measurement") or "")
        name = str(st.attributes.get("friendly_name") or eid)
        if key == CONF_SOC:
            if unit and unit != "%":
                out.append(f"{label} sensor {name} reads {unit}, not a percentage: pick the battery level sensor")
            elif not 0 <= value <= 100:
                out.append(f"{label} sensor {name} shows {value:g}, which is not a percentage")
            elif _age(st, now) >= timedelta(hours=24) * 2 and 0 < value < 100:
                out.append(f"{label} sensor {name} has shown {value:.0f}% for {_span(_age(st, now))}: is it stuck?")
            continue
        if unit not in POWER_UNITS:
            if unit:
                out.append(f"{label} sensor {name} reads {unit}, not power: pick a kW or W sensor")
            continue
        kw = _kw(value, unit)
        if FORECAST.search(f"{eid} {name}"):
            out.append(f"{label} sensor {name} looks like a forecast, not a meter")
        if abs(kw) > MAX_KW:
            out.append(f"{label} sensor {name} shows {kw:,.0f} kW, which no home can draw: check the unit")
            continue
        if key == CONF_ST_PV and kw < -NEGATIVE_PV_KW:
            out.append(f"{label} sensor {name} shows {kw:.1f} kW: solar should never be negative, is it the grid sensor?")
        age = _age(st, now)
        if key == CONF_ST_PV:
            if abs(kw) < NEAR_ZERO_KW and age >= PV_ZERO_AFTER:
                out.append(f"{label} sensor {name} has shown 0 W for {_span(age)}: is it the right sensor?")
        elif abs(kw) >= NEAR_ZERO_KW and age >= FROZEN_AFTER:
            out.append(f"{label} sensor {name} has shown {kw:.2f} kW for {_span(age)}: the feed looks stuck")
    return out
