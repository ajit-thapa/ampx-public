"""Grid and storm guard inside Home Assistant: outage alert and pause, storm hold, battery hold,
import limit and solar EV charging."""

from datetime import datetime, timedelta

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.hearth import ladder
from custom_components.hearth.const import DEFAULTS, DOMAIN
from custom_components.hearth.migrate import SCHEMA

from .home import HOME

GRID_STATUS, WEATHER, AMPS = "binary_sensor.inverter_grid_status", "weather.home", "number.ev_amps"


def _record(hass: HomeAssistant) -> list:
    sent: list = []
    for domain, svc in (("number", "set_value"), ("select", "select_option"), ("button", "press"),
                        ("switch", "turn_on"), ("switch", "turn_off")):
        async def rec(call, d=domain, s=svc):
            sent.append((d, s, dict(call.data)))
            if d == "select":
                hass.states.async_set(call.data["entity_id"], call.data["option"])
            if d == "number":
                old = hass.states.get(call.data["entity_id"])
                hass.states.async_set(call.data["entity_id"], str(call.data["value"]), old.attributes if old else {})
        hass.services.async_register(domain, svc, rec)
    return sent


def _at(hour: int, minute: int = 0, second: int = 0) -> datetime:
    """The next Wednesday at the given local time (a business day). Always ahead of the real clock, which the
    set-up poll stamps into the state gates, so a fixed past date cannot break the dwell timers."""
    today = dt_util.as_local(dt_util.now())
    ahead = (2 - today.weekday()) % 7 or 7
    return (today + timedelta(days=ahead)).replace(hour=hour, minute=minute, second=second, microsecond=0)


async def _setup(hass: HomeAssistant, **opts):
    hass.states.async_set(HOME["battery_soc"], "80", {"unit_of_measurement": "%"})
    hass.states.async_set(HOME["dispatch_mode"], ladder.NORMAL)
    hass.states.async_set(HOME["dispatch_power"], "5", {"unit_of_measurement": "kW"})
    hass.states.async_set(GRID_STATUS, "on", {"device_class": "power"})
    hass.states.async_set(WEATHER, "sunny")
    hass.states.async_set(HOME["studio_grid"], "0", {"unit_of_measurement": "kW"})
    hass.states.async_set(HOME["studio_ev"], "0", {"unit_of_measurement": "kW"})
    hass.states.async_set(HOME["studio_battery"], "0", {"unit_of_measurement": "kW"})
    hass.states.async_set(HOME["ev_plug"], "off")
    hass.states.async_set(HOME["ev_soc"], "50", {"unit_of_measurement": "%"})
    hass.states.async_set(AMPS, "16", {"min": 6, "max": 32, "unit_of_measurement": "A"})
    entry = MockConfigEntry(domain=DOMAIN, title="Hearth", data={"schema": SCHEMA}, options={
        **DEFAULTS, **HOME, "observe_only": False, "house_off_grid": False,
        "grid_status": GRID_STATUS, "weather_entity": WEATHER, "guard_mode": "auto", **opts})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return hass.data[DOMAIN][entry.entry_id]


async def test_outage_alerts_and_pauses_export(hass: HomeAssistant):
    sent = _record(hass)
    brain = await _setup(hass)
    hass.states.async_set(HOME["dispatch_mode"], ladder.DISCHARGE)
    brain.energy.dispatch_source = ladder.PLAN
    hass.states.async_set(GRID_STATUS, "off", {"device_class": "power"})
    await hass.async_block_till_done()
    guard = brain.powerguard
    await guard.run(_at(18, 0, 0))
    await guard.run(_at(18, 0, 30))
    assert guard.in_outage() and guard.pauses()
    assert ("select", "select_option", {"entity_id": HOME["dispatch_mode"], "option": ladder.NORMAL}) in sent
    assert await brain.energy.start_export(force=True, source=ladder.PLAN) == "skipped: grid outage, exports paused"
    hass.states.async_set(GRID_STATUS, "on", {"device_class": "power"})
    await guard.run(_at(18, 20, 0))
    assert not guard.in_outage()


async def test_unknown_grid_status_is_not_an_outage(hass: HomeAssistant):
    brain = await _setup(hass)
    hass.states.async_set(GRID_STATUS, "unavailable")
    await brain.powerguard.run(_at(9, 0, 0))
    await brain.powerguard.run(_at(9, 1, 0))
    assert not brain.powerguard.in_outage()


async def test_storm_fills_the_battery(hass: HomeAssistant):
    sent = _record(hass)
    brain = await _setup(hass, storm_target=95)
    hass.states.async_set(WEATHER, "lightning-rainy")
    await brain.powerguard.run(_at(11))
    assert ("select", "select_option", {"entity_id": HOME["dispatch_mode"], "option": ladder.CHARGE}) in sent
    assert ("number", "set_value", {"entity_id": HOME["charge_target"], "value": 95.0}) in sent
    assert brain.energy.dispatch_source == ladder.STORM and brain.powerguard.storm_active
    # the day plan may not export while the storm hold runs
    assert (await brain.energy.start_export(force=True, source=ladder.PLAN)).startswith("skipped: storm hold")


async def test_storm_in_shadow_only_shows(hass: HomeAssistant):
    sent = _record(hass)
    brain = await _setup(hass, guard_mode="shadow")
    hass.states.async_set(WEATHER, "hail")
    await brain.powerguard.run(_at(11))
    assert brain.powerguard.view["storm"] is True
    assert not [c for c in sent if c[0] == "select"]


async def test_hold_button_keeps_the_level(hass: HomeAssistant):
    sent = _record(hass)
    brain = await _setup(hass, guard_mode="shadow")  # the owner's own button acts in shadow too
    out = await brain.powerguard.set_hold(True, 60)
    assert out["ok"] and "80%" in out["message"]
    assert ("number", "set_value", {"entity_id": HOME["charge_target"], "value": 80.0}) in sent
    assert brain.energy.dispatch_source == ladder.HOLD_SOC
    out = await brain.powerguard.set_hold(False)
    assert out["ok"] and not brain.powerguard.hold_on
    assert brain.energy.dispatch_source is None


async def test_import_limit_slows_the_ev(hass: HomeAssistant):
    sent = _record(hass)
    brain = await _setup(hass, import_limit_kw=10, sl7_enabled=True, ev_method="current", ev_amps_entity=AMPS)
    hass.states.async_set(AMPS, "30", {"min": 6, "max": 32})
    hass.states.async_set(HOME["studio_grid"], "12", {"unit_of_measurement": "kW"})
    hass.states.async_set(HOME["studio_ev"], "6.9", {"unit_of_measurement": "kW"})
    await brain.powerguard.run(_at(19, 0, 0))
    await brain.powerguard.run(_at(19, 0, 35))
    assert ("number", "set_value", {"entity_id": AMPS, "value": 21.0}) in sent
    assert brain.powerguard.ev_cap(_at(19, 1)) == 21.0


async def test_solar_mode_charges_from_spare_solar(hass: HomeAssistant):
    sent = _record(hass)
    brain = await _setup(hass, ev_mode="solar", sl7_enabled=True, ev_method="current", ev_amps_entity=AMPS)
    hass.states.async_set(HOME["ev_plug"], "on")
    hass.states.async_set(HOME["studio_grid"], "-3", {"unit_of_measurement": "kW"})
    ev = brain.sealion7
    await ev._tick(_at(12, 0, 0))
    assert not [c for c in sent if c[2].get("entity_id") == AMPS]  # waits for the solar to hold
    await ev._tick(_at(12, 3, 0))
    assert ("number", "set_value", {"entity_id": AMPS, "value": 13.0}) in sent
    assert ev.solar["amps"] == 13.0 and "spare solar" in ev.decision.reason
    # a cloud: not enough spare, and after it holds the charger goes to its minimum (stop)
    hass.states.async_set(HOME["studio_grid"], "1", {"unit_of_measurement": "kW"})
    hass.states.async_set(HOME["studio_ev"], "0.5", {"unit_of_measurement": "kW"})
    hass.states.async_set(HOME["sl7_power"] if "sl7_power" in HOME else "sensor.none", "0.5")
    await ev._tick(_at(12, 4, 0))
    assert ev.solar["amps"] == 0.0


async def test_ready_by_plan_lists_its_hours(hass: HomeAssistant):
    brain = await _setup(hass, ev_mode="ready_by", sl7_ready_hour=7)
    hass.states.async_set(HOME["ev_plug"], "on")
    await brain.sealion7._tick(_at(22))
    ready = brain.sealion7.status()["ready"]
    assert ready and ready["ready_hour"] == 7 and all(len(s) == 5 for s in ready["slots"])
    assert brain.sealion7.decision.reason.startswith("ready by 7:00")
