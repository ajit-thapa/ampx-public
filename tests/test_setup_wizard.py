"""First install: AmpX finds the home's entities, then walks every settings page with them filled in."""

from homeassistant.core import HomeAssistant

from custom_components.ampx.config_flow import SETUP_PAGES
from custom_components.ampx.const import (
    CONF_OBSERVE,
    CONF_PRICE_BUY,
    CONF_SOC,
    CONF_TARIFF_TYPE,
    DOMAIN,
)


def _home(hass: HomeAssistant) -> None:
    hass.states.async_set("sensor.sigen_ess_soc", "62", {"device_class": "battery", "unit_of_measurement": "%", "friendly_name": "ESS SoC"})
    hass.states.async_set("sensor.iphone_battery_level", "40", {"device_class": "battery", "unit_of_measurement": "%"})
    hass.states.async_set("sensor.amber_general_price", "0.31", {"unit_of_measurement": "$/kWh"})
    hass.states.async_set("sensor.amber_feed_in_price", "0.05", {"unit_of_measurement": "$/kWh"})
    hass.states.async_set("sensor.seal_odometer", "12034", {"device_class": "distance", "unit_of_measurement": "km"})


async def test_wizard_walks_every_page_with_what_it_found(hass: HomeAssistant):
    _home(hass)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"name": "Home"})
    assert result["type"] == "menu" and result["step_id"] == "found"
    assert "sensor.sigen_ess_soc" in result["description_placeholders"]["found"]
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "review"})
    seen = []
    while result["type"] == "form":
        seen.append(result["step_id"])
        result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert tuple(seen) == SETUP_PAGES  # all 13 settings pages plus live price rules, in menu order
    await hass.async_block_till_done()
    entry = result["result"]
    assert entry.options[CONF_SOC] == "sensor.sigen_ess_soc"
    assert entry.options[CONF_PRICE_BUY] == "sensor.amber_general_price" and entry.options[CONF_TARIFF_TYPE] == "dynamic"
    assert entry.options[CONF_OBSERVE] is True
    brain = hass.data[DOMAIN][entry.entry_id]
    assert brain.ui["car"]["odometer"] == "sensor.seal_odometer"  # the dashboard got what was found too
    assert brain.ui["hoenx"]["ess_soc"] == "sensor.sigen_ess_soc"


async def test_owner_choices_win_over_what_was_found(hass: HomeAssistant):
    _home(hass)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"name": "Home"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "review"})
    while result["type"] == "form":
        step, answer = result["step_id"], {}
        if step == "energy":
            answer = {CONF_SOC: "sensor.iphone_battery_level"}
        if step == "dash_car":
            answer = {"car.odometer": ""}  # cleared: the panel must not get it back
        result = await hass.config_entries.flow.async_configure(result["flow_id"], answer)
    await hass.async_block_till_done()
    entry = result["result"]
    assert entry.options[CONF_SOC] == "sensor.iphone_battery_level"
    assert "odometer" not in hass.data[DOMAIN][entry.entry_id].ui.get("car", {})


async def test_quick_start_with_an_empty_home(hass: HomeAssistant):
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"name": "Home"})
    assert result["description_placeholders"]["count"] == "0"
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "quick"})
    assert result["type"] == "create_entry" and "ui_seed" not in result["result"].data
