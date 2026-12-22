"""Small house-health rules that need the clock: pure Python, no Home Assistant imports.

Each rule returns a plain sentence, or None when all is well, so ``run_health`` can add it to the
list the panel, the briefing and the phone alert already share.
"""

from __future__ import annotations

import re

LINK_NAME = re.compile(r"starlink|internet|wan\b|modem|router|gateway", re.I)


def battery_before_peak(soc: float | None, hour: float, peak_start: int, floor: float, lead: float = 2.0) -> str | None:
    """Within ``lead`` hours of the peak, a battery under ``floor`` % will not cover it."""
    if soc is None or floor <= 0 or not (peak_start - lead <= hour < peak_start):
        return None
    if soc >= floor:
        return None
    return f"Battery is at {soc:.0f}% with peak rates from {peak_start:02d}:00, under the {floor:.0f}% you want"


def ev_not_plugged(plugged: bool | None, hour: float, ev_soc: float | None, target: float, after: int = 21) -> str | None:
    """An EV still short of its target late in the evening and not plugged in will not charge overnight."""
    if plugged is None or plugged or hour < after:
        return None
    if ev_soc is not None and ev_soc >= target:
        return None
    left = "" if ev_soc is None else f" at {ev_soc:.0f}%"
    return f"The car is not plugged in{left}, so it will not charge overnight"


def link_down(entities: list[tuple[str, str, str, str | None]]) -> str | None:
    """``(entity_id, friendly name, state, device_class)`` of binary sensors; a connectivity sensor that is off."""
    down = [
        name for eid, name, state, dc in entities
        if dc == "connectivity" and state == "off" and LINK_NAME.search(f"{eid} {name}")
    ]
    if not down:
        return None
    return f"Internet link down: {', '.join(sorted(down)[:3])}"
