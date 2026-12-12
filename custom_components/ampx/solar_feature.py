"""Solar feature: record each day's forecast against what the panels actually made, learn the
rolling bias, and hand AmpX a corrected forecast to plan with."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from homeassistant.helpers.event import async_track_time_change
from homeassistant.util import dt as dt_util

from . import solar
from .const import (
    CONF_PV_AUTO_SCALE,
    CONF_PV_SCALE,
    CONF_PV_SOURCE,
    CONF_PV_TODAY,
    CONF_PV_TODAY_ALT,
    CONF_PV_TOMORROW,
    CONF_PV_TOMORROW_ALT,
    CONF_ST_DAY_PV,
)
from .feature import Feature

KEEP_DAYS = 45


class Solar(Feature):
    name = "solar"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.days: dict[str, dict[str, Any]] = {}  # key -> {forecast, actual}

    def load(self, data) -> None:
        self.days = (data or {}).get("days", {}) or {}

    def dump(self) -> dict[str, Any]:
        keys = sorted(self.days)[-KEEP_DAYS:]
        return {"days": {k: self.days[k] for k in keys}}

    async def start(self) -> None:
        # record the morning forecast, and the day's actual just before midnight
        self._unsubs.append(async_track_time_change(self.hass, self._record_forecast, hour=8, minute=0, second=0))
        self._unsubs.append(async_track_time_change(self.hass, self._record_actual, hour=23, minute=55, second=0))

    # ---- raw forecast reads ----------------------------------------------
    def _num(self, key: str) -> float | None:
        entity_id = self.brain.opts.get(key)
        if not entity_id:
            return None
        state = self.hass.states.get(entity_id)
        if state is None or state.state in ("unknown", "unavailable", "none", ""):
            return None
        try:
            return float(state.state)
        except (TypeError, ValueError):
            return None

    def _raw(self, primary_key: str, alt_key: str) -> float | None:
        src = self.brain.opts.get(CONF_PV_SOURCE) or "primary"
        primary, alt = self._num(primary_key), self._num(alt_key)
        if src == "alt":
            return alt if alt is not None else primary
        if src == "blend":
            return solar.blend([primary, alt], [1, 1])
        return primary

    def raw_today(self) -> float | None:
        return self._raw(CONF_PV_TODAY, CONF_PV_TODAY_ALT)

    def raw_tomorrow(self) -> float | None:
        return self._raw(CONF_PV_TOMORROW, CONF_PV_TOMORROW_ALT)

    # ---- the learned correction ------------------------------------------
    @property
    def factor(self) -> float | None:
        manual = float(self.brain.opts.get(CONF_PV_SCALE) or 0)
        if manual > 0:
            return round(manual, 3)
        if not self.brain.opts.get(CONF_PV_AUTO_SCALE, True):
            return None
        return solar.scale(self._history())

    def _history(self) -> list[solar.Day]:
        return [solar.Day(k, v.get("forecast"), v.get("actual")) for k, v in sorted(self.days.items())]

    def today(self) -> float | None:
        """Corrected forecast for today, for planning."""
        return solar.corrected(self.raw_today(), self.factor)

    def tomorrow(self) -> float | None:
        return solar.corrected(self.raw_tomorrow(), self.factor)

    # ---- daily recording -------------------------------------------------
    async def _record_forecast(self, now: datetime) -> None:
        raw = self.raw_today()
        if raw is None:
            return
        key = now.date().isoformat()
        self.days.setdefault(key, {})["forecast"] = round(raw, 2)
        self.brain.save()

    async def _record_actual(self, now: datetime) -> None:
        made = self._num(CONF_ST_DAY_PV)
        if made is None:
            return
        key = now.date().isoformat()
        self.days.setdefault(key, {})["actual"] = round(made, 2)
        self.brain.save()

    # ---- dashboard -------------------------------------------------------
    def snapshot(self) -> dict[str, Any]:
        hist = self._history()
        recent = [
            {"d": d.key, "forecast": d.forecast, "actual": d.actual}
            for d in hist if d.actual is not None
        ][-14:]
        factor = self.factor
        return {
            "source": self.brain.opts.get(CONF_PV_SOURCE) or "primary",
            "raw_today": self.raw_today(),
            "today": self.today(),
            "raw_tomorrow": self.raw_tomorrow(),
            "tomorrow": self.tomorrow(),
            "factor": factor,
            "auto": bool(self.brain.opts.get(CONF_PV_AUTO_SCALE, True)) and not float(self.brain.opts.get(CONF_PV_SCALE) or 0),
            "accuracy": solar.accuracy(hist),
            "days": recent,
        }
