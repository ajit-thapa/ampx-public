from datetime import datetime, timedelta, timezone

from custom_components.hearth import tariff as t

TZ = timezone(timedelta(hours=11))
NOW = datetime(2026, 12, 14, 10, 10, tzinfo=TZ)


def slots(prices, start=None):
    start = start or NOW.replace(minute=0)
    return [(start + timedelta(minutes=30 * i), start + timedelta(minutes=30 * (i + 1)), c) for i, c in enumerate(prices)]


def test_flat_plan_has_one_rate_and_no_peak():
    plan = t.Plan(kind="flat", flat_rate=28.0, flat_fit=6.0)
    assert t.period(NOW, plan) == t.SHOULDER
    assert t.import_rate(NOW.replace(hour=18), plan) == 28.0
    assert t.feed_in_rate(NOW.replace(hour=18), plan) == 6.0
    assert t.export_pays(NOW, plan)


def test_to_cents_reads_units():
    assert t.to_cents("0.25", "$/kWh") == 25
    assert t.to_cents(25, "c/kWh") == 25
    assert t.to_cents(0.31, None) == 31
    assert t.to_cents("unknown", "$/kWh") is None


def test_to_cents_reads_wholesale_per_mwh():
    assert t.to_cents("300", "$/MWh") == 30  # AEMO spot
    assert t.to_cents(-45, "AUD/MWh") == -4.5
    assert t.to_cents(30000, "c/MWh") == 30


def test_parse_prices_reads_amber_forecasts_and_current_state():
    attrs = {"forecasts": [
        {"start_time": "2026-12-13T23:30:00+00:00", "end_time": "2026-12-14T00:00:00+00:00", "per_kwh": 0.12},
        {"start_time": "2026-12-14T00:00:00+00:00", "duration": 30, "per_kwh": 0.50},
    ]}
    got = t.parse_prices("0.20", attrs, "$/kWh", NOW)
    assert [round(c) for _s, _e, c in got] == [20, 12, 50]
    assert got[0][0] == NOW.replace(minute=0)
    neg = t.parse_prices("-0.08", {}, "$/kWh", NOW, negate=True)
    assert round(neg[0][2]) == 8


def test_dynamic_periods_follow_live_prices_then_fall_back():
    dyn = t.Dynamic(t.Plan(), slots([10, 25, 55]), cheap_c=15, peak_c=40)
    assert dyn.period(NOW.replace(minute=5)) == t.SHOULDER
    assert dyn.period(NOW.replace(minute=40)) == t.OFF_PEAK
    assert dyn.period(NOW + timedelta(hours=1)) == t.PEAK
    later = NOW + timedelta(hours=6)
    assert not dyn.live(later)
    assert dyn.import_rate(later) == t.import_rate(later, t.Plan())
    when, kind = dyn.next_change(NOW.replace(minute=5))
    assert kind == t.OFF_PEAK and when == NOW.replace(minute=30)


def test_best_window_moves_the_export_window_to_the_dearest_hours():
    sell = slots([5] * 8 + [30] * 8 + [5] * 32)  # 10:00 + 4 h is the best run
    assert t.best_window(sell, NOW, hours=4) == (14, 18)
    dyn = t.Dynamic(t.Plan(), slots([20] * 48), sell, now=NOW)
    assert dyn.plan.fit_evening_window == (14, 18)
    assert dyn.export_pays(NOW.replace(hour=14, minute=5))
    assert not dyn.export_pays(NOW.replace(minute=5))
