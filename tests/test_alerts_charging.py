from datetime import datetime

from custom_components.hearth.alerts import Battery, evaluate


def _run(live):
    return evaluate({}, live, datetime(2026, 12, 27, 12, 0), [Battery("battery", "NeoESS", 28.0, 52.0, 9.3)])


def test_charging_from_solar_and_grid_is_not_charge_now():
    a = _run({"load": 1.0, "grid": 5.0, "pv": 4.0, "batt": 8.0})[0]
    assert a["level"] == "info" and "solar and the grid" in a["advice"] and "Charge now" not in a["advice"]


def test_charging_from_solar_only():
    a = _run({"load": 1.0, "grid": -0.5, "pv": 6.0, "batt": 4.0})[0]
    assert "from solar." in a["advice"]


def test_idle_battery_still_says_charge_now():
    a = _run({"load": 1.0, "grid": 0.0, "pv": 0.5, "batt": 0.0})[0]
    assert a["level"] == "warn" and "Charge now" in a["advice"]


def test_battery_status_reads_sensors():
    from custom_components.hearth.alerts import battery_status
    t = datetime(2026, 12, 27, 12, 0)
    a = battery_status("NeoESS", 28.0, 52.0, {"batt": 8.0, "pv": 4.0, "grid": 5.0, "load": 1.0}, t)
    assert "solar + grid" in a["message"] and "charging 8.0 kW" in a["title"]
    assert battery_status("NeoESS", 60.0, 52.0, {"batt": 0.0}, t) is None
    idle = battery_status("NeoESS", 20.0, 52.0, {"batt": 0.0, "load": 1.0}, t)
    assert "charge now" in idle["message"]
    assert battery_status("NeoESS", 22.0, 52.0, {"batt": 6.0, "pv": 0, "grid": 6.0}, t)["key"] != a["key"]
