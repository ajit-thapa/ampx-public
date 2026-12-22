"""Public-release setup: blank defaults, upgrade of older installs, profile, photos, tariff windows."""

import base64
import os
from datetime import datetime

from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.hearth import tariff
from custom_components.hearth.const import DEFAULTS, DOMAIN
from custom_components.hearth.migrate import SCHEMA, upgrade

PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


def test_defaults_name_no_one_s_home():
    for key, value in DEFAULTS.items():
        if isinstance(value, str):
            assert not any(w in value.lower() for w in ("neovolt", "byd", "tesla", "sungrow", "iphone", "nsw", "ingleburn")), key


def test_upgrade_keeps_own_values_adds_nothing_and_runs_once():
    old = {"battery_soc": "sensor.mine", "battery_kwh": 13.0}
    out = upgrade(old, {})
    assert out["battery_soc"] == "sensor.mine" and out["battery_kwh"] == 13.0
    assert "ev_name" not in out and "photo_ev" not in out  # no one's home is copied in
    assert upgrade(old, {"schema": SCHEMA}) is None


def test_upgrade_turns_a_retired_planner_into_display_only():
    for engine in ("hermes", "emhass"):
        out = upgrade({"decision_engine": engine, "observe_only": True}, {"schema": 3})
        assert out == {"decision_engine": "inverter", "observe_only": True}
    assert upgrade({"decision_engine": "hearth"}, {"schema": 3}) == {"decision_engine": "hearth"}


def test_peak_days():
    sat = datetime(2026, 11, 7, 17)
    assert tariff.period(sat, tariff.Plan()) == tariff.OFF_PEAK
    assert tariff.period(sat, tariff.Plan(peak_days="everyday")) == tariff.PEAK
    mon = datetime(2026, 11, 9, 17)
    assert tariff.period(mon, tariff.Plan(peak_days="weekdays"), is_holiday=True) == tariff.PEAK
    assert tariff.period(mon, tariff.Plan(), is_holiday=True) == tariff.OFF_PEAK


async def test_new_install_profile_windows_and_photo(hass: HomeAssistant, hass_ws_client, tmp_path):
    hass.config.config_dir = str(tmp_path)
    entry = MockConfigEntry(domain=DOMAIN, title="Hearth", data={"schema": SCHEMA},
                            options={**DEFAULTS, "shoulder_start": "11:00:00", "shoulder_end": "15:00:00", "peak_days": "everyday"})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    brain = hass.data[DOMAIN][entry.entry_id]
    plan = brain.energy.plan()
    assert plan.shoulder_window == (11, 15) and plan.peak_days == "everyday"
    assert "ev_name" not in entry.data and entry.options["battery_soc"] == ""  # no upgrade for new installs

    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "hearth/overview"})
    prof = (await ws.receive_json())["result"]["profile"]
    assert prof["names"]["battery"] == "Home battery" and prof["tariff"]["sw"] == [11, 15] and prof["battery"]["soc"] == ""

    await ws.send_json({"id": 2, "type": "hearth/set_options", "options": {"peak_end": 24, "high_months": [12, "1"], "ev_name": " Model Y ", "photo_ev": "javascript:x"}})
    assert not (await ws.receive_json())["success"]  # bad photo address rejected, nothing saved
    await ws.send_json({"id": 3, "type": "hearth/set_options", "options": {"peak_end": 24, "high_months": [12, "1"], "ev_name": " Model Y "}})
    assert (await ws.receive_json())["success"]
    await hass.async_block_till_done()
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    assert entry.options["peak_end"] == "00:00:00" and entry.options["high_months"] == ["1", "12"] and entry.options["ev_name"] == "Model Y"

    await ws.send_json({"id": 4, "type": "hearth/upload", "kind": "ev", "data": "data:image/gif;base64," + base64.b64encode(b"not an image").decode()})
    assert not (await ws.receive_json())["success"]
    await ws.send_json({"id": 5, "type": "hearth/upload", "kind": "ev", "data": "data:image/png;base64," + base64.b64encode(PNG).decode()})
    url = (await ws.receive_json())["result"]["url"]
    await hass.async_block_till_done()
    path = os.path.join(str(tmp_path), DOMAIN, url.rsplit("/", 1)[1])
    assert url.startswith("/hearth_files/ev-") and url.endswith(".png") and os.path.exists(path)
    assert hass.config_entries.async_entries(DOMAIN)[0].options["photo_ev"] == url
    await ws.send_json({"id": 6, "type": "hearth/upload", "kind": "ev"})
    assert (await ws.receive_json())["result"]["url"] == ""
    await hass.async_block_till_done()
    assert not os.path.exists(path) and hass.config_entries.async_entries(DOMAIN)[0].options["photo_ev"] == ""


async def test_older_install_keeps_only_its_own_setup(hass: HomeAssistant):
    entry = MockConfigEntry(domain=DOMAIN, title="Hearth", data={}, options={"battery_soc": "sensor.inverter_soc"})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.data["schema"] == SCHEMA
    assert entry.options["battery_soc"] == "sensor.inverter_soc"
    assert "ev_name" not in entry.options and "rate_shoulder" not in entry.options  # nothing copied in
