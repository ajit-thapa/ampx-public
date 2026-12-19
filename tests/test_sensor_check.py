"""The setup self-check names two sensors that read the same thing but disagree."""

from types import SimpleNamespace

from custom_components.ampx import sensor_check
from custom_components.ampx.const import CONF_ST_BATT, CONF_ST_GRID


def st(eid, state, unit="W", name=None):
    return SimpleNamespace(entity_id=eid, state=str(state), domain=eid.split(".")[0],
                           attributes={"unit_of_measurement": unit, "friendly_name": name or eid})


def test_cloud_and_local_battery_sensor_that_disagree_are_named():
    states = [st("sensor.neoess_battery_power", -7999, name="NeoESS Battery Power"),
              st("sensor.neovolt_local_battery_power", -3924, name="Neovolt Local Battery Power")]
    found = sensor_check.disagreements(states, {CONF_ST_BATT: "sensor.neoess_battery_power"})
    assert [(f[1], f[2], f[3]) for f in found] == [("Battery power", "sensor.neoess_battery_power", "sensor.neovolt_local_battery_power")]
    text = sensor_check.describe(found[0], {s.entity_id: s.attributes["friendly_name"] for s in states})
    assert "8.0 kW" in text and "3.9 kW" in text and "Neovolt Local Battery Power" in text


def test_sensors_that_agree_idle_or_differ_in_sign_only_are_left_alone():
    chosen = {CONF_ST_BATT: "sensor.a_battery_power"}
    assert not sensor_check.disagreements([st("sensor.a_battery_power", -8000), st("sensor.b_battery_power", 7800)], chosen), "same size, other sign"
    assert not sensor_check.disagreements([st("sensor.a_battery_power", -8000), st("sensor.b_battery_power", -7500)], chosen), "within 30%"
    assert not sensor_check.disagreements([st("sensor.a_battery_power", -300), st("sensor.b_battery_power", -100)], chosen), "idle noise"
    assert not sensor_check.disagreements([st("sensor.a_battery_power", 8, "kWh"), st("sensor.b_battery_power", 2, "kWh")], chosen), "energy is not power"


def test_the_car_is_not_a_rival_for_the_home_battery():
    states = [st("sensor.neoess_battery_power", -8000), st("sensor.sl7_battery_power", 2000, name="SL7 Battery Power")]
    assert not sensor_check.disagreements(states, {CONF_ST_BATT: "sensor.neoess_battery_power", "ev_name": "SL7"})


def test_grid_is_checked_too_and_units_are_normalised():
    states = [st("sensor.grid_power", 4.2, "kW"), st("sensor.meter_grid_power", 1500, "W")]
    found = sensor_check.disagreements(states, {CONF_ST_GRID: "sensor.grid_power"})
    assert len(found) == 1 and abs(found[0][4] - 4.2) < 1e-9 and abs(found[0][5] - 1.5) < 1e-9
