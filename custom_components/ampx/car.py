"""EV running costs and efficiency from hourly recorder statistics. Pure Python.

Inputs are per-hour rows (local start time) with:
  km      distance driven in the hour (odometer change)
  soc     mean state of charge in the hour (%)
  kwh     energy the home charger delivered in the hour
  grid    grid import of the house in the same hour (kWh), to split charger energy
  rate    import price in the hour (c/kWh)

Home charging cost counts only the part of the charger energy the grid could have
supplied that hour (min(charger, grid import)); the rest came from solar or the home
battery and is free at the margin.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from typing import Any


@dataclass
class Hour:
    start: datetime
    km: float = 0.0
    soc: float | None = None
    kwh: float = 0.0
    grid: float = 0.0
    rate: float = 0.0


def summarise(hours: Iterable[Hour], capacity_kwh: float, l_per_100: float = 7.0, fuel_price: float = 1.80) -> dict[str, Any]:
    rows = sorted(hours, key=lambda h: h.start)
    km = drive_pct = drain_pct = home_kwh = grid_kwh = cost = 0.0
    parked_hours = 0
    months: dict[str, dict[str, float]] = {}
    prev_soc: float | None = None
    series: list[dict[str, Any]] = []
    for h in rows:
        m = months.setdefault(h.start.strftime("%Y-%m"), {"km": 0.0, "kwh": 0.0, "cost": 0.0})
        km += h.km
        m["km"] += h.km
        if h.kwh > 0:
            g = min(h.kwh, max(h.grid, 0.0))
            home_kwh += h.kwh
            grid_kwh += g
            c = g * h.rate / 100
            cost += c
            m["kwh"] += h.kwh
            m["cost"] += c
        if h.soc is not None and prev_soc is not None:
            drop = prev_soc - h.soc
            if h.km > 0 and drop > 0:
                drive_pct += drop
            elif h.km == 0 and h.kwh <= 0.05:
                parked_hours += 1
                if 0 < drop < 5:
                    drain_pct += drop
        if h.soc is not None:
            prev_soc = h.soc
        day = h.start.date().isoformat()
        point = {"d": day, "km": round(km, 1), "ev": round(cost, 2)}
        if series and series[-1]["d"] == day:
            series[-1] = point
        else:
            series.append(point)
    km_per_pct = km / drive_pct if drive_pct >= 5 else None
    kwh_per_100 = (drive_pct / 100 * capacity_kwh) / km * 100 if km_per_pct else None
    petrol = km * l_per_100 / 100 * fuel_price
    r = lambda v, n=2: None if v is None else round(v, n)
    return {
        "km": r(km, 1), "home_kwh": r(home_kwh), "grid_kwh": r(grid_kwh), "cost": r(cost),
        "petrol_cost": r(petrol), "saved": r(petrol - cost),
        "cost_per_100": r(cost / km * 100) if km else None, "petrol_per_100": r(l_per_100 * fuel_price),
        "km_per_pct": r(km_per_pct), "km_per_kwh": r(100 / kwh_per_100) if kwh_per_100 else None,
        "kwh_per_100": r(kwh_per_100, 1), "full_range": r(km_per_pct * 100, 0) if km_per_pct else None,
        "drain_kwh_day": r(drain_pct / 100 * capacity_kwh / (parked_hours / 24)) if parked_hours >= 24 else None,
        "series": series,
        "months": [{"key": k, **{kk: round(vv, 2) for kk, vv in v.items()}} for k, v in sorted(months.items())],
    }
