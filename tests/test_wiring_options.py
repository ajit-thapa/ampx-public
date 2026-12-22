import pytest
import voluptuous as vol

from custom_components.hearth.websocket import CONTROL_OPTIONS, WIRING_OPTIONS


def test_every_entity_amp_x_reads_is_settable_from_the_panel():
    for key in ("studio_pv", "studio_grid", "studio_battery", "studio_load", "studio_day_import",
                "battery_soc", "dispatch_mode", "pv_forecast_today", "weather_entity", "notify", "holiday_calendar"):
        assert key in CONTROL_OPTIONS


def test_entity_fields_are_trimmed_and_may_be_cleared():
    assert CONTROL_OPTIONS["studio_pv"](" sensor.pv ") == "sensor.pv"
    assert CONTROL_OPTIONS["studio_pv"]("") == ""


def test_entity_lists_and_flags():
    assert CONTROL_OPTIONS["bill_sensors"]([" sensor.a ", "sensor.b"]) == ["sensor.a", "sensor.b"]
    assert CONTROL_OPTIONS["studio_battery_invert"](True) is True


def test_a_silly_value_is_refused():
    with pytest.raises((vol.Invalid, vol.MultipleInvalid)):
        CONTROL_OPTIONS["studio_pv"]("x" * 200)


def test_secrets_stay_out_of_the_panel():
    assert not {"gateway_api_key", "api_key"} & set(WIRING_OPTIONS)
