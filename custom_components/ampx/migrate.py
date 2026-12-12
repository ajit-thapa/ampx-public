"""Entry upgrades between AmpX versions.

Schema 2 (0.21) made every default blank; there is nothing to copy for any install.
From 0.24 new installs also start in observe mode (AmpX decides and logs but sends nothing).
An install from before that keeps controlling its battery: observe mode is switched off for it once.
"""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import CONF_OBSERVE

SCHEMA = 3  # entry.data["schema"]: 2 = blank defaults (0.21), 3 = observe mode (0.24)


def upgrade(options: dict[str, Any], data: dict[str, Any]) -> dict[str, Any] | None:
    """New options for an entry from before ``SCHEMA``, or None when nothing is needed."""
    have = data.get("schema", 1)
    if have >= SCHEMA:
        return None
    out = dict(options)
    if have < 3:
        out[CONF_OBSERVE] = False  # an install from before observe mode keeps controlling the battery
    return out


def async_migrate(hass: HomeAssistant, entry: ConfigEntry) -> None:
    options = upgrade(dict(entry.options), dict(entry.data))
    if options is None:
        return
    hass.config_entries.async_update_entry(entry, data={**entry.data, "schema": SCHEMA}, options=options)
