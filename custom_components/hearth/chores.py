"""Chores and stars. Pure logic, no Home Assistant.

The list is one line of text set once: ``Make bed, Pack bag (Mon-Fri), Bins out (Wed), Dishwasher``.
A chore ticked by a person earns a star. One an appliance ticks by finishing is done, without a star.
"""

from __future__ import annotations

import math
import re
from datetime import date, timedelta
from typing import Any

MAX = 20
KEEP_DAYS = 60
AUTO = "auto"
GOAL_SHARE = 0.7  # with no goal set: this part of the week's stars, so a missed day does not lose the week
_DAY = {"mon": 0, "tue": 1, "wed": 2, "thu": 3, "fri": 4, "sat": 5, "sun": 6}
ALL = tuple(range(7))
_APPLIANCE = {
    "Dishwasher": r"dishwasher",
    "Washer": r"washer|washing machine|washing|laundry",
    "Dryer": r"dryer",
}


def key(name: str) -> str:
    """The same chore however it is written: case, emoji and punctuation do not count."""
    return re.sub(r"[\W_]+", "-", name.casefold()).strip("-")


def _days(text: str) -> tuple[int, ...] | None:
    """Weekdays in "Mon-Fri", "Sat, Sun", "weekdays"; None when it is not about days."""
    t = text.strip().casefold()
    if t in ("weekdays", "weekday", "school days"):
        return ALL[:5]
    if t in ("weekends", "weekend"):
        return ALL[5:]
    out: set[int] = set()
    for part in filter(None, re.split(r"[,/&\s]+|\band\b", re.sub(r"\s*[-–]\s*", "-", t))):
        ends = [_DAY.get(p[:3]) if re.fullmatch(r"[a-z]{3,9}", p) else None for p in part.split("-")]
        if None in ends or len(ends) > 2:
            return None
        a, b = ends[0], ends[-1]
        out.update((a + i) % 7 for i in range((b - a) % 7 + 1))
    return tuple(sorted(out)) or None


def parse(text: str | None) -> list[dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for raw in re.split(r"[,;\n](?![^(]*\))", str(text or "")):
        name, days = raw.strip(), ALL
        if (m := re.fullmatch(r"(.+?)\s*\(([^()]*)\)", name)) and (found := _days(m.group(2))):
            name, days = m.group(1), found
        name = name[:60]
        if (k := key(name)) and k not in out and len(out) < MAX:
            out[k] = {"id": k, "name": name, "days": days, "appliance": appliance(name)}
    return list(out.values())


def appliance(name: str) -> str | None:
    """The machine a chore is about running. "Unload dishwasher" is a person's job, so it is not one."""
    for label, words in _APPLIANCE.items():
        if re.fullmatch(rf"(run|start|turn on|put on|do)?-?(the-)?({words.replace(' ', '-')})", key(name).replace("turn-on", "turn on").replace("put-on", "put on")):
            return label
    return None


def week_start(day: date) -> date:
    return day - timedelta(days=day.weekday())


def goal(chores: list[dict[str, Any]], wanted: Any) -> int:
    try:
        if (n := int(float(wanted))) > 0:
            return n
    except (TypeError, ValueError, OverflowError):
        pass
    return math.ceil(sum(len(c["days"]) for c in chores if not c["appliance"]) * GOAL_SHARE)


def stars(done: dict[str, dict[str, str]], day: date) -> int:
    """Stars in the week of ``day``, Monday to Sunday."""
    first = week_start(day)
    return sum(how != AUTO for i in range(7) for how in done.get((first + timedelta(days=i)).isoformat(), {}).values())


def prune(done: dict[str, dict[str, str]], day: date) -> dict[str, dict[str, str]]:
    cut = (day - timedelta(days=KEEP_DAYS)).isoformat()
    return {d: v for d, v in done.items() if d >= cut and v}


def status(chores: list[dict[str, Any]], done: dict[str, dict[str, str]], day: date, wanted: Any = None) -> dict[str, Any]:
    ticked = done.get(day.isoformat(), {})
    items = [{"id": c["id"], "name": c["name"], "appliance": c["appliance"], "done": c["id"] in ticked}
             for c in chores if day.weekday() in c["days"]]
    return {"items": items, "left": sum(not i["done"] for i in items), "stars": stars(done, day), "goal": goal(chores, wanted)}
