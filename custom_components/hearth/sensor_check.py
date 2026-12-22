"""Setup self-check: do the energy sensors Hearth reads agree with the other sensors that look like them?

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
# The local Neovolt readings are for dispatch only. Hearth watches the NeoESS cloud sensors, so house
# health never reports a local sensor as disagreeing with the cloud one (it can still be picked by hand).
LOCAL = re.compile(r"neovolt[_ ]local|\blocal\b", re.IGNORECASE)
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


def disagreements(states: list[Any], opts: dict[str, Any], skip: tuple[str, ...] = ()) -> list[tuple[str, str, str, str, float, float]]:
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
            if not _ok(ent, rule) or (ev_name and ev_name in ent.text) or re.search(CAR, ent.text) or LOCAL.search(ent.text):
                continue
            b = kw(s)
            if b is None or abs(b) < MIN_KW:
                continue
            hi, lo = max(abs(a), abs(b)), min(abs(a), abs(b))
            if hi - lo >= GAP_KW and hi / lo >= GAP_RATIO and (worst is None or hi - lo > worst[0]):
                worst = (hi - lo, s.entity_id, b)
        if worst:
            out.append((key, label, str(chosen), worst[1], a, worst[2]))
    return out


def describe(item: tuple[str, str, str, str, float, float], names: dict[str, str]) -> str:
    _key, label, chosen, rival, a, b = item
    return (f"{label}: Hearth reads {names.get(chosen, chosen)} at {abs(a):.1f} kW but {names.get(rival, rival)} says "
            f"{abs(b):.1f} kW. If the picture is wrong, choose the right one in Settings > Hearth > Configure > Energy Studio")


def _ent(s: Any) -> Ent:
    return Ent(s.entity_id, str(s.attributes.get("friendly_name") or ""), str(s.attributes.get("device_class") or ""),
               str(s.attributes.get("unit_of_measurement") or ""))


def candidates(states: list[Any], opts: dict[str, Any], key: str, limit: int = 4) -> list[dict[str, Any]]:
    """The chosen sensor first, then the other sensors that fit the same role, each with its live kW."""
    rule, chosen, ev_name = RULES[key], opts.get(key), str(opts.get("ev_name") or "").strip().lower()
    rows = []
    for s in states:
        if s.domain != "sensor":
            continue
        ent = _ent(s)
        if s.entity_id != chosen and (not _ok(ent, rule) or (ev_name and ev_name in ent.text) or re.search(CAR, ent.text)):
            continue
        value = kw(s)
        if value is None:
            continue
        rows.append({"id": s.entity_id, "name": ent.name or s.entity_id, "kw": round(value, 2), "chosen": s.entity_id == chosen})
    rows.sort(key=lambda r: (not r["chosen"], len(r["id"]), r["id"]))
    return rows[:limit]


def report(states: list[Any], opts: dict[str, Any]) -> list[dict[str, Any]]:
    """One row per checked role: what Hearth reads now, and the sensors that could be swapped in."""
    return [{"key": key, "label": label, "options": candidates(states, opts, key)} for key, label in CHECKED]


def pickable(states: list[Any], opts: dict[str, Any], key: str, entity_id: str) -> bool:
    """A sensor may be chosen for a role only if it is one of that role's candidates."""
    return key in dict(CHECKED) and any(r["id"] == entity_id for r in candidates(states, opts, key, limit=50))
