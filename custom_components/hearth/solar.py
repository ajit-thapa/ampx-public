"""Solar-forecast self-tuning: learn how far each day's forecast sat from what the panels made,
and correct future forecasts by that rolling ratio. Pure Python, no Home Assistant imports.

Solcast and Helios predict from a site's rated capacity; if that capacity or the local shading is
off, the forecast is consistently high or low. Rather than touch the provider's own settings, Hearth
measures its bias over the last couple of weeks and scales the forecast it plans with to match
reality. ``blend`` averages two providers when both are configured.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from statistics import median


@dataclass
class Day:
    key: str                  # YYYY-MM-DD
    forecast: float | None    # kWh forecast for the day (recorded in the morning)
    actual: float | None = None  # kWh the panels actually made (recorded at day's end)


def scale(days: Iterable[Day], *, span: int = 14, min_forecast: float = 3.0,
          min_days: int = 3, floor: float = 0.5, ceil: float = 1.5) -> float | None:
    """Rolling actual/forecast ratio over recent complete days, clamped. None until enough data."""
    ratios = [d.actual / d.forecast for d in days
              if d.forecast and d.actual is not None and d.forecast >= min_forecast]
    ratios = ratios[-span:]
    if len(ratios) < min_days:
        return None
    return round(max(floor, min(ceil, median(ratios))), 3)


def corrected(raw: float | None, factor: float | None) -> float | None:
    """Apply the learned factor to a raw forecast; unchanged when either is missing."""
    if raw is None:
        return None
    if factor is None:
        return raw
    return round(raw * factor, 3)


def blend(values: list[float | None], weights: list[float]) -> float | None:
    """Weighted average of forecasts from several providers, skipping the ones that are missing."""
    pairs = [(v, w) for v, w in zip(values, weights) if v is not None and w > 0]
    if not pairs:
        return None
    total = sum(w for _, w in pairs)
    return round(sum(v * w for v, w in pairs) / total, 3) if total else None


def accuracy(days: Iterable[Day]) -> float | None:
    """Mean absolute percentage error of the forecast against actual, over complete days."""
    errs = [abs(d.actual - d.forecast) / d.forecast * 100
            for d in days if d.forecast and d.actual is not None and d.forecast > 0]
    return round(sum(errs) / len(errs), 1) if errs else None


SANE_RATIO = (0.2, 3.0)   # an actual/forecast ratio outside this is a faulty reading, not a bad forecast
MAX_DAY_MOVE = 0.10       # one day moves the running bias at most this much


def score_day(predicted: float | None, actual: float | None, min_forecast: float = 3.0) -> dict[str, float] | None:
    """How far one day's forecast sat from the panels, scored from the forecast Hearth really planned
    with (before the day is learnt from). Silly readings return None."""
    if not predicted or actual is None or predicted < min_forecast:
        return None
    ratio = actual / predicted
    if not SANE_RATIO[0] <= ratio <= SANE_RATIO[1]:
        return None
    return {"err_pct": round((predicted - actual) / actual * 100, 1) if actual else 0.0,
            "abs_pct": round(abs(predicted - actual) / predicted * 100, 1), "ratio": round(ratio, 3)}


def running_bias(ratios: Iterable[float], alpha: float = 0.2) -> float | None:
    """Running actual/forecast ratio. Each day pulls it by alpha, and by no more than MAX_DAY_MOVE."""
    avg: float | None = None
    for r in ratios:
        if avg is None:
            avg = r
            continue
        step = max(-MAX_DAY_MOVE, min(MAX_DAY_MOVE, alpha * (r - avg)))
        avg += step
    return None if avg is None else round(avg, 3)
