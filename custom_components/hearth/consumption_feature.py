"""Consumption feature: keep the seeded daily load history, fit the house-needs model on demand."""

from __future__ import annotations

from typing import Any

from homeassistant.helpers.event import async_track_time_change
from homeassistant.util import dt as dt_util

from . import consumption_analysis, load_model
from .analysis import kwh as valid_kwh
from .const import CONF_ST_DAY_LOAD, CONF_WEATHER
from .feature import Feature

KEEP_DAYS = 180
MIN_DAYS = 14


class Consumption(Feature):
    name = "consumption"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.days: dict[str, dict[str, float]] = {}  # YYYY-MM-DD -> {temp_c, kwh}
        self.hour_shape: list[float] = [0.0] * 24
        self._temps: list[float] = []  # today's hourly outdoor samples

    def _history_days(self) -> int:
        hist = getattr(self.brain, "history", None)
        return hist.keep_days() if hist else 0

    def load(self, data) -> None:
        data = data or {}
        self.days = data.get("days", {}) or {}
        self.hour_shape = data.get("hour_shape") or [0.0] * 24

    def dump(self) -> dict[str, Any]:
        keys = sorted(self.days)[-max(KEEP_DAYS, self._history_days()):]
        return {"days": {k: self.days[k] for k in keys}, "hour_shape": self.hour_shape}

    async def start(self) -> None:
        # sample outdoor temperature hourly, record the day's use and mean temperature just before midnight
        self._unsubs.append(async_track_time_change(self.hass, self._sample, minute=5, second=0))
        self._unsubs.append(async_track_time_change(self.hass, self._record_today, hour=23, minute=57, second=0))

    def _outdoor_c(self) -> float | None:
        st = self.hass.states.get(self.brain.opts.get(CONF_WEATHER) or "")
        try:
            v = float(st.attributes.get("temperature")) if st else None
        except (TypeError, ValueError):
            return None
        if v is not None and "F" in str(st.attributes.get("temperature_unit") or "").upper():
            v = (v - 32) * 5 / 9
        return v

    async def _sample(self, _now=None) -> None:
        t = self._outdoor_c()
        if t is not None:
            self._temps.append(t)

    async def _record_today(self, now=None) -> None:
        st = self.hass.states.get(self.brain.opts.get(CONF_ST_DAY_LOAD) or "")
        try:
            used = float(st.state) if st else None
        except (TypeError, ValueError):
            used = None
        temps, self._temps = self._temps, []
        if used is None or not temps:
            return
        self.record_day((now or dt_util.now()).date().isoformat(), kwh=used, temp_c=sum(temps) / len(temps))
        self.refresh_shape()
        self.brain.save()

    def record_day(self, day: str, *, kwh: float, temp_c: float) -> bool:
        """Store one day's house use against its mean outdoor temperature; junk is ignored."""
        try:
            self.days[day] = {"temp_c": round(float(temp_c), 2), "kwh": round(valid_kwh(kwh), 2)}
        except ValueError:
            return False
        if self.days[day]["temp_c"] != self.days[day]["temp_c"]:  # NaN
            del self.days[day]
            return False
        return True

    def seed(self, temp_rows: list[dict], load_rows: list[dict], *, slot_h: float) -> int:
        """Merge recorder rows ({t, v}) into the history. Returns the number of days held."""
        days, shape = load_model.bucket_days(temp_rows, load_rows, slot_h=slot_h)
        for d in days:
            self.days[d["d"]] = {"temp_c": round(d["temp_c"], 2), "kwh": round(d["kwh"], 2)}
        if any(shape):
            self.hour_shape = [round(x, 4) for x in shape]
        return len(self.days)

    def refresh_shape(self) -> bool:
        """Take the hour-of-day shape from the real hourly history once it covers two weeks; it beats a seeded guess."""
        hist = self.brain.history
        if hist.covers_days() < MIN_DAYS:
            return False
        shape = hist.hour_profile()
        if not any(shape):
            return False
        self.hour_shape = [round(x, 4) for x in shape]
        return True

    def _series(self) -> list[dict[str, float]]:
        return [self.days[k] for k in sorted(self.days)]

    def status(self) -> dict[str, Any]:
        n = len(self.days)
        return {"days": n, "need": MIN_DAYS, "ready": self.model() is not None}

    def model(self) -> load_model.Model | None:
        series = self._series()
        if len(series) < MIN_DAYS:
            return None
        try:
            return load_model.fit_degree_day(series)
        except ValueError:
            return None

    def report(self, now_temp: float) -> dict[str, Any] | None:
        model = self.model()
        if model is None:
            return None
        series = self._series()
        recent = series[-30:]
        last_month = sum(d["kwh"] for d in recent) / len(recent)
        out = consumption_analysis.report(series, model, now_temp, last_month)
        out["days"] = len(series)
        return out
