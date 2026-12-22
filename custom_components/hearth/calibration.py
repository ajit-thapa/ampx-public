"""Battery calibration from real charge and discharge runs (pure Python, no Home Assistant imports).

Hearth is told the battery's size and round-trip efficiency. Real packs age, so this module watches
long, steady runs and works out what the battery actually does. It never asks the battery to move:
it only listens to what happens anyway.

A run starts when battery power passes 0.3 kW and ends when it falls under 0.05 kW (or flips
direction, or a reading goes missing for too long). Over a run:
    I = charge kWh x 100 / charge rise in SoC points      (AC kWh per 100 points)
    O = discharge kWh x 100 / fall in SoC points
    round-trip efficiency = O / I          stored capacity = sqrt(I x O)
Only a high-confidence result is allowed to change planning values.
"""

from __future__ import annotations

import statistics
from dataclasses import dataclass
from typing import Any

START_KW = 0.3
END_KW = 0.05
MAX_GAP_S = 150.0        # a longer hole between samples spoils the integral: the run is dropped
MIN_SPAN_PTS = 20.0      # runs shorter than this are kept out of the log
CAL_SPAN_PTS = 40.0      # runs shorter than this never feed the estimate
BIG_SPAN_PTS = 55.0
WINDOW_DAYS = 60
KEEP_RUNS = 60
NEED_RUNS = 7            # per direction
NEED_BIG = 3
NEED_DATES = 5
SPREAD_SPAN_PTS = 10.0   # evidence must vary: SoC spans differ by this much...
SPREAD_POWER = 1.25      # ...or the power range is at least this ratio
AGREE_FRAC = 0.80        # share of runs within TOLERANCE of the median
TOLERANCE = 0.10
EFF_RANGE = (60.0, 100.0)
CAP_RANGE = (0.40, 1.20)  # of the configured capacity


@dataclass
class _Open:
    direction: int          # +1 charging, -1 discharging
    t0: float
    last_t: float
    soc0: float
    soc: float
    kwh: float = 0.0
    kw_max: float = 0.0
    kw_sum: float = 0.0
    n: int = 0
    day: str = ""


class RunTracker:
    """Feeds on one (time, SoC %, battery kW) sample at a time and returns a finished run, or None."""

    def __init__(self) -> None:
        self._run: _Open | None = None

    def reset(self) -> None:
        self._run = None

    def feed(self, ts: float, soc: float | None, kw: float | None, day: str = "") -> dict[str, Any] | None:
        run = self._run
        if soc is None or kw is None:
            self._run = None  # a missing reading spoils the run
            return None
        if run is not None and ts - run.last_t > MAX_GAP_S:
            run = self._run = None
        if run is None:
            if abs(kw) >= START_KW:
                self._run = _Open(1 if kw > 0 else -1, ts, ts, soc, soc, day=day)
            return None
        if abs(kw) < END_KW or (kw > 0) != (run.direction > 0):
            done = self._close(run)
            self._run = None
            if abs(kw) >= START_KW:
                self._run = _Open(1 if kw > 0 else -1, ts, ts, soc, soc, day=day)
            return done
        run.kwh += abs(kw) * (ts - run.last_t) / 3600.0
        run.kw_max = max(run.kw_max, abs(kw))
        run.kw_sum += abs(kw)
        run.n += 1
        run.last_t, run.soc = ts, soc
        return None

    @staticmethod
    def _close(run: _Open) -> dict[str, Any] | None:
        span = (run.soc - run.soc0) * run.direction  # SoC points moved in the run's direction
        if span < MIN_SPAN_PTS or run.kwh <= 0 or run.n < 3:
            return None
        return {
            "dir": run.direction, "day": run.day, "span": round(span, 1), "kwh": round(run.kwh, 3),
            "kw": round(run.kw_sum / max(run.n, 1), 2), "kw_max": round(run.kw_max, 2),
            "per100": round(run.kwh * 100.0 / span, 2), "t": int(run.t0),
        }


def keep(runs: list[dict[str, Any]], run: dict[str, Any]) -> list[dict[str, Any]]:
    return (runs + [run])[-KEEP_RUNS:]


def _usable(runs: list[dict[str, Any]], direction: int, now: float) -> list[dict[str, Any]]:
    cutoff = now - WINDOW_DAYS * 86400
    return [r for r in runs if r["dir"] == direction and r["span"] >= CAL_SPAN_PTS and r["t"] >= cutoff]


def _agree(vals: list[float]) -> float:
    med = statistics.median(vals)
    return sum(1 for v in vals if abs(v - med) <= TOLERANCE * med) / len(vals)


def _varied(rs: list[dict[str, Any]]) -> bool:
    spans, kws = [r["span"] for r in rs], [r["kw"] for r in rs if r["kw"] > 0]
    if max(spans) - min(spans) >= SPREAD_SPAN_PTS:
        return True
    return bool(kws) and max(kws) / min(kws) >= SPREAD_POWER


def estimate(runs: list[dict[str, Any]], now: float, capacity_kwh: float) -> dict[str, Any]:
    """Confidence ("none", "low", "medium", "high") and, when there is enough evidence, the numbers.

    low: some runs both ways. medium: enough runs but the checks are not all met. high: every check
    met and the figures are physically sensible. ``apply`` is true only at high."""
    chg, dis = _usable(runs, 1, now), _usable(runs, -1, now)
    out: dict[str, Any] = {"confidence": "none", "apply": False, "charge_runs": len(chg), "discharge_runs": len(dis),
                           "efficiency_pct": None, "capacity_kwh": None, "reason": "no usable runs yet"}
    if not chg or not dis:
        return out
    i_val = statistics.median(r["per100"] for r in chg)
    o_val = statistics.median(r["per100"] for r in dis)
    eff = o_val / i_val * 100.0 if i_val else 0.0
    cap = (i_val * o_val) ** 0.5  # both are kWh per 100 points, so this is the full pack
    out.update(efficiency_pct=round(eff, 1), capacity_kwh=round(cap, 1), confidence="low",
               reason="few runs so far")
    if len(chg) < NEED_RUNS or len(dis) < NEED_RUNS:
        return out
    out["confidence"] = "medium"
    checks = {
        "big runs": sum(1 for r in chg if r["span"] >= BIG_SPAN_PTS) >= NEED_BIG
        and sum(1 for r in dis if r["span"] >= BIG_SPAN_PTS) >= NEED_BIG,
        "dates": len({r["day"] for r in chg + dis if r.get("day")}) >= NEED_DATES,
        "variety": _varied(chg) and _varied(dis),
        "agreement": _agree([r["per100"] for r in chg]) >= AGREE_FRAC and _agree([r["per100"] for r in dis]) >= AGREE_FRAC,
        "efficiency range": EFF_RANGE[0] <= eff <= EFF_RANGE[1],
        "capacity range": CAP_RANGE[0] * capacity_kwh <= cap <= CAP_RANGE[1] * capacity_kwh,
    }
    failed = [k for k, ok in checks.items() if not ok]
    if failed:
        out["reason"] = "needs: " + ", ".join(failed)
        return out
    out.update(confidence="high", apply=True, reason="all checks met")
    return out
