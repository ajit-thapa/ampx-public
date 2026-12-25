"""Keeps hearth.db in step with what Hearth holds. Writes only: nothing in Hearth reads from it yet."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from homeassistant.helpers.event import async_call_later, async_track_time_change
from homeassistant.util import dt as dt_util

from . import mirror
from .database import Database
from .feature import Feature

_LOGGER = logging.getLogger(__name__)
FIRST_AFTER = 60              # let the other integrations bring their sensors up first
FULL_EVERY = timedelta(hours=1)
WORRY_AFTER = 3               # failed writes in a row before a person hears of it


class HearthDatabase(Feature):
    name = "database"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.db = Database(*self.paths())
        self.info: dict[str, Any] = {}
        self.error = ""
        self.fails = 0
        self._ready = False
        self._full_at: datetime | None = None
        self._known: dict[int, tuple] = {}
        self._lock = asyncio.Lock()

    def paths(self) -> tuple[Path, Path]:
        # never inside <config>/hearth/: that folder is served over http without a login
        return Path(self.hass.config.path("hearth.db")), Path(self.hass.config.path("hearth_backups", "hearth.db"))

    async def start(self) -> None:
        self._full_at = None
        self._unsubs.append(async_call_later(self.hass, FIRST_AFTER, self._tick))
        self._unsubs.append(async_track_time_change(self.hass, self._tick, minute=range(0, 60, 5), second=20))
        self._unsubs.append(async_track_time_change(self.hass, self._nightly, hour=3, minute=12, second=40))

    async def _tick(self, _now: datetime) -> None:
        await self.sync()

    async def sync(self, everything: bool = False) -> bool:
        """Write what is new; once an hour write and compare everything. True when it landed."""
        async with self._lock:
            now = dt_util.now()
            try:
                if not self._ready:
                    done = await self.hass.async_add_executor_job(self.db.prepare, now.strftime("%Y%m%d-%H%M%S"))
                    self._ready = True
                    if done in ("restored", "rebuilt"):
                        self.brain.log("database", "hearth.db was damaged: " + (
                            "put back from last night's copy" if done == "restored" else "started a new one") + ", the damaged file was kept")
                if everything or self._full_at is None or now - self._full_at >= FULL_EVERY:
                    batch, want = mirror.full(self.brain, now, self._known), mirror.expected(self.brain)

                    def work() -> dict[str, Any]:
                        self.db.write(batch)
                        return self.db.check(want)

                    self.info = await self.hass.async_add_executor_job(work)
                    self._known.update({r[1]: r for r in batch["readings"] if r[0] == "hour"})
                    self._full_at = now
                    if self.info["off"]:
                        _LOGGER.warning("hearth.db differs from the JSON files: %s", "; ".join(self.info["off"]))
                        self._known.clear()  # send every hour again next time
                else:
                    await self.hass.async_add_executor_job(self.db.write, mirror.light(self.brain, now))
            except Exception as err:  # the JSON files still hold everything, so Hearth carries on
                self.fails += 1
                self.error = f"{type(err).__name__}: {err}"[:200]
                self._ready, self._full_at = False, None
                self._known.clear()
                if self.fails in (1, WORRY_AFTER):
                    _LOGGER.warning("hearth.db could not be written: %s", self.error)
                return False
            self.fails, self.error = 0, ""
            self.info["at"] = now.isoformat(timespec="seconds")
            return True

    async def _nightly(self, _now: datetime) -> None:
        await self.copy_now()

    async def adopt(self, other: Path) -> None:
        """Bring back a restored copy, and fill the hours the older history file is missing."""
        history, now = self.brain.history, dt_util.now()
        if not self._ready and not await self.sync():
            raise OSError(self.error)
        async with self._lock:
            rows = await self.hass.async_add_executor_job(self.db.adopt, other, now.strftime("%Y%m%d-%H%M%S"))
            self._known.clear()
            self._full_at = None
        first = now.timestamp() - history.keep_days() * 86400
        for row in rows:
            if row[0] >= first:
                history.rows.setdefault(row[0], row)
        await history.store.async_save(history._dump())

    async def copy_now(self) -> bool:
        """Bring the database up to date and refresh the copy beside the backups."""
        if not await self.sync(everything=True):
            return False
        now = dt_util.now()
        async with self._lock:
            try:
                await self.hass.async_add_executor_job(self.db.nightly, int(now.timestamp()), now.date().isoformat())
            except Exception:
                _LOGGER.warning("The nightly copy of hearth.db failed", exc_info=True)
                return False
        return True

    def status(self) -> dict[str, Any]:
        rows = self.info.get("rows") or {}
        return {"at": self.info.get("at"), "readings": rows.get("reading", 0), "rows": sum(rows.values()), "size": self.info.get("size", 0),
                "off": list(self.info.get("off") or []), "error": self.error if self.fails >= WORRY_AFTER else ""}
