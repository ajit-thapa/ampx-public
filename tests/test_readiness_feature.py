from types import SimpleNamespace

from custom_components.hearth.backtest import day_load  # noqa: F401
from custom_components.hearth.consumption_feature import Consumption
from custom_components.hearth.planner import BatterySpec
from custom_components.hearth.readiness_feature import Readiness
from custom_components.hearth.tariff import FixedTOU
from custom_components.hearth.tariff import Plan as Tariff


def _brain(n=20):
    cons = Consumption(SimpleNamespace(hass=None))
    solar = SimpleNamespace(days={})
    for i in range(n):
        d = f"2026-11-{i + 1:02d}"
        t = 18.0 + i  # warm spread so the load model fits
        cons.record_day(d, kwh=14.0 + max(0, t - 22) * 1.2, temp_c=t)
        solar.days[d] = {"forecast": 40.0, "actual": 36.0 + i % 5}
    cons.hour_shape = [0.4] * 6 + [0.9] * 4 + [0.6] * 6 + [1.4] * 5 + [0.8] * 3
    return SimpleNamespace(hass=None, consumption=cons, solar=solar)


def test_build_days_joins_load_and_solar():
    r = Readiness(_brain(5))
    days = r.build_days()
    assert [d["d"] for d in days] == [f"2026-11-0{i}" for i in range(1, 6)]
    assert days[0]["pv"] == 36.0 and days[0]["pv_fc"] == 40.0 and days[0]["kwh"] > 0


def test_run_backtest_then_status_not_ready_without_mpc():
    r = Readiness(_brain(20))
    r.run_backtest(FixedTOU(Tariff()), BatterySpec())
    s = r.status()
    assert s["state"] == "not_ready" and "mpc_beats_rules_pct" in s["blockers"]
    assert s["days_telemetry"] == 20 and s["backtest_weeks"] == 2 and s["backtest"]["days"] == 20
    assert s["load_mape_7d"] is not None


def test_persistence_roundtrip():
    r = Readiness(_brain(14))
    r.run_backtest(FixedTOU(Tariff()), BatterySpec())
    r2 = Readiness(_brain(14))
    r2.load(r.dump())
    assert r2.backtest == r.backtest


def test_status_before_any_run():
    s = Readiness(_brain(3)).status()
    assert s["state"] == "not_ready" and s["backtest_weeks"] == 0 and s["backtest"] is None
