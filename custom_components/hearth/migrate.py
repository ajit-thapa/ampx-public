"""Entry upgrades between Hearth versions.

Schema 2 (0.21) made every default blank; there is nothing to copy for any install.
From 0.24 new installs also start in observe mode (Hearth decides and logs but sends nothing).
An install from before that keeps controlling its battery: observe mode is switched off for it once.
From 0.53 Hearth no longer reads outside planners (Hermes, EMHASS). An entry set to one of them
becomes display only (the inverter's own schedule), so Hearth still writes nothing.
"""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import CONF_ENGINE, CONF_OBSERVE, ENGINE_INVERTER, RETIRED_ENGINES

SCHEMA = 4  # entry.data["schema"]: 2 = blank defaults (0.21), 3 = observe mode (0.24), 4 = no outside planners (0.53)


def upgrade(options: dict[str, Any], data: dict[str, Any]) -> dict[str, Any] | None:
    """New options for an entry from before ``SCHEMA``, or None when nothing is needed."""
    have = data.get("schema", 1)
    if have >= SCHEMA:
        return None
    out = dict(options)
    if have < 3:
        out[CONF_OBSERVE] = False  # an install from before observe mode keeps controlling the battery
    if out.get(CONF_ENGINE) in RETIRED_ENGINES:
        out[CONF_ENGINE] = ENGINE_INVERTER  # keep writing nothing, as under the outside planner
    return out


def async_migrate(hass: HomeAssistant, entry: ConfigEntry) -> None:
    options = upgrade(dict(entry.options), dict(entry.data))
    if options is None:
        return
    hass.config_entries.async_update_entry(entry, data={**entry.data, "schema": SCHEMA}, options=options)
