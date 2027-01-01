"""Take over an install that still runs under the old name (domain ``ampx``).

Hearth was called AmpX until 0.86. A config entry cannot change its domain, so adding Hearth in
Settings > Devices & services adopts the old entry: same settings, stored data, uploaded photos,
devices and entities (renamed ``ampx_*`` -> ``hearth_*``), then the old entry is removed. Services under
the old name keep working for a while and log a notice.
"""

from __future__ import annotations

import json
import logging
import re
import shutil
from pathlib import Path
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.service import async_set_service_schema

from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)
OLD_DOMAIN = "ampx"
MARK = "migrated_from"  # entry.data: entry id of the old entry, removed once everything has moved
_ENTITY_ID = re.compile(r"\b(sensor|conversation|ai_task)\.ampx_")


def legacy_entries(hass: HomeAssistant) -> list[ConfigEntry]:
    return list(hass.config_entries.async_entries(OLD_DOMAIN))


def convert_text(text: str, old_entry_id: str, new_entry_id: str) -> str:
    """Rewrite the names inside one stored file: its key, photo links and entity ids."""
    text = text.replace(f"{OLD_DOMAIN}.{old_entry_id}", f"{DOMAIN}.{new_entry_id}")
    text = text.replace(f"/{OLD_DOMAIN}_files/", f"/{DOMAIN}_files/")
    return _ENTITY_ID.sub(lambda m: f"{m.group(1)}.{DOMAIN}_", text)


def new_ids(entity_id: str, unique_id: str, old_entry_id: str, new_entry_id: str) -> tuple[str, str]:
    """The entity id and unique id an old entity gets."""
    domain, _, name = entity_id.partition(".")
    if name.startswith(f"{OLD_DOMAIN}_"):
        name = f"{DOMAIN}_{name[len(OLD_DOMAIN) + 1:]}"
    return f"{domain}.{name}", unique_id.replace(old_entry_id, new_entry_id, 1)


def _copy_files(config_dir: Path, old_id: str, new_id: str) -> int:
    """Copy .storage/ampx.<old>* to hearth.<new>*, and the photo and backup folders."""
    moved = 0
    storage = config_dir / ".storage"
    for src in sorted(storage.glob(f"{OLD_DOMAIN}.{old_id}*")):
        dst = storage / src.name.replace(f"{OLD_DOMAIN}.{old_id}", f"{DOMAIN}.{new_id}", 1)
        if dst.exists():
            continue
        text = convert_text(src.read_text(encoding="utf-8"), old_id, new_id)
        json.loads(text)  # never write a file that no longer parses
        dst.write_text(text, encoding="utf-8")
        moved += 1
    for old, new in ((OLD_DOMAIN, DOMAIN), (f"{OLD_DOMAIN}_backups", f"{DOMAIN}_backups")):
        if (config_dir / old).is_dir() and not (config_dir / new).exists():
            shutil.copytree(config_dir / old, config_dir / new)
            moved += 1
    return moved


def _find_leftover(config_dir: Path, new_id: str) -> str | None:
    """Entry id of the newest AmpX data left in .storage, when this entry has none of its own."""
    storage = config_dir / ".storage"
    if any(storage.glob(f"{DOMAIN}.{new_id}*")):
        return None
    found: dict[str, float] = {}
    for path in storage.glob(f"{OLD_DOMAIN}.*"):
        m = re.match(rf"^{OLD_DOMAIN}\.([0-9A-Za-z]{{26}})(?:\.|$)", path.name)
        if m:
            found[m.group(1)] = max(found.get(m.group(1), 0.0), path.stat().st_mtime)
    return max(found, key=found.__getitem__) if found else None


async def _restore_leftovers(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """The old entry was removed before Hearth was added: take over the data files it left behind."""
    config_dir = Path(hass.config.config_dir)
    try:
        old_id = await hass.async_add_executor_job(_find_leftover, config_dir, entry.entry_id)
        if old_id:
            moved = await hass.async_add_executor_job(_copy_files, config_dir, old_id, entry.entry_id)
            _LOGGER.warning("Hearth restored data left by the removed AmpX entry (%s files and folders copied)", moved)
    except Exception:
        _LOGGER.exception("Restoring data left by AmpX failed; Hearth starts fresh")


async def async_adopt(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Called at the start of setup of an entry made from an old one."""
    old_id = entry.data.get(MARK)
    if not old_id:
        await _restore_leftovers(hass, entry)
        return
    old = hass.config_entries.async_get_entry(old_id)
    try:
        if old is not None:
            await hass.config_entries.async_unload(old.entry_id)  # lets the old install save before its files are copied
        moved = await hass.async_add_executor_job(_copy_files, Path(hass.config.config_dir), old_id, entry.entry_id)
        _move_registries(hass, entry, old_id)
        if old is not None:
            await hass.config_entries.async_remove(old.entry_id)
        _LOGGER.warning("Hearth took over the old AmpX install (%s files and folders copied)", moved)
    except Exception:
        _LOGGER.exception("Moving the old AmpX install failed; settings were kept, history may be missing")
    data = {k: v for k, v in entry.data.items() if k != MARK}
    hass.config_entries.async_update_entry(entry, data=data)


def _move_registries(hass: HomeAssistant, entry: ConfigEntry, old_id: str) -> None:
    dev_reg = dr.async_get(hass)
    for dev in dr.async_entries_for_config_entry(dev_reg, old_id):
        idents = {(DOMAIN if d == OLD_DOMAIN else d, i) for d, i in dev.identifiers}
        dev_reg.async_update_device(dev.id, new_identifiers=idents, add_config_entry_id=entry.entry_id)
    ent_reg = er.async_get(hass)
    for ent in er.async_entries_for_config_entry(ent_reg, old_id):
        new_eid, new_uid = new_ids(ent.entity_id, ent.unique_id, old_id, entry.entry_id)
        try:
            ent_reg.async_update_entity_platform(
                ent.entity_id, DOMAIN, new_config_entry_id=entry.entry_id, new_unique_id=new_uid
            )
            if new_eid != ent.entity_id and not ent_reg.async_get(new_eid):
                ent_reg.async_update_entity(ent.entity_id, new_entity_id=new_eid)
        except Exception:
            _LOGGER.warning("Could not move %s to Hearth", ent.entity_id, exc_info=True)
    # only now let the devices go from the old entry: dropping it earlier would delete its entities
    for dev in dr.async_entries_for_config_entry(dev_reg, old_id):
        dev_reg.async_update_device(dev.id, remove_config_entry_id=old_id)


def async_register_legacy_services(hass: HomeAssistant) -> None:
    """Keep ``ampx.<service>`` calls in automations and scripts working, forwarding to ``hearth.<service>``."""
    if hass.services.async_services_for_domain(OLD_DOMAIN):
        return  # the old integration is still loaded; leave its services alone
    warned: set[str] = set()

    def make(name: str, support: Any):
        async def forward(call: ServiceCall) -> Any:
            if name not in warned:
                warned.add(name)
                _LOGGER.warning("Service %s.%s is now %s.%s; update the automation or script", OLD_DOMAIN, name, DOMAIN, name)
            return await hass.services.async_call(
                DOMAIN, name, dict(call.data), blocking=True, return_response=call.return_response
            )

        return forward

    for name, svc in hass.services.async_services_for_domain(DOMAIN).items():
        hass.services.async_register(OLD_DOMAIN, name, make(name, svc), supports_response=svc.supports_response)
        # the old name has no services.yaml to read, so describe the service here or Home Assistant logs an error
        async_set_service_schema(hass, OLD_DOMAIN, name, {"name": name, "description": f"Old name of {DOMAIN}.{name}.", "fields": {}})
