"""Exact battery schedule with the HiGHS solver (optional, shadow use only).

The built-in optimiser (``optimizer.schedule``) cuts the battery into 1% steps. The same problem is a
linear programme: charge, discharge, import and export per 30-minute slot, with stored energy carried
from slot to slot. HiGHS solves it exactly, with continuous power, in a few milliseconds.

``highspy`` is not a hard requirement. ``available()`` says whether it imports; nothing in the
dispatch path calls this module. It is used to compare against the dynamic-programming answer and to
prove the solver installs and runs on the Home Assistant host before it is relied on.

Model, per slot i (energies in kWh, ``net`` = load - pv):
    stored[i+1] = stored[i] + charge[i] * sqrt(eff) - discharge[i] / sqrt(eff)
    import[i] - export[i] = net[i] + charge[i] - discharge[i]
    cost = sum(import * rate - export * fit + discharge * wear) - value of the energy left at the end
Import outside the cheap window carries the same house-rule penalty as the DP. Charging and
discharging in one slot never pays while the round trip loses energy, so no binary is needed.
"""

from __future__ import annotations

import math
from typing import Any

from .optimizer import EPS, HOUSE_RULE_PENALTY_C
from .planner import SLOT_H, BatterySpec


def available() -> bool:
    try:
        import highspy  # noqa: F401
    except ImportError:
        return False
    return True


def schedule(slots: list, load: list[float], pv: list[float], soc0: float, spec: BatterySpec) -> dict[str, Any]:
    """Same result shape as ``optimizer.schedule``. Raises ImportError without highspy and
    RuntimeError if the solver does not reach an optimal solution."""
    import highspy

    n = len(slots)
    cap = spec.capacity_kwh
    half = math.sqrt(spec.efficiency)
    x0 = min(max(soc0 / 100 * cap, 0.0), cap)
    lo_e = min(spec.reserve_pct / 100 * cap, x0)
    lim = spec.max_kw * SLOT_H
    exp_lim = spec.export_kw * SLOT_H if spec.export_kw > 0 else lim
    cheapest = min((s[1] for s in slots), default=0.0) / spec.efficiency
    inf = highspy.kHighsInf

    h = highspy.Highs()
    h.silent()
    # columns, four per slot (charge, discharge, import, export) then the stored energy after each slot
    for i, (_t, rate, fit, period) in enumerate(slots):
        pen = HOUSE_RULE_PENALTY_C if spec.house_rule and period != "shoulder" else 0.0
        h.addVar(0.0, lim)  # charge, AC side
        h.addVar(0.0, min(lim, exp_lim + max(load[i] - pv[i], 0.0)))  # discharge: house load plus the export limit
        h.addVar(0.0, inf)  # import
        h.addVar(0.0, inf)  # export (surplus solar is always exported, as in the DP)
        h.changeColCost(4 * i, 0.0)
        h.changeColCost(4 * i + 1, spec.cycle_cost_c)
        h.changeColCost(4 * i + 2, rate + pen)
        h.changeColCost(4 * i + 3, -fit)
    for i in range(n):
        # the reserve is a floor, but a battery already below it may stay where it is
        h.addVar(lo_e, cap)
        h.changeColCost(4 * n + i, -cheapest if i == n - 1 else 0.0)
    for i in range(n):
        s_next = 4 * n + i
        # stored[i+1] - stored[i] - charge*half + discharge/half = 0
        idx = [s_next, 4 * i, 4 * i + 1]
        val = [1.0, -half, 1.0 / half]
        rhs = 0.0
        if i == 0:
            rhs = x0
        else:
            idx.append(s_next - 1)
            val.append(-1.0)
        h.addRow(rhs, rhs, len(idx), idx, val)
        # import - export - charge + discharge = net
        net = load[i] - pv[i]
        h.addRow(net, net, 4, [4 * i + 2, 4 * i + 3, 4 * i, 4 * i + 1], [1.0, -1.0, -1.0, 1.0])
    h.run()
    if h.getModelStatus() != highspy.HighsModelStatus.kOptimal:
        raise RuntimeError(f"HiGHS status {h.getModelStatus()}")
    sol = h.getSolution().col_value

    levels, acs = [x0 / cap * 100], []
    imp = exp = cost_imp = rev = wear = house_grid = 0.0
    for i, (_t, rate, fit, period) in enumerate(slots):
        c, d, gi, go = sol[4 * i], sol[4 * i + 1], sol[4 * i + 2], sol[4 * i + 3]
        acs.append(c - d)
        levels.append(sol[4 * n + i] / cap * 100)
        imp += gi
        exp += go
        cost_imp += gi * rate
        rev += go * fit
        wear += d * spec.cycle_cost_c
        if period != "shoulder" and gi > EPS:
            house_grid += gi
    end_value = max(sol[4 * n + n - 1] - lo_e, 0.0) * cheapest
    return {
        "levels": levels, "ac": acs,
        "imported": imp, "exported": exp, "import_c": cost_imp, "export_c": rev, "wear_c": wear,
        "end_value_c": end_value, "cost": cost_imp - rev + wear - end_value, "house_grid": house_grid,
        "states": 0,
    }


REQUIREMENT = "highspy==1.16.1"


def _smoke() -> dict[str, Any]:
    """Solve a tiny two-slot battery problem so a broken install shows up as an error, not a crash later."""
    import time
    from datetime import datetime, timedelta

    import highspy

    t0 = datetime(2026, 1, 1)
    slots = [(t0, 10.0, 5.0, "off_peak"), (t0 + timedelta(minutes=30), 40.0, 5.0, "peak")]
    start = time.perf_counter()
    out = schedule(slots, [0.0, 1.0], [0.0, 0.0], 50.0, BatterySpec())
    ms = round((time.perf_counter() - start) * 1000, 1)
    return {"ok": bool(out["levels"]), "version": highspy.Highs().version(), "ms": ms}


async def probe(hass, name: str = "hearth") -> dict[str, Any]:
    """Install the solver on demand (HA's own requirement installer) and prove it solves.
    Never raises: the answer is {ok, version, ms} or {ok: False, error}. Install failure leaves Hearth untouched."""
    try:
        if not available():
            from homeassistant.requirements import async_process_requirements

            await async_process_requirements(hass, name, [REQUIREMENT])
        return await hass.async_add_executor_job(_smoke)
    except Exception as err:
        return {"ok": False, "error": f"{type(err).__name__}: {err}"[:160]}
