"""Live price rules inside Home Assistant: a spike exports, a negative price curtails, shadow only logs."""

from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.hearth import ladder
from custom_components.hearth.const import DEFAULTS, DOMAIN
from custom_components.hearth.migrate import SCHEMA

from .home import HOME

BUY, SELL, LIMIT = "sensor.live_import_price", "sensor.live_feed_in_price", "number.inverter_export_limit"


def _record(hass: HomeAssistant) -> list:
    sent: list = []
    for domain, svc in (("number", "set_value"), ("select", "select_option"), ("button", "press"),
                        ("switch", "turn_on"), ("switch", "turn_off")):
        async def rec(call, d=domain, s=svc):
            sent.append((d, s, dict(call.data)))
            if d == "select":
                hass.states.async_set(call.data["entity_id"], call.data["option"])
            if d == "number":
                hass.states.async_set(call.data["entity_id"], str(call.data["value"]))
            if d == "switch":
                hass.states.async_set(call.data["entity_id"], "on" if s == "turn_on" else "off")
        hass.services.async_register(domain, svc, rec)
    return sent


async def _setup(hass: HomeAssistant, **opts):
    hass.states.async_set(BUY, "0.25", {"unit_of_measurement": "$/kWh"})
    hass.states.async_set(SELL, "0.05", {"unit_of_measurement": "$/kWh"})
    hass.states.async_set(LIMIT, "5000")
    hass.states.async_set(HOME["battery_soc"], "80", {"unit_of_measurement": "%"})
    hass.states.async_set(HOME["dispatch_mode"], ladder.NORMAL)
    hass.states.async_set("switch.pool_pump", "off")
    entry = MockConfigEntry(domain=DOMAIN, title="Hearth", data={"schema": SCHEMA}, options={
        **DEFAULTS, **HOME, "observe_only": False, "house_off_grid": False,
        "price_buy_entity": BUY, "price_sell_entity": SELL, "export_limit_entity": LIMIT, **opts})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return hass.data[DOMAIN][entry.entry_id]


async def test_spike_exports_in_auto(hass: HomeAssistant):
    sent = _record(hass)
    brain = await _setup(hass, price_rules_mode="auto")
    hass.states.async_set(SELL, "3.50", {"unit_of_measurement": "$/kWh"})
    await hass.async_block_till_done()
    await brain.price_rules.run(reason="test")
    assert ("select", "select_option", {"entity_id": HOME["dispatch_mode"], "option": ladder.DISCHARGE}) in sent
    assert brain.price_rules.active == "spike" and brain.energy.dispatch_source == ladder.PRICE_RULE
    assert brain.price_rules.view["battery"]["rule"] == "spike"


async def test_shadow_only_logs(hass: HomeAssistant):
    sent = _record(hass)
    brain = await _setup(hass, price_rules_mode="shadow")
    hass.states.async_set(SELL, "3.50", {"unit_of_measurement": "$/kWh"})
    await brain.price_rules.run(reason="test")
    assert not [s for s in sent if s[0] == "select"]
    assert brain.journal.last["rule"] == ladder.PRICE_RULE and brain.journal.last["observe"] is True


async def test_negative_feed_in_curtails_and_restores(hass: HomeAssistant):
    sent = _record(hass)
    brain = await _setup(hass, price_rules_mode="auto", price_negative_charge=False)
    hass.states.async_set(SELL, "-0.04", {"unit_of_measurement": "$/kWh"})
    await brain.price_rules.run(reason="test")
    assert ("number", "set_value", {"entity_id": LIMIT, "value": 0}) in sent
    assert brain.price_rules.limit_before == 5000.0
    await brain.price_rules._end(brain.price_rules.started)  # noqa: SLF001
    assert ("number", "set_value", {"entity_id": LIMIT, "value": 5000.0}) in sent
    assert brain.price_rules.limit_before is None


async def test_own_load_rule_switches_a_device(hass: HomeAssistant):
    sent = _record(hass)
    brain = await _setup(hass, price_rules_mode="auto",
                         price_rules=[{"buy_below": 10, "do": "load_on", "entity": "switch.pool_pump"}])
    hass.states.async_set(BUY, "0.05", {"unit_of_measurement": "$/kWh"})
    await brain.price_rules.run(reason="test")
    assert ("switch", "turn_on", {"entity_id": "switch.pool_pump"}) in sent
