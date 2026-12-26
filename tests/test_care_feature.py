"""Battery care inside Home Assistant: sampling, sensors, the overview and the option validators."""

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.hearth import care
from custom_components.hearth.const import DEFAULTS, DOMAIN
from custom_components.hearth.migrate import SCHEMA

from .home import HOME

TEMP = "sensor.battery_temp"


async def _setup(hass: HomeAssistant, **opts):
    hass.states.async_set(HOME["battery_soc"], "100", {"unit_of_measurement": "%"})
    hass.states.async_set(HOME["studio_battery"], "0", {"unit_of_measurement": "kW"})
    hass.states.async_set(HOME["studio_grid"], "0", {"unit_of_measurement": "kW"})
    hass.states.async_set(HOME["studio_ev"], "0", {"unit_of_measurement": "kW"})
    hass.states.async_set(HOME["ev_soc"], "60", {"unit_of_measurement": "%"})
    hass.states.async_set(HOME["ev_plug"], "off")
    entry = MockConfigEntry(domain=DOMAIN, title="Hearth", data={"schema": SCHEMA},
                            options={**DEFAULTS, **HOME, "observe_only": True, **opts})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return hass.data[DOMAIN][entry.entry_id]


async def test_status_lists_both_packs_and_the_profiles(hass: HomeAssistant):
    brain = await _setup(hass)
    st = brain.care.status()
    assert [p["kind"] for p in st["packs"]] == ["home", "car"]
    assert {p["id"] for p in st["profiles"]} >= {"lfp", "nmc", "lead_acid"}
    assert st["packs"][0]["chem"] == "lfp" and st["packs"][0]["state"] == "learning"


async def test_pack_without_a_soc_sensor_is_not_configured(hass: HomeAssistant):
    brain = await _setup(hass, ev_soc="")
    assert brain.care.assess("car") == {"configured": False}


async def test_sampling_builds_a_day_tally_and_marks_a_full_charge(hass: HomeAssistant):
    brain = await _setup(hass)
    c = brain.care
    c.packs["home"]["days"], c.packs["home"]["last_full"] = [], None
    c._prev["home"] = care.Sample(dt_util.now().timestamp() - 300, 100.0, 0.0, 25.0)
    await c._sample()
    day = c.packs["home"]["days"][-1]
    assert c.packs["home"]["last_full"] is not None
    assert day["full"] == 1 and 0.07 < day["h"] < 0.1  # one five-minute interval


async def test_unknown_chemistry_is_reported_not_crashed(hass: HomeAssistant):
    brain = await _setup(hass, care_home_chem="unobtainium")
    await brain.care._sample()
    res = brain.care.assess("home")
    assert res["state"] == "unknown_chem" and res["score"] is None


async def test_fahrenheit_temperature_sensor_is_converted(hass: HomeAssistant):
    brain = await _setup(hass, care_home_temp=TEMP)
    hass.states.async_set(TEMP, "104", {"unit_of_measurement": "°F"})
    assert abs(brain.care._temp(TEMP) - 40.0) < 0.01
    hass.states.async_set(TEMP, "unavailable")
    assert brain.care._temp(TEMP) is None


async def test_history_backfill_gives_the_home_battery_a_score_at_once(hass: HomeAssistant):
    brain = await _setup(hass)
    base = int(dt_util.utcnow().timestamp() // 3600 * 3600) - 48 * 3600
    for i in range(48):
        brain.history.rows[base + i * 3600] = [base + i * 3600, None, None, None, 0.0, 55.0, None, None]
    brain.care.packs["home"]["bf"] = False
    await brain.care._sample()
    res = brain.care.assess("home")
    assert res["state"] == "ok" and res["score"] is not None and res["hours"] >= 40


async def test_sensors_expose_score_and_advice(hass: HomeAssistant):
    brain = await _setup(hass)
    brain.care.last["home"] = {"score": 88, "grade": "good", "advice": [{"text": "hello"}], "state": "ok"}
    from custom_components.hearth.sensor import SENSORS, _care_attrs

    assert any(d.key == "care_home" for d in SENSORS) and any(d.key == "care_car" for d in SENSORS)
    attrs = _care_attrs(brain, "home")
    assert attrs["grade"] == "good" and attrs["advice"] == ["hello"]
    assert hass.states.get("sensor.hearth_home_battery_care_score") is not None


def test_option_validators_accept_known_chemistry_only():
    import voluptuous as vol

    from custom_components.hearth.websocket import CONTROL_OPTIONS

    assert CONTROL_OPTIONS["care_home_chem"]("nmc") == "nmc"
    try:
        CONTROL_OPTIONS["care_car_chem"]("plutonium")
    except vol.Invalid:
        pass
    else:
        raise AssertionError("an unknown chemistry must be refused")
    assert CONTROL_OPTIONS["care_home_temp"]("") in ("", None)
    assert CONTROL_OPTIONS["care_car_temp"]("sensor.car_batt_temp") == "sensor.car_batt_temp"


async def test_tip_is_quiet_when_healthy_and_picks_the_alert_first(hass: HomeAssistant):
    brain = await _setup(hass)
    c = brain.care
    c.last = {"home": {"name": "Home battery", "advice": [{"level": "info", "text": "calibrate"}]}}
    assert c.tip() is None
    c.last = {"home": {"name": "Home battery", "advice": [{"level": "warn", "text": "too hot"}]},
              "car": {"name": "Car", "advice": [{"level": "alert", "text": "charged in the cold"}]}}
    assert c.tip() == "Car: charged in the cold"


async def test_briefing_includes_the_tip_only_when_there_is_one(hass: HomeAssistant):
    brain = await _setup(hass)
    brain.care.last = {}
    assert "Battery care" not in brain.briefing.build(["energy"])
    brain.care.last = {"home": {"name": "Home battery", "advice": [{"level": "warn", "text": "No full charge for 20 days."}]}}
    assert "Battery care: Home battery: No full charge for 20 days." in brain.briefing.build(["energy"])


async def _scored(hass: HomeAssistant):
    brain = await _setup(hass)
    base = int(dt_util.utcnow().timestamp() // 3600 * 3600) - 48 * 3600
    for i in range(48):
        brain.history.rows[base + i * 3600] = [base + i * 3600, None, None, None, 0.0, 99.0, None, None]
    brain.care.packs["home"]["bf"] = False
    await brain.care._sample()
    return brain


async def test_coach_prompt_has_numbers_and_no_entity_ids(hass: HomeAssistant):
    brain = await _scored(hass)
    text = brain.care.coach_prompt("home")
    assert "Care score" in text and "kWh" in text and "sensor." not in text
    assert brain.care.coach_prompt("car") is None  # still learning


async def test_coach_needs_readings(hass: HomeAssistant):
    import pytest
    from homeassistant.exceptions import HomeAssistantError
    brain = await _setup(hass)
    with pytest.raises(HomeAssistantError, match="Not enough readings"):
        await brain.care.coach("home")


async def test_coach_needs_an_agent_and_a_known_pack(hass: HomeAssistant):
    import pytest
    from homeassistant.exceptions import HomeAssistantError
    brain = await _scored(hass)
    brain.opts["agent"] = ""
    brain.gateway_agent = None
    brain.agent_id = lambda: None
    with pytest.raises(HomeAssistantError, match="No AI agent"):
        await brain.care.coach("home")
    with pytest.raises(HomeAssistantError, match="Unknown battery"):
        await brain.care.coach("garage")


async def test_coach_asks_once_then_serves_the_cache_until_forced(hass: HomeAssistant):
    brain = await _scored(hass)
    calls = []

    async def fake(prompt):
        calls.append(prompt)
        return "Charge to 100 less often."

    brain.agent_id = lambda: "conversation.gemini"
    brain.ask_agent = fake
    first = await brain.care.coach("home")
    again = await brain.care.coach("home")
    assert first == {"answer": "Charge to 100 less often.", "cached": False} and again["cached"] is True
    assert len(calls) == 1 and "typical ranges" in calls[0]
    forced = await brain.care.coach("home", force=True)
    assert forced["cached"] is False and len(calls) == 2


async def test_coach_respects_the_hourly_ai_budget(hass: HomeAssistant):
    import pytest
    from homeassistant.exceptions import HomeAssistantError
    brain = await _scored(hass)
    brain.agent_id = lambda: "conversation.gemini"
    brain.ai_allowed = lambda: False
    with pytest.raises(HomeAssistantError, match="budget"):
        await brain.care.coach("home")
