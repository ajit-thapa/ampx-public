from datetime import date, datetime

from custom_components.hearth import tariff as t

PLAN = t.Plan()


def at(day, hour):
    return datetime(2026, 11, day, hour)  # Nov 2 2026 is a Monday


def test_periods_business_day():
    assert t.period(at(2, 11), PLAN) == t.SHOULDER
    assert t.period(at(2, 17), PLAN) == t.PEAK
    assert t.period(at(2, 15), PLAN) == t.OFF_PEAK
    assert t.period(at(2, 22), PLAN) == t.OFF_PEAK


def test_weekend_and_holiday_have_no_peak():
    assert t.period(at(1, 17), PLAN) == t.OFF_PEAK  # Sunday
    assert t.period(at(1, 11), PLAN) == t.SHOULDER  # shoulder still applies
    assert t.period(at(2, 17), PLAN, is_holiday=True) == t.OFF_PEAK


def test_rates_and_season():
    assert t.import_rate(at(2, 17), PLAN) == 41.91  # high season
    assert t.import_rate(datetime(2026, 6, 1, 17), PLAN) == 42.416  # low season
    assert t.import_rate(at(2, 11), PLAN) == 11.11
    assert t.feed_in_rate(at(2, 18), PLAN) == 28.0
    assert t.feed_in_rate(at(2, 7), PLAN) == 3.0


def test_next_change():
    when, to = t.next_change(at(2, 11), PLAN)
    assert (when.hour, to) == (14, t.OFF_PEAK)
    when, to = t.next_change(at(2, 15), PLAN)
    assert (when.hour, to) == (16, t.PEAK)
    # Friday evening: next change is Saturday morning's... shoulder at 10:00
    when, to = t.next_change(datetime(2026, 11, 6, 20), PLAN)
    assert to == t.SHOULDER and when.day == 7 and when.hour == 10


def test_export_cover():
    assert t.export_kwh_to_cover(PLAN) == 5.95


def test_shortfall_and_storage():
    assert t.pv_shortfall(42.2, 54, 50) == -19.2  # 23 kWh room - 42.2 forecast
    assert t.pv_shortfall(10, 50, 50, True, 40, 80, 82.5) == 48.0  # 25 + 33 - 10
    assert t.stored_kwh(54, 50) == 27.0
    assert t.usable_kwh(54, 50) == 17.0
    assert t.room_kwh(54, 50) == 23.0
    assert t.solar_day(25, 30) == "low" and t.solar_day(42, 30) == "ok"


def test_schedule_rows():
    rows = t.schedule(date(2026, 11, 2), PLAN)
    assert len(rows) == 24 and rows[11][1] == 11.11 and rows[18][2] == 28.0


def test_export_pays_only_at_the_best_feed_in_rate():
    assert t.export_pays(at(3, 18), PLAN)  # 28c from 17:00 to 21:00
    assert not t.export_pays(at(3, 12), PLAN)  # 3c
    flat = t.Plan(fit_evening=5.0, fit_morning=5.0, fit_off_peak=5.0)
    assert t.export_pays(at(3, 12), flat)  # a flat feed-in never blocks an export


# ---- battery runtime: "battery lasts until..." ----------------------------

def test_battery_runtime_walks_the_hourly_profile():
    # 60% of 50 kWh with a 20% reserve = 20 kWh usable; 1 kWh/h -> 20 h -> 16:00 next day
    r = t.battery_runtime(at(2, 20), 60, 50, 20, [1.0] * 24, 24, PLAN)
    assert r["hours"] == 20.0
    assert r["empty_at"] == at(3, 16)
    assert r["covers_cheap"] is True  # past the 10:00 shoulder window


def test_battery_runtime_short_of_the_cheap_window():
    r = t.battery_runtime(at(2, 20), 30, 50, 20, [2.0] * 24, 48, PLAN)  # 5 kWh at 2 kWh/h
    assert r["hours"] == 2.5 and r["empty_at"] == datetime(2026, 11, 2, 22, 30)
    assert r["covers_cheap"] is False


def test_battery_runtime_at_reserve_and_without_soc():
    assert t.battery_runtime(at(2, 20), 20, 50, 20, [1.0] * 24, 24, PLAN)["hours"] == 0.0
    assert t.battery_runtime(at(2, 20), None, 50, 20, [1.0] * 24, 24, PLAN) is None


def test_battery_runtime_caps_at_two_days_and_falls_back_to_daily_use():
    assert t.battery_runtime(at(2, 20), 100, 50, 0, [0.01] * 24, 0.24, PLAN)["hours"] == 48.0
    assert t.battery_runtime(at(2, 20), 60, 50, 20, None, 24, PLAN)["hours"] == 20.0


# ---- demand tariff (Ausgrid-style: highest 30-min kW in the window, per kW per day) ----
def test_demand_window_by_season_and_business_day():
    p = t.Plan(demand_rate_high=25.0, demand_rate_low=12.0)
    assert t.in_demand_window(datetime(2026, 12, 3, 15, 0), p)          # summer Thu 14-20
    assert not t.in_demand_window(datetime(2026, 12, 3, 20, 0), p)
    assert not t.in_demand_window(datetime(2026, 12, 5, 15, 0), p)      # Saturday
    assert not t.in_demand_window(datetime(2026, 12, 3, 15, 0), p, is_holiday=True)
    assert t.in_demand_window(datetime(2026, 7, 1, 18, 0), p)           # winter 17-21
    assert not t.in_demand_window(datetime(2026, 7, 1, 15, 0), p)
    assert t.in_demand_window(datetime(2026, 4, 1, 15, 0), p)           # shoulder 14-20
    assert not t.in_demand_window(datetime(2026, 12, 3, 15, 0), t.Plan())  # no demand rate: off


def test_demand_cost_uses_month_days_and_season_rate():
    p = t.Plan(demand_rate_high=11.726, demand_rate_low=5.0)
    assert t.demand_rate(date(2026, 12, 1), p) == 11.726
    assert t.demand_rate(date(2026, 4, 1), p) == 5.0
    # 1.5 kWh in 30 min = 3 kW; 3 kW x 31 days x 11.726 c = $10.91
    assert round(t.demand_cost(3.0, date(2026, 12, 1), p), 2) == 10.91
