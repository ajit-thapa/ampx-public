"""Setup check: the panel asks what Hearth reads, sees live kW with swap candidates, and can pick another sensor."""

from .test_gateway import _setup


def _power(hass, eid, value, unit="W", name=None):
    hass.states.async_set(eid, value, {"unit_of_measurement": unit, "device_class": "power", "friendly_name": name or eid})


async def test_report_lists_chosen_first_with_live_kw(hass, hass_ws_client):
    _power(hass, "sensor.neoess_battery_power", "-8000", name="NeoESS battery power")
    _power(hass, "sensor.neovolt_local_battery_power", "-3924", name="Neovolt local battery power")
    await _setup(hass, studio_battery="sensor.neoess_battery_power")
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "hearth/setup_check"})
    roles = {r["key"]: r for r in (await ws.receive_json())["result"]["roles"]}
    opts = roles["studio_battery"]["options"]
    assert opts[0]["id"] == "sensor.neoess_battery_power" and opts[0]["chosen"] and opts[0]["kw"] == -8.0
    assert {o["id"]: o["kw"] for o in opts}["sensor.neovolt_local_battery_power"] == -3.92


async def test_pick_swaps_a_fitting_sensor_and_refuses_others(hass, hass_ws_client):
    _power(hass, "sensor.neoess_battery_power", "-8000", name="NeoESS battery power")
    _power(hass, "sensor.neovolt_local_battery_power", "-3924", name="Neovolt local battery power")
    hass.states.async_set("sensor.kitchen_temp", "21", {"unit_of_measurement": "C", "device_class": "temperature"})
    entry, _ = await _setup(hass, studio_battery="sensor.neoess_battery_power")
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "hearth/setup_pick", "key": "studio_battery", "entity_id": "sensor.kitchen_temp"})
    assert (await ws.receive_json())["success"] is False
    await ws.send_json({"id": 2, "type": "hearth/setup_pick", "key": "studio_battery", "entity_id": "sensor.neovolt_local_battery_power"})
    assert (await ws.receive_json())["success"] is True
    assert entry.options["studio_battery"] == "sensor.neovolt_local_battery_power"
    await ws.send_json({"id": 3, "type": "hearth/setup_pick", "key": "ev_name", "entity_id": "sensor.neoess_battery_power"})
    assert (await ws.receive_json())["success"] is False
