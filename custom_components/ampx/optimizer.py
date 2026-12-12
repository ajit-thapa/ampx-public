"""Built-in battery optimiser. Pure Python, no Home Assistant imports and no outside solver.

The rules planner (``planner.best_plan``) tries a few dozen fixed plans. This module finds the
cheapest battery schedule over the whole horizon with dynamic programming: the battery's stored
energy is cut into small steps, and for every 30-minute slot it works backwards from the end,
keeping the cheapest way to reach each charge level. The result is optimal for the forecast
it is given, and it works for any tariff shape (time of use, several windows, or dynamic prices),
because it only ever reads the import and feed-in price of each slot.

Each slot's cost is the import bill, minus feed-in earnings, plus battery wear, plus a large
penalty for any grid import outside the cheap window when the house rule is on. Energy left in
the battery at the end is valued at the cheapest import price (after losses), as in the planner.

The schedule is then turned into the planner's plan shape (top-up target, export floor, export
start, plan-card rows), so the existing dispatch path, guardrails and panel keep working.
"""

from __future__ import annotations

import math
from datetime import datetime
from typing import Any

from .planner import SLOT_H, BatterySpec, Plan, Tariff, simulate, solar_shape

HOUSE_RULE_PENALTY_C = 500.0  # c/kWh on house import outside the cheap window: a last resort, never a choice
STEPS = 100  # charge levels across the battery (1% each)
EPS = 1e-6
TIE_C = 0.5  # cents: closer than this, plain self-use wins (the grid between levels is only an estimate)


def _slot_cost(net: float, ac: float, rate: float, fit: float, period: str, spec: BatterySpec) -> tuple[float, float, float]:
    """Cost (cents) of one slot. ``net`` = load - pv (kWh), ``ac`` = battery energy at the inverter
    (+ charging, - discharging). Returns (cost, import kWh, export kWh)."""
    grid = net + ac
    imp, exp = max(grid, 0.0), max(-grid, 0.0)
    cost = imp * rate - exp * fit
    if ac < 0:
        cost += -ac * spec.cycle_cost_c
    if spec.house_rule and period != "shoulder" and imp > EPS:
        cost += imp * HOUSE_RULE_PENALTY_C
    return cost, imp, exp


def _interp(value: list[float], x: float, step: float) -> float:
    """Value at a stored energy between two charge levels (linear)."""
    f = x / step
    k = min(max(math.floor(f), 0), len(value) - 2)
    w = min(max(f - k, 0.0), 1.0)
    a, b = value[k], value[k + 1]
    if a == math.inf or b == math.inf:
        return a if w < EPS else b if w > 1 - EPS else math.inf
    return a + (b - a) * w


def _moves(x: float, net: float, lo_e: float, cap: float, lim: float, half: float, exp_lim: float,
           step: float) -> list[float]:
    """Stored energy the battery can end the slot at, from ``x``: every charge level in reach, plus
    the exact self-use, full-export and full-charge points (so nothing is lost to rounding)."""
    top = min(cap, x + lim * half)
    bottom = max(lo_e, x - lim / half, x - (exp_lim + max(net, 0.0)) / half)
    bottom = min(bottom, x)  # already below the reserve: never pushed lower, never forced up
    out = [top, bottom, x]
    use = x - net / half if net > 0 else x - net * half  # battery alone covers the house or soaks the surplus
    out.append(min(max(use, bottom), top))
    k0, k1 = math.ceil(bottom / step - EPS), math.floor(top / step + EPS)
    out.extend(k * step for k in range(k0, k1 + 1))
    return out


def schedule(slots: list, load: list[float], pv: list[float], soc0: float, spec: BatterySpec,
             steps: int = STEPS) -> dict[str, Any]:
    """Cheapest battery schedule for these slots. ``load``/``pv`` are kWh per slot.
    Returns per-slot charge levels and battery energy, plus totals."""
    n = len(slots)
    cap = spec.capacity_kwh
    half = math.sqrt(spec.efficiency)
    step = cap / steps
    x0 = min(max(soc0 / 100 * cap, 0.0), cap)
    lo_e = min(spec.reserve_pct / 100 * cap, x0)  # already below reserve: allowed to stay there
    lim = spec.max_kw * SLOT_H
    exp_lim = spec.export_kw * SLOT_H if spec.export_kw > 0 else lim
    cheapest = min((s[1] for s in slots), default=0.0) / spec.efficiency
    INF = math.inf

    def step_cost(i: int, x: float, y: float) -> tuple[float, float]:
        d = y - x
        ac = d / half if d > 0 else d * half
        _t, rate, fit, period = slots[i]
        return _slot_cost(load[i] - pv[i], ac, rate, fit, period, spec)[0], ac

    # values[i][k]: cheapest cost from slot i to the end, starting the slot at level k
    end = [-max(k * step - lo_e, 0.0) * cheapest if k * step >= lo_e - EPS else INF for k in range(steps + 1)]
    values: list[list[float]] = [end]
    nxt = end
    for i in range(n - 1, -1, -1):
        net = load[i] - pv[i]
        cur = [INF] * (steps + 1)
        for k in range(steps + 1):
            x = k * step
            if x < lo_e - EPS:
                continue
            best = INF
            for y in _moves(x, net, lo_e, cap, lim, half, exp_lim, step):
                c = step_cost(i, x, y)[0] + _interp(nxt, y, step)
                best = min(best, c)
            cur[k] = best
        values.append(cur)
        nxt = cur
    values.reverse()  # values[i] is the start of slot i; values[n] is the end
    # follow the cheapest path with the exact stored energy
    x = x0
    levels, acs = [x / cap * 100], []
    imp = exp = cost_imp = rev = wear = house_grid = 0.0
    for i in range(n):
        net = load[i] - pv[i]
        moves = _moves(x, net, lo_e, cap, lim, half, exp_lim, step)
        use = moves[3]  # plain self-use: the battery covers the house or stores the surplus
        scored = [(step_cost(i, x, y)[0] + _interp(values[i + 1], y, step), y) for y in moves]
        best = min(c for c, _ in scored)
        # within half a cent of the best, prefer plain self-use, then the smallest change
        best_y = min((y for c, y in scored if c <= best + TIE_C), key=lambda y: (abs(y - use) > EPS, abs(y - x)))
        _, ac = step_cost(i, x, best_y)
        _t, rate, fit, period = slots[i]
        _, gi, go = _slot_cost(net, ac, rate, fit, period, spec)
        imp += gi
        exp += go
        cost_imp += gi * rate
        rev += go * fit
        if ac < 0:
            wear += -ac * spec.cycle_cost_c
        if period != "shoulder":
            house_grid += gi
        acs.append(ac)
        x = best_y
        levels.append(x / cap * 100)
    end_value = max(x - lo_e, 0.0) * cheapest
    return {
        "levels": levels, "ac": acs,
        "imported": imp, "exported": exp, "import_c": cost_imp, "export_c": rev, "wear_c": wear,
        "end_value_c": end_value, "cost": cost_imp - rev + wear - end_value, "house_grid": house_grid,
        "states": steps + 1,
    }


def summarise(slots: list, load: list[float], pv: list[float], sched: dict[str, Any]) -> tuple[int, int, int, list[dict]]:
    """Turn the schedule into the planner's three numbers and plan-card rows.

    * top-up: the highest charge reached while charging from the grid in the cheap window
    * floor: the lowest charge reached while the battery sends power to the grid
    * start: the hour the battery first sends power to the grid"""
    topup = floor = 0
    start = None
    rows = []
    for i, (t, rate, fit, period) in enumerate(slots):
        net = load[i] - pv[i]
        ac = sched["ac"][i]
        soc = sched["levels"][i + 1]
        grid = net + ac
        if ac > EPS and grid > EPS:  # charging with some energy from the grid
            action = "top-up"
            if period == "shoulder":
                topup = max(topup, math.ceil(soc - EPS))
        elif ac < -EPS and grid < -EPS and -ac > max(net, 0.0) + EPS:  # battery is exporting
            action = "export"
            floor = math.floor(soc + EPS) if not floor else min(floor, math.floor(soc + EPS))
            if start is None:
                start = t.hour
        elif net > EPS and ac > -EPS:  # the house needs power and the battery holds it back
            action = "hold"
        else:
            action = "self-use"
        rows.append({"t": t.isoformat(timespec="minutes"), "rate": rate, "fit": fit, "period": period,
                     "load": round(load[i], 2), "pv": round(pv[i], 2), "action": action,
                     "grid": round(grid, 2), "soc": round(soc, 1)})
    return topup, floor, start if start is not None else 17, rows


def _inputs(now: datetime, tariff: Tariff, load_by_hour: list[float], pv_today_left: float,
            pv_tomorrow: float) -> tuple[list, list[float], list[float]]:
    """The same 48-hour slots, load and solar spread the rules planner uses."""
    slots = tariff.slots(now, 48, 30)
    load = [load_by_hour[t.hour] * SLOT_H for t, *_ in slots]
    day0 = slots[0][0].date()
    hours0 = [t.hour + t.minute / 60 for t, *_ in slots if t.date() == day0]
    s0 = sum(solar_shape(1.0, hours0)) or 1.0
    pv = []
    for t, *_ in slots:
        h = t.hour + t.minute / 60
        pv.append(pv_today_left * solar_shape(1.0, [h])[0] / s0 if t.date() == day0 else solar_shape(pv_tomorrow, [h])[0])
    return slots, load, pv


def _candidates(t0: int, f0: int, s0: int, spec: BatterySpec, starts: list[int]) -> set[tuple[int, int, int]]:
    """Dispatchable plans around the optimiser's answer, plus the rules planner's own grid, so the
    result is never worse than the rules on the same forecast."""
    min_floor = int(max(spec.min_export_floor, spec.reserve_pct + 5))
    floors_rules = [0] + list(range(min_floor, 91, 10))
    topups = {0, *range(40, 101, 10)}
    floors = set(floors_rules)
    if t0:
        topups |= {min(max(t0 + d, 0), 100) for d in range(-10, 11, 2)}
    if f0:
        floors |= {min(max(f0 + d, min_floor), 95) for d in range(-10, 11, 2)}
    out = set()
    for t in topups:
        for f in floors:
            if not f:
                out.add((t, 0, starts[0]))
                continue
            for st in set(starts) | ({s0} if f0 else set()):
                out.add((t, f, st))
    return out


def describe(topup: int, floor: int, start: int) -> str:
    parts = [f"top up to {topup}% in the cheap window" if topup else "no grid top-up",
             f"export from {start}:00 down to {floor}%" if floor else "no forced export"]
    return (", ".join(parts)).capitalize()


def best_plan(now: datetime, tariff: Tariff, soc0: float, spec: BatterySpec, load_by_hour: list[float],
              pv_today_left: float, pv_tomorrow: float) -> dict[str, Any]:
    """Drop-in for ``planner.best_plan``: same arguments, same plan-card shape.

    The optimiser finds the cheapest schedule, then the closest plans the battery can actually be
    told to follow (top-up target, export floor, export start) are scored with the same simulator
    the rules use, and the cheapest one that keeps every hard limit wins."""
    slots, load, pv = _inputs(now, tariff, load_by_hour, pv_today_left, pv_tomorrow)
    sched = schedule(slots, load, pv, soc0, spec)
    t0, f0, s0, _ = summarise(slots, load, pv, sched)
    f_lo, f_hi = getattr(getattr(tariff, "plan", None), "fit_evening_window", (17, 21))
    starts = [(f_lo + i) % 24 for i in range(max(min((f_hi - f_lo) % 24, 4), 1))]
    plans = [simulate(Plan(*c), slots, load, pv, soc0, spec) for c in sorted(_candidates(t0, f0, s0, spec, starts))]
    base = simulate(Plan(0, 0, starts[0]), slots, load, pv, soc0, spec)
    ok = [p for p in plans if p.min_soc >= spec.reserve_pct - 0.5] or plans
    if spec.house_rule:
        clean = [p for p in ok if p.house_grid <= 0.2]
        ok = clean or [p for p in ok if p.house_grid <= min(x.house_grid for x in ok) + 0.2]
    best = min(ok, key=lambda p: (p.cost, p.topup, -p.floor))
    simulate(best, slots, load, pv, soc0, spec, keep_rows=True)
    return {
        "made": now.isoformat(timespec="seconds"),
        "topup": best.topup, "floor": best.floor, "start": best.start,
        "summary": describe(best.topup, best.floor, best.start),
        "cost": round(best.cost / 100, 2), "baseline": round(base.cost / 100, 2),
        "saving": round((base.cost - best.cost) / 100, 2),
        "imported": best.imported, "exported": best.exported, "min_soc": best.min_soc,
        "house_grid": best.house_grid, "house_rule": spec.house_rule,
        "candidates": len(plans), "rows": best.rows,
    }


def backtest_strategy():
    """A strategy for ``backtest.run``: plan from the forecast, return (topup, floor, start)."""
    def pick(day: dict, now: datetime, tariff: Tariff, soc0: float, spec: BatterySpec,
             load_by_hour: list[float], pv_kwh: float) -> tuple[int, int, int]:
        out = best_plan(now, tariff, soc0, spec, load_by_hour, pv_kwh, pv_kwh)
        return out["topup"], out["floor"], out["start"]
    return pick
