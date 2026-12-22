from datetime import datetime, timedelta

import pytest

from custom_components.hearth.car import Hour, summarise

T = datetime(2026, 11, 20, 0)


def test_efficiency_cost_and_petrol():
    hrs = [Hour(T, soc=80)]
    hrs += [Hour(T + timedelta(hours=1), km=40, soc=72)]          # 40 km for 8%: 5 km/%
    hrs += [Hour(T + timedelta(hours=2 + i), soc=72) for i in range(24)]  # parked, no drain
    hrs += [Hour(T + timedelta(hours=26), kwh=7, grid=3, rate=11.11, soc=80)]  # 3 of 7 kWh from grid
    s = summarise(hrs, 82.56, l_per_100=7, fuel_price=1.8)
    assert s["km"] == 40 and s["km_per_pct"] == 5 and s["full_range"] == 500
    assert s["kwh_per_100"] == pytest.approx(8 / 100 * 82.56 / 40 * 100, abs=0.1)
    assert s["cost"] == pytest.approx(3 * 0.1111, abs=0.01)
    assert s["petrol_cost"] == pytest.approx(40 * 7 / 100 * 1.8)
    assert s["drain_kwh_day"] == 0 and s["months"][0]["key"] == "2026-11"


def test_series_is_cumulative_per_day():
    from datetime import datetime

    from custom_components.hearth.car import Hour, summarise
    hs = [Hour(datetime(2026, 12, 1, 8), km=10), Hour(datetime(2026, 12, 1, 12), kwh=5, grid=5, rate=20), Hour(datetime(2026, 12, 2, 8), km=5)]
    s = summarise(hs, 80)["series"]
    assert s == [{"d": "2026-12-01", "km": 10, "ev": 1.0}, {"d": "2026-12-02", "km": 15, "ev": 1.0}]
