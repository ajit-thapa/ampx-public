import pytest

from custom_components.hearth import battery
from custom_components.hearth.planner import BatterySpec


def test_soc_kwh_roundtrip():
    assert battery.soc_to_kwh(50, 82.56) == pytest.approx(41.28)
    assert battery.kwh_to_soc(41.28, 82.56) == pytest.approx(50)
    assert battery.kwh_to_soc(5, 0) == 0.0


def test_apply_charges_and_discharges_with_efficiency():
    e = battery.apply(10.0, p_chg=2.0, p_dis=0.0, dt_h=0.5, eta_chg=0.95, eta_dis=0.95)
    assert e == pytest.approx(10.0 + 0.95 * 2.0 * 0.5)
    e2 = battery.apply(10.0, p_chg=0.0, p_dis=2.0, dt_h=0.5, eta_chg=0.95, eta_dis=0.95)
    assert e2 == pytest.approx(10.0 - (2.0 / 0.95) * 0.5)


def test_limits_from_spec():
    assert battery.limits(BatterySpec(topup_kw=10.0, export_kw=7.0)) == (10.0, 7.0)


def test_kwh_to_target_and_eta():
    assert battery.kwh_to_target(62, 85, 82.56) == pytest.approx((85 - 62) / 100 * 82.56)
    mins = battery.eta_min(62, 85, 82.56, p_chg_kw=7.2, eta_chg=0.95)
    assert mins == pytest.approx((85 - 62) / 100 * 82.56 / (7.2 * 0.95) * 60, rel=1e-3)
    assert battery.eta_min(85, 85, 82.56, 7.2, 0.95) is None
    assert battery.eta_min(50, 85, 82.56, 0.0, 0.95) is None


def test_deg_cost_counts_throughput():
    assert battery.deg_cost(2.0, 1.0, 0.5, c_deg=3.0) == pytest.approx((2.0 + 1.0) * 0.5 * 3.0)
