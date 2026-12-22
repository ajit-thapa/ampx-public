import pytest

from custom_components.hearth import readiness

OK = dict(days_telemetry=95, load_mape_7d=0.12, backtest_weeks=9, mpc_beats_rules_pct=0.18, soc_min_violations=0)


def test_all_green_is_ready():
    r = readiness.evaluate(**OK)
    assert r["ready"] and r["blockers"] == []
    assert r["need_days"] == 90 and r["need_weeks"] == 8


@pytest.mark.parametrize("key,bad,blocker", [
    ("days_telemetry", 42, "days_telemetry"),
    ("load_mape_7d", 0.2, "load_mape_7d"),
    ("backtest_weeks", 4, "backtest_weeks"),
    ("mpc_beats_rules_pct", 0.05, "mpc_beats_rules_pct"),
    ("soc_min_violations", 1, "soc_min_violations"),
])
def test_each_blocker_alone(key, bad, blocker):
    r = readiness.evaluate(**{**OK, key: bad})
    assert not r["ready"] and r["blockers"] == [blocker]


def test_boundaries_are_inclusive():
    r = readiness.evaluate(days_telemetry=90, load_mape_7d=0.15, backtest_weeks=8,
                           mpc_beats_rules_pct=0.10, soc_min_violations=0)
    assert r["ready"]


def test_missing_values_block():
    r = readiness.evaluate(days_telemetry=95, load_mape_7d=None, backtest_weeks=0,
                           mpc_beats_rules_pct=None, soc_min_violations=None)
    assert r["blockers"] == ["load_mape_7d", "backtest_weeks", "mpc_beats_rules_pct", "soc_min_violations"]


def test_many_blockers_in_order():
    r = readiness.evaluate(days_telemetry=1, load_mape_7d=0.9, backtest_weeks=0, mpc_beats_rules_pct=0.0, soc_min_violations=3)
    assert r["blockers"] == ["days_telemetry", "load_mape_7d", "backtest_weeks", "mpc_beats_rules_pct", "soc_min_violations"]


def test_state_mapping():
    assert readiness.state(readiness.evaluate(**{**OK, "backtest_weeks": 1})) == "not_ready"
    assert readiness.state(readiness.evaluate(**OK)) == "ready"
    assert readiness.state(readiness.evaluate(**OK), soaking=True) == "soaking"
    assert readiness.state(readiness.evaluate(**OK), soaking=True, promoted=True) == "promoted"
