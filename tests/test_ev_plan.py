from datetime import datetime

from custom_components.hearth.ev_plan import cheapest_window

# flat 32c except a cheap 10-14 window at 11c
RATES = [(h, 11.0 if 10 <= h < 14 else 32.0) for h in range(24)]
NOW = datetime(2026, 12, 5, 6, 0)


def test_picks_the_cheapest_hours_before_the_deadline():
    # need 14 kWh at 7 kW = 2.0 h; cheap window covers it
    p = cheapest_window(NOW, ready_hour=15, needed_kwh=14.0, charger_kw=7.0, rates=RATES)
    assert p["hours"] == 2.0
    assert p["start"].hour == 10 and p["cost"] == round(14.0 * 0.11, 2)
    assert "10:00" in p["summary"]


def test_falls_back_to_dearer_hours_when_cheap_is_too_short():
    # need 42 kWh = 6h, cheap window only 4h -> fills remaining cheapest
    p = cheapest_window(NOW, ready_hour=15, needed_kwh=42.0, charger_kw=7.0, rates=RATES)
    assert p["hours"] == 6.0
    assert p["cost"] == round(4 * 7 * 0.11 + 2 * 7 * 0.32, 2)


def test_nothing_to_do_when_already_full():
    assert cheapest_window(NOW, 15, 0.0, 7.0, RATES)["hours"] == 0.0


def test_warns_when_it_cannot_finish_in_time():
    p = cheapest_window(NOW.replace(hour=13), ready_hour=15, needed_kwh=42.0, charger_kw=7.0, rates=RATES)
    assert p["short"] is True  # only 2 h left, needs 6
