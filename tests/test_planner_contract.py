"""Characterization: lock the overview.plan contract before the planner refactor."""

from datetime import datetime

from custom_components.ampx.planner import BatterySpec, best_plan
from custom_components.ampx.tariff import FixedTOU
from custom_components.ampx.tariff import Plan as Tariff

PLAN_KEYS = {"made", "topup", "floor", "start", "summary", "cost", "baseline", "saving",
             "imported", "exported", "min_soc", "house_grid", "house_rule", "candidates", "rows"}
ROW_KEYS = {"t", "rate", "fit", "period", "load", "pv", "action", "grid", "soc"}
LOAD = [0.3] * 7 + [0.5] * 12 + [0.4] * 5


def _run():
    return best_plan(datetime(2026, 12, 9, 21, 0), FixedTOU(Tariff()), 45.0, BatterySpec(), LOAD, 0.0, 59.1)


def test_plan_output_keys_are_stable():
    out = _run()
    assert set(out) == PLAN_KEYS  # the decider's contract
    from custom_components.ampx.planner import render_plan
    assert set(render_plan(out, source="rules")) == PLAN_KEYS | {"source", "degraded"}
    assert len(out["rows"]) == 96 and set(out["rows"][0]) == ROW_KEYS


def test_plan_is_deterministic():
    assert _run() == _run()


def test_autopilot_build_rows_delegates_to_plan_rows():
    from custom_components.ampx.autopilot import build_rows
    out = _run()
    rows = build_rows(out)
    assert rows == out["rows"] and rows is not out["rows"]  # copy, same row shape
    assert build_rows(None) == [] and build_rows({}) == []
