from datetime import datetime

from custom_components.hearth.alerts import Battery, Sustain, evaluate

NIGHT = datetime(2026, 12, 3, 21, 0)
NOON = datetime(2026, 12, 3, 11, 0)
SNAP = {"import_rate": 32.12, "feed_in_rate": 3.0, "battery_runtime": {"hours": 5.5, "empty_at": "2026-12-04T02:30:00+11:00"}}


def ids(alerts):
    return [a["id"] for a in alerts]


def test_home_battery_low_advises_cheap_window_and_runtime():
    a = evaluate(SNAP, {"grid": 0, "load": 1.2}, NIGHT, [Battery("battery", "NeoESS", 25, 50, 10)], window=(10, 14))
    al = a[0]
    assert al["id"] == "soc_battery" and al["level"] == "warn"
    assert "10:00" in al["advice"] and "5.5" not in al["title"]
    assert "1.2 kW" in al["advice"]


def test_ev_low_in_window_says_charge_now_with_hours():
    a = evaluate(SNAP, {"grid": 0, "load": 0.5}, NOON, [Battery("ev", "SL7", 20, 82.56, 7.2, target=80)], window=(10, 14))
    assert a[0]["id"] == "soc_ev"
    assert "now" in a[0]["advice"].lower() and "6.9 h" in a[0]["advice"]


def test_soc_above_threshold_no_alert():
    assert evaluate(SNAP, {"grid": 0}, NIGHT, [Battery("ev", "SL7", 55, 80, 7)], window=(10, 14)) == []


def test_import_outside_window_needs_sustain():
    s = Sustain()
    live = {"grid": 2.0, "load": 2.0, "ev": 0}
    assert "grid_import" not in ids(evaluate(SNAP, live, NIGHT, [], window=(10, 14), sustain=s))
    for m in range(1, 11):
        out = evaluate(SNAP, live, NIGHT.replace(minute=m), [], window=(10, 14), sustain=s)
    assert "grid_import" in ids(out)


def test_import_inside_window_is_fine():
    s = Sustain()
    for m in range(12):
        out = evaluate(SNAP, {"grid": 3.0}, NOON.replace(minute=m), [], window=(10, 14), sustain=s)
    assert out == []


def test_cheap_export_outside_window_alerts_but_high_fit_does_not():
    s = Sustain()
    for m in range(12):
        out = evaluate(SNAP, {"grid": -2.0, "batt": 0}, NIGHT.replace(hour=15, minute=m), [], window=(10, 14), sustain=s)
    assert "grid_export" in ids(out)
    s2 = Sustain()
    for m in range(12):
        out = evaluate({**SNAP, "feed_in_rate": 28.0}, {"grid": -2.0}, NIGHT.replace(hour=18, minute=m), [], window=(10, 14), sustain=s2)
    assert "grid_export" not in ids(out)


def test_device_batteries_grouped_info():
    out = evaluate(SNAP, {}, NIGHT, [Battery("device", "Door sensor", 12), Battery("device", "Remote", 20)], window=(10, 14))
    assert ids(out) == ["soc_devices"] and out[0]["level"] == "info" and "Door sensor 12%" in out[0]["text"]


def test_big_load_outside_window_after_sustain():
    s = Sustain()
    for m in range(16):
        out = evaluate(SNAP, {"grid": 0, "load": 3.2, "ev": 0.0}, NIGHT.replace(minute=m), [], window=(10, 14), sustain=s, big_kw=2.0)
    big = [a for a in out if a["id"] == "big_load"]
    assert big and "3.2 kW" in big[0]["title"] and "10:00" in big[0]["advice"]


def test_big_load_ignores_ev():
    s = Sustain()
    for m in range(16):
        out = evaluate(SNAP, {"grid": 0, "load": 8.0, "ev": 7.0}, NIGHT.replace(minute=m), [], window=(10, 14), sustain=s, big_kw=2.0)
    assert "big_load" not in ids(out)


def test_offer_ev_schedule():
    from custom_components.hearth.alerts import offer_ev_schedule
    assert offer_ev_schedule(40, True, False, NIGHT, (10, 14), 80, None)
    assert not offer_ev_schedule(40, True, True, NIGHT, (10, 14), 80, None)          # car schedule already on
    assert not offer_ev_schedule(78, True, False, NIGHT, (10, 14), 80, None)         # near target
    assert not offer_ev_schedule(40, False, False, NIGHT, (10, 14), 80, None)        # unplugged
    assert not offer_ev_schedule(40, True, False, NOON, (10, 14), 80, None)          # in window: just charge
    assert not offer_ev_schedule(40, True, False, NIGHT, (10, 14), 80, NIGHT.date()) # asked today
