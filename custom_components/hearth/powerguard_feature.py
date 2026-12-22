"""Grid and storm guard: outage alerts, storm hold, battery hold and the grid import limit.

Every 30 seconds it reads the grid status, the weather and the live flows, and carries out what
powerguard.py decides. Battery actions go through energy.py's own dispatch, tagged ``storm`` or
``hold_soc``, so the decision ladder's limits apply. In shadow mode it only shows and logs what it
would do; an outage alert is still sent, since it only tells.

The battery hold is the owner's own button, so it acts in shadow mode too (never in observe mode or
while the inverter's own schedule decides).
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any

from homeassistant.core import Event, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import (
    async_track_state_change_event,
    async_track_time_interval,
)
from homeassistant.util import dt as dt_util

from . import ev_control, ladder
from . import powerguard as pg
from .const import (
    CONF_GRID_STATUS,
    CONF_GUARD_MODE,
    CONF_IMPORT_LIMIT,
    CONF_MODE,
    CONF_OUTAGE_PAUSE,
    CONF_POWER,
    CONF_SOC,
    CONF_STORM_HOLD,
    CONF_STORM_TARGET,
    CONF_STORM_WARNING,
    CONF_WEATHER,
)
from .feature import Feature
from .tariff import PEAK

_LOGGER = logging.getLogger(__name__)
EVERY = timedelta(seconds=30)
OUTAGE_HOLD_S = 20          # the grid must read as out this long before it counts
CAP_HOLD_S = 30             # import must stay over the limit this long before anything is trimmed
CAP_KEEP = timedelta(minutes=10)   # a trimmed EV stays capped this long after the last time over
STORM_CLEAR = timedelta(minutes=60)  # the storm hold ends this long after the last stormy reading
FORECAST_EVERY = timedelta(minutes=30)
FORECAST_HOURS = 6
RETRY = timedelta(minutes=5)       # a storm or hold charge someone else stopped is restarted after this
HOLD_KW = 1.0               # a hold charges slowly: it only keeps the level


class PowerGuard(Feature):
    name = "powerguard"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.outage_since: datetime | None = None
        self.storm_active = False
        self.storm_last: datetime | None = None   # last stormy reading
        self.hold_until: datetime | None = None   # None with hold_on = until stopped
        self.hold_on = False
        self.ev_cap_a: float | None = None        # most amps the EV may draw while the import limit bites
        self.cap_until: datetime | None = None
        self.view: dict[str, Any] = {}
        self._gate = pg.Hysteresis(OUTAGE_HOLD_S)
        self._over = pg.Hysteresis(CAP_HOLD_S)
        self._forecast_storm = False
        self._forecast_at: datetime | None = None
        self._tried: dict[str, datetime] = {}
        self._said: set[str] = set()

    # persistence -----------------------------------------------------------
    def load(self, data) -> None:
        data = data or {}

        def when(key):
            v = data.get(key)
            return dt_util.parse_datetime(v) if v else None

        self.outage_since = when("outage_since")
        self.storm_active = bool(data.get("storm_active"))
        self.storm_last = when("storm_last")
        self.hold_on = bool(data.get("hold_on"))
        self.hold_until = when("hold_until")

    def dump(self) -> dict[str, Any]:
        def iso(v):
            return v.isoformat() if v else None

        return {"outage_since": iso(self.outage_since), "storm_active": self.storm_active,
                "storm_last": iso(self.storm_last), "hold_on": self.hold_on, "hold_until": iso(self.hold_until)}

    # lifecycle -------------------------------------------------------------
    async def start(self) -> None:
        if grid := self.brain.opts.get(CONF_GRID_STATUS):
            self._unsubs.append(async_track_state_change_event(self.hass, [grid], self._on_grid))
        self._unsubs.append(async_track_time_interval(self.hass, self._tick, EVERY))

    @callback
    def _on_grid(self, _event: Event) -> None:
        self.hass.async_create_task(self.run())

    async def _tick(self, _now=None) -> None:
        await self.run()

    # reads -----------------------------------------------------------------
    def mode(self) -> str:
        if self.brain.face():
            return "off"
        return str(self.brain.opts.get(CONF_GUARD_MODE) or "shadow")

    def acting(self) -> bool:
        return self.mode() == "auto" and not self.brain.observe()

    def grid_down(self) -> bool | None:
        entity_id = self.brain.opts.get(CONF_GRID_STATUS)
        state = self.hass.states.get(entity_id) if entity_id else None
        if state is None:
            return None
        return pg.grid_down(state.state, state.attributes.get("unit_of_measurement"),
                            state.attributes.get("device_class"))

    def in_outage(self) -> bool:
        return self.outage_since is not None

    def pauses(self) -> bool:
        """True while an outage pauses exports and EV charging."""
        return self.in_outage() and bool(self.brain.opts.get(CONF_OUTAGE_PAUSE, True)) and self.acting()

    def blocks(self, source: str, export: bool) -> str | None:
        """Why energy.py should not start a dispatch now, or None. The owner's own (MANUAL) always goes."""
        if source == ladder.MANUAL:
            return None
        if export and self.pauses():
            return "skipped: grid outage, exports paused"
        running = self.brain.energy.dispatch_source
        if running in (ladder.STORM, ladder.HOLD_SOC) and source != running:
            return "skipped: storm hold keeps the battery full" if running == ladder.STORM else "skipped: battery hold is on"
        return None

    def ev_cap(self, now: datetime | None = None) -> float | None:
        """Most amps the EV may draw right now, or None for no cap."""
        now = now or dt_util.now()
        if self.ev_cap_a is not None and self.cap_until and now < self.cap_until:
            return self.ev_cap_a
        return None

    def _state(self, key: str) -> str | None:
        entity_id = self.brain.opts.get(key)
        state = self.hass.states.get(entity_id) if entity_id else None
        return state.state if state is not None else None

    async def _forecast(self, now: datetime) -> bool:
        """Storm in the next few hours of the weather entity's hourly forecast. Refreshed every 30 min."""
        weather = self.brain.opts.get(CONF_WEATHER)
        if not weather:
            return False
        if self._forecast_at and now - self._forecast_at < FORECAST_EVERY:
            return self._forecast_storm
        self._forecast_at = now
        try:
            res = await self.hass.services.async_call("weather", "get_forecasts", {"entity_id": weather, "type": "hourly"},
                                                      blocking=True, return_response=True)
        except (HomeAssistantError, ValueError) as err:  # no hourly forecast from this provider
            _LOGGER.debug("Hourly forecast from %s: %s", weather, err)
            self._forecast_storm = False
            return False
        rows = ((res or {}).get(weather) or {}).get("forecast") or []
        until = now + timedelta(hours=FORECAST_HOURS)
        self._forecast_storm = any(
            pg.storm(r.get("condition")) for r in rows
            if (t := dt_util.parse_datetime(str(r.get("datetime") or ""))) is None or t <= until
        )
        return self._forecast_storm

    # the loop --------------------------------------------------------------
    async def run(self, now: datetime | None = None) -> None:
        now = now or dt_util.now()
        mode = self.mode()
        if mode == "off":
            self.view = {"mode": "off"}
            return
        acting = self.acting()
        energy = self.brain.energy
        soc = energy._num(CONF_SOC)
        live = self.brain.live_flows()
        notes: list[str] = []
        await self._outage(now, acting, soc, notes)
        if not self.in_outage():
            await self._storm(now, acting, soc, notes)
            await self._cap(now, acting, live, notes)
        await self._hold(now, soc, notes)
        self.view = {
            "mode": mode, "acting": acting, "soc": soc, "grid_kw": round(live["grid"], 2),
            "outage": self.outage_since.isoformat() if self.outage_since else None,
            "grid_known": self.grid_down() is not None,
            "storm": self.storm_active, "storm_hold": bool(self.brain.opts.get(CONF_STORM_HOLD, True)),
            "hold": self.hold_on, "hold_until": self.hold_until.isoformat() if self.hold_until else None,
            "import_limit": float(self.brain.opts.get(CONF_IMPORT_LIMIT) or 0),
            "ev_cap": self.ev_cap(now), "notes": notes, "at": now.isoformat(timespec="seconds"),
        }

    def _log(self, key: str, rule: str, action: str, reason: str, now: datetime, soc, observe: bool) -> None:
        if key in self._said:
            return
        self._said.add(key)
        self.brain.journal.add(rule, action, reason, now, soc=soc, observe=observe)

    # outage ----------------------------------------------------------------
    async def _outage(self, now: datetime, acting: bool, soc, notes: list[str]) -> None:
        down = self.grid_down()
        if down is None:
            return
        held = self._gate.held("down", bool(down), now.timestamp())
        if held and self.outage_since is None:
            self.outage_since = now
            self._said.discard("grid_back")
            pause = bool(self.brain.opts.get(CONF_OUTAGE_PAUSE, True))
            level = f" at {soc:.0f}%" if soc is not None else ""
            what = (" Hearth paused exports and EV charging." if acting and pause
                    else " Hearth would pause exports and EV charging (shadow mode)." if pause else "")
            self.brain.journal.add("outage", "alert", "grid outage: the house runs on the battery", now, soc=soc,
                                   observe=not acting)
            self.brain.log("energy", "grid outage")
            await self.brain.speaker.push(f"Grid outage: the house is on the battery{level}.{what}", title="Hearth energy")
            if acting and pause:
                await self._pause_all()
            self.brain.save()
        elif not down and self.outage_since is not None:
            mins = max(round((now - self.outage_since).total_seconds() / 60), 1)
            self.outage_since = None
            self.brain.journal.add("outage", "end", f"grid back after {mins} min", now, soc=soc, observe=not acting)
            self.brain.log("energy", f"grid back after {mins} min")
            await self.brain.speaker.push(f"Grid is back after {mins} min. Hearth is running as normal again.",
                                          title="Hearth energy")
            self.brain.save()
        if self.outage_since:
            notes.append("Grid outage: exports and EV charging paused" if self.pauses() else "Grid outage")

    async def _pause_all(self) -> None:
        energy = self.brain.energy
        await energy.stop(only_mode=ladder.DISCHARGE)
        if energy.dispatch_source in (ladder.STORM, ladder.HOLD_SOC, ladder.PLAN, ladder.AUTOPILOT, ladder.PRICE_RULE):
            await energy.stop(only_mode=ladder.CHARGE)  # the battery is for the house now
        self.storm_active = False
        ev = self.brain.sealion7
        car = ev.read_car()
        if car.charging and ev.enabled() and not ev.blocked():
            await ev._send(ev_control.STOP)

    # storm -----------------------------------------------------------------
    async def _storm(self, now: datetime, acting: bool, soc, notes: list[str]) -> None:
        o, energy = self.brain.opts, self.brain.energy
        if not o.get(CONF_STORM_HOLD, True):
            if self.storm_active:
                await self._end_storm(now, soc, acting)
            return
        stormy = pg.storm(self._state(CONF_WEATHER), self._state(CONF_STORM_WARNING)) or await self._forecast(now)
        if stormy:
            self.storm_last = now
        if self.storm_active and not stormy and self.storm_last and now - self.storm_last >= STORM_CLEAR:
            await self._end_storm(now, soc, acting)
            return
        if not stormy and not self.storm_active:
            return
        target = float(o.get(CONF_STORM_TARGET) or 100)
        if not self.storm_active:
            self.storm_active = True
            self._log("storm", ladder.STORM, ladder.TOPUP, f"storm forecast: filling the battery to {target:.0f}%",
                      now, soc, observe=not acting)
            self._said.discard("storm_end")
            if acting:
                await self.brain.speaker.push(
                    f"Storm forecast: Hearth is filling the battery to {target:.0f}% in case the power goes out.",
                    title="Hearth energy")
            self.brain.save()
        notes.append(f"Storm hold: battery to {target:.0f}%" + ("" if acting else " (would do)"))
        if not acting or self.hold_on:
            return
        if energy.tariff_now(now).period(now) == PEAK:
            notes.append("Peak rate: the storm charge waits for the peak to end")
            return
        if energy.dispatch_source == ladder.STORM and self._forced() == ladder.CHARGE:
            return
        if energy.dispatch_source not in (None, ladder.STORM, ladder.PLAN, ladder.AUTOPILOT):
            return  # the owner or a price rule runs the battery: leave it
        if not self._may_try("storm", now):
            return
        await energy.start_topup(force=True, target=target, source=ladder.STORM)

    async def _end_storm(self, now: datetime, soc, acting: bool) -> None:
        self.storm_active = False
        self._said.discard("storm")
        self._log("storm_end", ladder.STORM, "end", "storm passed: the battery goes back to normal", now, soc,
                  observe=not acting)
        if self.brain.energy.dispatch_source == ladder.STORM:
            await self.brain.energy.stop(only_mode=ladder.CHARGE)
        self.brain.save()

    # hold ------------------------------------------------------------------
    async def set_hold(self, on: bool, minutes: int | None = None) -> dict[str, Any]:
        """The owner's hold button: keep the battery at its level, until stopped or for ``minutes``."""
        energy, now = self.brain.energy, dt_util.now()
        if on:
            if self.brain.face():
                return {"ok": False, "message": "Not held: the inverter's own schedule decides."}
            if self.brain.observe():
                return {"ok": False, "message": "Not held: Hearth is in observe mode."}
            if self.in_outage():
                return {"ok": False, "message": "Not held: the grid is out and the house needs the battery."}
            soc = energy._num(CONF_SOC)
            if soc is None:
                return {"ok": False, "message": "Not held: the battery level is unknown."}
            result = await energy.start_topup(force=True, kw=HOLD_KW, target=round(soc), source=ladder.HOLD_SOC)
            if not str(result).startswith("started"):
                return {"ok": False, "message": f"Not held: {result}"}
            self.hold_on = True
            self.hold_until = now + timedelta(minutes=minutes) if minutes else None
            self.brain.journal.add(ladder.HOLD_SOC, ladder.HOLD, f"battery held at {soc:.0f}%", now, soc=soc)
            self.brain.save()
            until = f" until {self.hold_until:%H:%M}" if self.hold_until else " until you stop it"
            return {"ok": True, "message": f"Battery held at {soc:.0f}%{until}"}
        was = self.hold_on
        await self._end_hold(now, "stopped by you")
        return {"ok": True, "message": "Battery hold off" if was else "No hold running"}

    async def _end_hold(self, now: datetime, why: str) -> None:
        if not self.hold_on:
            return
        self.hold_on, self.hold_until = False, None
        if self.brain.energy.dispatch_source == ladder.HOLD_SOC:
            await self.brain.energy.stop(only_mode=ladder.CHARGE)
        self.brain.journal.add(ladder.HOLD_SOC, "end", f"battery hold ended: {why}", now)
        self.brain.save()

    async def _hold(self, now: datetime, soc, notes: list[str]) -> None:
        if not self.hold_on:
            return
        if self.in_outage():
            await self._end_hold(now, "grid outage")
            return
        if self.hold_until and now >= self.hold_until:
            await self._end_hold(now, "time is up")
            return
        energy = self.brain.energy
        if energy.dispatch_source != ladder.HOLD_SOC and self._forced() is None and self._may_try("hold", now) \
                and soc is not None and not self.brain.observe():
            await energy.start_topup(force=True, kw=HOLD_KW, target=round(soc), source=ladder.HOLD_SOC)
        notes.append("Battery hold on" + (f" until {self.hold_until:%H:%M}" if self.hold_until else ""))

    # import limit ----------------------------------------------------------
    async def _cap(self, now: datetime, acting: bool, live: dict[str, float], notes: list[str]) -> None:
        limit = float(self.brain.opts.get(CONF_IMPORT_LIMIT) or 0)
        if limit <= 0:
            self.ev_cap_a = self.cap_until = None
            return
        over = self._over.held("over", live["grid"] > limit, now.timestamp())
        if not over:
            return
        ev, energy = self.brain.sealion7, self.brain.energy
        charger = ev.charger()
        amps_now = ev.amps_now()
        topup = energy._num(CONF_POWER) if self._forced() == ladder.CHARGE else None
        trim = pg.import_cap(limit, live["grid"], ev_kw=live["ev"], ev_amps_now=amps_now, charger=charger,
                             topup_kw=topup)
        if trim is None:
            return
        notes.append(trim.reason[0].upper() + trim.reason[1:] + ("" if acting else " (would do)"))
        self._log(f"cap:{trim.ev_amps}:{trim.batt_kw}", "import_limit", "trim", trim.reason, now,
                  energy._num(CONF_SOC), observe=not acting)
        if not acting:
            return
        if trim.ev_amps is not None and ev.enabled() and not ev.blocked():
            self.ev_cap_a, self.cap_until = trim.ev_amps, now + CAP_KEEP
            if trim.ev_amps > 0 and ev.method() == ev_control.CURRENT:
                await ev.set_amps(trim.ev_amps)
            else:
                await ev._send(ev_control.STOP)
        if trim.batt_kw is not None:
            if trim.batt_kw <= 0:
                await energy.stop(only_mode=ladder.CHARGE)
            else:
                await energy._set("number", "set_value", CONF_POWER, value=trim.batt_kw)
        self._over.held("over", False, now.timestamp())  # wait for a fresh reading before trimming again

    # helpers ---------------------------------------------------------------
    def _forced(self) -> str | None:
        state = self.hass.states.get(self.brain.opts.get(CONF_MODE) or "")
        return state.state if state is not None and state.state in (ladder.CHARGE, ladder.DISCHARGE) else None

    def _may_try(self, key: str, now: datetime) -> bool:
        last = self._tried.get(key)
        if last and now - last < RETRY:
            return False
        self._tried[key] = now
        return True

    def status(self) -> dict[str, Any]:
        return {**(self.view or {"mode": self.mode()}), "mode": self.mode()}
