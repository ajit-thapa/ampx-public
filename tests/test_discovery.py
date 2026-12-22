"""Setup finds the entities a home already has, and leaves out look-alikes."""

from custom_components.hearth.const import (
    CONF_DOORBELL_CAMERA,
    CONF_EV_PLUG,
    CONF_EV_SOC,
    CONF_EXPORT_LIMIT,
    CONF_MODE,
    CONF_MOTION,
    CONF_NOTIFY,
    CONF_PRICE_BUY,
    CONF_PRICE_SELL,
    CONF_PV_TODAY,
    CONF_PV_TOMORROW,
    CONF_SOC,
    CONF_SPEAKERS,
    CONF_ST_BATT,
    CONF_ST_DAY_EXPORT,
    CONF_ST_DAY_IMPORT,
    CONF_ST_DAY_PV,
    CONF_ST_EV,
    CONF_ST_GRID,
    CONF_ST_PV,
    CONF_TARIFF_TYPE,
    CONF_WEATHER,
)
from custom_components.hearth.discovery import Ent, Rule, discover, pick, w

HOME = [
    Ent("sensor.iphone_battery_level", "Phone battery", "battery", "%"),
    Ent("sensor.front_door_battery", "Front door battery", "battery", "%"),
    Ent("sensor.sigen_ess_soc", "Sigenergy battery SoC", "battery", "%"),
    Ent("sensor.seal_battery_level", "Seal battery", "battery", "%"),
    Ent("sensor.sigen_pv_power", "PV power", "power", "kW"),
    Ent("sensor.sigen_pv_voltage", "PV voltage", "voltage", "V"),
    Ent("sensor.sigen_grid_power", "Grid power", "power", "kW"),
    Ent("sensor.sigen_battery_power", "Battery power", "power", "kW"),
    Ent("sensor.wall_connector_power", "Wall Connector power", "power", "W"),
    Ent("sensor.daily_pv_generation", "PV generation today", "energy", "kWh"),
    Ent("sensor.total_pv_generation", "PV generation total", "energy", "kWh"),
    Ent("sensor.daily_grid_export", "Exported today", "energy", "kWh"),
    Ent("sensor.daily_grid_import", "Imported today", "energy", "kWh"),
    Ent("sensor.solcast_pv_forecast_forecast_today", "Forecast today", "energy", "kWh"),
    Ent("sensor.solcast_pv_forecast_forecast_tomorrow", "Forecast tomorrow", "energy", "kWh"),
    Ent("sensor.amber_general_price", "General price", "monetary", "$/kWh"),
    Ent("sensor.amber_general_forecast", "General forecast", "monetary", "$/kWh"),
    Ent("sensor.amber_feed_in_price", "Feed in price", "monetary", "$/kWh"),
    Ent("select.sigen_ems_work_mode", "EMS work mode"),
    Ent("number.sigen_grid_export_limit", "Grid export limit", "", "kW"),
    Ent("binary_sensor.seal_charging_cable", "Seal charging cable", "plug"),
    Ent("binary_sensor.hall_motion", "Hall motion", "motion"),
    Ent("binary_sensor.wireless_bridge", "Wireless bridge", "connectivity"),
    Ent("sensor.seal_odometer", "Seal odometer", "distance", "km"),
    Ent("weather.forecast_home", "Home"),
    Ent("assist_satellite.kitchen", "Kitchen voice"),
    Ent("notify.mobile_app_pixel", "Pixel"),
    Ent("camera.front_doorbell", "Front doorbell"),
    Ent("camera.backyard", "Backyard"),
]


def test_finds_the_home_battery_not_phones_doors_or_the_car():
    found = discover(HOME)
    assert found[CONF_SOC] == "sensor.sigen_ess_soc"
    assert found[CONF_EV_SOC] == "sensor.seal_battery_level"
    assert found[CONF_ST_BATT] == "sensor.sigen_battery_power"


def test_finds_power_energy_and_forecasts():
    found = discover(HOME)
    assert found[CONF_ST_PV] == "sensor.sigen_pv_power"      # not the voltage
    assert found[CONF_ST_GRID] == "sensor.sigen_grid_power"
    assert found[CONF_ST_EV] == "sensor.wall_connector_power"
    assert found[CONF_ST_DAY_PV] == "sensor.daily_pv_generation"  # not the lifetime total
    assert found[CONF_ST_DAY_EXPORT] == "sensor.daily_grid_export"
    assert found[CONF_ST_DAY_IMPORT] == "sensor.daily_grid_import"
    assert found[CONF_PV_TODAY].endswith("forecast_today") and found[CONF_PV_TOMORROW].endswith("forecast_tomorrow")


def test_live_prices_pick_the_live_plan():
    found = discover(HOME)
    assert found[CONF_PRICE_BUY] == "sensor.amber_general_price"  # not the forecast
    assert found[CONF_PRICE_SELL] == "sensor.amber_feed_in_price"
    assert found[CONF_TARIFF_TYPE] == "dynamic"
    assert CONF_TARIFF_TYPE not in discover([e for e in HOME if "amber" not in e.entity_id])


LOCALVOLTS = [
    Ent("sensor.localvolts_nmi_4103_import_cost_flex_down", "Import Cost (flex down)", "", "$/kWh"),
    Ent("sensor.localvolts_nmi_4103_import_cost_flex_up", "Import Cost (flex up)", "", "$/kWh"),
    Ent("sensor.localvolts_nmi_4103_export_price_flex_down", "Export Price (flex down)", "", "$/kWh"),
    Ent("sensor.localvolts_nmi_4103_export_price_flex_up", "Export Price (flex up)", "", "$/kWh"),
    Ent("sensor.daily_import_cost", "Import cost today", "monetary", "AUD"),
]


def test_localvolts_prices_pick_flex_up():
    found = discover(LOCALVOLTS)
    assert found[CONF_PRICE_BUY] == "sensor.localvolts_nmi_4103_import_cost_flex_up"
    assert found[CONF_PRICE_SELL] == "sensor.localvolts_nmi_4103_export_price_flex_up"
    assert found[CONF_TARIFF_TYPE] == "dynamic"

def test_controls_voice_house_and_dashboard():
    found = discover(HOME)
    assert found[CONF_MODE] == "select.sigen_ems_work_mode"
    assert found[CONF_EXPORT_LIMIT] == "number.sigen_grid_export_limit"
    assert found[CONF_EV_PLUG] == "binary_sensor.seal_charging_cable"
    assert found[CONF_MOTION] == ["binary_sensor.hall_motion"]
    assert found[CONF_SPEAKERS] == ["assist_satellite.kitchen"]
    assert found[CONF_NOTIFY] == "notify.mobile_app_pixel"
    assert found[CONF_WEATHER] == "weather.forecast_home"
    assert found[CONF_DOORBELL_CAMERA] == "camera.front_doorbell"
    assert found["car.odometer"] == "sensor.seal_odometer"
    assert "car.soc" not in found and "hoenx.ess_soc" not in found  # picked once, in the setup
    assert "internet.online" not in found  # "wireless" is not "wan"


def test_whole_words_only():
    assert pick([Ent("sensor.level_meter", "", "battery", "%")], Rule(("sensor",), match=w("ev"))) is None
    assert pick([Ent("sensor.wireless_soc", "", "battery", "%")], Rule(("sensor",), match=w("ess"))) is None
    assert pick([Ent("sensor.home_ess_soc", "", "battery", "%")], Rule(("sensor",), match=w("ess"))) == "sensor.home_ess_soc"


def test_empty_home_finds_nothing():
    assert discover([]) == {}


def test_finds_grid_status_and_storm_warning():
    from custom_components.hearth.const import CONF_GRID_STATUS, CONF_STORM_WARNING
    ents = [
        Ent("sensor.inverter_grid_power", "Grid power", "power", "W"),
        Ent("sensor.inverter_grid_status", "Grid status", None, None),
        Ent("binary_sensor.bom_severe_weather_warning", "Severe weather warning", None, None),
    ]
    found = discover(ents)
    assert found[CONF_GRID_STATUS] == "sensor.inverter_grid_status"
    assert found[CONF_STORM_WARNING] == "binary_sensor.bom_severe_weather_warning"
