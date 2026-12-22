from datetime import datetime

import pytest

from custom_components.hearth.analysis import Row, cumulative_savings, interval, summarise

T = datetime(2026, 12, 3, 9)


def test_solar_charging_battery_and_house():
    t = interval(Row(T, 1, pv=5.0, grid=0.0, battery=-4.5, buy=40, sell=3))
    assert t.load == pytest.approx(0.5)
    assert t.flows == {"pv>load": pytest.approx(0.5), "pv>battery": pytest.approx(4.5)}
    assert t.energy_savings == pytest.approx(0.5 * 0.40)
    assert t.feed_in == 0


def test_grid_charging_battery_is_negative_saving():
    t = interval(Row(T, 1, pv=0, grid=5.0, battery=-4.8, buy=11, sell=0))
    assert t.flows == {"grid>load": pytest.approx(0.2), "grid>battery": pytest.approx(4.8)}
    assert t.energy_savings == pytest.approx((0.2 - 5.0) * 0.11)
    assert t.import_cost == pytest.approx(5.0 * 0.11)


def test_battery_export_earns_feed_in():
    t = interval(Row(T, 0.5, pv=0, grid=-4.0, battery=5.0, buy=42, sell=28))
    assert t.exp == pytest.approx(2.0)
    assert t.flows == {"battery>load": pytest.approx(0.5), "battery>grid": pytest.approx(2.0)}
    assert t.feed_in == pytest.approx(2.0 * 0.28)
    assert t.savings == pytest.approx(0.5 * 0.42 + 0.56)


def test_summarise_buckets_by_day_and_cumulative():
    rows = [Row(datetime(2026, 12, d, h), 1, pv=2, grid=-1, buy=30, sell=10) for d in (1, 2) for h in (10, 11)]
    total, days = summarise(rows, lambda s: s.date().isoformat())
    assert [d["key"] for d in days] == ["2026-12-01", "2026-12-02"]
    assert days[0]["pv"] == 4 and days[0]["export"] == 2 and days[0]["load"] == 2
    assert total.savings == pytest.approx(4 * (0.30 + 0.10))
    assert cumulative_savings(rows)[-1]["v"] == pytest.approx(1.6)


def test_measured_energy_wins_over_power():
    t = interval(Row(T, 1, energy={"pv": 3, "imp": 1, "exp": 0.5, "chg": 2, "dis": 0.2, "load": 1.7}, buy=40, sell=10))
    assert (t.pv, t.imp, t.exp, t.load) == (3, 1, 0.5, 1.7)
    assert t.flows["pv>load"] == pytest.approx(1.7) and t.flows["pv>battery"] == pytest.approx(1.3)
    assert t.energy_savings == pytest.approx(0.7 * 0.40) and t.feed_in == pytest.approx(0.05)
