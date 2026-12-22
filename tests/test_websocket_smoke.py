"""Every panel command answers cleanly, with and without Hearth loaded, and refuses bad input."""

import pytest
from homeassistant.core import HomeAssistant

from custom_components.hearth.const import DOMAIN

from .test_panel_api import _setup

READS = [
    {"type": "hearth/overview"},
    {"type": "hearth/price_rules"},
    {"type": "hearth/ui_get"},
    {"type": "hearth/analysis", "period": "week"},
    {"type": "hearth/orb"},
    {"type": "hearth/readiness"},
    {"type": "hearth/evidence"},
    {"type": "hearth/history", "days": 30},
    {"type": "hearth/guard"},
    {"type": "hearth/ev_timer", "action": "status"},
    {"type": "hearth/car", "odometer": "sensor.odo", "soc": "sensor.soc"},
]
WRITES = [
    {"type": "hearth/memory_add", "text": "bins go out Tuesday"},
    {"type": "hearth/hush", "minutes": 0},
    {"type": "hearth/cancel", "kind": "reminder", "target": "none"},
    {"type": "hearth/ui_set", "tile": "flow", "settings": {"pv": "sensor.pv"}},
    {"type": "hearth/guard_set", "hold": False},
]
BAD = [
    {"type": "hearth/set_options", "options": {"not_an_option": 1}},
    {"type": "hearth/plans_save", "plans": [{"id": "x"}]},
    {"type": "hearth/upload", "kind": "ev", "data": "###"},
    {"type": "hearth/upload", "kind": "ev", "data": "aGVsbG8="},
    {"type": "hearth/hush", "minutes": -1},
]


async def _ask(hass_ws_client, hass, msg):
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, **msg})
    return await ws.receive_json()


@pytest.mark.parametrize("msg", READS + WRITES, ids=lambda m: m["type"] + m.get("action", ""))
async def test_command_answers_when_loaded(hass: HomeAssistant, hass_ws_client, msg):
    await _setup(hass)
    reply = await _ask(hass_ws_client, hass, msg)
    assert reply["id"] == 1 and (reply["success"] or reply["error"]["code"] in {"failed", "invalid", "not_found", "no_history"}), reply


@pytest.mark.parametrize("msg,schema", [({"type": "hearth/guard"}, "guard"), ({"type": "hearth/readiness"}, "readiness")], ids=["guard", "readiness"])
async def test_reply_matches_its_contract(hass: HomeAssistant, hass_ws_client, msg, schema):
    from .contract_guard import check
    await _setup(hass)
    reply = await _ask(hass_ws_client, hass, msg)
    assert reply["success"], reply
    check(schema, reply["result"])


@pytest.mark.parametrize("msg", BAD, ids=lambda m: m["type"] + str(m.get("data", "")))
async def test_bad_input_is_refused_not_crashed(hass: HomeAssistant, hass_ws_client, msg):
    await _setup(hass)
    reply = await _ask(hass_ws_client, hass, msg)
    assert reply["success"] is False


@pytest.mark.parametrize("msg", [m for m in READS + WRITES if m["type"] not in {"hearth/hush", "hearth/cancel"}], ids=lambda m: m["type"] + m.get("action", ""))
async def test_command_says_not_loaded_when_amp_x_is_off(hass: HomeAssistant, hass_ws_client, msg):
    assert DOMAIN not in hass.data or not hass.data[DOMAIN]
    from homeassistant.setup import async_setup_component

    assert await async_setup_component(hass, DOMAIN, {})
    reply = await _ask(hass_ws_client, hass, msg)
    assert reply["success"] is False and reply["error"]["code"] in {"not_loaded", "unknown_command", "invalid_format"}


async def test_evidence_reports_all_four_parts(hass: HomeAssistant, hass_ws_client):
    await _setup(hass)
    reply = await _ask(hass_ws_client, hass, {"type": "hearth/evidence"})
    assert reply["success"]
    out = reply["result"]
    assert {"calibration", "compare", "forecast", "hindsight", "recent_days"} <= set(out)
    assert out["calibration"]["confidence"] == "none" and out["calibration"]["apply"] is False
