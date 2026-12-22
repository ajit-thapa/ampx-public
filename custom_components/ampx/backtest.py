"""Backtest harness (pure): replay past days and score battery strategies against what really happened.

Strategies are (topup %, floor %, export start hour) plans evaluated by ``planner.simulate``:
  self_use  - no top-up, no forced export
  rules     - today's planner, deciding from *forecast* load and solar, scored on the actuals
  oracle    - hindsight best of the plans searched with the actuals (an upper bound)
  mpc       - optional strategy (the built-in optimiser), deciding from the same forecast as rules
Each day is replayed over 48 hours (the day, repeated) from a fixed starting charge, so figures
are comparative, not a bill. Money is in the tariff's cents; percentages are fractions."""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime
from typing import Any

from .planner import SLOT_H, BatterySpec, Plan, best_plan, simulate, solar_shape

SOC0 = 50.0


def day_load(shape: list[float], day_kwh: float) -> list[float]:
    """Hourly house kWh for a day: the historical hour shape scaled to the day's total."""
    total = sum(shape) or 1.0
    return [day_kwh * w / total for w in shape]


def _slots_inputs(slots: list, load_hourly: list[float], pv_kwh: float) -> tuple[list[float], list[float]]:
    hours = [t.hour + t.minute / 60 for t, *_ in slots]
    day = len(slots) // 2 or 1
    pv_day = solar_shape(pv_kwh, [h for h in hours[:day]])
    pv = (pv_day + pv_day)[: len(slots)] if len(slots) > day else pv_day
    load = [load_hourly[t.hour] * SLOT_H for t, *_ in slots]
    return load, pv


def _score(params: tuple[int, int, int], slots, load, pv, soc0, spec) -> Plan:
    return simulate(Plan(*params), slots, load, pv, soc0, spec)


def _pick(now, tariff, soc0, spec, load_hourly, pv_kwh) -> tuple[int, int, int]:
    out = best_plan(now, tariff, soc0, spec, load_hourly, pv_kwh, pv_kwh)
    return out["topup"], out["floor"], out["start"]


def run(days: list[dict], shape: list[float], tariff, spec: BatterySpec, *,
        mpc: Callable[..., tuple[int, int, int]] | None = None, soc0: float = SOC0) -> dict[str, Any]:
    """Each day: {d: YYYY-MM-DD, kwh: house kWh, pv: actual solar kWh, pv_fc: forecast solar kWh}."""
    ok = [d for d in days if d.get("kwh") is not None and d.get("pv") is not None and d.get("pv_fc") is not None]
    avg_kwh = sum(d["kwh"] for d in ok) / len(ok) if ok else 0.0
    names = ["self_use", "rules", "oracle"] + (["mpc"] if mpc else [])
    cost = {n: 0.0 for n in names}
    violations = 0
    for d in ok:
        now = datetime.fromisoformat(d["d"])
        slots = tariff.slots(now, 48, 30)
        actual_hourly = day_load(shape, d["kwh"])
        load, pv = _slots_inputs(slots, actual_hourly, d["pv"])
        picks = {
            "self_use": (0, 0, 18),
            "rules": _pick(now, tariff, soc0, spec, day_load(shape, avg_kwh), d["pv_fc"]),
        }
        hind = _pick(now, tariff, soc0, spec, actual_hourly, d["pv"])
        plans = {n: _score(p, slots, load, pv, soc0, spec) for n, p in picks.items()}
        plans["oracle"] = min((_score(hind, slots, load, pv, soc0, spec), plans["rules"], plans["self_use"]),
                              key=lambda p: p.cost)
        if mpc:  # same forecast the rules decide from, scored on what really happened
            pick = mpc(d, now, tariff, soc0, spec, day_load(shape, avg_kwh), d["pv_fc"])
            plans["mpc"] = _score(pick, slots, load, pv, soc0, spec)
        for n in names:
            cost[n] += plans[n].cost
        violations += sum(1 for n in names if n != "self_use" and plans[n].min_soc < spec.reserve_pct - 0.5)
    rel = lambda base, new: round((base - new) / abs(base), 3) if base else None
    return {
        "days": len(ok), "skipped": len(days) - len(ok), "backtest_weeks": len(ok) // 7,
        "cost_c": {n: round(c, 1) for n, c in cost.items()},
        "rules_vs_self_use_pct": rel(cost["self_use"], cost["rules"]) if ok else None,
        "mpc_beats_rules_pct": rel(cost["rules"], cost["mpc"]) if ok and mpc else None,
        "soc_min_violations": violations,
    }


def hindsight(day: dict, shape: list[float], avg_kwh: float, tariff, spec: BatterySpec, soc0: float = SOC0) -> dict[str, Any] | None:
    """Re-plan one finished day with perfect knowledge and measure what a better forecast would have saved.

    ``rules`` plans from the forecast load (``avg_kwh``) and forecast solar, ``oracle`` from what really
    happened; both are scored on the actuals. The gap is the most a better forecast could have been worth
    (cents, comparative like the rest of the backtest, not a bill)."""
    if day.get("kwh") is None or day.get("pv") is None or day.get("pv_fc") is None:
        return None
    now = datetime.fromisoformat(day["d"])
    slots = tariff.slots(now, 48, 30)
    actual_hourly = day_load(shape, day["kwh"])
    load, pv = _slots_inputs(slots, actual_hourly, day["pv"])
    rules = _score(_pick(now, tariff, soc0, spec, day_load(shape, avg_kwh), day["pv_fc"]), slots, load, pv, soc0, spec)
    best = _score(_pick(now, tariff, soc0, spec, actual_hourly, day["pv"]), slots, load, pv, soc0, spec)
    oracle = min(rules.cost, best.cost)
    return {"d": day["d"], "rules_c": round(rules.cost, 1), "oracle_c": round(oracle, 1),
            "gap_c": round(rules.cost - oracle, 1)}
