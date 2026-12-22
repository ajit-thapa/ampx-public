"""EV charging feature: reads the car and charger, runs sealion7.decide, optionally starts or stops charging.

Observe mode (the default) only computes and shows decisions. Control mode also presses the
start/stop entities, unless the inverter's own schedule decides or Hearth as a whole is in observe mode.
The cheap and peak windows follow the tariff unless set for the car. Logic lives in
sealion7.py; this file only does Home Assistant I/O.
"""

from __future__ import annotations

import re
from datetime import datetime, timedelta
from typing import Any

from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.util import dt as dt_util

from . import ev_control, tariff
from . import powerguard as pg
from .const import (
    CONF_EV_AMPS,
    CONF_EV_AMPS_ENTITY,
    CONF_EV_CHARGER_KW,
    CONF_EV_MAX_A,
    CONF_EV_METHOD,
    CONF_EV_MIN_A,
    CONF_EV_MODE,
    CONF_EV_PHASES,
    CONF_EV_PLUG,
    CONF_EV_PLUG_SWITCH,
    CONF_EV_SOC,
    CONF_EV_START,
    CONF_EV_VOLTS,
    CONF_SL7_CHARGING,
    CONF_SL7_CURRENT,
    CONF_SL7_ENABLED,
    CONF_SL7_FUEL,
    CONF_SL7_KWH,
    CONF_SL7_MIN,
    CONF_SL7_PEAK,
    CONF_SL7_POWER,
    CONF_SL7_PURE_RANGE,
    CONF_SL7_SCHEDULE,
    CONF_SL7_STOP,
    CONF_SL7_TARGET,
    CONF_SL7_TOTAL_RANGE,
    CONF_SL7_VOLTAGE,
    CONF_SL7_WINDOW,
    CONF_SOC,
)
from .ev_plan import cheapest_window
from .feature import Feature
from .sealion7 import (
    ACTION_HOLD,
    ACTION_START,
    ACTION_STOP,
    CarState,
    Config,
    Decision,
    SlowChargeWatch,
    Window,
    decide,
    energy_needed_kwh,
    in_peak,
    time_to_target_min,
)

# Entity settings the panel edits, in the order it shows them.
ENTITY_KEYS = (
    CONF_EV_SOC, CONF_EV_PLUG, CONF_SL7_POWER, CONF_SL7_VOLTAGE, CONF_SL7_CURRENT, CONF_SL7_CHARGING,
    CONF_SL7_PURE_RANGE, CONF_SL7_TOTAL_RANGE, CONF_SL7_FUEL, CONF_SL7_SCHEDULE, CONF_EV_START, CONF_SL7_STOP,
    CONF_EV_AMPS_ENTITY, CONF_EV_PLUG_SWITCH,
)
COOLDOWN = timedelta(minutes=5)  # after a start/stop, leave the car alone this long
SOLAR_HOLD_S = 180  # spare solar must stay above (or below) the charger's minimum this long to start (or stop)
AMPS_EVERY = timedelta(seconds=60)  # charge current is changed at most this often
ON_STATES = {"on", "home", "true", "connected", "charging"}
RANGE = re.compile(r"^\s*(\d{1,2})\s*-\s*(\d{1,2})\s*$")


def parse_window(text: str, default: Window) -> Window:
    """"10-14" -> Window(10, 14). Anything else falls back to the default."""
    m = RANGE.match(str(text or ""))
    if not m:
        return default
    a, b = int(m.group(1)), int(m.group(2))
    if not (0 <= a <= 24 and 0 <= b <= 24):
        return default
    return Window(a % 24, b % 24)


def span(windows: tuple[Window, ...]) -> str:
    """The window in effect as "10-14", or "" when there is none today."""
    return f"{windows[0].start}-{windows[0].end}" if windows else ""


class Sealion7Feature(Feature):
    name = "sealion7"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.watch = SlowChargeWatch()
        self.decision: Decision | None = None
        self.car: CarState | None = None
        self.slow_alert: str | None = None
        self.last_action: dict[str, Any] | None = None
        self._cool_until: datetime | None = None
        self.session: ev_control.Session | None = None  # the charge timer, when one runs
        self.solar: dict[str, Any] | None = None  # solar mode: spare kW and the amps it gives
        self._gate = pg.Hysteresis(SOLAR_HOLD_S)
        self._amps_sent: float | None = None
        self._amps_at: datetime | None = None

    # persistence -----------------------------------------------------------
    def load(self, data) -> None:
        data = data or {}
        self.last_action = data.get("last_action")
        try:
            self.session = ev_control.Session(**data["timer"]) if data.get("timer") else None
        except TypeError:
            self.session = None

    def dump(self) -> dict[str, Any]:
        return {"last_action": self.last_action, "timer": self.session.as_dict() if self.session else None}

    # lifecycle -------------------------------------------------------------
    async def start(self) -> None:
        self._unsubs.append(
            async_track_time_interval(self.hass, self._tick, timedelta(seconds=60))
        )

    # config and reads ------------------------------------------------------
    @property
    def opts(self) -> dict[str, Any]:
        return self.brain.opts

    def enabled(self) -> bool:
        return bool(self.opts.get(CONF_SL7_ENABLED))

    def blocked(self) -> str | None:
        """Why Hearth may not press the car's buttons even in control mode."""
        if self.brain.face():
            return "external"
        return "observe" if self.brain.observe() else None

    def config(self, now: datetime | None = None) -> Config:
        """Charging limits. Windows follow the tariff unless set here; a day without peak has no peak window."""
        now = now or dt_util.now()
        o, energy = self.opts, self.brain.energy
        plan = energy.plan()
        try:
            target = float(o.get(CONF_SL7_TARGET) or 80)
            minimum = float(o.get(CONF_SL7_MIN) or 20)
            kwh = float(o.get(CONF_SL7_KWH) or 40)
        except (TypeError, ValueError):
            target, minimum, kwh = 80.0, 20.0, 40.0
        peak = parse_window(o.get(CONF_SL7_PEAK), Window(*plan.peak_window))
        peak_today = tariff.peak_day(now.date(), plan, energy.is_holiday(now.date()))
        return Config(
            target_soc=target,
            min_soc=minimum,
            allowed=(parse_window(o.get(CONF_SL7_WINDOW), Window(*plan.shoulder_window)),),
            peak=(peak,) if peak_today else (),
            kwh=kwh,
        )

    def _st(self, entity: str | None):
        if not entity:
            return None
        return self.hass.states.get(entity)

    def _num(self, entity: str | None) -> float | None:
        st = self._st(entity)
        if st is None:
            return None
        try:
            return float(st.state)
        except (TypeError, ValueError):
            return None

    def _kw(self, entity: str | None) -> float | None:
        st = self._st(entity)
        value = self._num(entity)
        if value is None:
            return None
        unit = str(st.attributes.get("unit_of_measurement") or "").lower()
        return value / 1000 if unit == "w" else value

    def _on(self, entity: str | None) -> bool:
        st = self._st(entity)
        return bool(st) and st.state.lower() in ON_STATES

    def read_car(self) -> CarState:
        o = self.opts
        power = self._kw(o.get(CONF_SL7_POWER))
        charging = self._on(o.get(CONF_SL7_CHARGING)) if o.get(CONF_SL7_CHARGING) else bool(power and power > 0.1)
        return CarState(
            soc=self._num(o.get(CONF_EV_SOC)),
            plugged=self._on(o.get(CONF_EV_PLUG)),
            charging=charging,
            power_kw=power,
            voltage=self._num(o.get(CONF_SL7_VOLTAGE)),
            current_a=self._num(o.get(CONF_SL7_CURRENT)),
            pure_range_km=self._num(o.get(CONF_SL7_PURE_RANGE)),
            total_range_km=self._num(o.get(CONF_SL7_TOTAL_RANGE)),
            fuel_pct=self._num(o.get(CONF_SL7_FUEL)),
            car_schedule_on=self._on(o.get(CONF_SL7_SCHEDULE)),
        )

    def missing(self) -> list[str]:
        """Names of the core entities still unset."""
        o = self.opts
        need = {"battery level": CONF_EV_SOC, "plug": CONF_EV_PLUG, "charging power": CONF_SL7_POWER}
        out = [label for label, key in need.items() if not o.get(key)]
        if self.method() == ev_control.TIMER:
            out.append("a way to start and stop")
        return out

    # starting and stopping ------------------------------------------------
    def method(self) -> str:
        o = self.opts
        return ev_control.pick_method(o.get(CONF_EV_METHOD), o.get(CONF_EV_START), o.get(CONF_SL7_STOP),
                                      o.get(CONF_EV_AMPS_ENTITY), o.get(CONF_EV_PLUG_SWITCH))

    def ev_mode(self) -> str:
        mode = str(self.opts.get(CONF_EV_MODE) or pg.TARIFF)
        return mode if mode in pg.EV_MODES else pg.TARIFF

    def charger(self) -> pg.Charger:
        o = self.opts
        st = self._st(o.get(CONF_EV_AMPS_ENTITY))
        try:
            low, high = float(o.get(CONF_EV_MIN_A) or 6), float(o.get(CONF_EV_MAX_A) or 32)
            volts, phases = float(o.get(CONF_EV_VOLTS) or 230), int(o.get(CONF_EV_PHASES) or 1)
        except (TypeError, ValueError):
            low, high, volts, phases = 6.0, 32.0, 230.0, 1
        if st is not None:
            try:
                high = min(high, float(st.attributes.get("max") or high))
                low = max(low, float(st.attributes.get("min") or 0))
            except (TypeError, ValueError):
                pass
        return pg.Charger(volts=volts, phases=phases, min_a=low, max_a=max(high, low))

    def amps_now(self) -> float | None:
        """Charge current set on the charger, or the car's measured current."""
        if self.method() == ev_control.CURRENT:
            value = self._num(self.opts.get(CONF_EV_AMPS_ENTITY))
            if value is not None:
                return value
        return self._num(self.opts.get(CONF_SL7_CURRENT))

    async def set_amps(self, amps: float) -> str | None:
        """Set the charge current (current route only). 0 stops."""
        entity_id = self.opts.get(CONF_EV_AMPS_ENTITY)
        if self.method() != ev_control.CURRENT or not entity_id:
            return None
        domain = entity_id.split(".")[0] if entity_id.split(".")[0] in ("number", "input_number") else "number"
        try:
            await self.hass.services.async_call(domain, "set_value", {"entity_id": entity_id, "value": float(amps)},
                                                blocking=True)
        except HomeAssistantError as err:
            return f"failed: {err}"
        self._amps_sent, self._amps_at = float(amps), dt_util.now()
        return "sent"

    def _calls(self, action: str) -> list[ev_control.Call]:
        o = self.opts
        amps_entity = o.get(CONF_EV_AMPS_ENTITY)
        st = self._st(amps_entity)
        amps_min = float(st.attributes.get("min") or 0) if st is not None else 0.0
        return ev_control.calls(self.method(), action, start=o.get(CONF_EV_START), stop=o.get(CONF_SL7_STOP),
                                amps_entity=amps_entity, amps=float(o.get(CONF_EV_AMPS) or 16), amps_min=amps_min,
                                plug_switch=o.get(CONF_EV_PLUG_SWITCH))

    async def _send(self, action: str) -> str | None:
        """Start or stop charging by the route in use. None when there is nothing to press."""
        sent = self._calls(action)
        if not sent:
            return None
        try:
            for domain, service, data in sent:
                await self.hass.services.async_call(domain, service, data, blocking=True)
        except HomeAssistantError as err:
            return f"failed: {err}"
        return "sent"

    def _charger_kw(self) -> float:
        o = self.opts
        try:
            return float(o.get(CONF_EV_CHARGER_KW) or 7.0)
        except (TypeError, ValueError):
            return 7.0

    async def start_timer(self, minutes: int | None = None, target: float | None = None) -> dict[str, Any]:
        """Charge now, then stop after ``minutes`` or at ``target`` %. Charges whatever the window,
        because the person asked for it. Without a route Hearth can press, it only reminds them."""
        now = dt_util.now()
        method = self.method()
        if method != ev_control.TIMER and self.blocked():
            reason = "the inverter's own schedule decides" if self.blocked() == "external" else "Hearth is in observe mode"
            return {"ok": False, "message": f"Not started: {reason}. Turn that off to let Hearth switch the charger."}
        car = self.read_car()
        try:
            session = ev_control.Session.plan(now, method, soc=car.soc, kwh=self.config(now).kwh,
                                              charger_kw=self._charger_kw(), minutes=minutes, target=target)
        except ValueError as err:
            return {"ok": False, "message": str(err).capitalize()}
        result = await self._send(ev_control.START)
        if result and result.startswith("failed"):
            return {"ok": False, "message": f"Could not start charging: {result[8:]}"}
        self.session = session
        end = dt_util.parse_datetime(session.end)
        name = self.opts.get("ev_name") or "EV"
        if method == ev_control.TIMER:
            await self.brain.speaker.push(f"Plug in {name} now. I'll tell you when to unplug at {end:%H:%M}.", title="Hearth EV")
        self.last_action = {"action": "timer", "at": now.isoformat(), "reason": f"charge until {end:%H:%M}", "result": result or "reminder"}
        self.brain.log("ev", f"{name} charge timer: {session.minutes} min, until {end:%H:%M}")
        self.brain.save()
        return {"ok": True, "message": f"Charging until {end:%H:%M}", "timer": session.progress(now, car.soc)}

    async def stop_timer(self, why: str = "stopped") -> dict[str, Any]:
        if self.session is None:
            return {"ok": True, "message": "No charge timer running"}
        method, self.session = self.session.method, None
        result = None if self.blocked() and method != ev_control.TIMER else await self._send(ev_control.STOP)
        name = self.opts.get("ev_name") or "EV"
        if method == ev_control.TIMER or result is None:
            await self.brain.speaker.push(f"Charge timer done ({why}). Unplug {name} now.", title="Hearth EV")
        self.last_action = {"action": "timer_stop", "at": dt_util.now().isoformat(), "reason": why, "result": result or "reminder"}
        self.brain.log("ev", f"{name} charge timer ended: {why}")
        self.brain.save()
        ok = not (result or "").startswith("failed")
        return {"ok": ok, "message": f"Stopped: {why}" if ok else f"Could not stop charging: {result[8:]}"}

    def timer_status(self, now: datetime | None = None) -> dict[str, Any] | None:
        if self.session is None:
            return None
        car = self.car or self.read_car()
        return self.session.progress(now or dt_util.now(), car.soc)

    # tick ------------------------------------------------------------------
    async def _tick(self, now: datetime) -> None:
        now = dt_util.as_local(now)
        if self.session is not None:
            # a charge timer the person started runs on its own; the automatic plan waits
            why = self.session.done(now, self.read_car().soc)
            if why:
                await self.stop_timer(why)
            return
        if not self.opts.get(CONF_EV_SOC):
            self.decision, self.car = None, None
            return
        car, cfg = self.read_car(), self.config(now)
        self.car = car
        self.decision = decide(car, now, cfg)
        self.slow_alert = self.watch.update(car, now, cfg)
        if self.slow_alert:
            self.brain.log("ev", self.slow_alert)
        self.solar = None
        guard = getattr(self.brain, "powerguard", None)
        mode = self.ev_mode()
        if guard is not None and guard.pauses():
            self.decision = Decision(ACTION_STOP if car.charging else ACTION_HOLD, cfg.target_soc,
                                     "grid outage: EV charging paused", self.decision.warnings)
        elif mode in pg.SOLAR_MODES and self._below_min(car, cfg) is False:
            if await self._solar_tick(now, car, cfg, mode, guard):
                return
        elif mode == pg.READY_BY and self._below_min(car, cfg) is False:
            self.decision = self._ready_decision(now, car, cfg)
        cap = guard.ev_cap(now) if guard is not None else None
        if cap == 0 and self.decision.action == ACTION_START:
            self.decision = Decision(ACTION_HOLD, cfg.target_soc, "grid import limit: EV waits", self.decision.warnings)

        action = self.decision.action
        if action not in (ACTION_START, ACTION_STOP) or not self.enabled() or self.blocked():
            return
        if self._cool_until and now < self._cool_until:
            return
        result = await self._apply(action)
        if result is None:
            return
        self._cool_until = now + COOLDOWN
        self.last_action = {"action": action, "at": now.isoformat(), "reason": self.decision.reason, "result": result}
        self.brain.log("ev", f"{self.opts.get('ev_name') or 'EV'} {action}: {self.decision.reason}")
        self.brain.save()

    async def _apply(self, action: str) -> str | None:
        return await self._send(action)

    # charging modes -------------------------------------------------------
    @staticmethod
    def _below_min(car: CarState, cfg: Config) -> bool | None:
        """True below the car's minimum (the cheap-window plan charges it now), None when it can't tell
        or there is nothing to charge, False when a charging mode may decide."""
        if not car.plugged or car.soc is None or car.soc >= cfg.target_soc:
            return None
        return car.soc < cfg.min_soc

    async def _solar_tick(self, now: datetime, car: CarState, cfg: Config, mode: str, guard) -> bool:
        """Charge from spare solar. Returns True when it handled the car itself (current route)."""
        live = self.brain.live_flows()
        soc = self.brain.energy._num(CONF_SOC)
        spare = pg.spare_kw(live["grid"], live["ev"], live["batt"], soc)
        charger = self.charger()
        peak = in_peak(now, cfg)
        amps = pg.ev_amps(mode, spare, charger, peak=peak)
        cap = guard.ev_cap(now) if guard is not None else None
        if cap is not None:
            amps = min(amps, cap) if cap >= charger.min_a else 0.0
        self.solar = {"mode": mode, "spare_kw": round(spare, 2), "amps": amps, "min_a": charger.min_a,
                      "max_a": charger.max_a, "kw": round(charger.kw(amps), 2)}
        ts = now.timestamp()
        go = self._gate.held("go", amps > 0, ts)
        halt = self._gate.held("halt", amps == 0, ts)
        name = "spare solar" if mode == pg.SOLAR else "solar first"
        if amps > 0:
            reason = f"{name}: {spare:.1f} kW spare, charging at {amps:g} A"
            act = ACTION_START if (go or car.charging) else ACTION_HOLD
        else:
            reason = f"{name}: not enough spare solar ({spare:.1f} kW)" + (", peak rate" if peak else "")
            act = ACTION_STOP if (halt and car.charging) else ACTION_HOLD
        self.decision = Decision(act, cfg.target_soc, reason, self.decision.warnings if self.decision else [])
        if self.method() != ev_control.CURRENT:
            return False  # start/stop routes: the usual path presses the buttons, with its cooldown
        if not self.enabled() or self.blocked():
            return True
        want = amps if (amps > 0 and (go or car.charging)) else (0.0 if halt else None)
        if want is None:
            return True
        if want == 0 and not car.charging:
            return True
        last = self._amps_sent
        if last is not None and abs(want - last) < pg.STEP_A:
            return True
        if self._amps_at and now - self._amps_at < AMPS_EVERY and want != 0:
            return True
        result = await self.set_amps(want)
        if result:
            self.last_action = {"action": "amps", "at": now.isoformat(), "reason": reason, "result": result}
            self.brain.log("ev", f"{self.opts.get('ev_name') or 'EV'} {reason}" if want else f"{self.opts.get('ev_name') or 'EV'} stopped: {reason}")
        return True

    def _ready_decision(self, now: datetime, car: CarState, cfg: Config) -> Decision:
        """Charge in the cheapest hours that reach the target by the ready time."""
        warnings = self.decision.warnings if self.decision else []
        plan = self._ready_plan(car.soc, cfg)
        if not plan:
            return self.decision or Decision(ACTION_HOLD, cfg.target_soc, "set a ready-by hour", warnings)
        slots = plan.get("slots") or []
        now_on = any(s <= now < s + timedelta(hours=1) for s in slots) or plan.get("short")
        if now_on:
            act = ACTION_HOLD if car.charging else ACTION_START
            return Decision(act, cfg.target_soc, f"ready by {plan['ready_hour']}:00: charging in a cheap hour", warnings)
        act = ACTION_STOP if car.charging else ACTION_HOLD
        return Decision(act, cfg.target_soc, f"ready by {plan['ready_hour']}:00: {plan['summary']}", warnings)

    # panel -----------------------------------------------------------------
    def _ready_plan(self, soc, cfg):
        """Cheapest hours to reach the target by the configured 'ready by' time, when plugged in."""
        from homeassistant.util import dt as dt_util

        from .const import CONF_SL7_READY
        ready = self.opts.get(CONF_SL7_READY)
        if ready in (None, "") or not self.brain.energy:
            return None
        try:
            ready_hour = int(str(ready).split(":")[0])
        except (TypeError, ValueError):
            return None
        needed = energy_needed_kwh(soc, cfg)
        if not needed:
            return None
        now = dt_util.now()
        rates = [(h, imp) for h, imp, _ in self.brain.energy.tariff_now(now).schedule(now.date())]
        charger = float(self.opts.get("ev_charger_kw") or cfg.max_kw or 7.0)
        p = cheapest_window(now, ready_hour, needed, charger, rates)
        return {"ready_hour": ready_hour, "slots": p.get("slots") or [],
                **{k: p[k] for k in ("hours", "cost", "short", "summary")}}

    def _ready_view(self, soc, cfg):
        plan = self._ready_plan(soc, cfg)
        if plan:
            plan = {**plan, "slots": [f"{s:%H:%M}" for s in plan.get("slots") or []]}
        return plan

    def status(self) -> dict[str, Any]:
        cfg = self.config()
        car = self.car
        d = self.decision
        soc = car.soc if car else None
        return {
            "configured": bool(self.opts.get(CONF_EV_SOC)),
            "missing": self.missing(),
            "enabled": self.enabled(),
            "target": cfg.target_soc,
            "min_soc": cfg.min_soc,
            "kwh": cfg.kwh,
            "blocked": self.blocked(),
            "window": self.opts.get(CONF_SL7_WINDOW) or "",  # the car's own override; blank follows the tariff
            "peak": self.opts.get(CONF_SL7_PEAK) or "",
            "window_now": span(cfg.allowed),
            "peak_now": span(cfg.peak),
            "soc": soc,
            "plugged": car.plugged if car else False,
            "charging": car.charging if car else False,
            "power_kw": car.power_kw if car else None,
            "voltage": car.voltage if car else None,
            "current_a": car.current_a if car else None,
            "pure_range_km": car.pure_range_km if car else None,
            "total_range_km": car.total_range_km if car else None,
            "fuel_pct": car.fuel_pct if car else None,
            "needed_kwh": energy_needed_kwh(soc, cfg),
            "minutes_to_target": time_to_target_min(soc, cfg),
            "action": d.action if d else None,
            "reason": d.reason if d else "waiting for data",
            "warnings": d.warnings if d else [],
            "slow_alert": self.slow_alert,
            "last_action": self.last_action,
            "ready": self._ready_view(soc, cfg),
            "ev_mode": self.ev_mode(),
            "solar": self.solar,
            "method": self.method(),
            "charger_kw": self._charger_kw(),
            "timer": self.timer_status(),
            "entities": {key: self.opts.get(key) or "" for key in ENTITY_KEYS},
            "updated": dt_util.now().isoformat(),
        }
