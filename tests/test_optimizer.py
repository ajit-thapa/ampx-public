import random
from datetime import datetime, timedelta

import pytest

from custom_components.hearth import backtest, optimizer, planner
from custom_components.hearth.planner import BatterySpec
from custom_components.hearth.tariff import FixedTOU
from custom_components.hearth.tariff import Plan as Tariff

SHAPE = [0.4] * 6 + [0.9] * 4 + [0.6] * 6 + [1.4] * 5 + [0.8] * 3  # kWh per hour of day


def _args(now, soc, left, tomorrow, scale=1.0, spec=None):
    return (now, FixedTOU(Tariff()), soc, spec or BatterySpec(), [v * scale for v in SHAPE], left, tomorrow)


def _cases(n=25, seed=3):
    rnd = random.Random(seed)
    for _ in range(n):
        now = datetime(2026, 12, rnd.randint(1, 20), rnd.choice([6, 9, 12, 15, 18, 21]), 0)
        yield _args(now, rnd.randint(20, 95), rnd.uniform(0, 60), rnd.uniform(5, 70), rnd.uniform(0.6, 1.5))


def test_never_worse_than_the_rules_on_the_same_forecast():
    better = 0
    for args in _cases():
        o, r = optimizer.best_plan(*args), planner.best_plan(*args)
        assert o["cost"] <= r["cost"] + 0.005
        better += o["cost"] < r["cost"] - 0.005
    assert better >= 5  # it finds cheaper plans, not just the same ones


def test_keeps_the_hard_limits():
    for args in _cases(15, seed=7):
        o = optimizer.best_plan(*args)
        spec = args[3]
        assert o["min_soc"] >= spec.reserve_pct - 0.5
        assert o["house_grid"] <= planner.best_plan(*args)["house_grid"] + 0.2
        assert o["floor"] == 0 or o["floor"] >= spec.min_export_floor


def test_plan_card_contract_matches_the_rules():
    args = _args(datetime(2026, 12, 9, 7, 0), 40, 30, 40)
    o, r = optimizer.best_plan(*args), planner.best_plan(*args)
    assert set(r) <= set(o)
    assert len(o["rows"]) == len(r["rows"]) == 96


def test_starting_below_reserve_is_safe():
    o = optimizer.best_plan(*_args(datetime(2026, 12, 9, 22, 0), 12, 0, 30))
    assert o["rows"] and o["min_soc"] >= 11.5


class _Dynamic:
    """A tariff with one very cheap hour at 03:00: the optimiser only reads slot prices."""
    deterministic = True

    def slots(self, start, hours=48, minutes=30):
        first = start.replace(minute=0, second=0, microsecond=0)
        out = []
        for i in range(hours * 60 // minutes):
            t = first + timedelta(minutes=minutes * i)
            rate = 2.0 if t.hour == 3 else 40.0
            out.append((t, rate, 5.0, "shoulder" if t.hour == 3 else "peak"))
        return out


def test_schedule_charges_in_the_cheap_hour_of_any_tariff():
    spec = BatterySpec(house_rule=False, cycle_cost_c=1.0)
    slots = _Dynamic().slots(datetime(2026, 12, 9, 0, 0))
    load = [0.5] * len(slots)
    pv = [0.0] * len(slots)
    s = optimizer.schedule(slots, load, pv, 30.0, spec)
    charged = [slots[i][0].hour for i, ac in enumerate(s["ac"]) if ac > 0.1]
    assert charged and set(charged) == {3}


def test_current_plan_uses_the_optimiser_when_on():
    args = _args(datetime(2026, 12, 9, 7, 0), 50, 30, 40)
    out = planner.current_plan(args, mpc_enabled=True)
    assert out["source"] == "optimizer" and out["degraded"] is False


def test_current_plan_falls_back_to_rules_when_the_optimiser_fails(monkeypatch):
    def boom(*_a, **_k):
        raise RuntimeError("x")

    monkeypatch.setattr(optimizer, "best_plan", boom)
    out = planner.current_plan(_args(datetime(2026, 12, 9, 7, 0), 50, 30, 40), mpc_enabled=True)
    assert out["source"] == "rules" and out["degraded"] is True


def test_backtest_scores_the_optimiser_against_the_rules():
    days = [{"d": f"2026-11-{i + 1:02d}", "kwh": 18.0 + i % 4, "pv": 30.0 + i % 7, "pv_fc": 34.0} for i in range(14)]
    r = backtest.run(days, SHAPE, FixedTOU(Tariff()), BatterySpec(), mpc=optimizer.backtest_strategy())
    assert "mpc" in r["cost_c"] and r["mpc_beats_rules_pct"] is not None
    assert r["mpc_beats_rules_pct"] >= -0.05  # decides from the same forecast; never far behind
    assert r["soc_min_violations"] == 0


@pytest.mark.parametrize("steps", [50, 100])
def test_schedule_is_fast_enough_for_the_event_loop(steps):
    import time

    args = _args(datetime(2026, 12, 9, 7, 0), 50, 30, 40)
    slots, load, pv = optimizer._inputs(args[0], args[1], args[4], args[5], args[6])
    t = time.perf_counter()
    optimizer.schedule(slots, load, pv, 50.0, BatterySpec(), steps=steps)
    assert time.perf_counter() - t < 2.0


def _lp_args(args):
    now, tariff, soc, spec, shape, left, tomorrow = args
    slots, load, pv = optimizer._inputs(now, tariff, shape, left, tomorrow)
    return slots, load, pv, soc, spec


def test_lp_solver_matches_or_beats_the_dp_on_the_same_forecast():
    pytest.importorskip("highspy")
    from custom_components.hearth import optimizer_lp

    assert optimizer_lp.available()
    for args in _cases(15, seed=11):
        a = _lp_args(args)
        dp, lp = optimizer.schedule(*a), optimizer_lp.schedule(*a)
        # continuous power can only do as well or better than 1% steps; the DP is within a few cents
        assert lp["cost"] <= dp["cost"] + 0.5
        # re-score the LP's own battery path with the DP's slot cost: the solver must not be exploiting its model
        slots, load, pv, _soc, spec = a
        again = sum(optimizer._slot_cost(load[i] - pv[i], ac, slots[i][1], slots[i][2], slots[i][3], spec)[0]
                    for i, ac in enumerate(lp["ac"])) - lp["end_value_c"]
        again -= optimizer.HOUSE_RULE_PENALTY_C * lp["house_grid"] * spec.house_rule  # reported cost leaves the penalty out
        assert again == pytest.approx(lp["cost"], abs=0.5)
        assert min(lp["levels"]) >= min(args[3].reserve_pct, args[2]) - 0.01
        assert max(lp["levels"]) <= 100.01


def test_lp_solver_is_fast():
    pytest.importorskip("highspy")
    import time

    from custom_components.hearth import optimizer_lp

    a = _lp_args(next(iter(_cases(1))))
    t = time.perf_counter()
    optimizer_lp.schedule(*a)
    assert time.perf_counter() - t < 0.5


async def test_solver_probe_reports_ok_and_never_raises(monkeypatch):
    pytest.importorskip("highspy")
    from custom_components.hearth import optimizer_lp

    out = await optimizer_lp.probe(_Hass())
    assert out["ok"] and out["version"] and out["ms"] < 500

    monkeypatch.setattr(optimizer_lp, "available", lambda: False)

    class Boom(_Hass):
        pass

    # no solver and no way to install it: a plain "not ok" answer, Hearth carries on
    out = await optimizer_lp.probe(Boom())
    assert out["ok"] is False and "error" in out


class _Hass:
    async def async_add_executor_job(self, fn, *a):
        return fn(*a)
