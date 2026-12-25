"""The orb's repairs inside Home Assistant: stand-in sensors, reloads, links, rates, settings and who may tap a fix."""

from datetime import timedelta
from unittest.mock import AsyncMock, patch

import pytest
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.hearth.const import DEFAULTS, DOMAIN

from .home import HOME
from .test_care_feature import _setup

KW = {"unit_of_measurement": "kW"}
BATT, TWIN, LIAR = HOME["studio_battery"], "sensor.local_battery_power", "sensor.other_battery_power"


def _learn(hass, rep, now):
    for n in range(30):
        hass.states.async_set(BATT, str(2 + n / 10), KW)
        hass.states.async_set(TWIN, str(2.1 + n / 10), KW)
        hass.states.async_set(LIAR, str(-2 - n / 10), KW)
        rep.watch_sensors(now)


async def test_a_dead_battery_sensor_is_covered_by_its_twin_and_given_back(hass: HomeAssistant):
    brain = await _setup(hass)
    rep, now = brain.repair, dt_util.utcnow()
    _learn(hass, rep, now)
    hass.states.async_set(BATT, "unavailable")
    rep.watch_sensors(now)
    assert brain.opts["studio_battery"] == BATT          # a blip changes nothing
    rep.watch_sensors(now + timedelta(minutes=4))
    assert brain.opts["studio_battery"] == TWIN          # never the one with the opposite sign
    assert brain.entry.options["studio_battery"] == BATT  # the saved choice is untouched
    assert rep.status()["state"] == "working" and rep.status()["standing"][0]["label"] == "Battery power"
    hass.states.async_set(BATT, "3", KW)
    rep.watch_sensors(now + timedelta(minutes=5))
    assert brain.opts["studio_battery"] == TWIN          # back for a moment is not back
    rep.watch_sensors(now + timedelta(minutes=11))
    assert brain.opts["studio_battery"] == BATT and rep.status()["standing"] == []


async def test_no_proven_twin_means_no_guess(hass: HomeAssistant):
    brain = await _setup(hass)
    now = dt_util.utcnow()
    hass.states.async_set(TWIN, "2", KW)
    hass.states.async_set(BATT, "unavailable")
    brain.repair.watch_sensors(now)
    brain.repair.watch_sensors(now + timedelta(hours=1))
    assert brain.opts["studio_battery"] == BATT


async def test_a_silent_integration_hearth_uses_is_reloaded_three_times_then_reported(hass: HomeAssistant):
    brain = await _setup(hass)
    other = MockConfigEntry(domain="cloudbatt", title="NeoESS")
    other.add_to_hass(hass)
    other.mock_state(hass, ConfigEntryState.LOADED)
    reg = er.async_get(hass)
    for eid in (BATT, HOME["battery_soc"]):
        hass.states.async_remove(eid)  # so the registry gives out exactly this id
        reg.async_get_or_create("sensor", "cloudbatt", eid, suggested_object_id=eid.split(".")[1], config_entry=other)
        hass.states.async_set(eid, "unavailable")
    rep, now = brain.repair, dt_util.utcnow()
    with patch.object(hass.config_entries, "async_reload", AsyncMock()) as reload:
        for minutes, calls in ((0, 0), (11, 1), (20, 1), (45, 2), (200, 3), (900, 3)):
            await rep.scan(now + timedelta(minutes=minutes))
            await hass.async_block_till_done()
            assert reload.await_count == calls, minutes
    item = next(i for i in rep.status()["items"] if i["kind"] == "integration")
    assert item["title"] == "NeoESS is not responding" and "did not help" in item["text"]
    hass.states.async_set(BATT, "1", KW)
    await rep.scan(now + timedelta(minutes=901))
    assert not [i for i in rep.status()["items"] if i["kind"] == "integration"]
    assert any("NeoESS is working again" in r["text"] for r in rep.log)


async def test_integrations_that_carry_the_house_are_never_reloaded(hass: HomeAssistant):
    brain = await _setup(hass)
    hub = MockConfigEntry(domain="mqtt", title="MQTT")
    hub.add_to_hass(hass)
    hub.mock_state(hass, ConfigEntryState.LOADED)
    for n in range(3):
        ent = er.async_get(hass).async_get_or_create("light", "mqtt", f"u{n}", config_entry=hub)
        hass.states.async_set(ent.entity_id, "unavailable")
    now = dt_util.utcnow()
    with patch.object(hass.config_entries, "async_reload", AsyncMock()) as reload:
        await brain.repair.scan(now)
        await brain.repair.scan(now + timedelta(hours=1))
        await hass.async_block_till_done()
    assert reload.await_count == 0


async def test_example_rates_are_reported_and_old_ones_need_a_tap(hass: HomeAssistant):
    rates = {k: DEFAULTS[k] for k in DEFAULTS if k.startswith(("rate_", "fit_")) and not k.endswith(("start", "end"))}
    brain = await _setup(hass, **rates)
    rep = brain.repair
    with patch.object(rep, "_old_rates", AsyncMock(return_value={"rate_shoulder": 11.11, "fit_evening": 28.0})):
        await rep.scan()
    item = rep.status()["items"][0]
    assert item["id"] == "rates" and "11.11c" in item["text"] and item["button"]
    assert brain.entry.options["rate_shoulder"] == DEFAULTS["rate_shoulder"]  # nothing changes until it is tapped
    await rep.apply("rates")
    await hass.async_block_till_done()
    assert brain.entry.options["rate_shoulder"] == 11.11 and brain.entry.options["fit_evening"] == 28.0


async def test_lost_settings_are_offered_back(hass: HomeAssistant):
    brain = await _setup(hass)
    rep = brain.repair
    await rep.scan()
    assert rep.snap["options"]["dispatch_mode"] == HOME["dispatch_mode"]
    cut = {**brain.entry.options, "dispatch_mode": "", "dispatch_power": "", "stop_button": ""}
    hass.config_entries.async_update_entry(brain.entry, options=cut)
    await hass.async_block_till_done()
    rep = hass.data[DOMAIN][brain.entry.entry_id].repair
    rep.snap = rep.snap or brain.repair.snap
    await rep.scan()
    assert next(i for i in rep.status()["items"] if i["id"] == "settings")["button"]
    await rep.apply("settings")
    await hass.async_block_till_done()
    assert brain.entry.options["stop_button"] == HOME["stop_button"]


async def test_a_dashboard_is_fixed_on_a_tap_and_can_be_put_back(hass: HomeAssistant):
    from homeassistant.components.lovelace.const import LOVELACE_DATA
    from homeassistant.setup import async_setup_component

    assert await async_setup_component(hass, "lovelace", {})
    brain = await _setup(hass)
    board = hass.data[LOVELACE_DATA].dashboards["lovelace"] if "lovelace" in hass.data[LOVELACE_DATA].dashboards else hass.data[LOVELACE_DATA].dashboards[None]
    old = {"views": [{"cards": [{"entity": "sensor.ampx_import_rate"}]}]}
    await board.async_save(old)
    rep = brain.repair
    await rep.scan()
    item = next(i for i in rep.status()["items"] if i["kind"] == "dashboard")
    assert "sensor.hearth_import_rate" in item["text"]
    await rep.apply(item["id"])
    assert (await board.async_load(False))["views"][0]["cards"][0]["entity"] == "sensor.hearth_import_rate"
    await rep.undo_last()
    assert await board.async_load(False) == old
    with pytest.raises(HomeAssistantError):
        await rep.apply(item["id"])


async def test_renamed_hearth_entities_in_the_settings_are_followed(hass: HomeAssistant):
    brain = await _setup(hass, summary_sensor="sensor.ampx_import_rate")
    await brain.repair.scan()
    await hass.async_block_till_done()
    assert brain.entry.options["summary_sensor"] == "sensor.hearth_import_rate"


async def test_one_push_for_everything_new_and_none_the_second_time(hass: HomeAssistant):
    brain = await _setup(hass)
    with patch.object(brain.speaker, "push", AsyncMock()) as push:
        await brain.repair.scan()
        await brain.repair._tell()
        first = push.await_count
        await brain.repair.scan()
        await brain.repair._tell()
    assert first == push.await_count <= 1


async def test_only_an_admin_can_repair(hass: HomeAssistant, hass_ws_client, hass_admin_user):
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json_auto_id({"type": "hearth/repair", "action": "scan"})
    out = await ws.receive_json()
    assert out["success"] and out["result"]["repair"]["checked"]["entities"] > 0
    await ws.send_json_auto_id({"type": "hearth/repair", "action": "apply", "item": "nope"})
    assert (await ws.receive_json())["error"]["code"] == "failed"
    hass_admin_user.groups = []
    await ws.send_json_auto_id({"type": "hearth/repair", "action": "scan"})
    assert (await ws.receive_json())["error"]["code"] == "unauthorized"


async def test_the_car_target_is_set_once(hass: HomeAssistant):
    brain = await _setup(hass)
    brain.ui = {"charge": {"target": 70}, "alerts": {"ev_target": 60}}
    assert brain.ev_target() == 70
    hass.states.async_set(HOME["ev_target_soc"], "90")
    assert brain.ev_target() == 90
