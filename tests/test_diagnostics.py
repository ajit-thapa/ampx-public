"""Diagnostics download leaves out keys, names, photos and addresses."""

from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.hearth import ladder
from custom_components.hearth.const import DEFAULTS, DOMAIN
from custom_components.hearth.diagnostics import async_get_config_entry_diagnostics, private_keys
from custom_components.hearth.migrate import SCHEMA

from .home import HOME


def test_private_keys():
    keys = private_keys({"gateway_api_key": "x", "gateway_url": "y", "ev_name": "z", "photo_ev": "p",
                         "notify": "n", "battery_kwh": 50, "rate_shoulder": 11.1})
    assert keys == {"gateway_api_key", "gateway_url", "ev_name", "photo_ev", "notify"}


async def test_diagnostics_redacts(hass: HomeAssistant):
    hass.states.async_set(HOME["battery_soc"], "80", {"unit_of_measurement": "%"})
    hass.states.async_set(HOME["dispatch_mode"], ladder.NORMAL)
    entry = MockConfigEntry(domain=DOMAIN, title="Hearth", data={"schema": SCHEMA}, options={
        **DEFAULTS, **HOME, "gateway_api_key": "sk-secret", "gateway_url": "http://10.0.0.5:4000/v1"})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    brain = hass.data[DOMAIN][entry.entry_id]
    brain.journal.add("reserve", "hold", "battery at reserve", soc=20)
    out = await async_get_config_entry_diagnostics(hass, entry)
    text = str(out)
    assert "sk-secret" not in text and "10.0.0.5" not in text and "My EV" not in text and "car.png" not in text
    assert out["options"]["battery_kwh"] == 50.0
    assert out["decisions"][0]["rule"] == "reserve" and "powerguard" in out["features"]
