"""Battery full outlook: phone messages about being full before the evening feed-in window (see charge_outlook.py).

Independent of Autopilot, so switching that off never silences them. Read-only: it never writes to a device."""

from __future__ import annotations

import logging
import math
import re
import time
from datetime import datetime, timedelta
from typing import Any

from homeassistant.const import SUN_EVENT_SUNRISE, SUN_EVENT_SUNSET
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.sun import get_astral_event_date
from homeassistant.util import dt as dt_util

from . import charge_outlook as co
from . import tariff
from .const import (
    CONF_BATT_MAX_KW,
    CONF_BATT_PACK_NAMES,
    CONF_BATT_PACK_SOC,
    CONF_BATT_PACKS,
    CONF_CYCLE_COST,
    CONF_EXPORT_FLOOR,
    CONF_EXPORT_KW,
    CONF_IMPORT_LIMIT,
    CONF_NAME_BATTERY,
    CONF_SOC,
    CONF_ST_DAY_LOAD,
    CONF_ST_DAY_PV,
    CONF_TOPUP_KW,
)
from .feature import Feature

_LOGGER = logging.getLogger(__name__)
EVERY = timedelta(minutes=5)
TITLE = "Hearth energy"
HIDE = "Battery full outlook"  # its name in the panel's list of alerts to hide
SOC_NAME = re.compile(r"soc|state_of_charge|battery_level", re.IGNORECASE)
NOT_SOC = re.compile(r"min|max|target|limit|cut.?off|reserve|forecast|combined|health", re.IGNORECASE)
PACK_NAMES = (re.compile(r"host|master", re.IGNORECASE), re.compile(r"follower|slave", re.IGNORECASE))
KEEP_DAYS = 60
ARM_BELOW = 95.0  # "full" is news only after the battery was below this today


class ChargeOutlook(Feature):
    name = "charge_outlook"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.day: dict[str, Any] = {}
        self.past: list[dict[str, Any]] = []  # finished days: forecast against the battery
        self._sampled: datetime | None = None
        self._peak_day = None
        self._peak = 0.0

    def load(self, data: dict[str, Any] | None) -> None:
        data = dict(data or {})
        if "day" in data:
            self.day, self.past = dict(data["day"] or {}), list(data.get("past") or [])
        else:  # before 0.102 only the day was kept
            self.day = data

    def dump(self) -> dict[str, Any]:
        return {"day": self.day, "past": self.past[-KEEP_DAYS:]}

    async def start(self) -> None:
        self._unsubs.append(async_track_time_interval(self.hass, self._tick, EVERY))

    def told(self, kind: str, now: datetime | None = None) -> bool:
        now = now or dt_util.now()
        return self.day.get("d") == now.date().isoformat() and bool(self.day.get(kind))

    @property
    def enabled(self) -> bool:
        c = self.brain.ui.get("alerts") or {}
        try:
            push = float(c.get("push")) if c.get("push") not in (None, "") else 1.0
        except (TypeError, ValueError):
            push = 1.0
        return HIDE not in (c.get("hide") or []) and push >= 1

    def limit(self) -> float:
        """Most the battery can take at once, kW. The setting, raised to the fastest battery power (charge or discharge) Hearth has seen
        in its own readings, so a locked default (5 kW) never hides what two inverters really do."""
        o = self.brain.opts
        base = float(o.get(CONF_BATT_MAX_KW) or 10)
        day = dt_util.now().date()
        if self._peak_day != day and self.brain.database._ready:  # not before it is open: the answer is kept all day
            self._peak_day, self._peak = day, 0.0
            try:
                since = int(time.time()) - 30 * 86400
                rows = self.brain.database.db.pull("SELECT MAX(ABS(battery)) AS m FROM reading WHERE res = '5min' AND ts >= ?", (since,))
                self._peak = float((rows[0]["m"] if rows else 0) or 0.0)
            except Exception:
                self._peak = 0.0
        return round(min(max(base, self._peak), 20.0), 1)

    def charge_kw(self) -> float:
        """Usual grid-charge power: the top-up setting when Autopilot commands it, else the battery's own speed."""
        commands = self.brain.autopilot.controls and not self.brain.face()
        return float(self.brain.opts[CONF_TOPUP_KW]) if commands else self.limit()

    def _sun(self, now: datetime) -> tuple[float, float]:
        out = []
        for event, default in ((SUN_EVENT_SUNRISE, 6.0), (SUN_EVENT_SUNSET, 18.0)):
            at = get_astral_event_date(self.hass, event, now.date())
            local = dt_util.as_local(at) if at else None
            out.append(local.hour + local.minute / 60 if local else default)
        return (out[0], out[1]) if out[1] > out[0] else (6.0, 18.0)

    # ---- packs with their own inverter ------------------------------------------------------------------
    def _pack_sensors(self, count: int) -> list[str]:
        """The packs' charge sensors: the chosen ones, or a host and follower pair recognised by name."""
        chosen = [e for e in (self.brain.opts.get(CONF_BATT_PACK_SOC) or []) if e]
        if chosen:
            return chosen if len(chosen) == count else []
        if count != 2:
            return []
        found: list[list[str]] = [[], []]
        for st in self.hass.states.async_all("sensor"):
            if st.attributes.get("unit_of_measurement") != "%" or not SOC_NAME.search(st.entity_id) or NOT_SOC.search(st.entity_id):
                continue
            for n, name in enumerate(PACK_NAMES):
                if name.search(st.entity_id):
                    found[n].append(st.entity_id)
        return [found[0][0], found[1][0]] if len(found[0]) == len(found[1]) == 1 else []

    def packs(self, soc: float, cap_kwh: float) -> list[dict[str, Any]]:
        """Each pack's size and level, scaled to the battery's total size. Empty for a single battery."""
        sizes = [float(k) for k in self.brain.opts.get(CONF_BATT_PACKS) or [] if float(k) > 0]
        if len(sizes) < 2:
            return []
        scale = cap_kwh / sum(sizes)
        ids = self._pack_sensors(len(sizes))
        levels = [self.brain.care._num(e) for e in ids]
        known = bool(ids) and all(v is not None and 0 <= v <= 100 for v in levels)
        if known:  # sensors that disagree with the battery's own level are the wrong sensors
            total = sum(v * k for v, k in zip(levels, sizes, strict=True)) / sum(sizes)
            known = abs(total - soc) <= 12
        names = ["Host", "Follower"] if len(sizes) == 2 else [f"Pack {n + 1}" for n in range(len(sizes))]
        for n, own in enumerate((self.brain.opts.get(CONF_BATT_PACK_NAMES) or [])[:len(names)]):
            names[n] = own or names[n]
        return [{"name": names[n], "kwh": round(k * scale, 2), "soc": levels[n] if known else soc, "measured": known}
                for n, k in enumerate(sizes)]

    def battery(self) -> dict[str, Any] | None:
        """The whole home battery and each pack in it: level and energy left. None without a charge sensor."""
        soc, spec = self.brain.energy._num(CONF_SOC), self.brain.energy.spec()
        if soc is None or spec.capacity_kwh <= 0:
            return None

        def part(name: str, level: float, kwh: float) -> dict[str, Any]:
            left = level / 100 * kwh
            return {"name": name, "soc": round(level, 1), "kwh": round(kwh, 1), "left": round(left, 1), "room": round(kwh - left, 1),
                    "usable": round(max(left - spec.reserve_pct / 100 * kwh, 0.0), 1)}

        packs = self.packs(soc, spec.capacity_kwh)
        return {**part(self.brain.opts.get(CONF_NAME_BATTERY) or "Home battery", soc, spec.capacity_kwh),
                "reserve": spec.reserve_pct, "kw": round(self.brain.live_flows()["batt"], 2),
                "packs": [{**part(k["name"], k["soc"], k["kwh"]), "measured": k["measured"]} for k in packs]}

    # ---- the outlook ------------------------------------------------------------------------------------
    def outlook(self, now: datetime | None = None) -> dict[str, Any] | None:
        """Today's expected peak, the top-up verdict and tonight's safe export. None without a level or a forecast."""
        now = now or dt_util.now()
        brain, energy, o = self.brain, self.brain.energy, self.brain.opts
        soc, pv = energy._num(CONF_SOC), brain.solar.today()
        spec, plan = energy.spec(), energy.plan()
        if soc is None or pv is None or spec.capacity_kwh <= 0:
            return None
        profile = energy.profile or [energy.house_kwh_day / 24] * 24
        rise, sets = self._sun(now)
        ev_kw = brain.live_flows().get("ev") or 0.0
        snap = brain.snapshot or {}
        packs = self.packs(soc, spec.capacity_kwh)
        i = co.Inputs(
            packs=tuple((k["kwh"], k["soc"]) for k in packs), soc=soc, cap_kwh=spec.capacity_kwh, reserve=spec.reserve_pct, max_kw=self.limit(),
            pv_day=pv, profile=profile, sunrise=rise, sunset=sets, pv_made=energy._num(CONF_ST_DAY_PV),
            ev_kw=ev_kw if ev_kw > 0.5 else 0.0, ev_kwh=float(snap.get("ev_room") or 0.0), efficiency=spec.efficiency,
        )
        p = co.project(i, now)

        def need(at: datetime) -> dict[str, Any]:
            return tariff.battery_budget(at, 100.0, spec.capacity_kwh, spec.reserve_pct, plan, energy.house_kwh_day,
                                         0.0, energy.profile) or {"house": 0.0, "until": ""}

        half, cap = math.sqrt(spec.efficiency), spec.capacity_kwh
        (s0, s1), (f0, f1) = plan.shoulder_window, plan.fit_evening_window
        at = lambda h: now.replace(hour=h % 24, minute=0, second=0, microsecond=0)
        eve = max(now, at(f0))
        tou = energy.tariff_now(now).deterministic and plan.kind == "tou"
        export_kw = float(o[CONF_EXPORT_KW])
        window_h = max((at(f1) - eve).total_seconds() / 3600, 0.0) if f1 > f0 else 0.0
        sell_kwh = export_kw * window_h if tou else 0.0

        def spare_at(level: float) -> tuple[float, float, dict[str, Any]]:
            """kWh deliverable above what the house needs from the evening on (and the export floor), the floor, the need."""
            n = need(eve)
            floor = min(max(float(o[CONF_EXPORT_FLOOR]), spec.reserve_pct + n["house"] / half / cap * 100), 100.0)
            return (level - floor) / 100 * cap * half, floor, n

        spare, floor, n = spare_at(co.level_at(p, eve))
        close = now.replace(hour=s1 % 24, minute=0, second=0, microsecond=0)
        left_h = max((close - max(now, at(s0))).total_seconds() / 3600, 0.0) if s1 > s0 else 0.0
        # the house alone, against its reserve rather than the export floor
        after = max(now, close)
        have = max(co.level_at(p, max(after, p["peak_at"])) - spec.reserve_pct, 0.0) / 100 * cap * half
        short = need(max(after, p["peak_at"]))["house"] - have
        top = co.topup((100 - p["peak"]) / 100 * cap, short / half, spare, buy=plan.shoulder, sell=plan.fit_evening,
                       sell_kwh=sell_kwh, window_kwh=self.charge_kw() * left_h * half, half=half,
                       wear=float(o.get(CONF_CYCLE_COST) or 0)) if tou else {"do": False, "why": "none", "kwh": 0.0}
        # full by the evening window: worth it whenever a stored kWh sells for clearly more than it costs
        gain = plan.fit_evening * half - plan.shoulder / half - float(o.get(CONF_CYCLE_COST) or 0)
        ready, charge = max(at(f0), close), None
        if tou and s1 > s0 and now < ready and (gain >= co.MIN_GAIN_C or top["why"] == "house"):
            goal = 100.0 if gain >= co.MIN_GAIN_C else min(p["peak"] + top["kwh"] / cap * 100, 100.0)
            room = self.limit()
            if limit := float(o.get(CONF_IMPORT_LIMIT) or 0):  # leave the house its share of the grid limit
                room = min(room, max(limit - max(profile[s0:s1] or [0.0]) - i.ev_kw, 1.0))
            charge = co.charge_plan(i, now, at(s0), close, ready, min(self.charge_kw(), room), goal, room)
            if charge:
                charge["cost"] = round(charge["kwh"] * plan.shoulder / 100, 2)
        kwh = max(min(spare, sell_kwh) if tou else spare, 0.0)
        full_by = (charge or p).get("pack_full") or []
        for k, when in zip(packs, full_by, strict=False):
            k["full_at"] = when
        return {**p, "packs": packs, "packs_ready": co.packs_at(p, ready) if packs else [], "soc": soc, "pv": pv, "topup": top, "charge": charge, "ready": ready if tou else None,
                "at_ready": round(co.level_at(p, ready), 1), "sun_stop": co.stop_level(i, now, ready, p["pace"] * co.SUN_TRUST) if tou else None,
                "window": f"{s0:02d}:00 and {s1:02d}:00",
                "export": {"kwh": round(kwh, 1), "floor": max(floor, co.level_at(p, eve) - kwh / half / cap * 100),
                           "house": n["house"], "until": n["until"], "start": eve.strftime("%H:%M") if tou else "",
                           "dollars": round(kwh * plan.fit_evening / 100, 2) if tou else None}}

    def status(self) -> dict[str, Any] | None:
        """The outlook for the panel and the sensor: plain values, times as ISO text."""
        now = dt_util.now()
        if (o := self.outlook(now)) is None:
            return None
        iso = lambda t: t.isoformat(timespec="minutes") if t else None
        c = o["charge"]
        if o["soc"] >= co.FULL:
            text = co.full_text(o)
        elif c:
            text = co.plan_text(c) if c["do"] else co.no_charge_text(c)
        elif o["ready"] and now < o["ready"]:
            text = f"Heading for about {o['at_ready']:.0f}% by {o['ready']:%H:%M}."
        else:
            text = "Next outlook tomorrow morning."
        return {
            "soc": round(o["soc"], 1), "peak": o["peak"], "full_at": iso(o["full_at"]), "ready": iso(o["ready"]),
            "at_ready": c["at_ready"] if c and c["do"] else o["at_ready"], "sun_only": o["at_ready"], "solar_pace": o["pace"], "text": text,
            "packs": [{**k, "full_at": iso(k.get("full_at"))} for k in o["packs"]],
            "charge": {**{k: v for k, v in c.items() if k not in ("pack_full", "packs_ready")}, "ready": iso(c["ready"]), "start": iso(c["start"]), "end": iso(c["end"])} if c else None,
            "levels": [[iso(t), round(v, 1)] for t, v in o["levels"][::2]], "export_kwh": o["export"]["kwh"],
        }

    def grid_charging(self) -> bool:
        """The battery is taking grid power right now."""
        live = self.brain.live_flows()
        return live["batt"] > 0.8 and live["grid"] > 0.8 and live["batt"] > live["pv"] - (live["load"] - live["ev"]) + 0.5

    async def _guide(self, now: datetime) -> str | None:
        """Start, stop and running-late messages around the grid charge. Quiet while Autopilot drives the battery."""
        if self.brain.autopilot.controls:
            return None
        plan = self.brain.energy.plan()
        s0, s1 = plan.shoulder_window
        inside = s0 <= now.hour < s1
        if not inside and not (now.hour >= s1 and not self.day.get("late")):
            return None
        o = self.outlook(now)
        if o is None or not o["ready"] or now >= o["ready"]:
            return None
        if inside:
            c, charging = o["charge"], self.grid_charging()
            if charging and not self.day.get("stop") and o["sun_stop"] is not None and o["soc"] >= o["sun_stop"]:
                await self._tell("stop", co.stop_text(o["soc"], o["ready"]))
                return "stop"
            if c and c["do"] and not charging and not self.day.get("start") and now >= c["start"]:
                await self._tell("start", co.start_text(c, o["soc"]))
                return "start"
        elif o["at_ready"] < 95 and now >= o["ready"] - timedelta(hours=2, minutes=30):
            await self._tell("late", co.late_text(o["soc"], o["at_ready"], o["ready"]))
            return "late"
        return None

    # ---- plan against what happened ---------------------------------------------------------------------
    def review(self, now: datetime) -> bool:
        """Keep this morning's forecast, count the grid charge, and compare with the battery when feed-in starts.

        Runs whether or not messages are on. True when a day was finished."""
        last, self._sampled = self._sampled, now
        soc = self.brain.energy._num(CONF_SOC)
        if soc is None:
            return False
        if self.day.get("d") != now.date().isoformat():
            self.day = {"d": now.date().isoformat()}
        pred, due = self.day.get("pred"), self._morning_at(now)
        if pred is None:
            if due <= now < due + timedelta(hours=2) and (o := self.outlook(now)) and o["ready"] and now < o["ready"]:
                c = o["charge"] if o["charge"] and o["charge"]["do"] else None
                self.day["pred"] = {
                    "ready": o["ready"].isoformat(), "sun": o["at_ready"], "plan": c["at_ready"] if c else o["at_ready"],
                    "kwh": c["kwh"] if c else 0.0, "packs_sun": o["packs_ready"], "packs_plan": c["packs_ready"] if c else o["packs_ready"],
                    "pv": round(o["pv"], 1),
                }
                self.brain.save()
            return False
        ready = dt_util.parse_datetime(pred["ready"])
        if ready is None or self.day.get("reviewed"):
            return False
        if now < ready:
            if last and self.grid_charging():
                live, hours = self.brain.live_flows(), min((now - last).total_seconds() / 3600, 0.25)
                self.day["grid"] = round(self.day.get("grid", 0.0) + min(live["batt"], live["grid"]) * hours, 3)
                self.brain.save()  # a restart in the middle of a charge must not lose what was counted
            return False
        self.day["reviewed"] = True
        self.brain.save()
        if now > ready + timedelta(minutes=30):  # Home Assistant was down at the time: the level says nothing now
            return False
        want = co.expected(pred, self.day.get("grid", 0.0))
        packs = self.packs(soc, self.brain.energy.spec().capacity_kwh)
        known = bool(packs) and packs[0]["measured"] and len(want["packs"]) == len(packs)
        self.past.append({
            "d": self.day["d"], "expected": want["soc"], "actual": round(soc, 1), "followed": want["followed"],
            "grid": round(self.day.get("grid", 0.0), 1), "plan_kwh": pred["kwh"], "pv": pred["pv"], "made": self.brain.energy._num(CONF_ST_DAY_PV),
            "packs": [{"name": k["name"], "expected": e, "actual": round(k["soc"], 1)} for k, e in zip(packs, want["packs"], strict=True)] if known else [],
        })
        del self.past[:-KEEP_DAYS]
        self.brain.log("energy", f"Charge plan: expected {want['soc']:.0f}% at {ready:%H:%M}, battery is at {soc:.0f}%")
        return True

    def report(self) -> dict[str, Any]:
        """The last two weeks, newest first, with the score."""
        return {**co.score(self.past), "need": co.ENOUGH_DAYS, "rows": self.past[-14:][::-1], "waiting": bool(self.day.get("pred")) and not self.day.get("reviewed")}

    # ---- the messages -----------------------------------------------------------------------------------
    def _morning_at(self, now: datetime) -> datetime:
        """Half an hour before a late-morning cheap window, so there is time to act; otherwise 09:00."""
        start = self.brain.energy.plan().shoulder_window[0]
        base = now.replace(minute=0, second=0, microsecond=0)
        return base.replace(hour=start - 1, minute=30) if 8 <= start <= 12 else base.replace(hour=9)

    def _extra_use(self, now: datetime) -> float | None:
        """House and car use since the morning message, over the usual for those hours (kWh)."""
        was, at, load = self.day.get("load"), self.day.get("at"), self.brain.energy._num(CONF_ST_DAY_LOAD)
        profile = self.brain.energy.profile
        start = dt_util.parse_datetime(at) if at else None
        if was is None or load is None or start is None or not profile:
            return None
        usual, t = 0.0, start
        while t < now:
            step = min(timedelta(minutes=15), now - t)
            usual += profile[dt_util.as_local(t).hour] * step.total_seconds() / 3600
            t += step
        return load - was - usual

    async def _tell(self, kind: str, text: str) -> None:
        self.day[kind] = True
        self.brain.log("energy", text)
        self.brain.save()
        await self.brain.speaker.push(text, title=TITLE)

    async def _tick(self, _now: datetime | None = None) -> None:
        try:
            self.review(dt_util.now())
        except Exception as err:
            _LOGGER.warning("Charge plan review failed: %s", err)
        try:
            await self.check(dt_util.now())
        except Exception as err:
            _LOGGER.warning("Battery full outlook failed: %s", err)

    async def check(self, now: datetime) -> str | None:
        """Send whichever message is due. Returns its kind."""
        soc = self.brain.energy._num(CONF_SOC)
        if soc is None:
            return None
        today = now.date().isoformat()
        if self.day.get("d") != today:
            self.day = {"d": today}
        if soc < ARM_BELOW and not self.day.get("armed"):
            self.day["armed"] = True
            self.brain.save()
        if not self.enabled:
            return None
        if soc >= co.FULL:
            if self.day.get("armed") and not self.day.get("full") and (o := self.outlook(now)):
                self.day["morning"] = self.day["midday"] = True  # it is full: nothing left to forecast
                await self._tell("full", co.full_text(o))
                return "full"
            return None
        if self.day.get("full"):
            return None
        due = self._morning_at(now)
        if not self.day.get("morning"):
            if due <= now < due + timedelta(hours=2) and (o := self.outlook(now)):
                self.day.update(peak=o["peak"], at=now.isoformat(), load=self.brain.energy._num(CONF_ST_DAY_LOAD))
                await self._tell("morning", co.morning_text(o))
                return "morning"
            if now < due + timedelta(hours=2):
                return None
        close = self.brain.energy.plan().shoulder_window[1]
        last = now.replace(hour=close if 13 <= close <= 16 else 14, minute=0, second=0, microsecond=0) - timedelta(minutes=30)
        if (not self.day.get("midday") and self.day.get("peak") is not None and now.hour >= 12 and now < last
                and (o := self.outlook(now)) and co.behind(o, self.day["peak"])):
            if (c := o["charge"]) and c["do"] and c["start"] <= now + timedelta(minutes=15):
                self.day["start"] = True  # this message already says to charge now
            await self._tell("midday", co.midday_text(o, self.day["peak"], self._extra_use(now)))
            return "midday"
        return await self._guide(now)
