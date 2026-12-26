"""Keeps Hearth's database in Appwrite in step with hearth.db, by itself, once Appwrite is connected.

Every five minutes, a little after hearth.db has been written, whatever is new goes out. A first run sends the past too, a
few thousand rows at a time, so a long history arrives over some hours without anyone asking. Nothing here is typed in:
the database and tables are made when missing, and a fault (no permission, server away) is shown and tried again."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta
from typing import Any

from homeassistant.helpers.event import async_track_time_change
from homeassistant.util import dt as dt_util

from . import appwrite, appwrite_db
from .feature import Feature

_LOGGER = logging.getLogger(__name__)
PAGE = appwrite_db.PAGE
SMALL_EVERY = timedelta(hours=1)
WAIT = timedelta(seconds=45)  # new columns take a moment to become usable


class AppwriteLog(Feature):
    name = "appwrite_log"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.marks: dict[str, int] = {}
        self.hashes: dict[str, str] = {}      # small tables as last sent, to send them only when they changed
        self.made: set[str] = set()           # tables known to exist on this server
        self.sent = 0
        self.at = ""
        self.error = ""
        self._server = ""
        self._small_at: datetime | None = None
        self._blocked_until: datetime | None = None
        self._lock = asyncio.Lock()

    def load(self, data: dict[str, Any] | None) -> None:
        d = data or {}
        if d.get("for") == self.brain.appwrite._target():   # another server starts again from nothing
            self.marks = {k: int(v) for k, v in (d.get("marks") or {}).items() if k in appwrite_db.LONG}
            self.sent, self.at = int(d.get("sent") or 0), str(d.get("at") or "")

    def dump(self) -> dict[str, Any]:
        return {"for": self.brain.appwrite._target(), "marks": self.marks, "sent": self.sent, "at": self.at}

    async def start(self) -> None:
        self._unsubs.append(async_track_time_change(self.hass, self._tick, minute=range(2, 60, 5), second=50))

    def on(self) -> bool:
        return self.brain.appwrite.configured() and self.brain.database._ready

    async def _tick(self, _now: datetime) -> None:
        if self.on() and not self._lock.locked():
            await self.sync()

    async def sync(self) -> bool:
        """One pass. True when everything due went out."""
        async with self._lock:
            now = dt_util.utcnow()
            if self._blocked_until and now < self._blocked_until:
                return False
            try:
                client = appwrite.Client(self.hass, self.brain.opts)
                await self._tables(client)
                sent = await self._small(client, now)
                for table in appwrite_db.LONG:
                    sent += await self._long(client, table)
            except appwrite.Fault as fault:
                self.error = (fault.text + (f" ({fault.detail})" if fault.detail else ""))[:240]
                if fault.kind in ("attribute_not_available", "column_not_available") or "not available" in fault.detail.lower():
                    self._blocked_until = now + WAIT           # columns still being made: not a fault worth showing
                    self.error = ""
                else:
                    _LOGGER.warning("Hearth's database in Appwrite could not be updated: %s", self.error)
                return False
            except Exception as err:
                self.error = f"{type(err).__name__}: {err}"[:200]
                _LOGGER.warning("Hearth's database in Appwrite could not be updated: %s", self.error, exc_info=True)
                return False
            finally:
                self.brain.save()
            self.error = ""
            self.sent += sent
            self.at = dt_util.now().isoformat(timespec="seconds")
            return True

    async def _tables(self, client: appwrite.Client) -> None:
        if len(self.made) == len(appwrite_db.TABLES):
            return
        await client.ensure_database()
        for table in appwrite_db.TABLES:
            if table in self.made:
                continue
            cols = appwrite_db.columns_of(table, await self.hass.async_add_executor_job(self.brain.database.db.columns, table))
            if await client.ensure_table(table, cols):
                self._blocked_until = dt_util.utcnow() + WAIT
            self.made.add(table)

    async def _small(self, client: appwrite.Client, now: datetime) -> int:
        if self._small_at and now - self._small_at < SMALL_EVERY:
            return 0
        sent = 0
        for table in appwrite_db.SMALL:
            rows = await self.hass.async_add_executor_job(self.brain.database.db.pull, f"SELECT * FROM {table}")
            fingerprint = repr(sorted(map(repr, rows)))
            if rows and self.hashes.get(table) != fingerprint:
                await client.upsert(table, [appwrite_db.prepare(table, r) for r in rows])
                sent += len(rows)
            self.hashes[table] = fingerprint
        self._small_at = now
        return sent

    async def _long(self, client: appwrite.Client, table: str) -> int:
        mark = self.marks.get(table, 0)
        _, sql, _ = appwrite_db.LONG[table]
        rows = await self.hass.async_add_executor_job(self.brain.database.db.pull, sql, (mark, PAGE))
        if rows:
            await client.upsert(table, [appwrite_db.prepare(table, r) for r in rows])
            self.marks[table] = appwrite_db.next_mark(table, rows, mark)
        return len(rows)

    def status(self) -> dict[str, Any]:
        return {"on": self.on(), "tables": len(self.made), "sent": self.sent, "at": self.at, "error": self.error if self.brain.appwrite.configured() else ""}
