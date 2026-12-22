from datetime import datetime

from custom_components.hearth import planner
from custom_components.hearth.planner import BatterySpec
from custom_components.hearth.tariff import FixedTOU
from custom_components.hearth.tariff import Plan as Tariff

BASE = {"made": "x", "topup": 0, "floor": 50, "start": 18, "summary": "s", "cost": 1.0,
        "baseline": 2.0, "saving": 1.0, "imported": 0, "exported": 0, "min_soc": 30,
        "house_grid": 0, "house_rule": True, "candidates": 10, "rows": []}


def test_render_plan_preserves_contract_and_adds_source():
    out = planner.render_plan(BASE, source="rules", degraded=True)
    assert out["source"] == "rules" and out["degraded"] is True
    assert all(out[k] == v for k, v in BASE.items())
    assert "source" not in BASE  # input not mutated


def test_current_plan_runs_rules_when_mpc_off():
    args = (datetime(2026, 12, 9, 21, 0), FixedTOU(Tariff()), 45.0, BatterySpec(), [0.4] * 24, 0.0, 50.0)
    out = planner.current_plan(args, mpc_enabled=False)
    assert out["source"] == "rules" and out["degraded"] is True
    assert {k: v for k, v in out.items() if k not in ("source", "degraded")} == planner.best_plan(*args)
