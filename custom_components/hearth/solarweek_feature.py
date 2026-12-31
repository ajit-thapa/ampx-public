"""Keeps the seven day solar forecast fresh, from whatever the forecast integration already offers."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any

from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.util import dt as dt_util

from . import solarweek
from .const import CONF_BATTERY_KWH, CONF_RESERVE
from .feature import Feature

_LOGGER = logging.getLogger(__name__)
REFRESH = timedelta(minutes=30)
SOLCAST = ("solcast_solar", "query_forecast_data")


class SolarWeek(Feature):
    name = "solar_week"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.days: list[dict[str, Any]] = []
        self.left: float | None = None

    async def start(self) -> None:
        self._unsubs.append(async_call_later(self.hass, 90, self._tick))  # Solcast loads after Hearth
        self._unsubs.append(async_track_time_interval(self.hass, self._tick, REFRESH))

    async def _tick(self, _now: datetime) -> None:
        await self.refresh()

    async def refresh(self) -> None:
        now = dt_util.now()
        days, left = await self._solcast(now)
        if not days:
            days, left = self._sensors(now), None
        load = solarweek.typical_load(self.brain.history.daily(30))
        capacity = float(self.brain.opts.get(CONF_BATTERY_KWH) or 0)
        usable = capacity * (1 - float(self.brain.opts.get(CONF_RESERVE) or 0) / 100)
        solarweek.mark_fills(days, load, usable, now.date())
        self.days, self.left = days, left

    async def _solcast(self, now: datetime) -> tuple[list[dict[str, Any]], float | None]:
        """Solcast answers for the whole week without its day 3 to 7 sensors being switched on."""
        if not self.hass.services.has_service(*SOLCAST):
            return [], None
        start = dt_util.start_of_local_day()
        try:
            res = await self.hass.services.async_call(
                *SOLCAST, {"start_date_time": start.isoformat(),
                           "end_date_time": (start + timedelta(days=solarweek.DAYS)).isoformat()},
                blocking=True, return_response=True)
        except Exception as err:  # a shorter forecast than asked raises too
            _LOGGER.debug("Solar week: Solcast not read: %s", err)
            return [], None
        return solarweek.roll((res or {}).get("data") or [], now, self.brain.solar.factor or 1.0)

    def _sensors(self, now: datetime) -> list[dict[str, Any]]:
        """Any other provider: the today and tomorrow figures Hearth already reads."""
        values = (self.brain.solar.today(), self.brain.solar.tomorrow())
        return [{"date": (now.date() + timedelta(days=i)).isoformat(), "kwh": round(v, 1), "low": None}
                for i, v in enumerate(values) if v is not None]

    def status(self) -> dict[str, Any]:
        today = dt_util.now().date().isoformat()
        return {"days": [d for d in self.days if d["date"] >= today], "left": self.left}
