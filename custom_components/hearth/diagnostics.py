"""Diagnostics download: settings with anything private removed, plus recent decisions.

Leaves out household memory, reminders, names, photos, addresses, keys and prompts.
"""

from __future__ import annotations

from typing import Any

from homeassistant.components.diagnostics import async_redact_data
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import DOMAIN

REDACT_WORDS = ("key", "token", "password", "secret", "url", "photo", "name", "prompt", "camera",
                "doorbell", "appwrite_project", "notify", "address", "phone", "email", "latitude", "longitude")
DECISIONS = 20


def private_keys(options: dict[str, Any]) -> set[str]:
    """Option keys whose values may identify the home or its people."""
    return {k for k in options if any(word in k.lower() for word in REDACT_WORDS)}


async def async_get_config_entry_diagnostics(hass: HomeAssistant, entry: ConfigEntry) -> dict[str, Any]:
    options = dict(entry.options)
    brain = hass.data.get(DOMAIN, {}).get(entry.entry_id)
    out: dict[str, Any] = {
        "version": entry.version,
        "options": async_redact_data(options, private_keys(options)),
    }
    if brain is None:
        return out
    out["observe_only"] = brain.observe()
    out["features"] = sorted(f.name for f in brain.features)
    out["decisions"] = [
        {k: item.get(k) for k in ("time", "rule", "action", "reason", "soc", "mode", "observe")}
        for item in list(brain.journal.items)[:DECISIONS]
    ]
    if guard := getattr(brain, "powerguard", None):
        view = dict(guard.view or {})
        view.pop("notes", None)
        out["guard"] = view
    return out
