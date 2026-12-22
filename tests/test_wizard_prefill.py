"""A real browser submits each form with its suggested (prefilled) values. Every page must accept them."""

import voluptuous as vol
from homeassistant.core import HomeAssistant

from custom_components.hearth.const import DOMAIN


def _prefilled(schema: vol.Schema) -> dict:
    out = {}
    for marker, value in schema.schema.items():
        inner = getattr(value, "schema", None)
        if isinstance(inner, vol.Schema):  # a folded group: the browser sends it nested
            out[str(marker)] = _prefilled(inner)
            continue
        sv = (marker.description or {}).get("suggested_value")
        if sv is not None:
            out[str(marker)] = sv
    return out


async def test_every_wizard_page_accepts_its_own_prefill(hass: HomeAssistant):
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"name": "Home"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "review"})
    bad = {}
    while result["type"] == "form":
        step = result["step_id"]
        try:
            result = await hass.config_entries.flow.async_configure(result["flow_id"], _prefilled(result["data_schema"]))
        except Exception as err:  # noqa: BLE001
            bad[step] = str(err)[:200]
            result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert not bad, bad


async def test_quick_start_picks_power_sensors_once(hass: HomeAssistant):
    """The flow tile reads the setup's picks; the tile keeps no copy of its own."""
    hass.states.async_set("sensor.pv_power", "3200", {"device_class": "power", "unit_of_measurement": "W", "friendly_name": "PV power"})
    hass.states.async_set("sensor.grid_power", "-400", {"device_class": "power", "unit_of_measurement": "W", "friendly_name": "Grid power"})
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"name": "Home"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "quick"})
    await hass.async_block_till_done()
    entry = result["result"]
    assert entry.options["studio_pv"] == "sensor.pv_power" and entry.options["studio_grid"] == "sensor.grid_power"
    assert "flow" not in hass.data[DOMAIN][entry.entry_id].ui
