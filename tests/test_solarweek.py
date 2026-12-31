from datetime import date, datetime, timedelta, timezone

from custom_components.hearth import solarweek

TZ = timezone(timedelta(hours=11))
NOW = datetime(2027, 1, 1, 12, 10, tzinfo=TZ)


def row(day, hour, kw, low, minute=0):
    return {"period_start": datetime(2027, 1, day, hour, minute, tzinfo=TZ).isoformat(), "pv_estimate": kw, "pv_estimate10": low}


def test_half_hours_become_kwh_per_local_day():
    rows = [row(1, 11, 4, 2), row(1, 11, 4, 2, 30), row(2, 12, 6, 3)]
    days, _ = solarweek.roll(rows, NOW)
    assert days == [{"date": "2027-01-01", "kwh": 4.0, "low": 2.0}, {"date": "2027-01-02", "kwh": 3.0, "low": 1.5}]


def test_still_to_come_counts_only_the_rest_of_today():
    rows = [row(1, 11, 4, 2), row(1, 12, 6, 4), row(1, 13, 8, 4), row(2, 12, 6, 3)]
    _, left = solarweek.roll(rows, NOW)
    assert left == 6.0  # 20 minutes of the 12:00 half hour (2 kWh) plus all of 13:00 (4 kWh)


def test_bad_rows_and_days_beyond_the_week_are_dropped():
    rows = [{"period_start": "nonsense", "pv_estimate": 1}, row(1, 12, 2, 1),
            {"period_start": datetime(2027, 1, 20, 12, tzinfo=TZ), "pv_estimate": 2}]
    days, _ = solarweek.roll(rows, NOW)
    assert [d["date"] for d in days] == ["2027-01-01"]


def test_a_day_fills_the_battery_when_sun_covers_house_and_battery():
    days = [{"date": "2027-01-01", "kwh": 70.0}, {"date": "2027-01-02", "kwh": 60.0}, {"date": "2027-01-03", "kwh": 40.0}]
    solarweek.mark_fills(days, load=15.0, usable=40.0, today=date(2027, 1, 1))
    assert [d["fills"] for d in days] == [None, True, False]  # today is part gone, so it is not judged


def test_no_battery_or_load_means_no_claim():
    days = [{"date": "2027-01-02", "kwh": 60.0}]
    solarweek.mark_fills(days, load=None, usable=40.0, today=date(2027, 1, 1))
    assert days[0]["fills"] is None


def test_typical_load_is_the_median_of_whole_days():
    daily = [{"d": "a", "hours": 24, "load": 10}, {"d": "b", "hours": 24, "load": 14}, {"d": "c", "hours": 24, "load": 90},
             {"d": "d", "hours": 5, "load": 1}]
    assert solarweek.typical_load(daily) == 14
    assert solarweek.typical_load(daily[:2]) is None


async def test_feature_asks_solcast_for_the_week_and_falls_back_without_it():
    from types import SimpleNamespace

    from homeassistant.util import dt as dt_util

    from custom_components.hearth.solarweek_feature import SolarWeek

    today = dt_util.start_of_local_day()

    async def call(*_args, **_kwargs):
        return {"data": [{"period_start": today + timedelta(days=1, hours=12), "pv_estimate": 80, "pv_estimate10": 40}]}

    services = SimpleNamespace(has_service=lambda *_: True, async_call=call)
    brain = SimpleNamespace(
        hass=SimpleNamespace(services=services), opts={"battery_kwh": 20, "battery_reserve_pct": 20},
        solar=SimpleNamespace(factor=None, today=lambda: 30.0, tomorrow=lambda: None),
        history=SimpleNamespace(daily=lambda _n: [{"hours": 24, "load": 10}] * 3))
    feature = SolarWeek(brain)
    await feature.refresh()
    assert feature.status()["days"][0] | {"date": ""} == {"date": "", "kwh": 40.0, "low": 20.0, "fills": True}
    services.has_service = lambda *_: False
    await feature.refresh()
    assert [(d["kwh"], d["low"]) for d in feature.status()["days"]] == [(30.0, None)]
