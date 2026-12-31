"""The week ahead on the roof: forecast half hours rolled into days."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from statistics import median
from typing import Any

DAYS = 7
SLOT = timedelta(minutes=30)


def _when(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value
    try:
        return datetime.fromisoformat(str(value))
    except ValueError:
        return None


def roll(rows: list[dict[str, Any]], now: datetime, factor: float = 1.0) -> tuple[list[dict[str, Any]], float]:
    """kW per half hour to (kWh per local day, kWh still to come today)."""
    days: dict[date, list[float]] = {}
    left = 0.0
    last = now.date() + timedelta(days=DAYS - 1)
    for row in rows:
        start = _when(row.get("period_start"))
        if start is None:
            continue
        start = start.astimezone(now.tzinfo)
        if not now.date() <= start.date() <= last:
            continue
        kwh = float(row.get("pv_estimate") or 0) * factor / 2
        low = float(row.get("pv_estimate10") or 0) * factor / 2
        total = days.setdefault(start.date(), [0.0, 0.0])
        total[0] += kwh
        total[1] += low
        if start.date() == now.date():
            left += kwh * min(1.0, max(0.0, (start + SLOT - now) / SLOT))
    out = [{"date": d.isoformat(), "kwh": round(v[0], 1), "low": round(v[1], 1)} for d, v in sorted(days.items())]
    return out, round(left, 1)


def mark_fills(days: list[dict[str, Any]], load: float | None, usable: float | None, today: date) -> None:
    """Can that day's sun run the house and still fill the battery? Today is part gone, so no claim."""
    for day in days:
        known = load is not None and usable and day["date"] > today.isoformat()
        day["fills"] = day["kwh"] - load >= usable if known else None


def typical_load(daily: list[dict[str, Any]]) -> float | None:
    """Median house use of the last two weeks of whole days."""
    loads = [d["load"] for d in daily if d.get("hours", 0) >= 23 and d.get("load")][-14:]
    return median(loads) if len(loads) >= 3 else None
