"""Battery care feature: samples the home battery and the car every few minutes, keeps a small tally per day
and scores it against the chemistry profile (see care.py). Read-only: it never writes to a device."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from . import care
from .const import (
    CONF_BATTERY_KWH,
    CONF_CARE_CAR_CHEM,
    CONF_CARE_CAR_TEMP,
    CONF_CARE_HOME_CHEM,
    CONF_CARE_HOME_TEMP,
    CONF_EV_KWH,
    CONF_EV_SOC,
    CONF_NAME_BATTERY,
    CONF_NAME_EV,
    CONF_SOC,
    DOMAIN,
)
from .feature import Feature

SAMPLE_EVERY = timedelta(minutes=5)
KEEP_DAYS = 60
PACKS = ("home", "car")
UNAVAILABLE = {"unknown", "unavailable", ""}


def _blank_pack() -> dict[str, Any]:
    return {"days": [], "last_full": None, "first": None, "bf": False}


class Care(Feature):
    name = "care"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.store: Store[dict[str, Any]] = Store(self.hass, 1, f"{DOMAIN}.{brain.entry.entry_id}.care")
        self.packs: dict[str, dict[str, Any]] = {k: _blank_pack() for k in PACKS}
        self._prev: dict[str, care.Sample | None] = dict.fromkeys(PACKS)
        self.last: dict[str, dict[str, Any]] = {}
        self._coach: dict[str, dict[str, Any]] = {}

    # ---- persistence ----------------------------------------------------------------------
    def _dump(self) -> dict[str, Any]:
        return {k: {**p, "days": p["days"][-KEEP_DAYS:]} for k, p in self.packs.items()}

    def _save(self) -> None:
        self.store.async_delay_save(self._dump, 30)

    async def start(self) -> None:
        data = await self.store.async_load() or {}
        for k in PACKS:
            p = data.get(k)
            if isinstance(p, dict) and isinstance(p.get("days"), list):
                self.packs[k] = {**_blank_pack(), **p}
        self._unsubs.append(async_track_time_interval(self.hass, self._sample, SAMPLE_EVERY))
        self.hass.async_create_task(self._sample())

    def stop(self) -> None:
        super().stop()
        self.store.async_delay_save(self._dump, 0)

    # ---- settings -------------------------------------------------------------------------
    def config(self, kind: str) -> dict[str, Any] | None:
        """What this pack is, or None when its SoC sensor is not set."""
        o = self.brain.opts
        if kind == "home":
            soc, chem_key, temp = o.get(CONF_SOC), o.get(CONF_CARE_HOME_CHEM), o.get(CONF_CARE_HOME_TEMP)
            cap, label = o.get(CONF_BATTERY_KWH), o.get(CONF_NAME_BATTERY) or "Home battery"
        else:
            soc, chem_key, temp = o.get(CONF_EV_SOC), o.get(CONF_CARE_CAR_CHEM), o.get(CONF_CARE_CAR_TEMP)
            cap, label = o.get(CONF_EV_KWH), o.get(CONF_NAME_EV) or "EV"
        if not soc:
            return None
        try:
            cap_kwh = float(cap or 0)
        except (TypeError, ValueError):
            cap_kwh = 0.0
        return {"kind": kind, "soc": soc, "temp": temp or "", "chem_key": chem_key, "chem": care.profile(chem_key),
                "cap": cap_kwh, "label": label}

    # ---- readings -------------------------------------------------------------------------
    def _num(self, entity: str | None) -> float | None:
        st = self.hass.states.get(entity or "")
        if st is None or st.state in UNAVAILABLE:
            return None
        try:
            return float(st.state)
        except ValueError:
            return None

    def _temp(self, entity: str | None) -> float | None:
        value = self._num(entity)
        if value is None:
            return None
        unit = str(self.hass.states.get(entity).attributes.get("unit_of_measurement") or "")  # type: ignore[union-attr]
        return (value - 32.0) * 5.0 / 9.0 if "F" in unit.upper() else value

    def _kw(self, kind: str) -> float | None:
        if kind == "home":
            return self.brain.live_flows().get("batt")
        car = self.brain.sealion7.car
        return car.power_kw if car and car.power_kw is not None else 0.0

    # ---- sampling -------------------------------------------------------------------------
    def _today(self, pack: dict[str, Any], day: str) -> dict[str, Any]:
        if not pack["days"] or pack["days"][-1]["d"] != day:
            pack["days"].append(care.new_day(day))
            del pack["days"][:-KEEP_DAYS]
        return pack["days"][-1]

    def _backfill_home(self, cfg: dict[str, Any]) -> None:
        """Seed the home battery from the stored hourly history so a score exists straight away."""
        rows = list(self.brain.history.rows.values())
        pack = self.packs["home"]
        if pack["bf"] or not rows or not cfg["chem"] or cfg["cap"] <= 0:
            return
        tz = dt_util.get_default_time_zone()
        recent = sorted(rows, key=lambda r: r[0])[-care.WINDOW_DAYS * 24 - 1:]
        done = care.tally_hourly(recent, cfg["chem"], cfg["cap"], lambda ts: datetime.fromtimestamp(ts, tz).strftime("%Y-%m-%d"))
        have = {d["d"] for d in pack["days"]}
        pack["days"] = sorted([*pack["days"], *[d for d in done if d["d"] not in have]], key=lambda d: d["d"])[-KEEP_DAYS:]
        fulls = [r[0] for r in recent if r[5] is not None and r[5] >= cfg["chem"].full_soc - 1.5]
        if fulls and (pack["last_full"] or 0) < fulls[-1]:
            pack["last_full"] = float(fulls[-1])
        if pack["first"] is None:
            pack["first"] = float(recent[0][0])
        pack["bf"] = True

    async def _sample(self, _now: datetime | None = None) -> None:
        now = dt_util.now()
        ts, day = now.timestamp(), now.strftime("%Y-%m-%d")
        for kind in PACKS:
            cfg, pack = self.config(kind), self.packs[kind]
            if not cfg or not cfg["chem"]:
                self._prev[kind] = None
                continue
            if kind == "home":
                self._backfill_home(cfg)
            soc = self._num(cfg["soc"])
            cur = care.Sample(ts, soc, self._kw(kind), self._temp(cfg["temp"]) if cfg["temp"] else None)
            prev = self._prev[kind]
            if prev is not None:
                care.integrate(self._today(pack, day), prev, cur, cfg["chem"], cfg["cap"])
            if soc is not None:
                if soc >= cfg["chem"].full_soc:
                    pack["last_full"] = ts
                if pack["first"] is None:
                    pack["first"] = ts
            self._prev[kind] = cur
            self.last[kind] = self.assess(kind)
        self._save()

    # ---- results --------------------------------------------------------------------------
    def assess(self, kind: str) -> dict[str, Any]:
        cfg, pack = self.config(kind), self.packs[kind]
        if not cfg:
            return {"configured": False}
        base = {"configured": True, "kind": kind, "name": cfg["label"], "chem": cfg["chem_key"], "cap_kwh": cfg["cap"]}
        if not cfg["chem"]:
            return {**base, "state": "unknown_chem", "score": None, "grade": None, "advice": []}
        now = dt_util.now().timestamp()
        res = care.assess(cfg["chem"], pack["days"], cfg["cap"], now, pack["last_full"] or pack["first"])
        return {**base, "chem_name": cfg["chem"].name, "has_temp": bool(cfg["temp"]),
                "storage": [cfg["chem"].storage_lo, cfg["chem"].storage_hi], **res}

    def tip(self) -> str | None:
        """The single most useful thing to say about the batteries today, or None when there is nothing to fix.

        Only warnings and alerts count (an alert first), so a healthy battery stays quiet."""
        best: tuple[int, str] | None = None
        for kind in PACKS:
            res = self.last.get(kind) or {}
            for a in res.get("advice", []):
                rank = {"alert": 2, "warn": 1}.get(a["level"], 0)
                if rank and (best is None or rank > best[0]):
                    best = (rank, f"{res.get('name') or kind}: {a['text']}")
        return best[1] if best else None

    def coach_prompt(self, kind: str) -> str | None:
        """What the AI is told about one pack: numbers from the assessment only, no entity ids or addresses."""
        res = self.assess(kind)
        if not res.get("configured") or res.get("score") is None:
            return None
        lines = [f"Battery: {res.get('name')} ({res.get('chem_name')}, {res.get('cap_kwh')} kWh)",
                 f"Care score {res['score']} of 100 ({res.get('grade')}) over the last 14 days"]
        for key, label, unit in (("days_since_full", "Days since last full charge", ""), ("aging_x", "Ageing rate vs 25 C", "x"),
                                 ("efc_per_day", "Full cycles per day", ""), ("cycle_years", "Cycle life at this rate (years)", ""),
                                 ("hours", "Hours of data", "")):
            if res.get(key) is not None:
                lines.append(f"{label}: {res[key]}{unit}")
        if res.get("storage"):
            lines.append(f"Best resting level: {res['storage'][0]} to {res['storage'][1]} percent")
        if not res.get("has_temp"):
            lines.append("No battery temperature sensor is set, so heat and cold are not scored.")
        if res.get("penalties"):
            lines.append("Score lost to: " + ", ".join(f"{k} {v}" for k, v in res["penalties"].items()))
        for a in res.get("advice", []):
            lines.append(f"Finding ({a['level']}): {a['text']}")
        return "\n".join(lines)

    async def coach(self, kind: str, force: bool = False) -> dict[str, Any]:
        """A plain-language read of one pack from the AI agent. Cached 6 hours unless the advice changes."""
        if kind not in PACKS:
            raise HomeAssistantError("Unknown battery")
        facts = self.coach_prompt(kind)
        if facts is None:
            raise HomeAssistantError("Not enough readings yet to coach this battery")
        if not self.brain.agent_id():
            raise HomeAssistantError("No AI agent is set up in Home Assistant yet")
        now = dt_util.now()
        hit = self._coach.get(kind)
        if hit and not force and hit["facts"] == facts and now - hit["at"] < timedelta(hours=6):
            return {"answer": hit["answer"], "cached": True}
        if not self.brain.ai_allowed():
            raise HomeAssistantError("AI call budget used up for this hour")
        prompt = ("You are a careful battery health coach for a home. Using only the facts below, explain in plain words, "
                  "in at most five short sentences, how this battery is being treated and the one or two changes that "
                  "would help most. The chemistry limits are typical ranges, not the maker's datasheet, so say to check "
                  "the manual or maker before acting on anything that touches a warranty. Do not invent numbers. "
                  "No markdown.\n\n" + facts)
        answer = await self.brain.ask_agent(prompt)
        if not answer:
            raise HomeAssistantError("The AI agent gave no answer")
        self._coach[kind] = {"facts": facts, "answer": answer, "at": now}
        return {"answer": answer, "cached": False}

    def score(self, kind: str) -> int | None:
        return (self.last.get(kind) or {}).get("score")

    def status(self) -> dict[str, Any]:
        return {"packs": [self.assess(k) for k in PACKS], "profiles": care.profile_list()}
