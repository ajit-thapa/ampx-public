"""Single-sensor sanity checks: stuck, wrong unit, impossible sign or size, forecast as meter."""
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace as NS

from custom_components.hearth import sensor_health as sh
from custom_components.hearth.const import CONF_SOC, CONF_ST_BATT, CONF_ST_GRID, CONF_ST_PV

NOW = datetime(2026, 12, 22, 12, 0, tzinfo=UTC)


def st(value, unit="kW", hours=0.0, name="Sensor"):
    return NS(state=str(value), attributes={"unit_of_measurement": unit, "friendly_name": name},
              last_changed=NOW - timedelta(hours=hours))


def run(opts, states, ignore=frozenset()):
    return sh.problems(states, opts, NOW, ignore)


def test_healthy_sensors_are_quiet():
    opts = {CONF_ST_PV: "sensor.pv", CONF_ST_GRID: "sensor.g", CONF_ST_BATT: "sensor.b", CONF_SOC: "sensor.soc"}
    states = {"sensor.pv": st(3.2), "sensor.g": st(-0.4, hours=0.1), "sensor.b": st(1.2), "sensor.soc": st(63, "%")}
    assert run(opts, states) == []


def test_grid_feed_stuck_for_hours():
    out = run({CONF_ST_GRID: "sensor.g"}, {"sensor.g": st(2.5, hours=8, name="Grid")})
    assert out and "Grid" in out[0] and "stuck" in out[0] and "2.50 kW" in out[0]


def test_idle_grid_at_zero_is_not_stuck():
    assert run({CONF_ST_GRID: "sensor.g"}, {"sensor.g": st(0, hours=30)}) == []


def test_solar_zero_for_days_is_flagged_but_a_night_is_not():
    assert run({CONF_ST_PV: "sensor.pv"}, {"sensor.pv": st(0, hours=14)}) == []
    out = run({CONF_ST_PV: "sensor.pv"}, {"sensor.pv": st(0, "W", hours=96, name="Roof")})
    assert out and "0 W for 4 days" in out[0]


def test_energy_sensor_picked_as_power():
    out = run({CONF_ST_BATT: "sensor.b"}, {"sensor.b": st(5, "kWh", name="Battery energy")})
    assert out and "kWh, not power" in out[0]


def test_negative_solar_and_absurd_size():
    assert "never be negative" in run({CONF_ST_PV: "sensor.pv"}, {"sensor.pv": st(-2.0)})[0]
    assert run({CONF_ST_PV: "sensor.pv"}, {"sensor.pv": st(-0.03)}) == []          # standby draw
    assert "no home can draw" in run({CONF_ST_GRID: "sensor.g"}, {"sensor.g": st(250, "kW")})[0]


def test_forecast_chosen_as_meter():
    out = run({CONF_ST_PV: "sensor.pv"}, {"sensor.pv": st(2, name="Forecast.Solar power now")})
    assert out and "forecast" in out[0]


def test_soc_wrong_unit_and_out_of_range():
    assert "not a percentage" in run({CONF_SOC: "sensor.s"}, {"sensor.s": st(12, "kWh")})[0]
    assert "not a percentage" in run({CONF_SOC: "sensor.s"}, {"sensor.s": st(140, "%")})[0]


def test_unavailable_and_ignored_are_skipped():
    assert run({CONF_ST_GRID: "sensor.g"}, {"sensor.g": st("unavailable", hours=99)}) == []
    assert run({CONF_ST_GRID: "sensor.g"}, {"sensor.g": st(2.5, hours=8)}, ignore={"sensor.g"}) == []
