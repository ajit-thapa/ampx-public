"""Rates that look after themselves: read from the retailer's sensors, filled from the newest saved copy, never typed.

Sources, best first: the retailer's own sensors (peak rate, daily supply charge), then a local backup, then the copy in
Appwrite. Only prices still at Hearth's examples are filled from a copy; the sensors keep following the bill."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any

from homeassistant.core import CoreState
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.util import dt as dt_util

from . import appwrite, rates
from .feature import Feature

_LOGGER = logging.getLogger(__name__)
EVERY = timedelta(minutes=10)
SETTLE = timedelta(minutes=3)       # other integrations are still coming up after a start
COPY_EVERY = timedelta(hours=6)     # how often a copy is fetched while something still looks like an example


class Rates(Feature):
    name = "rates"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.last: dict[str, Any] = {}      # {"at", "text", "source"} of the newest change
        self._ready: datetime | None = None
        self._tried: datetime | None = None
        self._busy = False

    def load(self, data: dict[str, Any] | None) -> None:
        self.last = dict((data or {}).get("last") or {})

    def dump(self) -> dict[str, Any]:
        return {"last": self.last}

    async def start(self) -> None:
        self._ready = dt_util.utcnow() + SETTLE
        self._unsubs.append(async_track_time_interval(self.hass, self._tick, EVERY))
        self._unsubs.append(async_call_later(self.hass, SETTLE + timedelta(seconds=5), self._tick))  # the first pass after a start waits for nobody

    async def _tick(self, _now: datetime) -> None:
        if self.hass.state is not CoreState.running or self._busy:
            return
        if self._ready and dt_util.utcnow() < self._ready:
            return
        self._busy = True
        try:
            await self.sync()
        except Exception:
            _LOGGER.warning("Following the rates failed", exc_info=True)
        finally:
            self._busy = False

    def sensors(self) -> dict[str, float]:
        return rates.from_sensors(
            (s.entity_id, s.state, str(s.attributes.get("unit_of_measurement") or ""))
            for s in self.hass.states.async_all("sensor"))

    async def saved(self, want: dict[str, float], opts: dict[str, Any]) -> tuple[dict[str, float], str]:
        """Rates from a copy, only when a price is still an example that the sensors do not cover."""
        from .const import DEFAULTS
        from .repair import FEED_KEYS, IMPORT_KEYS

        left = [k for k in (*IMPORT_KEYS, *FEED_KEYS, "supply_charge") if k not in want
                and abs(float(opts.get(k, DEFAULTS[k])) - float(DEFAULTS[k])) <= rates.SAME]
        now = dt_util.utcnow()
        if not left or (self._tried and now - self._tried < COPY_EVERY):
            return {}, ""
        self._tried = now
        if found := await self.brain.backup.old_rates():
            return found[0], f"the backup of {found[1]}"
        if self.brain.appwrite.configured():
            try:
                if found := await self.brain.appwrite.old_rates():
                    return found[0], f"the Appwrite copy of {dt_util.as_local(dt_util.parse_datetime(found[1])):%d %b}"
            except appwrite.Fault as fault:
                _LOGGER.warning("Could not read rates from the Appwrite copy: %s", fault.text)
        return {}, ""

    async def sync(self) -> dict[str, float]:
        """One pass. Returns what was changed."""
        opts = {**self.brain.entry.data, **self.brain.entry.options}
        found = self.sensors()
        saved, where = await self.saved(self._covered(opts, found), opts)
        changes = rates.wanted(opts, found, saved, dt_util.now().month)
        if not changes:
            return {}
        source = " and ".join(p for p in ("your tariff sensors" if found else "", where if saved else "") if p)
        text = f"Rates set from {source}: {rates.words(changes)}"
        self.last = {"at": dt_util.now().isoformat(timespec="seconds"), "text": text}
        self.brain.repair._note("fixed", text, tell=True)
        self.brain.save()
        self.hass.config_entries.async_update_entry(self.brain.entry, options={**self.brain.entry.options, **changes})  # reloads Hearth
        return changes

    @staticmethod
    def _covered(opts: dict[str, Any], found: dict[str, float]) -> dict[str, float]:
        """The keys the sensors already settle, so a copy is not asked about them."""
        out: dict[str, float] = {}
        if "supply" in found:
            out["supply_charge"] = found["supply"]
        if "peak" in found:
            out["rate_high_peak"] = out["rate_low_peak"] = found["peak"]
        return out

    def status(self) -> dict[str, Any]:
        return {"last": self.last, "sensors": self.sensors()}
