"""Finds bills in the home's own calendars and to-do lists, and says so the evening before one is due."""

from __future__ import annotations

import logging
from datetime import datetime, time, timedelta
from typing import Any

from homeassistant.helpers.event import (
    async_call_later,
    async_track_time_change,
    async_track_time_interval,
)
from homeassistant.util import dt as dt_util

from . import money
from .feature import Feature

_LOGGER = logging.getLogger(__name__)
REMIND = time(18, 45)
REFRESH = timedelta(minutes=30)


class Money(Feature):
    name = "money"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.bills: list[dict[str, Any]] = []

    def status(self) -> dict[str, Any]:
        return money.summary(self.bills, dt_util.now().date())

    async def start(self) -> None:
        self._unsubs.append(async_call_later(self.hass, 60, self._tick))  # calendars load after Hearth
        self._unsubs.append(async_track_time_interval(self.hass, self._tick, REFRESH))
        self._unsubs.append(async_track_time_change(self.hass, self._evening, hour=REMIND.hour, minute=REMIND.minute, second=0))

    async def _tick(self, _now: datetime) -> None:
        await self.refresh()

    async def _evening(self, _now: datetime) -> None:
        await self.refresh()
        await self.remind()

    async def _ask(self, domain: str, service: str, entity_id: str, **data) -> dict[str, Any] | None:
        """One source at a time, so a calendar that is down does not hide the others."""
        try:
            res = await self.hass.services.async_call(domain, service, {"entity_id": entity_id, **data},
                                                      blocking=True, return_response=True)
        except Exception as err:
            _LOGGER.debug("Bills: %s not read: %s", entity_id, err)
            return None
        return (res or {}).get(entity_id) or {}

    async def refresh(self) -> None:
        start = dt_util.start_of_local_day()
        end = start + timedelta(days=money.DAYS_AHEAD + 1)
        rows: list[dict[str, Any]] = []
        asked = answered = 0
        for st in self.hass.states.async_all(("calendar", "todo")):
            source = f"{st.entity_id.split('.', 1)[1]} {st.name}"
            asked += 1
            if st.domain == "calendar":
                got = await self._ask("calendar", "get_events", st.entity_id,
                                      start_date_time=start.isoformat(), end_date_time=end.isoformat())
                rows += [{"title": e.get("summary"), "note": e.get("description"), "when": e.get("start"), "source": source}
                         for e in (got or {}).get("events", [])]
            else:
                got = await self._ask("todo", "get_items", st.entity_id, status=["needs_action"])
                rows += [{"title": i.get("summary"), "note": i.get("description"), "when": i.get("due"), "source": source}
                         for i in (got or {}).get("items", [])]
            answered += got is not None
        if asked and not answered:
            return  # everything is down: keep the last good list
        self.bills = money.collect(rows)

    async def remind(self) -> bool:
        text = money.reminder(self.bills, dt_util.now().date())
        return bool(text) and await self.brain.speaker.push(text, title="Bill due")
