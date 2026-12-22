from custom_components.hearth import watch_rules as w


def test_battery_before_peak_only_inside_the_lead_and_under_floor():
    assert w.battery_before_peak(40, 14.5, 16, 50)
    assert w.battery_before_peak(60, 14.5, 16, 50) is None
    assert w.battery_before_peak(40, 12.0, 16, 50) is None  # too early to worry
    assert w.battery_before_peak(40, 16.5, 16, 50) is None  # peak already started
    assert w.battery_before_peak(40, 14.5, 16, 0) is None  # off
    assert w.battery_before_peak(None, 14.5, 16, 50) is None


def test_ev_not_plugged_late_and_short_of_target():
    assert w.ev_not_plugged(False, 21.5, 40, 80)
    assert w.ev_not_plugged(False, 21.5, 85, 80) is None
    assert w.ev_not_plugged(True, 21.5, 40, 80) is None
    assert w.ev_not_plugged(False, 18, 40, 80) is None
    assert w.ev_not_plugged(None, 22, 40, 80) is None


def test_link_down_needs_a_named_connectivity_sensor_that_is_off():
    ok = [("binary_sensor.starlink_connected", "Starlink Connected", "off", "connectivity")]
    assert "Starlink" in w.link_down(ok)
    assert w.link_down([("binary_sensor.starlink_connected", "Starlink", "on", "connectivity")]) is None
    assert w.link_down([("binary_sensor.kettle", "Kettle", "off", "connectivity")]) is None
    assert w.link_down([("binary_sensor.starlink_obstructed", "Starlink", "off", "problem")]) is None


def test_local_neovolt_sensors_are_not_rivals_of_the_cloud_sensor():
    from types import SimpleNamespace as NS

    from custom_components.hearth import sensor_check as sc

    def st(eid, name, val):
        return NS(entity_id=eid, domain="sensor", state=str(val),
                  attributes={"friendly_name": name, "device_class": "power", "unit_of_measurement": "kW"})

    states = [st("sensor.neoess_battery_power", "NeoESS Battery Power", 3.9),
              st("sensor.neovolt_local_battery_power", "Neovolt Local Battery Power", 8.0)]
    from custom_components.hearth.const import CONF_ST_BATT
    opts = {CONF_ST_BATT: "sensor.neoess_battery_power"}
    assert sc.disagreements(states, opts) == []
