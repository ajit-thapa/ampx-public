"""The saved Appwrite connection and its last check. Hearth stores nothing there yet: this only proves the link works."""

from __future__ import annotations

from typing import Any
from urllib.parse import urlsplit

from . import appwrite
from .const import CONF_AW_KEY, CONF_AW_PROJECT, CONF_AW_URL
from .feature import Feature


class AppwriteLink(Feature):
    name = "appwrite"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.last: dict[str, Any] | None = None

    def load(self, data: dict[str, Any] | None) -> None:
        last = (data or {}).get("last")
        self.last = last if isinstance(last, dict) and (data or {}).get("for") == self._target() else None  # another server: old news

    def dump(self) -> dict[str, Any]:
        return {"last": self.last, "for": self._target()}

    async def start(self) -> None:
        if self.configured() and self.last is None:  # just set up: have an answer ready before anyone asks
            self.hass.async_create_background_task(self.check(), "hearth_appwrite_check")

    def _target(self) -> str:
        o = self.brain.opts
        return f"{o.get(CONF_AW_URL) or ''}|{o.get(CONF_AW_PROJECT) or ''}"

    def configured(self) -> bool:
        return all(self.brain.opts.get(k) for k in (CONF_AW_URL, CONF_AW_PROJECT, CONF_AW_KEY))

    async def check(self) -> dict[str, Any]:
        self.last = await appwrite.check(self.hass, self.brain.opts)
        self.brain.save()
        return self.status()

    def status(self) -> dict[str, Any]:
        """For the panel. The key itself never leaves the settings."""
        return {"configured": self.configured(), "host": urlsplit(str(self.brain.opts.get(CONF_AW_URL) or "")).netloc,
                "last": self.last if self.configured() else None}
