from datetime import date

import pytest

from custom_components.hearth import backtest
from custom_components.hearth.planner import BatterySpec
from custom_components.hearth.tariff import FixedTOU
from custom_components.hearth.tariff import Plan as Tariff

SHAPE = [0.4] * 6 + [0.9] * 4 + [0.6] * 6 + [1.4] * 5 + [0.8] * 3  # mean kW by hour


def _day(i, pv=45.0, fc=45.0, kwh=20.0):
    return {"d": date(2026, 11, 1 + i).isoformat(), "kwh": kwh, "pv": pv, "pv_fc": fc}


def _run(days, **kw):
    return backtest.run(days, SHAPE, FixedTOU(Tariff()), BatterySpec(), **kw)


def test_day_load_profile_scales_to_day_total():
    prof = backtest.day_load(SHAPE, 24.0)
    assert len(prof) == 24 and sum(prof) == pytest.approx(24.0)


def test_run_reports_strategies_and_weeks():
    r = _run([_day(i) for i in range(14)])
    assert r["days"] == 14 and r["backtest_weeks"] == 2
    assert set(r["cost_c"]) == {"self_use", "rules", "oracle"}
    assert r["mpc_beats_rules_pct"] is None
    assert r["soc_min_violations"] == 0


def test_oracle_is_never_worse_than_rules_or_self_use():
    r = _run([_day(i, pv=20 + i * 3, fc=35) for i in range(10)])
    assert r["cost_c"]["oracle"] <= r["cost_c"]["rules"] + 1e-6
    assert r["cost_c"]["oracle"] <= r["cost_c"]["self_use"] + 1e-6


def test_rules_vs_self_use_pct_sign():
    r = _run([_day(i) for i in range(7)])
    assert r["rules_vs_self_use_pct"] == pytest.approx(
        (r["cost_c"]["self_use"] - r["cost_c"]["rules"]) / abs(r["cost_c"]["self_use"]), abs=0.005)  # a fraction


def test_pluggable_mpc_strategy_is_scored_against_rules():
    plug = lambda day, now, tariff, soc0, spec, load, pv_fc: (0, 0, 18)  # noqa: E731  (topup, floor, start)
    r = _run([_day(i) for i in range(7)], mpc=plug)
    assert "mpc" in r["cost_c"] and r["mpc_beats_rules_pct"] is not None


def test_days_without_inputs_are_skipped():
    r = _run([_day(0), {"d": "2026-11-09", "kwh": None, "pv": 30, "pv_fc": 30}, {"d": "2026-11-10", "kwh": 20, "pv": None, "pv_fc": 30}])
    assert r["days"] == 1 and r["skipped"] == 2


def test_empty_run_is_safe():
    r = _run([])
    assert r["days"] == 0 and r["backtest_weeks"] == 0 and r["rules_vs_self_use_pct"] is None


def test_hindsight_gap_is_never_negative_and_needs_a_complete_day():
    tar = FixedTOU(Tariff())
    day = _day(3, pv=30.0, fc=45.0, kwh=24.0)
    out = backtest.hindsight(day, SHAPE, 20.0, tar, BatterySpec())
    assert out and out["gap_c"] >= 0 and out["oracle_c"] <= out["rules_c"] and out["d"] == day["d"]
    assert backtest.hindsight({**day, "pv": None}, SHAPE, 20.0, tar, BatterySpec()) is None
