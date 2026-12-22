from datetime import datetime, timedelta

import pytest

from custom_components.hearth import ev_control as ec

NOW = datetime(2026, 12, 14, 9, 0)


def test_auto_picks_the_first_wired_route():
    assert ec.pick_method("auto", "switch.ev_charge", None, None, None) == ec.SWITCH
    assert ec.pick_method("auto", "button.ev_start", None, None, None) == ec.BUTTONS
    assert ec.pick_method("auto", None, None, "number.ev_amps", None) == ec.CURRENT
    assert ec.pick_method("auto", None, None, None, "switch.charger_plug") == ec.PLUG
    assert ec.pick_method("auto", None, None, None, None) == ec.TIMER
    assert ec.pick_method("plug", "button.ev_start", None, None, None) == ec.BUTTONS  # not wired: auto


def test_calls_for_each_route():
    assert ec.calls(ec.TIMER, ec.START) == []
    on = ec.calls(ec.CURRENT, ec.START, amps_entity="number.ev_amps", amps=16)
    off = ec.calls(ec.CURRENT, ec.STOP, amps_entity="number.ev_amps", amps_min=0)
    assert on and off and on != off
    assert ec.calls(ec.BUTTONS, ec.STOP, start="button.ev_start") == []  # no stop button: nothing to press
    assert ec.calls(ec.PLUG, ec.STOP, plug_switch="switch.charger_plug")


def test_minutes_and_soc_round_trip():
    m = ec.minutes_for(40, 80, 80, 7.2)
    assert m and 280 < m < 320
    assert ec.soc_after(40, m, 80, 7.2) == pytest.approx(80, abs=1)
    assert ec.minutes_for(None, 80, 80, 7.2) is None


def test_session_stops_on_time_or_target():
    s = ec.Session.plan(NOW, ec.CURRENT, soc=50, kwh=80, charger_kw=7.2, minutes=60, target=90)
    assert s.minutes == 60 and s.done(NOW + timedelta(minutes=30), 60) is None
    assert s.done(NOW + timedelta(minutes=61), 60)
    assert s.done(NOW + timedelta(minutes=10), 91)
    p = s.progress(NOW + timedelta(minutes=15), None)
    assert p["minutes_left"] == 45 and p["dial"] == 25.0 and p["soc_now"] > 50
    with pytest.raises(ValueError):
        ec.Session.plan(NOW, ec.TIMER, soc=None, kwh=80, charger_kw=7.2)
