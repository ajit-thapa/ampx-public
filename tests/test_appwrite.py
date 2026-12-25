"""Appwrite connection: the check names the real fault, never leaks the key, and nothing unsafe is sent."""

import aiohttp
import pytest
from homeassistant.core import HomeAssistant

from custom_components.hearth import appwrite, mirror
from custom_components.hearth.const import DOMAIN

from .test_care_feature import _setup

KEY = "standard_very_secret"
OPTS = {"appwrite_url": "https://aw.example.com/v1", "appwrite_project": "home1", "appwrite_api_key": KEY, "appwrite_verify_ssl": True}
BASE = "https://aw.example.com/v1"


def _err(kind, code, message="x"):
    return {"message": message, "code": code, "type": kind, "version": "1.8.0"}


@pytest.mark.parametrize(("typed", "want"), [
    ("https://aw.example.com", BASE), ("https://aw.example.com/v1/", BASE), ("aw.example.com", BASE),
    ("https://aw.example.com/console/project-home1/settings", BASE), ("192.168.1.20:8080", "http://192.168.1.20:8080/v1"),
    ("http://nas.local/v1", "http://nas.local/v1"), ("http://100.101.1.2", "http://100.101.1.2/v1"), ("http://appwrite", "http://appwrite/v1"),
    ("http://[fd00::1]:8080", "http://[fd00::1]:8080/v1"), ("https://x.example.com/aw", "https://x.example.com/aw/v1")])
def test_an_address_is_completed(typed, want):
    assert appwrite.endpoint(typed) == want


@pytest.mark.parametrize("typed", ["", "http://aw.example.com", "http://8.8.8.8", "ftp://nas.local", "https://u:p@aw.example.com", "https://", "http://[bad", "http://nas:99999"])
def test_an_unsafe_or_broken_address_is_refused(typed):
    with pytest.raises(appwrite.Fault):
        appwrite.endpoint(typed)


async def test_a_good_connection(hass: HomeAssistant, aioclient_mock):
    aioclient_mock.get(f"{BASE}/health/version", json={"version": "1.8.0"})
    aioclient_mock.get(f"{BASE}/tablesdb", json={"total": 2, "databases": [{"$id": "a", "name": "Hearth"}, {"$id": "b", "name": "Other"}]})
    out = await appwrite.check(hass, OPTS)
    assert out["ok"] and out["version"] == "1.8.0" and out["databases"] == ["Hearth", "Other"] and "2 databases" in out["text"]
    version, listing = aioclient_mock.mock_calls
    assert "X-Appwrite-Key" not in version[3]                       # the open question goes out without the key
    assert listing[3] == {"X-Appwrite-Project": "home1", "X-Appwrite-Key": KEY}


async def test_an_older_server_is_asked_the_old_way(hass: HomeAssistant, aioclient_mock):
    aioclient_mock.get(f"{BASE}/health/version", json={"version": "1.5.7"})
    aioclient_mock.get(f"{BASE}/tablesdb", status=404, json=_err("general_route_not_found", 404))
    aioclient_mock.get(f"{BASE}/databases", json={"total": 0, "databases": []})
    out = await appwrite.check(hass, OPTS)
    assert out["ok"] and "no database yet" in out["text"]


@pytest.mark.parametrize(("status", "body", "step", "words"), [
    (404, _err("project_not_found", 404), "project", "no project"),
    (401, _err("general_unauthorized_scope", 401, 'User (role: guests) missing scopes (["databases.read"])'), "key", "doesn't know that API key"),
    (401, _err("general_unauthorized_scope", 401, 'app (role: applications) missing scopes (["databases.read"])'), "scope", "databases.read"),
    (401, _err("project_key_expired", 401), "key", "expired"),
    (429, _err("general_rate_limit_exceeded", 429), "address", "in a minute"),
    (404, _err("router_host_not_found", 404), "address", "host name"),
    (500, _err("general_unknown", 500), "address", "500"),
    (200, {"hello": 1}, "address", "doesn't understand")])
async def test_each_refusal_names_its_cause(hass: HomeAssistant, aioclient_mock, status, body, step, words):
    aioclient_mock.get(f"{BASE}/health/version", json={"version": "1.8.0"})
    aioclient_mock.get(f"{BASE}/tablesdb", status=status, json=body)
    out = await appwrite.check(hass, OPTS)
    assert not out["ok"] and out["step"] == step and words in out["text"] and KEY not in str(out)


@pytest.mark.parametrize(("answer", "words"), [
    ({"exc": TimeoutError()}, "No answer"), ({"exc": aiohttp.ClientError()}, "Can't reach"), ({"text": "<html>hi</html>"}, "isn't Appwrite"),
    ({"json": {"ok": True}}, "isn't Appwrite"), ({"status": 301, "headers": {"Location": "https://evil.example.com/v1/x?a=b"}}, "https://evil.example.com.")])
async def test_the_key_is_never_sent_to_something_else(hass: HomeAssistant, aioclient_mock, answer, words):
    aioclient_mock.get(f"{BASE}/health/version", **answer)
    out = await appwrite.check(hass, OPTS)
    assert not out["ok"] and words in out["text"] and len(aioclient_mock.mock_calls) == 1


async def test_a_pasted_line_break_is_caught_before_sending(hass: HomeAssistant, aioclient_mock):
    out = await appwrite.check(hass, {**OPTS, "appwrite_api_key": "ab\r\nX: y"})
    assert not out["ok"] and out["step"] == "key" and not aioclient_mock.mock_calls


async def _form(hass, brain):
    flow = await hass.config_entries.options.async_init(brain.entry.entry_id)
    flow = await hass.config_entries.options.async_configure(flow["flow_id"], {"next_step_id": "assistant"})
    return await hass.config_entries.options.async_configure(flow["flow_id"], {"next_step_id": "appwrite"})


async def test_the_form_checks_before_saving(hass: HomeAssistant, aioclient_mock):
    brain = await _setup(hass)
    form = await _form(hass, brain)
    aioclient_mock.get(f"{BASE}/health/version", exc=TimeoutError())
    mine = {"appwrite_url": "aw.example.com", "appwrite_project": " home1 ", "appwrite_api_key": KEY, "appwrite_verify_ssl": True}
    bad = await hass.config_entries.options.async_configure(form["flow_id"], mine)
    assert bad["errors"] == {"base": "appwrite_address"} and "No answer" in bad["description_placeholders"]["error"]
    assert not brain.entry.options.get("appwrite_url")
    done = await hass.config_entries.options.async_configure(bad["flow_id"], {**mine, "appwrite_save_anyway": True})
    await hass.async_block_till_done()
    assert done["type"] == "create_entry" and "appwrite_save_anyway" not in brain.entry.options
    assert brain.entry.options["appwrite_url"] == BASE and brain.entry.options["appwrite_project"] == "home1"
    brain = hass.data[DOMAIN][brain.entry.entry_id]
    form = await _form(hass, brain)
    await hass.config_entries.options.async_configure(form["flow_id"], {})
    await hass.async_block_till_done()
    assert brain.entry.options["appwrite_api_key"] == ""


async def test_the_panel_checks_but_never_sees_the_key(hass: HomeAssistant, hass_ws_client, hass_admin_user, aioclient_mock):
    aioclient_mock.get(f"{BASE}/health/version", json={"version": "1.8.0"})
    aioclient_mock.get(f"{BASE}/tablesdb", json={"total": 0, "databases": []})
    brain = await _setup(hass, **OPTS)
    ws = await hass_ws_client(hass)
    await ws.send_json_auto_id({"type": "hearth/appwrite_check"})
    out = (await ws.receive_json())["result"]
    assert out["configured"] and out["host"] == "aw.example.com" and out["last"]["ok"]
    await ws.send_json_auto_id({"type": "hearth/overview"})
    assert KEY not in str(await ws.receive_json())
    assert KEY not in str(mirror.no_secrets(dict(brain.entry.options)))
    saved = brain.appwrite.dump()
    brain.appwrite.load(saved)
    assert brain.appwrite.last["ok"]
    brain.opts["appwrite_project"] = "other"
    brain.appwrite.load(saved)
    assert brain.appwrite.last is None                              # a result for another project says nothing here
    hass_admin_user.groups = []
    await ws.send_json_auto_id({"type": "hearth/appwrite_check"})
    assert (await ws.receive_json())["error"]["code"] == "unauthorized"
