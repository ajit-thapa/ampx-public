"""Hearth: a shared brain for voice, memory, safety and home energy."""

from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import llm

from . import legacy, migrate
from .const import DOMAIN
from .llm_api import HearthAPI
from .runtime import Hearth
from .services import async_register_services, async_unregister_services
from .websocket import async_register_websocket

_LOGGER = logging.getLogger(__name__)
PLATFORMS = ["sensor", "conversation", "ai_task"]  # the last two only add entities with a gateway URL set
PANEL_URL = "hearth"
FRONTEND_PATH = f"/{DOMAIN}_static"
FILES_PATH = f"/{DOMAIN}_files"  # photos uploaded from the panel, kept in <config>/hearth
FRONTEND_VERSION = "0.100.0"  # cache-buster for the panel scripts


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    hass.data.setdefault(DOMAIN, {})
    async_register_services(hass)
    async_register_websocket(hass)
    legacy.async_register_legacy_services(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    await legacy.async_adopt(hass, entry)
    migrate.async_migrate(hass, entry)
    brain = Hearth(hass, entry)
    await brain.async_start()
    hass.data[DOMAIN][entry.entry_id] = brain

    entry.async_on_unload(
        llm.async_register_api(hass, HearthAPI(hass, brain))
    )
    await _async_register_panel(hass)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(entry.add_update_listener(_async_reload))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if ok:
        brain: Hearth = hass.data[DOMAIN].pop(entry.entry_id)
        brain.async_stop()
        if not hass.data[DOMAIN]:
            async_unregister_services(hass)
            try:
                from homeassistant.components import frontend

                frontend.async_remove_panel(hass, PANEL_URL)
            except Exception:
                pass
            hass.data.pop(f"{DOMAIN}_panel", None)
    return ok


async def _async_reload(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def _async_register_panel(hass: HomeAssistant) -> None:
    if hass.data.get(f"{DOMAIN}_panel"):
        return
    try:
        from homeassistant.components import panel_custom
        from homeassistant.components.http import StaticPathConfig

        folder = Path(__file__).parent / "frontend"
        files = Path(hass.config.path(DOMAIN))
        await hass.async_add_executor_job(lambda: files.mkdir(exist_ok=True))
        await hass.http.async_register_static_paths(
            [StaticPathConfig(FRONTEND_PATH, str(folder), False), StaticPathConfig(FILES_PATH, str(files), False)]
        )
        await panel_custom.async_register_panel(
            hass,
            webcomponent_name="hearth-app",  # Home, Energy Studio and Analysis as tabs
            frontend_url_path=PANEL_URL,
            module_url=f"{FRONTEND_PATH}/hearth-app.js?v={FRONTEND_VERSION}",
            sidebar_title="Hearth",
            sidebar_icon="mdi:brain",
            require_admin=False,
        )
        # Dashboard card (custom:hearth-flow-card), loaded on every dashboard without a manual resource.
        from homeassistant.components.frontend import add_extra_js_url

        add_extra_js_url(hass, f"{FRONTEND_PATH}/hearth-flow-card.js?v={FRONTEND_VERSION}")
        add_extra_js_url(hass, f"{FRONTEND_PATH}/hearth-home.js?v={FRONTEND_VERSION}")  # custom:hearth-home
        add_extra_js_url(hass, f"{FRONTEND_PATH}/hearth-analysis.js?v={FRONTEND_VERSION}")  # custom:hearth-analysis
        hass.data[f"{DOMAIN}_panel"] = True
    except Exception as err:
        _LOGGER.warning("Hearth panel not registered: %s", err)
