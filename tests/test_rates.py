"""Rates follow the retailer's sensors and fill from a saved copy, with nobody typing them."""

from unittest.mock import AsyncMock, patch

from homeassistant.core import HomeAssistant

from custom_components.hearth import rates
from custom_components.hearth.const import DEFAULTS

from .test_care_feature import _setup

AGL = [("sensor.agl_unit_rate_peak", "0.4191", "AUD/kWh"), ("sensor.agl_unit_rate", "0.4191", "AUD/kWh"),
       ("sensor.agl_supply_charge", "1.66617", "AUD/day"), ("sensor.agl_consumption", "605.5", "kWh"),
       ("sensor.agl_solar_feed_in_rate", "unknown", "AUD/kWh")]


def test_peak_and_supply_are_read_in_cents():
    assert rates.from_sensors(AGL) == {"peak": 41.91, "supply": 166.617}
    assert rates.from_sensors([("sensor.x_peak_rate", "38.5", "c/kWh")]) == {"peak": 38.5}
    assert rates.from_sensors([("sensor.agl_unit_rate_peak", "unavailable", "AUD/kWh")]) == {}
    assert rates.from_sensors([("sensor.agl_supply_charge", "1000", "AUD/day")]) == {}   # not a price


def test_the_season_on_show_follows_the_sensor_and_the_other_waits():
    opts = {}
    assert rates.wanted(opts, {"peak": 41.91, "supply": 166.617}, {}, 12) == {
        "supply_charge": 166.617, "rate_high_peak": 41.91, "rate_low_peak": 41.91}
    opts = {"rate_high_peak": 41.91, "rate_low_peak": 39.0, "supply_charge": 166.617}
    assert rates.wanted(opts, {"peak": 41.91, "supply": 166.617}, {}, 12) == {}          # a real price is left alone
    assert rates.wanted(opts, {"peak": 40.0}, {}, 6) == {"rate_low_peak": 40.0}          # winter: the other key takes over


def test_a_saved_copy_only_fills_what_is_still_an_example():
    opts = {"rate_shoulder": 11.11, "fit_evening": 28.0}
    got = rates.wanted(opts, {}, {"rate_shoulder": 12.0, "fit_evening": 25.0, "rate_off_peak": 32.12, "fit_morning": 3.0}, 12)
    assert got == {"rate_off_peak": 32.12, "fit_morning": 3.0}


async def test_rates_follow_the_sensors_and_settle(hass: HomeAssistant):
    brain = await _setup(hass, rate_high_peak=45.0, rate_low_peak=45.0, supply_charge=110.0)
    for eid, state, unit in AGL:
        hass.states.async_set(eid, state, {"unit_of_measurement": unit})
    with patch.object(hass.config_entries, "async_update_entry") as update:
        changes = await brain.rates.sync()
    assert changes["supply_charge"] == 166.617 and changes["rate_high_peak"] == 41.91
    assert update.call_args.kwargs["options"]["supply_charge"] == 166.617
    assert "Rates set" in brain.repair.log[0]["text"]


async def test_rates_come_back_from_appwrite_when_nothing_else_has_them(hass: HomeAssistant):
    brain = await _setup(hass, **{k: DEFAULTS[k] for k in ("rate_shoulder", "rate_off_peak", "fit_evening")})
    copy = ({"rate_shoulder": 11.11, "rate_off_peak": 32.12, "fit_evening": 28.0}, "2026-12-25T16:24:10+00:00")
    with patch.object(brain.backup, "old_rates", AsyncMock(return_value=None)), \
            patch.object(brain.appwrite, "configured", return_value=True), \
            patch.object(brain.appwrite, "old_rates", AsyncMock(return_value=copy)), \
            patch.object(hass.config_entries, "async_update_entry") as update:
        changes = await brain.rates.sync()
    assert changes == {"rate_shoulder": 11.11, "rate_off_peak": 32.12, "fit_evening": 28.0}
    assert "Appwrite copy" in brain.repair.log[0]["text"] and update.call_count == 1


async def test_the_first_pass_comes_a_few_minutes_after_a_start(hass: HomeAssistant):
    brain = await _setup(hass, rate_high_peak=45.0, rate_low_peak=45.0, supply_charge=110.0)
    for eid, state, unit in AGL:
        hass.states.async_set(eid, state, {"unit_of_measurement": unit})
    with patch.object(hass.config_entries, "async_update_entry") as update:
        await brain.rates._tick(None)
        assert not update.called                       # still settling
        brain.rates._ready = None
        await brain.rates._tick(None)
    assert update.call_count == 1
