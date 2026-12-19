"""Setup self-check: do the energy sensors AmpX reads agree with the other sensors that look like them?

Auto-discovery takes the first match, and a house often has two readings of the same thing (a cloud
sensor and a local one, or an inverter and its follower). When they disagree by a lot, the person
deserves to be told which two, with the numbers, instead of finding out from a wrong picture.
Pure Python apart from the state objects it is handed."""

from __future__ import annotations

import re
from typing import Any

from .const import CONF_ST_BATT, CONF_ST_GRID, CONF_ST_PV
from .discovery import CAR, RULES, Ent, _ok

CHECKED = ((CONF_ST_BATT, "Battery power"), (CONF_ST_GRID, "Grid power"), (CONF_ST_PV, "Solar power"))
MIN_KW = 0.5      # below this either reading may just be idle noise
GAP_KW = 1.0      # and they have to differ by at least this much...
GAP_RATIO = 1.3   # ...and by this factor, so a 4% drift never counts


def kw(state: Any) -> float | None:
    """A power reading in kW, or None when it is not a number or not a power."""
    try:
        value = float(state.state)
    except (AttributeError, TypeError, ValueError):
        return None
    unit = str(state.attributes.get("unit_of_measurement") or "kW")
    return value / 1000 if unit == "W" else value if unit == "kW" else None


def disagreements(states: list[Any], opts: dict[str, Any], skip: tuple[str, ...] = ()) -> list[tuple[str, str, str, float, float]]:
    """(option key, label, chosen id, rival id, chosen kW, rival kW) for each chosen sensor with a clear rival."""
    by_id = {s.entity_id: s for s in states}
    ev_name = str(opts.get("ev_name") or "").strip().lower()
    out = []
    for key, label in CHECKED:
        chosen = opts.get(key)
        a_state = by_id.get(chosen or "")
        a = kw(a_state) if a_state is not None else None
        if a is None or abs(a) < MIN_KW:
            continue
        rule, worst = RULES[key], None
        for s in states:
            if s.entity_id == chosen or s.entity_id in skip or s.domain != "sensor":
                continue
            ent = Ent(s.entity_id, str(s.attributes.get("friendly_name") or ""), str(s.attributes.get("device_class") or ""),
                      str(s.attributes.get("unit_of_measurement") or ""))
            if not _ok(ent, rule) or (ev_name and ev_name in ent.text) or re.search(CAR, ent.text):
                continue
            b = kw(s)
            if b is None or abs(b) < MIN_KW:
                continue
            hi, lo = max(abs(a), abs(b)), min(abs(a), abs(b))
            if hi - lo >= GAP_KW and hi / lo >= GAP_RATIO and (worst is None or hi - lo > worst[0]):
                worst = (hi - lo, s.entity_id, b)
        if worst:
            out.append((key, label, chosen, worst[1], a, worst[2]))
    return out


def describe(item: tuple[str, str, str, float, float], names: dict[str, str]) -> str:
    _key, label, chosen, rival, a, b = item
    return (f"{label}: AmpX reads {names.get(chosen, chosen)} at {abs(a):.1f} kW but {names.get(rival, rival)} says "
            f"{abs(b):.1f} kW. If the picture is wrong, choose the right one in Settings > AmpX > Configure > Energy Studio")
