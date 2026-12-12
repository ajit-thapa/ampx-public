"""Name a sudden step up in whole-home power from its size alone.

No signatures, no training — just typical Australian-home draw bands. When a
jump lands in one band it is named; when several overlap, the two closest to
their band centre are offered ("kettle or microwave"); a jump bigger than
anything in the table is called a big load. A drop (something turning off) or a
tiny wiggle is ignored.
"""
from __future__ import annotations

from typing import Any

# (label, low_kw, high_kw) — rough steady draw of the appliance while on
BANDS: list[tuple[str, float, float]] = [
    ("pool pump", 0.6, 1.2),
    ("toaster", 0.8, 1.4),
    ("microwave", 0.9, 1.5),
    ("dishwasher", 1.7, 2.3),
    ("kettle", 1.8, 2.4),
    ("clothes dryer", 2.0, 2.6),
    ("cooktop", 1.6, 3.4),
    ("oven", 2.0, 3.6),
    ("air conditioner", 0.8, 3.0),
    ("hot water", 3.0, 3.8),
    ("EV charger", 6.4, 7.6),
]

MIN_SPIKE = 0.5  # kW; below this is noise


def _center(band: tuple[str, float, float]) -> float:
    return (band[1] + band[2]) / 2


def guess_spike(delta_kw: float) -> dict[str, Any] | None:
    """Name a step increase of ``delta_kw`` in whole-home power.

    Returns ``{"name", "kw", "matches", "summary"}`` or ``None`` when the change
    is a drop or too small to bother with.
    """
    if delta_kw is None or delta_kw < MIN_SPIKE:
        return None
    kw = round(delta_kw, 2)
    hits = [b for b in BANDS if b[1] <= delta_kw <= b[2]]
    hits.sort(key=lambda b: abs(_center(b) - delta_kw))
    names = [b[0] for b in hits[:2]]
    if not names:
        name = "big load"
        summary = f"A big load just started — about {kw} kW."
    elif len(names) == 1:
        name = names[0]
        summary = f"Looks like the {name} just turned on (about {kw} kW)."
    else:
        name = f"{names[0]} or {names[1]}"
        summary = f"Something drawing about {kw} kW — likely the {names[0]} or {names[1]}."
    return {"name": name, "kw": kw, "matches": names, "summary": summary}
