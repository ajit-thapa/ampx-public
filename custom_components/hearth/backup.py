"""Backup and restore of everything Hearth remembers."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util

from . import repair
from .feature import Feature
from .mirror import no_secrets

KEEP = 10
VERSION = 1


class Backup(Feature):
    name = "backup"

    def folder(self) -> Path:
        return Path(self.hass.config.path("hearth_backups"))

    async def start(self) -> None:
        self.hass.async_create_background_task(self.clean_old(), "hearth_clean_backups")

    async def clean_old(self) -> int:
        """Backups made before 0.105 held keys and tokens in plain text: take them out, leave everything else."""
        def clean() -> int:
            done = 0
            for path in self.folder().glob("*.json"):
                try:
                    payload = json.loads(path.read_text())
                    options = payload["options"]
                    safe = no_secrets(options)
                    if safe != options:
                        part = path.with_suffix(".part")
                        part.write_text(json.dumps({**payload, "options": safe}, indent=2))
                        part.replace(path)
                        done += 1
                except (OSError, ValueError, KeyError, TypeError, AttributeError):
                    continue  # not one of ours, or unreadable: leave it alone
            return done

        done = await self.hass.async_add_executor_job(clean)
        if done:
            self.brain.log("backup", f"Took keys and tokens out of {done} old backup{'s' if done > 1 else ''}")
        return done

    async def old_rates(self) -> tuple[dict[str, float], str] | None:
        """Your own rates from the newest backup that still has them, and the day it was made."""
        def look() -> tuple[dict[str, float], str] | None:
            best: tuple[dict[str, float], str] | None = None
            for folder in ("hearth_backups", "ampx_backups"):
                for path in Path(self.hass.config.path(folder)).glob("*.json"):
                    try:
                        payload = json.loads(path.read_text())
                        rates, day = repair.saved_rates(payload["options"]), str(payload["created"])[:10]
                    except (OSError, ValueError, KeyError, TypeError, AttributeError):
                        continue
                    if rates and (best is None or day > best[1]):
                        best = rates, day
            return best

        return await self.hass.async_add_executor_job(look)

    def payload(self) -> dict[str, Any]:
        return {
            "version": VERSION,
            "created": dt_util.now().isoformat(timespec="seconds"),
            "data": self.brain.export_data(),
            "options": no_secrets(dict(self.brain.entry.options)),
        }

    async def create(self) -> str:
        """Write a timestamped file and prune old ones. Returns the path."""
        stamp = dt_util.now().strftime("%Y%m%d-%H%M%S")
        payload = self.payload()
        folder = self.folder()

        def write() -> str:
            folder.mkdir(parents=True, exist_ok=True)
            path = folder / f"hearth-{stamp}.json"
            path.write_text(json.dumps(payload, indent=2, default=str))
            for old in sorted(folder.glob("hearth-*.json"))[:-KEEP]:
                old.unlink()
            return str(path)

        path = await self.hass.async_add_executor_job(write)
        self.brain.log("backup", f"Backup saved: {Path(path).name}")
        return path

    async def list(self) -> list[str]:
        folder = self.folder()

        def names() -> list[str]:
            return sorted(p.name for p in folder.glob("hearth-*.json")) if folder.exists() else []

        return await self.hass.async_add_executor_job(names)

    async def restore(self, filename: str | None = None, with_options: bool = False) -> str:
        """Restore from ``filename`` (default: the newest backup)."""
        names = await self.list()
        if not names:
            raise HomeAssistantError("No backups found")
        name = filename or names[-1]
        if "/" in name or "\\" in name or name not in names:
            raise HomeAssistantError(f"No backup called {name}")
        path = self.folder() / name
        raw = await self.hass.async_add_executor_job(path.read_text)
        try:
            payload = json.loads(raw)
            data = payload["data"]
        except (ValueError, KeyError) as err:
            raise HomeAssistantError(f"{name} is not a valid Hearth backup") from err
        await self.brain.import_data(data)
        if with_options and payload.get("options"):
            self.hass.config_entries.async_update_entry(
                self.brain.entry, options={**self.brain.entry.options, **payload["options"]}
            )
        self.brain.log("backup", f"Restored {name}")
        return name
