"""Optional entity selectors in the options flow must accept an empty value.

Regression: the base EntitySelector rejects "" ("neither a valid entity ID nor a
valid UUID"), so a whole options section could not be saved whenever any optional
entity field was left blank. The _OptEntity wrapper fixes that while keeping the
selector type (so the UI still renders an entity picker)."""

import voluptuous as vol

from custom_components.hearth import config_flow as cf


def test_optional_entity_accepts_empty_string():
    from custom_components.hearth.const import CONF_MODE, CONF_SOC

    # Untouched entity fields can come back as ""; this must validate, in a folded group too.
    out = cf.section_schema("studio", {})({CONF_SOC: ""})
    assert out[CONF_SOC] == ""
    out = cf.section_schema("energy", {})({"control": {CONF_MODE: ""}})
    assert cf.clean(out)[CONF_MODE] == ""


def test_optional_entity_still_validates_real_id():
    sel = cf._entity("sensor")
    assert sel("sensor.ness_battery_percentage") == "sensor.ness_battery_percentage"
    assert sel("") == ""
    assert sel(None) == ""


def test_multiple_entity_empty_is_list():
    sel = cf._entity("calendar", multiple=True)
    assert sel([]) == []
    assert sel("") == []


def test_mute_push_option_validates():
    """Regression: the panel's mute_push validator was a bare list and raised TypeError."""
    import pytest

    from custom_components.hearth.const import CONF_MUTE_PUSH
    from custom_components.hearth.websocket import CONTROL_OPTIONS

    assert CONTROL_OPTIONS[CONF_MUTE_PUSH](["autopilot", "health"]) == ["autopilot", "health"]
    with pytest.raises(vol.Invalid):
        CONTROL_OPTIONS[CONF_MUTE_PUSH](["not_a_category"])
