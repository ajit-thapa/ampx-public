"""Hearth Cloud sync: off by default, safe addresses only, snapshot body, and how it follows the server."""

from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.hearth import cloud_feature as c
from custom_components.hearth.const import DEFAULTS, DOMAIN
from custom_components.hearth.migrate import SCHEMA

from .home import HOME

URL = "https://cloud.example.com/api/sync"
TOKEN = "hearth_" + "x" * 40


def test_sync_url_accepts_https_and_local_http_only():
    assert c.sync_url("https://cloud.example.com") == URL
    assert c.sync_url("https://cloud.example.com/") == URL
    assert c.sync_url("https://cloud.example.com/api/sync") == URL
    assert c.sync_url("https://Cloud.Example.com:8443/hearth") == "https://cloud.example.com:8443/hearth/api/sync"
    assert c.sync_url("http://192.168.1.20:8000") == "http://192.168.1.20:8000/api/sync"
    assert c.sync_url("http://localhost:8000") == "http://localhost:8000/api/sync"
    assert c.sync_url("http://hearth.local") == "http://hearth.local/api/sync"
    assert c.sync_url("http://cloud.example.com") is None
    assert c.sync_url("http://8.8.8.8") is None
    assert c.sync_url("ftp://cloud.example.com") is None
    assert c.sync_url("https://user:pw@cloud.example.com") is None
    assert c.sync_url("") is None
    assert c.sync_url(None) is None


def test_wait_and_backoff_are_bounded():
    assert c.clamp_wait(30) == 30
    assert c.clamp_wait(1) == c.MIN_WAIT
    assert c.clamp_wait(10**6) == c.MAX_WAIT
    assert c.clamp_wait("x") == c.DEFAULT_WAIT
    assert c.clamp_wait(None) == c.DEFAULT_WAIT
    assert [c.backoff(n) for n in (1, 2, 3, 10)] == [60, 120, 240, c.MAX_BACKOFF]


def test_snapshot_leaves_out_flows_whose_sensor_is_down():
    flows = {"pv": 3.21234, "grid": -1.5, "batt": 0.5, "load": 1.2}
    body = c.snapshot(flows, {"pv": True, "grid": True, "batt": True}, 81.26, 32.456, 5.0, "1.0.0")
    assert body == {"integration_version": "1.0.0", "solar_kw": 3.212, "grid_kw": -1.5, "battery_kw": 0.5,
                    "load_kw": 1.2, "soc": 81.3, "import_price": 32.46, "feedin_price": 5.0}
    body = c.snapshot(flows, {"pv": False, "grid": True, "batt": True}, None, None, None, "1.0.0")
    assert "solar_kw" not in body and "load_kw" not in body and "soc" not in body
    assert body["grid_kw"] == -1.5


async def _setup(hass: HomeAssistant, **opts):
    hass.states.async_set(HOME["battery_soc"], "64", {"unit_of_measurement": "%"})
    hass.states.async_set(HOME["studio_pv"], "4", {"unit_of_measurement": "kW"})
    hass.states.async_set(HOME["studio_grid"], "-1", {"unit_of_measurement": "kW"})
    hass.states.async_set(HOME["studio_battery"], "1", {"unit_of_measurement": "kW"})
    entry = MockConfigEntry(domain=DOMAIN, title="Hearth", data={"schema": SCHEMA},
                            options={**DEFAULTS, **HOME, **opts})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry, hass.data[DOMAIN][entry.entry_id]


async def test_off_by_default_sends_nothing(hass: HomeAssistant, aioclient_mock):
    entry, brain = await _setup(hass)
    assert brain.cloud.enabled() is False
    assert await brain.cloud.push() is None
    assert aioclient_mock.call_count == 0
    assert brain.cloud.status()["enabled"] is False
    await hass.config_entries.async_unload(entry.entry_id)


async def test_push_sends_snapshot_and_follows_server_wait(hass: HomeAssistant, aioclient_mock):
    aioclient_mock.post(URL, json={"ok": True, "next_sync_seconds": 30, "plan": "pro"})
    entry, brain = await _setup(hass, cloud_url="https://cloud.example.com", cloud_token=TOKEN)
    assert brain.cloud.enabled()
    assert await brain.cloud.push() == 30
    method, url, body, headers = aioclient_mock.mock_calls[-1][:4]
    assert str(url) == URL
    assert headers["Authorization"] == f"Bearer {TOKEN}"
    assert body["soc"] == 64.0
    assert body["solar_kw"] == 4.0
    assert body["integration_version"]
    status = brain.cloud.status()
    assert status["plan"] == "pro" and status["error"] == "" and status["last_ok"]
    await hass.config_entries.async_unload(entry.entry_id)


async def test_removed_link_stops_and_rate_limit_waits(hass: HomeAssistant, aioclient_mock):
    aioclient_mock.post(URL, status=429, json={"next_sync_seconds": 300})
    entry, brain = await _setup(hass, cloud_url="https://cloud.example.com", cloud_token=TOKEN)
    assert await brain.cloud.push() == 300
    aioclient_mock.clear_requests()
    aioclient_mock.post(URL, status=401, json={"detail": "Unknown link"})
    assert await brain.cloud.push() is None
    assert "Link the home again" in brain.cloud.status()["error"]
    aioclient_mock.clear_requests()
    assert await brain.cloud.push() is None  # stays stopped for this token
    assert aioclient_mock.call_count == 0
    await hass.config_entries.async_unload(entry.entry_id)


async def test_server_errors_back_off(hass: HomeAssistant, aioclient_mock):
    aioclient_mock.post(URL, status=503, text="down")
    entry, brain = await _setup(hass, cloud_url="https://cloud.example.com", cloud_token=TOKEN)
    assert await brain.cloud.push() == 60
    assert await brain.cloud.push() == 120
    assert "503" in brain.cloud.status()["error"]
    await hass.config_entries.async_unload(entry.entry_id)


async def test_plain_http_to_the_internet_is_refused(hass: HomeAssistant, aioclient_mock):
    entry, brain = await _setup(hass, cloud_url="http://cloud.example.com", cloud_token=TOKEN)
    assert brain.cloud.enabled() is False
    assert "https" in brain.cloud.status()["error"]
    assert aioclient_mock.call_count == 0
    await hass.config_entries.async_unload(entry.entry_id)
