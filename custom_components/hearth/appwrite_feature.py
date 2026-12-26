"""The Appwrite connection: its last check, and a nightly copy of Hearth's data in a private bucket there.

A copy is one zip: Hearth's own backup file (settings without keys, rules, memories, what it has learnt) and hearth.db
(readings, plans, decisions). Together they bring a home back on a new machine. Copies are sent only when the owner
turns that on; bringing one back is always asked for by a person, and a local backup is written first."""

from __future__ import annotations

import asyncio
import json
import logging
import sqlite3
import tempfile
import zipfile
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from homeassistant.helpers.event import async_track_time_change
from homeassistant.util import dt as dt_util

from . import appwrite, mirror, repair
from .const import APPWRITE_KEYS, CONF_AW_BACKUP, CONF_AW_KEY, CONF_AW_PROJECT, CONF_AW_URL
from .feature import Feature

_LOGGER = logging.getLogger(__name__)
KEEP = 14
FROM_HOUR = 3                  # after the local nightly copy; a missed or failed one is tried again every hour
LATE = timedelta(days=3)       # no good copy for this long is worth a message
JSON_NAME, DB_NAME = "hearth.json", "hearth.db"


def pack(path: Path, payload: dict[str, Any], database: Path) -> None:
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as out:
        out.writestr(JSON_NAME, json.dumps(payload, default=str))
        out.write(database, DB_NAME)


def unpack(path: Path, folder: Path) -> dict[str, Any]:
    """The backup inside a copy, checked whole before anything at home changes."""
    try:
        with zipfile.ZipFile(path) as copy:
            if sorted(copy.namelist()) != sorted((JSON_NAME, DB_NAME)) or sum(i.file_size for i in copy.infolist()) > 4 * appwrite.MAX_COPY:
                raise appwrite.Fault("storage", "That file is not one of Hearth's copies. Nothing was changed.")
            payload = json.loads(copy.read(JSON_NAME))
            copy.extract(DB_NAME, folder)
        if not isinstance(payload["data"], dict) or not isinstance(payload["options"], dict):
            raise ValueError
    except (zipfile.BadZipFile, KeyError, ValueError, TypeError):
        raise appwrite.Fault("storage", "That copy is damaged. Nothing was changed.") from None
    return payload


def made_at(copy_id: str) -> str:
    return datetime.strptime(copy_id, "hearth-%Y%m%d-%H%M%S").replace(tzinfo=dt_util.UTC).isoformat()


class AppwriteLink(Feature):
    name = "appwrite"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.last: dict[str, Any] | None = None
        self.copy: dict[str, Any] = {}      # {"at", "size", "kept"} of the last good copy, "since" when copies were turned on
        self.copy_error = ""
        self._lock = asyncio.Lock()

    def load(self, data: dict[str, Any] | None) -> None:
        d = data or {}
        same = d.get("for") == self._target()  # another server: old news
        self.last = d["last"] if same and isinstance(d.get("last"), dict) else None
        self.copy = dict(d["copy"]) if same and isinstance(d.get("copy"), dict) else {}

    def dump(self) -> dict[str, Any]:
        return {"last": self.last, "for": self._target(), "copy": self.copy}

    async def start(self) -> None:
        self._unsubs.append(async_track_time_change(self.hass, self._hourly, minute=24, second=10))
        if self.configured() and self.last is None:  # just set up: have an answer ready before anyone asks
            self.hass.async_create_background_task(self.check(), "hearth_appwrite_check")

    def _target(self) -> str:
        o = self.brain.opts
        return f"{o.get(CONF_AW_URL) or ''}|{o.get(CONF_AW_PROJECT) or ''}"

    def configured(self) -> bool:
        return all(self.brain.opts.get(k) for k in (CONF_AW_URL, CONF_AW_PROJECT, CONF_AW_KEY))

    def backing_up(self) -> bool:
        return self.configured() and bool(self.brain.opts.get(CONF_AW_BACKUP))

    async def check(self) -> dict[str, Any]:
        self.last = await appwrite.check(self.hass, self.brain.opts)
        self.brain.save()
        return self.status()

    # ---- copies going out -----------------------------------------------------------
    async def _hourly(self, _now: datetime) -> None:
        if not self.backing_up() or self._lock.locked():
            return
        now = dt_util.now()
        self.copy.setdefault("since", now.isoformat(timespec="seconds"))
        last = dt_util.parse_datetime(self.copy.get("at") or "")
        if last is None or (now.hour >= FROM_HOUR and dt_util.as_local(last).date() < now.date()):
            try:
                await self.send()
            except appwrite.Fault as fault:
                _LOGGER.warning("The copy to Appwrite failed: %s", fault.text)

    async def send(self) -> dict[str, Any]:
        """Make a fresh copy, store it, then drop the oldest beyond the ones kept."""
        async with self._lock:
            try:
                client = appwrite.Client(self.hass, self.brain.opts)
                await client.ensure_bucket()
                if not await self.brain.database.copy_now():
                    raise appwrite.Fault("storage", "Hearth's own database could not be copied, so nothing was sent.")
                payload, copy_id = self.brain.backup.payload(), dt_util.utcnow().strftime("hearth-%Y%m%d-%H%M%S")
                folder = await self.hass.async_add_executor_job(tempfile.TemporaryDirectory)
                try:
                    path = Path(folder.name) / "copy.zip"
                    await self.hass.async_add_executor_job(pack, path, payload, self.brain.database.db.copy)
                    size = await client.upload(copy_id, path)
                finally:
                    await self.hass.async_add_executor_job(folder.cleanup)
                self.copy = {**self.copy, "at": made_at(copy_id), "size": size}
                self.copy_error = ""
                kept = await client.copies()
                for old in kept[KEEP:]:
                    await client.delete(old["id"])
                self.copy["kept"] = min(len(kept), KEEP)
            except appwrite.Fault as fault:
                self.copy_error = fault.text
                raise
            except OSError as err:
                self.copy_error = f"The copy could not be made: {err.strerror or type(err).__name__}."
                raise appwrite.Fault("storage", self.copy_error) from None
            finally:
                self.brain.save()
        return self.status()

    # ---- copies coming back -----------------------------------------------------------
    async def newest(self) -> dict[str, Any] | None:
        copies = await appwrite.Client(self.hass, self.brain.opts).copies()
        return {**copies[0], "at": made_at(copies[0]["id"])} if copies else None

    async def restore(self, copy_id: str) -> str:
        """Bring one copy back. Everything is downloaded and checked first; then a local backup; only then the change."""
        async with self._lock:
            brain, entry = self.brain, self.brain.entry
            folder = await self.hass.async_add_executor_job(tempfile.TemporaryDirectory)
            try:
                path = Path(folder.name) / "copy.zip"
                await appwrite.Client(self.hass, brain.opts).download(copy_id, path)
                payload = await self.hass.async_add_executor_job(unpack, path, Path(folder.name))
                await brain.backup.create()
                try:
                    await brain.database.adopt(Path(folder.name) / DB_NAME)
                except (sqlite3.Error, RuntimeError, OSError):
                    raise appwrite.Fault("storage", "The readings in that copy can't be used, so nothing else was changed.") from None
                await brain.import_data(payload["data"])
                await brain.store.async_save(brain._data())  # on disk before the settings below restart Hearth
            finally:
                await self.hass.async_add_executor_job(folder.cleanup)
            brain.log("backup", f"Restored the copy from {dt_util.as_local(dt_util.parse_datetime(made_at(copy_id))):%d %b %H:%M}")
            await brain.store.async_save(brain._data())
            keep = {k: v for k, v in entry.options.items() if k in APPWRITE_KEYS}
            self.hass.config_entries.async_update_entry(entry, options={**entry.options, **mirror.no_secrets(payload["options"]), **keep})
        return "Restored. Hearth is restarting with those settings."

    async def old_rates(self) -> tuple[dict[str, float], str] | None:
        """Your rates from the newest copy that still holds real ones, and when it was made. Nothing is changed."""
        client = appwrite.Client(self.hass, self.brain.opts)
        for copy in (await client.copies())[:KEEP]:
            folder = await self.hass.async_add_executor_job(tempfile.TemporaryDirectory)
            try:
                path = Path(folder.name) / "copy.zip"
                try:
                    await client.download(copy["id"], path)
                    payload = await self.hass.async_add_executor_job(unpack, path, Path(folder.name))
                except appwrite.Fault:
                    continue
                if found := repair.saved_rates(payload["options"]):
                    return found, made_at(copy["id"])
            finally:
                await self.hass.async_add_executor_job(folder.cleanup)
        return None

    # ---- for the panel ------------------------------------------------------------------
    def overdue(self) -> str:
        """Why there has been no good copy for days, or nothing."""
        since = dt_util.parse_datetime(self.copy.get("at") or self.copy.get("since") or "")
        return (self.copy_error or "No copy has arrived.") if self.backing_up() and since and dt_util.utcnow() - since > LATE else ""

    def status(self) -> dict[str, Any]:
        """The key itself never leaves the settings."""
        on = self.configured()
        return {"configured": on, "host": urlsplit(str(self.brain.opts.get(CONF_AW_URL) or "")).netloc, "last": self.last if on else None,
                "backup": self.backing_up(), "copy": {k: self.copy.get(k) for k in ("at", "size", "kept")} if on else {},
                "copy_error": self.copy_error if on else "", "log": self.brain.appwrite_log.status()}
