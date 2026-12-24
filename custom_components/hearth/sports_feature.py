"""Sports tab: fetches fixtures, scores and tables, only while someone looks at the tab (see sports.py)."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta
from typing import Any

import aiohttp
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.util import dt as dt_util

from . import sports
from .const import CONF_SPORTS_TEAMS
from .feature import Feature

_LOGGER = logging.getLogger(__name__)
LIVE, CALM, TABLE = timedelta(seconds=60), timedelta(minutes=10), timedelta(hours=3)
BACK, AHEAD = timedelta(days=4), timedelta(days=10)
MAX_BYTES = 12_000_000


class Sports(Feature):
    name = "sports"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self._parts: dict[str, Any] = {}  # last good answer of each source, so one failure never empties the page
        self._failed: list[str] = []
        self._at: datetime | None = None
        self._tables: dict[str, tuple[datetime, list[dict[str, Any]]]] = {}
        self._lock = asyncio.Lock()

    @property
    def teams(self) -> list[str]:
        return [str(t) for t in self.brain.opts.get(CONF_SPORTS_TEAMS) or sports.DEFAULT_TEAMS]

    async def _get(self, path: str, params: dict[str, str] | None = None) -> Any:
        session = async_get_clientsession(self.hass)
        async with session.get(f"{sports.SITE}/{path}", params=params, timeout=aiohttp.ClientTimeout(total=15)) as resp:
            resp.raise_for_status()
            if (resp.content_length or 0) > MAX_BYTES:
                raise ValueError("answer too large")
            return await resp.json(content_type=None)

    async def _league(self, key: str, now: datetime) -> list[dict[str, Any]]:
        params = {"limit": "200"}
        if key not in sports.SEASONAL:
            params["dates"] = f"{now - BACK:%Y%m%d}-{now + AHEAD:%Y%m%d}"
        return sports.scoreboard(key, await self._get(f"site/v2/sports/{sports.COMPS[key][2]}/scoreboard", params), self.teams)

    async def _cricket(self) -> list[dict[str, Any]]:
        params = {"sport": "cricket", "region": (self.hass.config.country or "au").lower(), "tz": self.hass.config.time_zone}
        return sports.cricket(await self._get("personalized/v2/scoreboard/header", params), self.teams)

    async def _race(self) -> dict[str, Any] | None:
        return sports.race(await self._get("site/v2/sports/racing/f1/scoreboard"))

    def _fresh(self, now: datetime) -> bool:
        if self._at is None:
            return False
        soon = (now + timedelta(minutes=10)).timestamp()
        busy = any(e["state"] == "in" or (e["state"] == "pre" and datetime.fromisoformat(e["start"]).timestamp() < soon) for e in self._events())
        return now - self._at < (LIVE if busy else CALM)

    def _events(self) -> list[dict[str, Any]]:
        return [e for k, part in self._parts.items() if k != "f1" for e in part or []]

    async def overview(self) -> dict[str, Any]:
        """Every match in view, the race weekend, and which sources did not answer."""
        async with self._lock:
            now = dt_util.now()
            if not self._fresh(now):
                jobs = {**{k: self._league(k, now) for k in sports.COMPS}, "cricket": self._cricket(), "f1": self._race()}
                answers = await asyncio.gather(*jobs.values(), return_exceptions=True)
                self._failed = []
                for key, answer in zip(jobs, answers, strict=True):
                    if isinstance(answer, BaseException):
                        if isinstance(answer, asyncio.CancelledError):
                            raise answer
                        self._failed.append(key)
                        _LOGGER.debug("Sports source %s failed: %s", key, answer)
                    else:
                        self._parts[key] = answer
                self._at = now
            names = {**{k: v[1] for k, v in sports.COMPS.items()}, "cricket": "Cricket", "f1": "Formula 1"}
            return {
                "events": sports.order(self._events()), "race": self._parts.get("f1"), "teams": self.teams, "at": self._at.isoformat(),
                "failed": [names[k] for k in self._failed], "tables": list(sports.TABLES),
                "comps": [{"key": k, "sport": s, "name": n} for k, (s, n, _) in sports.COMPS.items()],
            }

    async def table(self, key: str) -> list[dict[str, Any]]:
        """One league table, kept for a few hours."""
        now = dt_util.now()
        held = self._tables.get(key)
        if held and now - held[0] < TABLE:
            return held[1]
        try:
            rows = sports.table(await self._get(f"v2/sports/{sports.COMPS[key][2]}/standings"), self.teams)
        except (aiohttp.ClientError, TimeoutError, ValueError):
            if held:
                return held[1]
            raise
        self._tables[key] = (now, rows)
        return rows
