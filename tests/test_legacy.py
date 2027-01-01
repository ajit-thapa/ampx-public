"""Adopting an install that still runs under the old name (domain ampx)."""

import json

from homeassistant.config_entries import SOURCE_USER
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.hearth import legacy
from custom_components.hearth.const import DOMAIN


def test_convert_text_rewrites_key_photos_and_entities():
    raw = json.dumps({"key": "ampx.OLD.history", "data": {"p": "/ampx_files/a.jpg", "e": "sensor.ampx_battery_soc", "x": "sensor.other"}})
    out = json.loads(legacy.convert_text(raw, "OLD", "NEW"))
    assert out["key"] == "hearth.NEW.history"
    assert out["data"] == {"p": "/hearth_files/a.jpg", "e": "sensor.hearth_battery_soc", "x": "sensor.other"}


def test_new_ids_keep_the_rest_of_the_name():
    assert legacy.new_ids("sensor.ampx_soc", "OLD_soc", "OLD", "NEW") == ("sensor.hearth_soc", "NEW_soc")
    assert legacy.new_ids("sensor.house_load", "OLD_gateway_x", "OLD", "NEW") == ("sensor.house_load", "NEW_gateway_x")


def test_copy_files_moves_storage_and_folders(tmp_path):
    st = tmp_path / ".storage"
    st.mkdir()
    (st / "ampx.OLD").write_text(json.dumps({"key": "ampx.OLD", "data": {"a": 1}}))
    (st / "ampx.OLD.history").write_text(json.dumps({"key": "ampx.OLD.history", "data": {}}))
    (st / "ampx.OTHER").write_text("{}")
    (tmp_path / "ampx").mkdir()
    (tmp_path / "ampx" / "p.jpg").write_text("x")
    assert legacy._copy_files(tmp_path, "OLD", "NEW") == 3
    assert json.loads((st / "hearth.NEW").read_text())["key"] == "hearth.NEW"
    assert (st / "hearth.NEW.history").exists() and not (st / "hearth.OTHER").exists()
    assert (tmp_path / "hearth" / "p.jpg").exists() and (tmp_path / "ampx" / "p.jpg").exists()
    assert legacy._copy_files(tmp_path, "OLD", "NEW") == 0  # a second run copies nothing


async def test_adding_hearth_adopts_the_old_entry(hass):
    old = MockConfigEntry(domain="ampx", title="AmpX", data={"schema": 4}, options={"tariff": "x"})
    old.add_to_hass(hass)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert result["type"] == "create_entry"
    assert result["title"] == "Hearth"
    assert result["data"][legacy.MARK] == old.entry_id and result["options"] == {"tariff": "x"}


async def test_adopt_moves_entities_devices_and_removes_the_old_entry(hass):
    from homeassistant.helpers import device_registry as dr
    from homeassistant.helpers import entity_registry as er

    old = MockConfigEntry(domain="ampx", title="AmpX")
    old.add_to_hass(hass)
    new = MockConfigEntry(domain=DOMAIN, title="Hearth", data={legacy.MARK: old.entry_id})
    new.add_to_hass(hass)
    dev = dr.async_get(hass).async_get_or_create(config_entry_id=old.entry_id, identifiers={("ampx", "home")})
    reg = er.async_get(hass)
    reg.async_get_or_create("sensor", "ampx", f"{old.entry_id}_soc", config_entry=old, device_id=dev.id, suggested_object_id="ampx_soc")
    await legacy.async_adopt(hass, new)
    ent = reg.async_get("sensor.hearth_soc")
    assert ent is not None and ent.platform == DOMAIN and ent.config_entry_id == new.entry_id
    assert ent.unique_id == f"{new.entry_id}_soc"
    assert dr.async_get(hass).async_get_device(identifiers={(DOMAIN, "home")}) is not None
    assert hass.config_entries.async_get_entry(old.entry_id) is None
    assert legacy.MARK not in new.data


def test_leftover_data_is_found_and_copied_when_the_old_entry_is_gone(tmp_path):
    from custom_components.hearth import legacy

    storage = tmp_path / ".storage"
    storage.mkdir()
    old_id = "01M9RB9YDKVD3DBDTGPHZP7TZZ"
    (storage / f"ampx.{old_id}").write_text('{"data": {"k": 1}}', encoding="utf-8")
    (storage / f"ampx.{old_id}.memory").write_text('{"data": {}}', encoding="utf-8")
    (storage / "ampx.notanid").write_text("{}", encoding="utf-8")
    new_id = "01NEWENTRYIDXXXXXXXXXXXXXX"

    assert legacy._find_leftover(tmp_path, new_id) == old_id
    assert legacy._copy_files(tmp_path, old_id, new_id) == 2
    assert (storage / f"hearth.{new_id}.memory").exists()
    assert legacy._find_leftover(tmp_path, new_id) is None  # already has its own data


async def test_old_service_names_are_described_without_a_services_file(hass, caplog):
    from homeassistant.helpers.service import async_get_all_descriptions

    async def handler(call):
        return None

    hass.services.async_register("hearth", "speak", handler)
    legacy.async_register_legacy_services(hass)
    found = await async_get_all_descriptions(hass)
    assert found["ampx"]["speak"]["description"] == "Old name of hearth.speak."
    assert "services.yaml for integration: ampx" not in caplog.text
