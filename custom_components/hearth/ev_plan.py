"""Pick the cheapest hours to charge the EV so it is ready by a set time. Pure Python."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any


def cheapest_window(now: datetime, ready_hour: int, needed_kwh: float, charger_kw: float,
                    rates: list[tuple[int, float]]) -> dict[str, Any]:
    """Choose whole hours between now and the ready time that cost least and cover the energy needed.

    rates: (hour, import c/kWh) for the next 24 h. Returns the start, hours, cost and a summary.
    """
    if needed_kwh <= 0 or charger_kw <= 0:
        return {"hours": 0.0, "cost": 0.0, "start": None, "short": False, "summary": "Already at target."}
    hours_needed = needed_kwh / charger_kw
    # candidate hours from now until the ready time (next occurrence)
    deadline = now.replace(minute=0, second=0, microsecond=0)
    while deadline.hour != ready_hour % 24:
        deadline += timedelta(hours=1)
    if deadline <= now:
        deadline += timedelta(days=1)
    rate_by_hour = dict(rates)
    slots: list[tuple[datetime, float]] = []
    t = now.replace(minute=0, second=0, microsecond=0)
    while t < deadline:
        slots.append((t, rate_by_hour.get(t.hour, 0.0)))
        t += timedelta(hours=1)
    available = len(slots)
    short = available < hours_needed - 1e-9
    take = sorted(slots, key=lambda s: (s[1], s[0]))[: max(0, round(hours_needed + 0.4999))]
    take = take[:available]
    if not take:
        return {"hours": 0.0, "cost": 0.0, "start": None, "short": short, "summary": "No time to charge before then."}
    # last slot may be partial
    whole = int(hours_needed)
    frac = hours_needed - whole
    cost = 0.0
    chosen = sorted(take, key=lambda s: s[0])
    for i, (slot, rate) in enumerate(sorted(take, key=lambda s: (s[1], s[0]))):
        part = 1.0 if i < whole else (frac if i == whole else 0.0)
        cost += charger_kw * part * rate / 100
    start = chosen[0][0]
    hrs = round(min(hours_needed, available), 2)
    summary = (f"Charge from {start:%H:%M} ({hrs:g} h, about ${cost:.2f})"
               if not short else f"Not enough time by {deadline:%H:%M}; start now and charge what you can.")
    return {"hours": hrs, "cost": round(cost, 2), "start": start, "short": short, "summary": summary,
            "slots": [slot for slot, _ in chosen]}
