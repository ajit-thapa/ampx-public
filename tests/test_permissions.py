"""Only a Home Assistant admin may change how the battery, EV or stored files behave."""

import pytest
from homeassistant.core import HomeAssistant

from .test_panel_api import _setup

ADMIN_ONLY = [
    {"type": "hearth/set_options", "options": {"observe_only": True}},
    {"type": "hearth/plans_save", "plans": []},
    {"type": "hearth/upload", "kind": "ev"},
    {"type": "hearth/ev_timer", "action": "start", "minutes": 30},
    {"type": "hearth/ev_timer", "action": "stop"},
    {"type": "hearth/action", "action": "manual_stop"},
    {"type": "hearth/action", "action": "manual_topup"},
    {"type": "hearth/action", "action": "autopilot_export"},
    {"type": "hearth/action", "action": "run_routine", "target": "x"},
    {"type": "hearth/action", "action": "delete_routine", "target": "x"},
    {"type": "hearth/action", "action": "backup"},
    {"type": "hearth/action", "action": "weekly_report"},
]
HOUSEHOLD_OK = [
    {"type": "hearth/overview"},
    {"type": "hearth/ev_timer", "action": "status"},
    {"type": "hearth/action", "action": "dismiss_suggestion", "target": "none"},
    {"type": "hearth/action", "action": "parcels_collected"},
    {"type": "hearth/hush", "minutes": 5},
]


@pytest.mark.parametrize("msg", ADMIN_ONLY, ids=lambda m: f"{m['type']}:{m.get('action', '')}")
async def test_admin_only_commands_refuse_a_household_member(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token, msg):
    brain = await _setup(hass)
    before = dict(brain.entry.options)
    ws = await hass_ws_client(hass, hass_read_only_access_token)
    await ws.send_json({"id": 1, **msg})
    reply = await ws.receive_json()
    assert reply["success"] is False and reply["error"]["code"] == "unauthorized"
    assert dict(brain.entry.options) == before


@pytest.mark.parametrize("msg", HOUSEHOLD_OK, ids=lambda m: f"{m['type']}:{m.get('action', '')}")
async def test_everyday_commands_stay_open_to_household_members(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token, msg):
    await _setup(hass)
    ws = await hass_ws_client(hass, hass_read_only_access_token)
    await ws.send_json({"id": 1, **msg})
    reply = await ws.receive_json()
    assert reply["success"] is True or reply["error"]["code"] != "unauthorized"


async def test_admin_can_still_use_them(hass: HomeAssistant, hass_ws_client):
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "hearth/set_options", "options": {"observe_only": True}})
    assert (await ws.receive_json())["success"]
    await ws.send_json({"id": 2, "type": "hearth/ev_timer", "action": "stop"})
    assert (await ws.receive_json())["id"] == 2
