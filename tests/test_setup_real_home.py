"""First install on a home shaped like a real one: many inverters, a live price retailer, phones,
forecasts and a car. Every wizard page has to accept what was found without the owner typing."""

from homeassistant.core import HomeAssistant

from custom_components.hearth.const import DOMAIN

E = [
    # (entity_id, device_class, unit, friendly name)
    ("sensor.neovolt_online_soc", "battery", "%", "Neovolt SoC"),
    ("sensor.neovolt_local_soc", "battery", "%", "Neovolt local SoC"),
    ("sensor.neovolt_online_battery_power", "power", "W", "Neovolt battery power"),
    ("sensor.neovolt_online_house", "power", "W", "Neovolt house"),
    ("sensor.neovolt_online_grid", "power", "W", "Neovolt grid"),
    ("sensor.neovolt_online_pv_power", "power", "W", "Neovolt PV power"),
    ("sensor.neovolt_grid_voltage", "voltage", "V", "Neovolt grid voltage"),
    ("sensor.neovolt_battery_charged_today", "energy", "kWh", "Battery charged today"),
    ("sensor.neovolt_battery_discharged_today", "energy", "kWh", "Battery discharged today"),
    ("sensor.neovolt_grid_import_today", "energy", "kWh", "Grid import today"),
    ("sensor.neovolt_grid_export_today", "energy", "kWh", "Grid export today"),
    ("sensor.neovolt_house_consumption_today", "energy", "kWh", "House consumption today"),
    ("sensor.sungrow_pv", "power", "kW", "Sungrow PV"),
    ("sensor.sungrow_daily_pv_generation", "energy", "kWh", "Sungrow daily PV generation"),
    ("sensor.sungrow_total_pv_generation", "energy", "kWh", "Sungrow total PV generation"),
    ("sensor.sungrow_inverter_temperature", "temperature", "°C", "Sungrow temperature"),
    ("select.neovolt_ems_mode", "", "", "Neovolt EMS mode"),
    ("switch.neovolt_grid_charge", "", "", "Neovolt grid charge"),
    ("switch.neovolt_battery_discharge", "", "", "Neovolt battery discharge"),
    ("number.neovolt_export_limit", "", "W", "Neovolt export limit"),
    ("sensor.amber_general_price", "monetary", "AUD/kWh", "Amber general price"),
    ("sensor.amber_feed_in_price", "monetary", "AUD/kWh", "Amber feed in price"),
    ("sensor.amber_general_forecast", "monetary", "AUD/kWh", "Amber general forecast"),
    ("sensor.amber_renewables", "", "%", "Amber renewables"),
    ("binary_sensor.amber_price_spike", "", "", "Amber price spike"),
    ("binary_sensor.amber_demand_window", "", "", "Amber demand window"),
    ("sensor.solcast_pv_forecast_forecast_today", "energy", "kWh", "Solcast forecast today"),
    ("sensor.solcast_pv_forecast_forecast_tomorrow", "energy", "kWh", "Solcast forecast tomorrow"),
    ("sensor.solcast_pv_forecast_power_now", "power", "W", "Solcast power now"),
    ("sensor.pv_forecast_ingleburn_2", "energy", "kWh", "PV forecast"),
    ("sensor.globird_daily_cost", "monetary", "AUD", "GloBird daily cost"),
    ("sensor.globird_supply_charge", "monetary", "AUD", "GloBird supply charge"),
    ("sensor.iphone_battery_level", "battery", "%", "iPhone battery"),
    ("sensor.ipad_battery_level", "battery", "%", "iPad battery"),
    ("sensor.sm_t385_battery_level", "battery", "%", "Tablet battery"),
    ("device_tracker.iphone", "", "", "iPhone"),
    ("sensor.seal_battery_level", "battery", "%", "Sealion 7 battery"),
    ("sensor.seal_range", "distance", "km", "Sealion 7 range"),
    ("sensor.seal_odometer", "distance", "km", "Sealion 7 odometer"),
    ("binary_sensor.seal_charging_cable", "plug", "", "Sealion 7 charging cable"),
    ("switch.ev_charger_plug", "outlet", "", "EV charger plug"),
    ("weather.home", "", "", "Home"),
    ("weather.forecast_ingleburn", "", "", "Ingleburn"),
    ("person.mysmarthome", "", "", "Home"),
    ("sensor.fast_com_download", "data_rate", "Mbit/s", "Fast.com download"),
    ("switch.sony_tv_mute", "", "", "TV mute"),
    ("sensor.sun_next_dawn", "timestamp", "", "Next dawn"),
    ("binary_sensor.neovolt_fault", "problem", "", "Neovolt fault"),
    ("binary_sensor.neovolt_online", "connectivity", "", "Neovolt online"),
]


def _home(hass: HomeAssistant) -> None:
    for eid, dc, unit, name in E:
        attrs = {"friendly_name": name}
        if dc:
            attrs["device_class"] = dc
        if unit:
            attrs["unit_of_measurement"] = unit
        state = "on" if eid.startswith(("binary_sensor.", "switch.")) else ("auto" if eid.startswith("select.") else "1")
        if eid.startswith("select."):
            attrs["options"] = ["auto", "charge", "discharge"]
        hass.states.async_set(eid, state, attrs)


async def test_real_home_wizard_accepts_every_page_as_found(hass: HomeAssistant):
    _home(hass)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"name": "Home"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "review"})
    seen = []
    while result["type"] == "form":
        assert not result.get("errors"), (result["step_id"], result["errors"])
        seen.append(result["step_id"])
        result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] == "create_entry", result
    assert seen == ["studio", "energy", "tariff_type", "tariff"]
    await hass.async_block_till_done()
    o = result["result"].options
    assert o["battery_soc"].startswith("sensor.neovolt_")
    assert o["studio_pv"] and o["studio_grid"] and o["studio_battery"] and o["studio_load"]
    assert o.get("ev_plug_switch") == "switch.ev_charger_plug" and not o.get("ev_start_button")  # a plug is not a start button
    assert o.get("ev_soc") == "sensor.seal_battery_level"


async def test_folded_groups_save_flat(hass: HomeAssistant):
    """Settings in a folded group come back nested; they must save as plain options."""
    _home(hass)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"name": "Home"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "review"})
    assert result["step_id"] == "studio"
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["step_id"] == "energy"
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"control": {"dispatch_power": "number.neovolt_export_limit"}, "more": {"house_off_grid": True}})
    while result["type"] == "form":
        result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    o = result["result"].options
    assert o["house_off_grid"] is True and o["dispatch_power"] == "number.neovolt_export_limit"
    assert "more" not in o and "control" not in o


def test_pages_ask_only_what_amp_x_cannot_work_out():
    from custom_components.hearth import config_flow as cf
    from custom_components.hearth.const import DEFAULTS

    cur = dict(DEFAULTS)
    folded = [k for s in cf.SECTIONS for k in cf.section_keys(s, cur) if cf.fold_of(s, k)]
    assert len(folded) <= 30
    assert not any(k in cf.AUTO for s in cf.SECTIONS for k in cf.section_keys(s, cur))
    assert "studio_battery_invert" not in cf.section_keys("studio", cur)  # learnt from the sensors


async def test_settings_menu_is_short(hass: HomeAssistant):
    _home(hass)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"name": "Home"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "quick"})
    await hass.async_block_till_done()
    entry = result["result"]
    menu = await hass.config_entries.options.async_init(entry.entry_id)
    assert menu["menu_options"] == ["studio", "energy", "tariff_type", "automation", "assistant", "profile"]
    sub = await hass.config_entries.options.async_configure(menu["flow_id"], {"next_step_id": "automation"})
    assert sub["menu_options"] == ["autopilot", "price_rules", "guard"]
    page = await hass.config_entries.options.async_configure(sub["flow_id"], {"next_step_id": "guard"})
    assert page["type"] == "form"
    done = await hass.config_entries.options.async_configure(page["flow_id"], {"more": {"import_limit_kw": 12}})
    assert done["type"] == "create_entry" and entry.options["import_limit_kw"] == 12
