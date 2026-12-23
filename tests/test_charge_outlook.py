"""Will the battery reach 100% today: the projection, the top-up verdict and the three phone messages."""

from datetime import datetime, timedelta

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.hearth import charge_outlook as co

from .home import HOME
from .test_care_feature import _setup

NOON = datetime(2026, 12, 24, 12, 0)
FLAT = [1.0] * 24


def _inputs(**kw):
    base = dict(soc=50.0, cap_kwh=50.0, reserve=10.0, max_kw=10.0, pv_day=60.0, profile=FLAT, sunrise=6.0, sunset=20.0)
    return co.Inputs(**{**base, **kw})


def test_sun_share_runs_from_nothing_to_everything():
    assert co.sun_share(5, 6, 20) == 0 and co.sun_share(21, 6, 20) == 1
    assert co.sun_share(13, 6, 20) == pytest.approx(0.5)


def test_sunny_day_fills_and_dull_day_does_not():
    start = NOON.replace(hour=9)
    good, dull = co.project(_inputs(), start), co.project(_inputs(pv_day=12.0), start)
    assert good["full_at"] and 11 <= good["full_at"].hour <= 17
    assert dull["full_at"] is None and dull["peak"] < 70


def test_charge_limit_and_the_car_slow_it_down():
    start = NOON.replace(hour=9)
    free = co.project(_inputs(), start)["full_at"]
    capped = co.project(_inputs(max_kw=3.0), start)["full_at"]
    car = co.project(_inputs(ev_kw=5.0, ev_kwh=10.0), start)["full_at"]
    assert car > free and (capped is None or capped > free)


def test_pace_follows_the_panels_only_once_there_is_enough_day():
    assert co.pace(0.0, 60, 6.5, 6, 20) == 1.0
    assert co.pace(15.0, 60, 13, 6, 20) == pytest.approx(0.5)
    assert co.pace(None, 60, 13, 6, 20) == 1.0


def _top(**kw):
    base = dict(gap_kwh=20.0, short_kwh=-5.0, spare_kwh=5.0, buy=11.0, sell=28.0, sell_kwh=28.0, window_kwh=20.0, half=0.95)
    gap, short, spare = (kw.pop(k, base.pop(k)) for k in ("gap_kwh", "short_kwh", "spare_kwh"))
    for k in ("gap_kwh", "short_kwh", "spare_kwh"):
        base.pop(k, None)
    return co.topup(gap, short, spare, **{**base, **kw})


def test_topup_only_when_it_pays_or_the_house_needs_it():
    assert _top(gap_kwh=0.5)["do"] is False
    assert _top()["why"] == "export" and _top()["dollars"] > 0
    assert _top(sell=5.0) == {"do": False, "why": "margin", "kwh": 0.0}
    house = _top(sell=5.0, short_kwh=6.0)
    assert house["why"] == "house" and house["kwh"] == 6.0
    assert _top(spare_kwh=40.0)["do"] is False  # the feed-in window is already full
    assert _top(spare_kwh=-30.0)["do"] is False  # none of it could be sold


async def _brain(hass: HomeAssistant, soc="50", forecast="70", made="8", **opts):
    calls = async_mock_service(hass, "notify", "send_message")
    brain = await _setup(hass, autopilot_mode="off", solar_auto_scale=False, **opts)
    hass.states.async_set("notify.mobile_app_phone", "unknown")
    hass.states.async_set(HOME["pv_forecast_today"], forecast, {"unit_of_measurement": "kWh"})
    hass.states.async_set(HOME["studio_day_pv"], made, {"unit_of_measurement": "kWh"})
    hass.states.async_set(HOME["studio_day_load"], "6", {"unit_of_measurement": "kWh"})
    hass.states.async_set(HOME["battery_soc"], soc, {"unit_of_measurement": "%"})
    brain.charge_outlook._sun = lambda now: (6.0, 20.0)
    brain.charge_outlook.day = {}
    brain.energy.profile = FLAT
    calls.clear()
    return brain, calls


def _at(h, m=0):
    return dt_util.now().replace(hour=h, minute=m, second=0, microsecond=0)


async def test_morning_message_goes_once_with_autopilot_off(hass: HomeAssistant):
    brain, calls = await _brain(hass)
    c = brain.charge_outlook
    assert await c.check(_at(9, 0)) is None
    assert await c.check(_at(9, 35)) == "morning"
    assert await c.check(_at(9, 40)) is None
    assert len(calls) == 1 and "should reach 100% around" in calls[0].data["message"]


async def test_dull_morning_recommends_the_cheap_window(hass: HomeAssistant):
    brain, calls = await _brain(hass, soc="30", forecast="15", made="2")
    assert await brain.charge_outlook.check(_at(9, 35)) == "morning"
    text = calls[0].data["message"]
    assert "won't reach 100%" in text and "Top up about" in text and "10:00 and 14:00" in text


async def test_midday_warns_only_when_the_day_falls_behind(hass: HomeAssistant):
    brain, calls = await _brain(hass)
    c = brain.charge_outlook
    await c.check(_at(9, 35))
    hass.states.async_set(HOME["battery_soc"], "85")
    hass.states.async_set(HOME["studio_day_pv"], "30")
    assert await c.check(_at(12, 10)) is None
    hass.states.async_set(HOME["battery_soc"], "45")
    hass.states.async_set(HOME["studio_day_pv"], "10")
    assert await c.check(_at(12, 15)) == "midday"
    assert "Battery is behind" in calls[-1].data["message"] and "under forecast" in calls[-1].data["message"]
    assert await c.check(_at(12, 20)) is None


async def test_full_message_gives_the_safe_export_and_keeps_the_house(hass: HomeAssistant):
    brain, calls = await _brain(hass)
    c = brain.charge_outlook
    await c.check(_at(9, 35))
    hass.states.async_set(HOME["battery_soc"], "100")
    assert await c.check(_at(14, 20)) == "full"
    assert await c.check(_at(14, 25)) is None
    text = calls[-1].data["message"]
    assert "Safe to export tonight" in text and "17 kWh for the house until 10:00" in text
    e = c.outlook(_at(14, 20))["export"]
    assert 0 < e["kwh"] <= 28 and e["floor"] >= 40


async def test_already_full_since_yesterday_is_not_news_and_hiding_stops_it(hass: HomeAssistant):
    brain, calls = await _brain(hass, soc="100")
    assert await brain.charge_outlook.check(_at(11)) is None
    hass.states.async_set(HOME["battery_soc"], "50")
    brain.ui["alerts"] = {"hide": ["Battery full outlook"]}
    assert await brain.charge_outlook.check(_at(9, 35)) is None
    assert not calls


async def test_no_forecast_means_no_message(hass: HomeAssistant):
    brain, calls = await _brain(hass, forecast="unavailable")
    assert await brain.charge_outlook.check(_at(9, 35)) is None and not calls


async def test_state_survives_a_restart(hass: HomeAssistant):
    brain, _ = await _brain(hass)
    c = brain.charge_outlook
    await c.check(_at(9, 35))
    kept = dict(c.dump())
    c.load(kept)
    assert await c.check(_at(9, 45)) is None
    assert c.told("morning", _at(10)) and not c.told("morning", _at(10) + timedelta(days=1))


async def test_autopilot_advice_does_not_repeat_the_morning_message(hass: HomeAssistant):
    brain, calls = await _brain(hass, soc="30", forecast="15", made="2")
    now = dt_util.now()
    brain.charge_outlook.day = {"d": now.date().isoformat(), "morning": True}
    assert (await brain.autopilot.decide("topup", execute=False))["do"] is True
    assert not calls
    brain.charge_outlook.day = {}
    await brain.autopilot.decide("topup", execute=False)
    assert len(calls) == 1
