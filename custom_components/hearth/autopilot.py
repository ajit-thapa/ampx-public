"""Autopilot: ask the user's local model for the day's battery plan, bound it, act or advise."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta
from typing import Any

from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import (
    async_track_point_in_time,
    async_track_time_change,
)
from homeassistant.util import dt as dt_util

from . import autopilot_rules as rules
from . import ladder
from .const import (
    AP_MODES,
    CONF_AP_LLM,
    CONF_AP_MODE,
    CONF_AP_NIGHT,
    CONF_AP_PLANNER,
    CONF_AP_TIMEOUT,
    CONF_BATTERY_KWH,
    CONF_EV_KWH,
    CONF_EXPORT_FLOOR,
    CONF_EXPORT_KW,
    CONF_HOUSE_RULE,
    CONF_RATE_HIGH_PEAK,
    CONF_RATE_LOW_PEAK,
    CONF_RESERVE,
    CONF_ST_DAY_LOAD,
    CONF_TOPUP_KW,
)
from .feature import Feature

_LOGGER = logging.getLogger(__name__)
DEFAULT_LOAD = 22.0  # kWh/day when no history exists yet
KEEP = 40
DEFAULT_TIMEOUT = 150  # seconds; a slow local model must never hold up a decision


def build_rows(plan: dict[str, Any] | None) -> list[dict[str, Any]]:
    """The plan's rows in the plan-card row shape (a copy), for the MPC dispatch to use as its baseline."""
    return list((plan or {}).get("rows") or [])


class Autopilot(Feature):
    name = "autopilot"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.decisions: list[dict[str, Any]] = []
        self.active: dict[str, Any] | None = None

    # ---- state ---------------------------------------------------------
    def load(self, data) -> None:
        data = data or {}
        self.decisions = data.get("decisions", [])
        self.active = data.get("active")

    def dump(self) -> dict[str, Any]:
        return {"decisions": self.decisions[-KEEP:], "active": self.active}

    @property
    def mode(self) -> str:
        if self.brain.face():  # an external engine plans; Autopilot stays off
            return "off"
        mode = self.brain.opts.get(CONF_AP_MODE, "shadow")
        return mode if mode in AP_MODES else "off"

    @property
    def controls(self) -> bool:
        """True when Autopilot (not the plain timers) drives the battery."""
        return self.mode == "auto"

    @property
    def last(self) -> dict[str, Any] | None:
        return self.decisions[-1] if self.decisions else None

    # ---- schedule ------------------------------------------------------
    async def start(self) -> None:
        if self.mode == "off":
            return
        plan = self.brain.energy.plan()
        (s0, s1), (f0, f1) = plan.shoulder_window, plan.fit_evening_window

        async def decide_topup(_now: datetime) -> None:
            await self.decide(rules.TOPUP)

        async def decide_export(_now: datetime) -> None:
            await self.decide(rules.EXPORT)

        async def stop_topup(_now: datetime) -> None:
            await self.finish("Force Charge")

        async def stop_export(_now: datetime) -> None:
            await self.finish("Force Discharge")

        for fn, hour, sec in (
            (decide_topup, s0, 45), (decide_export, f0, 45), (stop_topup, s1, 15), (stop_export, f1 % 24, 15)
        ):
            self._unsubs.append(async_track_time_change(self.hass, fn, hour=hour, minute=0, second=sec))

    # ---- data ----------------------------------------------------------
    async def avg_daily_load(self) -> float:
        entity = self.brain.opts.get(CONF_ST_DAY_LOAD)
        if not entity:
            return DEFAULT_LOAD
        try:
            from homeassistant.components.recorder import get_instance
            from homeassistant.components.recorder.statistics import (
                statistics_during_period,
            )

            start = dt_util.utcnow() - timedelta(days=8)
            stats = await get_instance(self.hass).async_add_executor_job(
                statistics_during_period, self.hass, start, None, {entity}, "day", None, {"max"}
            )
            values = [r["max"] for r in stats.get(entity, []) if r.get("max")]
            values = values[-7:]
            if len(values) >= 3:
                return round(sum(values) / len(values), 1)
        except Exception as err:
            _LOGGER.debug("No load history: %s", err)
        return DEFAULT_LOAD

    async def context(self) -> dict[str, Any]:
        brain, o = self.brain, self.brain.opts
        brain.refresh()
        s, plan = brain.snapshot, brain.energy.plan()
        ev_need = 0.0
        if s.get("ev_room") is not None:
            ev_need = float(s["ev_room"])
        recent = [
            {"window": d["window"], "do": d["do"], "reason": d.get("reason", "")[:80], "result": d.get("result"),
             **({"outcome": d["outcome"]} if d.get("outcome") else {})}
            for d in self.decisions[-4:]
        ]
        needs = brain.energy.house_needs()
        return {
            "house_rule": bool(o.get(CONF_HOUSE_RULE)),
            "reserve": float(o[CONF_RESERVE]),
            "house_until_cheap": needs["until_cheap"],
            "night_need": needs["night"],
            "pv_after_cheap": needs["pv_after"],
            "off_peak_fit": plan.fit_off_peak,
            "now": dt_util.now().strftime("%a %H:%M"),
            "soc": s.get("battery_soc"),
            "battery_kwh": float(o[CONF_BATTERY_KWH]),
            "pv_today": s.get("pv_today"),
            "pv_tomorrow": s.get("pv_tomorrow"),
            "solar_day": s.get("solar_day"),
            "battery_usable_kwh": s.get("battery_usable"),
            "avg_daily_load": await self.avg_daily_load(),
            "night_share": float(o[CONF_AP_NIGHT]),
            "ev_plugged": bool(s.get("ev_plugged")),
            "ev_need_kwh": round(ev_need, 1),
            "shoulder": plan.shoulder,
            "off_peak": plan.off_peak,
            "peak": float(o[CONF_RATE_HIGH_PEAK] if s.get("high_season") else o[CONF_RATE_LOW_PEAK]),
            "fit_evening": plan.fit_evening,
            "feed_in_now": s.get("feed_in_rate", 0.0),
            "business_day": bool(s.get("business_day")),
            "topup_kw": float(o[CONF_TOPUP_KW]),
            "export_kw": float(o[CONF_EXPORT_KW]),
            "export_floor": float(o[CONF_EXPORT_FLOOR]),
            "ev_kwh": float(o[CONF_EV_KWH]),
            "recent": recent,
        }

    # ---- decide / act --------------------------------------------------
    async def decide(self, window: str, execute: bool | None = None) -> dict[str, Any]:
        """Plan one window. ``execute`` defaults to True only in auto mode."""
        brain = self.brain
        ctx = await self.context()
        base = rules.baseline(window, ctx)
        raw = None
        plan = self._fresh_plan()
        if plan is not None:
            now = dt_util.now()
            if window == rules.EXPORT and plan.get("floor") and int(plan.get("start") if plan.get("start") is not None else 17) > now.hour:
                at = now.replace(hour=int(plan["start"]), minute=0, second=45, microsecond=0)

                async def later(_t: datetime) -> None:
                    await self.decide(rules.EXPORT, execute)

                self._unsubs.append(async_track_point_in_time(self.hass, later, at))
                base = {"window": window, "do": False, "reason": f"48-hour plan exports from {plan['start']}:00"}
            else:
                base = rules.from_plan(window, plan, ctx)
        if plan is None and brain.opts.get(CONF_AP_LLM) and brain.ai_allowed():
            try:
                limit = float(brain.opts.get(CONF_AP_TIMEOUT) or DEFAULT_TIMEOUT)
                async with asyncio.timeout(limit):
                    question = rules.prompt(window, ctx, base)
                    raw = rules.parse(await brain.ask_agent(question))
                    if raw is None and brain.ai_allowed():
                        # One retry when the reply was not JSON; still inside the same time limit.
                        raw = rules.parse(await brain.ask_agent("Reply with ONLY the JSON object, no prose. " + question))
            except TimeoutError:
                _LOGGER.warning("Autopilot model gave no answer in %ss, using rules", limit)
            except HomeAssistantError as err:
                _LOGGER.warning("Autopilot model call failed: %s", err)
        decision = rules.validate(window, raw, ctx, base)
        if plan is not None:
            decision["source"] = "plan"
        decision["time"] = dt_util.now().isoformat(timespec="seconds")
        decision["soc"] = ctx.get("soc")
        decision["mode"] = self.mode
        run = (self.mode == "auto") if execute is None else execute
        decision["result"] = "advice"
        if run and decision["do"]:
            decision["result"] = await self._act(decision)
        elif run:
            decision["result"] = "no action"
        self.decisions.append(decision)
        text = rules.describe(decision)
        rule = ladder.PLAN if decision.get("source") == "plan" else ladder.AUTOPILOT
        action = (ladder.TOPUP if window == rules.TOPUP else ladder.EXPORT) if decision["do"] else ladder.HOLD
        brain.journal.add(rule, action, text, soc=ctx.get("soc"), observe=decision["do"] and decision["result"] != "started")
        brain.log("autopilot", f"[{decision['source']}/{decision['result']}] {text}")
        brain.record("autopilot_decisions")
        brain.save()
        # the morning battery outlook already covered the top-up, so plain advice about it is not sent twice
        covered = window == rules.TOPUP and decision["result"] == "advice" and brain.charge_outlook.told("morning")
        if decision["do"] and not covered:  # holds stay in the log and the panel; only actions reach the phone
            prefix = "Autopilot" if decision["result"] in ("started", "failed") else "Autopilot advice"
            await brain.speaker.push(f"{prefix}: {text}", title="Hearth autopilot")
        return decision

    def _fresh_plan(self) -> dict[str, Any] | None:
        """The 48-hour plan, when Autopilot is set to follow it and it is under 45 minutes old."""
        if not self.brain.opts.get(CONF_AP_PLANNER):
            return None
        plan = self.brain.energy.plan_result
        try:
            made = dt_util.parse_datetime(plan["made"]) if plan else None
        except (KeyError, TypeError, ValueError):
            made = None
        if not made or dt_util.now() - made > timedelta(minutes=45):
            self.brain.energy.run_planner()
            plan = self.brain.energy.plan_result
        return plan

    async def _act(self, d: dict[str, Any]) -> str:
        energy, cap = self.brain.energy, float(self.brain.opts[CONF_BATTERY_KWH])
        source = ladder.PLAN if d.get("source") == "plan" else ladder.AUTOPILOT
        if d["window"] == rules.TOPUP:
            result = await energy.start_topup(True, d["kw"], d["target_soc"], source=source)
            mode = "Force Charge"
        else:
            result = await energy.start_export(True, d["kw"], d["floor_soc"], source=source)
            mode = "Force Discharge"
        if result == "started":
            self.active = {"mode": mode, "soc0": d.get("soc"), "cap": cap, "window": d["window"], "at": d["time"]}
        return result

    async def finish(self, mode: str) -> None:
        """End a dispatch Autopilot started and book what it achieved."""
        active = self.active
        if not active or active["mode"] != mode:
            return
        await self.brain.energy.stop(mode)
        self.brain.refresh()
        soc1 = self.brain.snapshot.get("battery_soc")
        soc0 = active.get("soc0")
        self.active = None
        if soc1 is None or soc0 is None:
            self.brain.save()
            return
        kwh = abs(soc1 - soc0) / 100 * active["cap"]
        plan = self.brain.energy.plan()
        cents = kwh * (plan.fit_evening * 0.9 if active["window"] == rules.EXPORT else -plan.shoulder)
        outcome = f"{active['window']}: {soc0:.0f}% to {soc1:.0f}% ({kwh:.1f} kWh, {cents / 100:+.2f} dollars)"
        for d in reversed(self.decisions):
            if d["window"] == active["window"] and d.get("result") == "started":
                d["outcome"] = outcome
                break
        self.brain.log("autopilot", f"Finished {outcome}")
        self.brain.record("autopilot_cents", cents)
        self.brain.save()
