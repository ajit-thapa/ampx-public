"""Energy brain: tariff-aware snapshot and battery/EV actions."""

from __future__ import annotations

import logging
from dataclasses import replace
from datetime import date, datetime, timedelta
from typing import TYPE_CHECKING, Any

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util

from . import ladder, planner, safety, tariff
from .const import (
    CONF_AP_PLANNER,
    CONF_BATT_MAX_KW,
    CONF_BATTERY_KWH,
    CONF_CHARGE_TARGET,
    CONF_CYCLE_COST,
    CONF_DEMAND_HIGH,
    CONF_DEMAND_LOW,
    CONF_DISCHARGE_TARGET,
    CONF_DURATION,
    CONF_EFFICIENCY,
    CONF_ENGINE,
    CONF_EV_ENERGY,
    CONF_EV_KWH,
    CONF_EV_PLUG,
    CONF_EV_PRIORITY,
    CONF_EV_SOC,
    CONF_EV_START,
    CONF_EV_TARGET,
    CONF_EV_TRICKLE_KW,
    CONF_EXPORT_FLOOR,
    CONF_EXPORT_KW,
    CONF_EXPORT_MIN_SOC,
    CONF_FIT_EVENING,
    CONF_FIT_EVENING_END,
    CONF_FIT_EVENING_START,
    CONF_FIT_MORNING,
    CONF_FIT_MORNING_END,
    CONF_FIT_MORNING_START,
    CONF_FIT_OTHER,
    CONF_FLAT_FIT,
    CONF_FLAT_RATE,
    CONF_HIGH_MONTHS,
    CONF_HOLIDAYS,
    CONF_HOUSE_RULE,
    CONF_LOW_SOLAR,
    CONF_MODE,
    CONF_MPC,
    CONF_PEAK_DAYS,
    CONF_PEAK_END,
    CONF_PEAK_START,
    CONF_POWER,
    CONF_PRICE_BUY,
    CONF_PRICE_CHEAP,
    CONF_PRICE_PEAK,
    CONF_PRICE_SELL,
    CONF_PRICE_SELL_NEGATIVE,
    CONF_PV_TODAY,
    CONF_PV_TOMORROW,
    CONF_RATE_HIGH_PEAK,
    CONF_RATE_LOW_PEAK,
    CONF_RATE_OFF_PEAK,
    CONF_RATE_SHOULDER,
    CONF_RESERVE,
    CONF_SHOULDER_END,
    CONF_SHOULDER_START,
    CONF_SOC,
    CONF_ST_BATT,
    CONF_ST_DAY_EXPORT,
    CONF_ST_DAY_IMPORT,
    CONF_ST_DAY_LOAD,
    CONF_ST_DAY_PV,
    CONF_ST_GRID,
    CONF_STOP,
    CONF_SUPPLY,
    CONF_TARIFF_TYPE,
    CONF_TOPUP_KW,
    ENGINE_HEARTH,
    ENGINE_LABELS,
)

if TYPE_CHECKING:
    from .runtime import Hearth

_LOGGER = logging.getLogger(__name__)
UNKNOWN = ("unknown", "unavailable", "none", "")
OBSERVED = "observe only: nothing sent"
SOURCE_GRACE_S = 180  # how long a just-started dispatch may take to show in the inverter's mode
EDGE_S = 120  # after a tariff window changes, timers and Autopilot get this long to stop their own dispatch


def hour(value: Any) -> int:
    """Hour of a "HH:MM[:SS]" option (or a plain number of hours)."""
    if isinstance(value, (int, float)):
        return int(value) % 24
    try:
        return int(str(value).split(":")[0]) % 24
    except ValueError:
        return 0


def months(value: Any) -> tuple[int, ...]:
    out = []
    for m in value or []:
        try:
            if 1 <= int(m) <= 12:
                out.append(int(m))
        except (TypeError, ValueError):
            continue
    return tuple(out)


class EnergyBrain:
    """Reads the house, applies the tariff, and (optionally) drives the battery."""

    def __init__(self, hass: HomeAssistant, brain: Hearth) -> None:
        self.hass = hass
        self.brain = brain
        # Today's export earnings, built minute by minute from the export counter at the rate of the moment.
        self.earned: dict[str, Any] = {"day": None, "cents": 0.0, "last": None}
        # demand charge: highest 30-min grid import (kW) this month inside the demand window
        self.demand: dict[str, Any] = {"month": None, "max_kw": 0.0, "at": None, "slot": None, "start": None, "in": False}
        self.ev_guard_note: str | None = None
        self.house_only = False  # Hearth is running the battery at house load so the grid charges the EV
        self.house_note: str | None = None
        self._rule_told: dict[str, str] = {}
        self.house_kwh_day = 22.0  # average daily use, refreshed hourly from history
        self.profile: list[float] | None = None  # house kWh per hour of day, EV charging removed
        self.holidays: set[date] = set()  # public holidays for the next year, from the calendar
        self.plan_result: dict[str, Any] | None = None
        self.watch = safety.FreezeWatch()
        self.gate = safety.CommandGate()
        self.verdict: ladder.Verdict | None = None  # the decision ladder's latest answer
        self.dispatch_source: str | None = None  # who started the running dispatch: manual, plan or autopilot
        self._source_at: datetime | None = None
        self._house_only_at: datetime | None = None

    # ---- inputs ---------------------------------------------------------
    def plan(self) -> tariff.Plan:
        o = self.brain.opts
        kind = str(o.get(CONF_TARIFF_TYPE) or "tou")
        return tariff.Plan(
            kind="flat" if kind == "flat" else "tou",
            flat_rate=float(o.get(CONF_FLAT_RATE) or 0),
            flat_fit=float(o.get(CONF_FLAT_FIT) or 0),
            high_season_peak=float(o[CONF_RATE_HIGH_PEAK]),
            low_season_peak=float(o[CONF_RATE_LOW_PEAK]),
            shoulder=float(o[CONF_RATE_SHOULDER]),
            off_peak=float(o[CONF_RATE_OFF_PEAK]),
            supply_charge=float(o[CONF_SUPPLY]),
            fit_evening=float(o[CONF_FIT_EVENING]),
            fit_morning=float(o[CONF_FIT_MORNING]),
            fit_off_peak=float(o[CONF_FIT_OTHER]),
            high_months=months(o.get(CONF_HIGH_MONTHS)),
            shoulder_window=(hour(o[CONF_SHOULDER_START]), hour(o[CONF_SHOULDER_END])),
            peak_window=(hour(o[CONF_PEAK_START]), hour(o[CONF_PEAK_END])),
            fit_evening_window=(hour(o[CONF_FIT_EVENING_START]), hour(o[CONF_FIT_EVENING_END])),
            fit_morning_window=(hour(o[CONF_FIT_MORNING_START]), hour(o[CONF_FIT_MORNING_END])),
            peak_days=str(o.get(CONF_PEAK_DAYS) or "business"),
            demand_rate_high=float(o.get(CONF_DEMAND_HIGH) or 0),
            demand_rate_low=float(o.get(CONF_DEMAND_LOW) or 0),
        )

    def _prices(self, key: str, now: datetime, negate: bool = False) -> list[tariff.Interval]:
        entity_id = self.brain.opts.get(key)
        state = self.hass.states.get(entity_id) if entity_id else None
        if state is None:
            return []
        value = None if state.state in UNKNOWN else state.state
        return tariff.parse_prices(value, dict(state.attributes), state.attributes.get("unit_of_measurement"),
                                   now, negate=negate)

    def tariff_now(self, now: datetime | None = None) -> tariff.FixedTOU:
        """The tariff as it stands now. A dynamic plan reads its price sensors; without prices it
        is the time-of-use plan, so a missing sensor never leaves Hearth without rates."""
        o = self.brain.opts
        plan = self.plan()
        if o.get(CONF_TARIFF_TYPE) == "dynamic":
            now = now or dt_util.now()
            buy = self._prices(CONF_PRICE_BUY, now)
            if buy:
                sell = self._prices(CONF_PRICE_SELL, now, negate=bool(o.get(CONF_PRICE_SELL_NEGATIVE)))
                return tariff.Dynamic(plan, buy, sell, float(o.get(CONF_PRICE_CHEAP) or 15),
                                      float(o.get(CONF_PRICE_PEAK) or 40), self.is_holiday, now)
        return tariff.FixedTOU(plan, self.is_holiday)

    def _num(self, key: str) -> float | None:
        entity_id = self.brain.opts.get(key)
        if not entity_id:
            return None
        state = self.hass.states.get(entity_id)
        if state is None or state.state in UNKNOWN:
            return None
        try:
            return float(state.state)
        except ValueError:
            return None

    def _is_on(self, key: str) -> bool:
        entity_id = self.brain.opts.get(key)
        state = self.hass.states.get(entity_id) if entity_id else None
        return state is not None and state.state == "on"

    def is_holiday(self, day: date) -> bool:
        """Public holiday? Uses the cached year of calendar events, and today's calendar state."""
        if day in self.holidays:
            return True
        entity_id = self.brain.opts.get(CONF_HOLIDAYS)
        if not entity_id or day != dt_util.now().date():
            return False
        state = self.hass.states.get(entity_id)
        return state is not None and state.state == "on"

    @staticmethod
    def _tomorrow_estimate(state: Any) -> float | None:
        """Prefer the central (P50) estimate when the sensor offers one."""
        if state is None or state.state in UNKNOWN:
            return None
        estimate = state.attributes.get("estimate")
        try:
            return float(estimate if estimate is not None else state.state)
        except (TypeError, ValueError):
            return None

    # ---- snapshot -------------------------------------------------------
    def snapshot(self) -> dict[str, Any]:
        o = self.brain.opts
        plan = self.plan()
        now = dt_util.now()
        holiday = self.is_holiday(now.date())
        tar = self.tariff_now(now)
        cur = tar.period(now)
        change_at, change_to = tar.next_change(now)
        bat_kwh = float(o[CONF_BATTERY_KWH])
        ev_kwh = float(o[CONF_EV_KWH])
        reserve = float(o[CONF_RESERVE])
        soc = self._num(CONF_SOC)
        ev_soc = self._num(CONF_EV_SOC)
        ev_target = self._num(CONF_EV_TARGET)
        pv = self.brain.solar.today()
        tomorrow = self.brain.solar.tomorrow()
        if tomorrow is None:
            tomorrow = self._tomorrow_estimate(self.hass.states.get(o.get(CONF_PV_TOMORROW) or ""))
        plugged = self._is_on(CONF_EV_PLUG)
        shortfall = (
            tariff.pv_shortfall(pv, soc, bat_kwh, plugged, ev_soc, ev_target, ev_kwh)
            if pv is not None and soc is not None
            else None
        )
        export_cover = tariff.export_kwh_to_cover(plan)
        data: dict[str, Any] = {
            "period": cur,
            "import_rate": round(tar.import_rate(now), 3),
            "feed_in_rate": round(tar.feed_in_rate(now), 3),
            "fit_high": tar.export_pays(now) if plan.kind != "tou" or not tar.deterministic
            else tar.feed_in_rate(now) >= plan.fit_evening > max(plan.fit_morning, plan.fit_off_peak),
            "tariff_type": "dynamic" if not tar.deterministic else plan.kind,
            "prices_live": not tar.deterministic,
            "shoulder_window": f"{plan.shoulder_window[0]:02d}:00 to {plan.shoulder_window[1]:02d}:00",
            "next_period": change_to,
            "next_change": change_at,
            "business_day": tariff.is_business_day(now.date(), holiday),
            "high_season": tariff.is_high_season(now.date(), plan),
            "export_to_cover": export_cover,
            "daily_charge": round(plan.supply_charge / 100, 2),
            "pv_today": pv,
            "pv_tomorrow": tomorrow,
            "solar_day": tariff.solar_day(pv, float(o[CONF_LOW_SOLAR])),
            "pv_shortfall": shortfall,
            "battery_soc": soc,
            "battery_stored": tariff.stored_kwh(soc, bat_kwh) if soc is not None else None,
            "battery_usable": tariff.usable_kwh(soc, bat_kwh, reserve) if soc is not None else None,
            "battery_room": tariff.room_kwh(soc, bat_kwh) if soc is not None else None,
            "ev_soc": ev_soc,
            "ev_stored": tariff.stored_kwh(ev_soc, ev_kwh) if ev_soc is not None else None,
            "ev_room": tariff.room_kwh(ev_soc, ev_kwh) if ev_soc is not None else None,
            "ev_plugged": plugged,
            "low_solar": float(o[CONF_LOW_SOLAR]),
        }
        data["export_earned"] = round(self.earned["cents"] / 100, 2)
        data["solar_forecast"] = self.brain.solar.snapshot()
        data["demand"] = self.demand_status(now)
        data["supply_left"] = round(self.supply_left(), 2)
        data["battery_runtime"] = tariff.battery_runtime(now, soc, bat_kwh, reserve, self.profile, self.house_kwh_day, plan)
        data["budget"] = tariff.battery_budget(now, soc, bat_kwh, reserve, plan, self.house_kwh_day, self.supply_left(), self.profile)
        data["ev_guard"] = self.ev_guard_note
        data["house_rule"] = bool(o.get(CONF_HOUSE_RULE))
        data["decision_engine"] = o.get(CONF_ENGINE) or ENGINE_HEARTH
        data["house_note"] = self.house_note
        data["storage_summary"] = self._storage_summary(data, bat_kwh, ev_kwh)
        data["summary"] = self._summary(data)
        return data

    @staticmethod
    def _storage_summary(d: dict[str, Any], bat_kwh: float, ev_kwh: float) -> str:
        parts = []
        if d["battery_soc"] is not None:
            parts.append(
                f"Battery {d['battery_stored']}/{bat_kwh:g} kWh "
                f"({d['battery_soc']:.0f}%, room {d['battery_room']} kWh)"
            )
        if d["ev_soc"] is not None:
            parts.append(
                f"EV {d['ev_stored']}/{ev_kwh:g} kWh "
                f"({d['ev_soc']:.0f}%, room {d['ev_room']} kWh)"
            )
        return " | ".join(parts)[:255]

    @staticmethod
    def _summary(d: dict[str, Any]) -> str:
        name = d["period"].replace("_", " ")
        parts = [
            f"{name.capitalize()} {d['import_rate']:g}c",
            f"next {d['next_period'].replace('_', ' ')} {d['next_change'].astimezone().strftime('%H:%M')}",
        ]
        if d.get("fit_high"):
            parts.insert(0, f"Export {d['feed_in_rate']:g}c now")
        if d["pv_today"] is not None:
            parts.append(f"solar {d['pv_today']:.0f} kWh ({d['solar_day']})")
        if d["battery_soc"] is not None:
            parts.append(f"battery {d['battery_soc']:.0f}%")
        parts.append(f"daily charge ${d['daily_charge']:.2f}")
        return " | ".join(parts)[:255]

    # ---- planner inputs and the 48-hour plan -----------------------------
    async def refresh_holidays(self) -> None:
        """Cache a year of public holidays so the tariff knows future no-peak days."""
        entity_id = self.brain.opts.get(CONF_HOLIDAYS)
        if not entity_id or self.hass.states.get(entity_id) is None:
            return
        now = dt_util.now()
        try:
            res = await self.hass.services.async_call(
                "calendar", "get_events",
                {"entity_id": entity_id, "start_date_time": now.isoformat(), "end_date_time": (now + timedelta(days=366)).isoformat()},
                blocking=True, return_response=True,
            )
        except Exception as err:
            _LOGGER.debug("Holidays not loaded: %s", err)
            return
        days: set[date] = set()
        for ev in ((res or {}).get(entity_id) or {}).get("events", []):
            try:
                days.add(date.fromisoformat(str(ev.get("start", ""))[:10]))
            except ValueError:
                continue
        self.holidays = days

    async def refresh_profile(self, days: int = 14) -> None:
        """House use per hour of day over the last two weeks, with EV charging taken out."""
        o = self.brain.opts
        load_id, ev_id = o.get(CONF_ST_DAY_LOAD), o.get(CONF_EV_ENERGY)
        if not load_id:
            return
        try:
            from homeassistant.components.recorder import get_instance
            from homeassistant.components.recorder.statistics import (
                statistics_during_period,
            )

            ids = {load_id} | ({ev_id} if ev_id else set())
            start = dt_util.utcnow() - timedelta(days=days)
            stats = await get_instance(self.hass).async_add_executor_job(
                statistics_during_period, self.hass, start, None, ids, "hour", None, {"state"}
            )
        except Exception as err:
            _LOGGER.debug("No load history: %s", err)
            return
        self.profile_from_stats(stats.get(load_id, []), stats.get(ev_id, []) if ev_id else [])

    def profile_from_stats(self, load_rows: list[dict], ev_rows: list[dict]) -> None:
        def deltas(rows: list[dict], lifetime: bool) -> dict[datetime, float]:
            out: dict[datetime, float] = {}
            prev = None
            for r in sorted(rows, key=lambda r: r["start"]):
                v = r.get("state")
                if v is None:
                    continue
                t = r["start"] if isinstance(r["start"], datetime) else dt_util.utc_from_timestamp(r["start"])
                lt = dt_util.as_local(t)
                if prev is None or (not lifetime and lt.hour == 0):
                    d = v if not lifetime and prev is not None else 0.0
                else:
                    d = v - prev
                if d < 0:  # a real reset starts near zero; a small dip is only the meter correcting itself
                    d = v if not lifetime and v < prev / 2 else 0.0
                prev = v
                if 0 <= d < 30:
                    out[lt] = d
            return out
        load, ev = deltas(load_rows, False), deltas(ev_rows, True)
        sums, counts = [0.0] * 24, [0] * 24
        for t, kwh in load.items():
            house = max(kwh - ev.get(t, 0.0), 0.0)
            sums[t.hour] += house
            counts[t.hour] += 1
        if sum(counts) < 24 * 3:  # under three days of data: not enough to trust
            return
        flat = sum(sums) / max(sum(counts), 1)
        self.profile = [round(sums[h] / counts[h], 3) if counts[h] else flat for h in range(24)]
        self.house_kwh_day = round(sum(self.profile), 1)

    def house_needs(self, now: datetime | None = None) -> dict[str, float | None]:
        """What the house alone needs from the battery (kWh), for the house rule.

        ``until_cheap``: from now until the next cheap window opens. ``night``: from the end of
        today's cheap window until the next one, and ``pv_after``: forecast solar after it ends."""
        now = now or dt_util.now()
        o, plan = self.brain.opts, self.plan()
        cap, res = float(o[CONF_BATTERY_KWH]), float(o[CONF_RESERVE])
        b = tariff.battery_budget(now, 100.0, cap, res, plan, self.house_kwh_day, 0.0, self.profile)
        end = now.replace(hour=plan.shoulder_window[1] % 24, minute=0, second=0, microsecond=0)
        at = max(now, end)
        n = tariff.battery_budget(at, 100.0, cap, res, plan, self.house_kwh_day, 0.0, self.profile)
        pv = self._num(CONF_PV_TODAY)
        hours = [h / 2 for h in range(48)]
        shape = planner.solar_shape(1.0, hours)
        frac = sum(v for h, v in zip(hours, shape) if h >= at.hour + at.minute / 60) / (sum(shape) or 1.0)
        return {"until_cheap": b["house"] if b else None, "night": n["house"] if n else None,
                "pv_after": round(pv * frac, 1) if pv is not None and at.date() == now.date() else 0.0}

    def spec(self) -> planner.BatterySpec:
        o = self.brain.opts
        spec = planner.BatterySpec(
            capacity_kwh=float(o[CONF_BATTERY_KWH]), reserve_pct=float(o[CONF_RESERVE]),
            max_kw=float(o.get(CONF_BATT_MAX_KW) or 10), topup_kw=float(o[CONF_TOPUP_KW]),
            export_kw=float(o[CONF_EXPORT_KW]), min_export_floor=float(o[CONF_EXPORT_FLOOR]),
            cycle_cost_c=float(o.get(CONF_CYCLE_COST) or 0),
            efficiency=min(max(float(o.get(CONF_EFFICIENCY) or 90) / 100, 0.5), 1.0),
            house_rule=bool(o.get(CONF_HOUSE_RULE)),
        )
        real = getattr(self.brain, "evidence", None)
        learnt = real.applied() if real else None  # only a high-confidence calibration changes planning values
        return replace(spec, capacity_kwh=learnt[0], efficiency=learnt[1]) if learnt else spec

    def run_planner(self, now: datetime | None = None) -> dict[str, Any] | None:
        """Search the next 48 hours for the cheapest battery plan."""
        now = now or dt_util.now()
        soc = self._num(CONF_SOC)
        if soc is None:
            return self.plan_result
        o = self.brain.opts
        made = self._num(CONF_ST_DAY_PV)
        fc_today = self.brain.solar.today()
        left = max((fc_today or 0.0) - (made or 0.0), 0.0)
        tomorrow = self.brain.solar.tomorrow()
        if tomorrow is None:
            tomorrow = self._tomorrow_estimate(self.hass.states.get(o.get(CONF_PV_TOMORROW) or ""))
        profile = self.profile or [self.house_kwh_day / 24] * 24
        tar = self.tariff_now(now)
        result = planner.current_plan((now, tar, soc, self.spec(), profile, left, tomorrow if tomorrow is not None else (fc_today or 0.0)),
                                      mpc_enabled=bool(o.get(CONF_MPC)))
        result["follow"] = bool(o.get(CONF_AP_PLANNER))
        result["profile_source"] = "history, EV removed" if self.profile else "average daily use"
        self.plan_result = result
        return result

    # ---- export earnings and the EV-first guard --------------------------
    def track_export(self, now: datetime | None = None) -> float:
        """Add the kWh exported since the last call at the current feed-in rate. Returns cents earned today."""
        now = now or dt_util.now()
        day = now.date().isoformat()
        kwh = self._num(CONF_ST_DAY_EXPORT)
        e = self.earned
        if e["day"] != day:
            e.update(day=day, cents=0.0, last=None)
            self.ev_guard_note = None
        if kwh is not None:
            last = e["last"]
            if last is not None and 0 <= kwh - last < 5:
                e["cents"] += (kwh - last) * self.tariff_now(now).feed_in_rate(now)
            e["last"] = kwh
        return e["cents"]

    def track_demand(self, now: datetime | None = None) -> bool:
        """Close each 30-minute slot: its import kWh x 2 is the slot's kW. Returns True when the month's peak rises."""
        now = now or dt_util.now()
        d, plan = self.demand, self.plan()
        month = now.strftime("%Y-%m")
        if d["month"] != month:
            d.update(month=month, max_kw=0.0, at=None)
        slot = now.replace(minute=0 if now.minute < 30 else 30, second=0, microsecond=0).isoformat()
        kwh = self._num(CONF_ST_DAY_IMPORT)
        raised = False
        if slot != d["slot"]:
            if d["slot"] is not None and d["in"] and kwh is not None and d["start"] is not None and 0 <= kwh - d["start"] < 20:
                kw = (kwh - d["start"]) * 2
                if kw > d["max_kw"]:
                    d.update(max_kw=round(kw, 3), at=d["slot"])
                    raised = True
            d["slot"], d["start"] = slot, kwh
            d["in"] = tariff.in_demand_window(now, plan, self.is_holiday(now.date()))
        return raised

    def demand_status(self, now: datetime | None = None) -> dict[str, Any] | None:
        now = now or dt_util.now()
        plan = self.plan()
        if tariff.demand_rate(now.date(), plan) <= 0 and plan.demand_rate_high <= 0 and plan.demand_rate_low <= 0:
            return None
        d = self.demand
        kwh, slot_kw = self._num(CONF_ST_DAY_IMPORT), None
        if d["in"] and kwh is not None and d["start"] is not None and d["slot"]:
            mins = max((now - dt_util.parse_datetime(d["slot"])).total_seconds() / 60, 1)
            slot_kw = round(max(kwh - d["start"], 0) * 60 / mins, 2)  # pace of the running slot
        win = tariff.demand_window(now.date(), plan)
        return {"max_kw": d["max_kw"], "at": d["at"], "in_window": tariff.in_demand_window(now, plan, self.is_holiday(now.date())),
                "window": f"{win[0]:02d}:00-{win[1]:02d}:00", "rate": tariff.demand_rate(now.date(), plan),
                "month_cost": round(tariff.demand_cost(d["max_kw"], now.date(), plan), 2), "slot_kw": slot_kw}

    def supply_left(self) -> float:
        """Dollars of today's supply charge not yet covered by exports."""
        return max(self.plan().supply_charge - self.earned["cents"], 0.0) / 100

    async def ev_guard(self, now: datetime | None = None) -> str | None:
        """While the EV charges during a forced export, keep the battery feeding the car first.
        Export at the set power until the day's supply charge is covered, then only a trickle
        (default 200 W) so the inverter's own use never comes from the grid."""
        now = now or dt_util.now()
        o = self.brain.opts
        if self.brain.face() or self.brain.observe():
            return None
        if not o.get(CONF_EV_PRIORITY):
            return None
        mode_id = o.get(CONF_MODE)
        state = self.hass.states.get(mode_id) if mode_id else None
        if state is None or state.state != "Force Discharge" or self.house_only:
            return None
        live = self.brain.live_flows()
        ev = live["ev"]
        if ev < 0.5:
            return None
        home = max(live["load"] - ev, 0.0)
        budget = tariff.battery_budget(now, self._num(CONF_SOC), float(o[CONF_BATTERY_KWH]), float(o[CONF_RESERVE]),
                                       self.plan(), self.house_kwh_day, self.supply_left(), self.profile)
        short = budget is not None and budget["house"] > budget["usable"]  # the house alone needs all that's left
        covered = self.supply_left() <= 0.004 or short
        pays = self.tariff_now(now).export_pays(now)
        trickle = covered or not pays  # nothing worth exporting: just cover the EV and the house
        extra = float(o.get(CONF_EV_TRICKLE_KW) or 0.0) if trickle else float(o[CONF_EXPORT_KW])
        want = round(min(float(o.get(CONF_BATT_MAX_KW) or 10.0), ev + home + extra), 1)
        if covered and not short and self.earned.get("covered") != self.earned["day"]:
            self.earned["covered"] = self.earned["day"]
            msg = (f"Supply charge covered (${self.plan().supply_charge / 100:.2f} earned). "
                   f"Battery now powers the EV, exporting just {extra * 1000:.0f} W.")
            self.brain.log("energy", msg)
            await self.brain.speaker.push(msg, title="Hearth energy")
        if short:
            self.ev_guard_note = (f"EV first: battery needed for the house until {budget['until']} "
                                  f"({budget['house']:.0f} kWh, {budget['usable']:.0f} kWh usable), so exporting only {extra * 1000:.0f} W.")
        elif covered:
            self.ev_guard_note = (f"EV first: supply charge covered. Battery {want:.1f} kW covers the EV ({ev:.1f} kW) and house, "
                                  f"exporting about {extra * 1000:.0f} W.")
        elif pays:
            self.ev_guard_note = (f"EV first: battery {want:.1f} kW covers the EV ({ev:.1f} kW) and house, "
                                  f"exporting the rest until ${self.supply_left():.2f} supply is covered.")
        else:
            self.ev_guard_note = (f"EV first: feed-in is low now. Battery {want:.1f} kW covers the EV ({ev:.1f} kW) and house, "
                                  f"exporting about {extra * 1000:.0f} W.")
        power = self._num(CONF_POWER)
        reason = "ev_first:trickle" if trickle else "ev_first:export"
        # raising keeps the EV and house off the grid, so it never waits; lowering waits out the dwell
        if self.gate.allow(power, want, now, reason, urgent=power is None or want > power):
            if await self._set("number", "set_value", CONF_POWER, value=want):
                self.gate.sent(now, reason)
            return "trickle" if trickle else "adjusted"
        return "ok"

    async def _tell_once(self, key: str, msg: str) -> None:
        day = dt_util.now().date().isoformat()
        if self._rule_told.get(key) == day:
            return
        self._rule_told[key] = day
        self.brain.log("energy", msg)
        await self.brain.speaker.push(msg, title="Hearth energy")

    def stale_reason(self, now: datetime, forced: bool) -> str | None:
        """Why the readings can't be trusted right now, or None.

        The battery level may sit on one value for hours, so only its absence counts. The grid
        reading moves while a dispatch is forced, so there a stuck value counts too. A rounded
        grid reading can sit still under an export limit, though, while a frozen meter link
        freezes every reading: so when battery power is known, it must be stuck as well."""
        o = self.brain.opts
        mins = self.watch.after_s // 60
        gone = self.watch.missing_after_s // 60
        if o.get(CONF_SOC):
            self.watch.update("soc", self._num(CONF_SOC), now)
            if self.watch.state("soc", now, may_hold=True):
                return f"battery level missing for {gone} min"
        if not (forced and o.get(CONF_ST_GRID)):
            self.watch.clear("grid")
            self.watch.clear("batt")
            return None
        self.watch.update("grid", self._num(CONF_ST_GRID), now)
        grid = self.watch.state("grid", now)
        if grid == "missing":
            return f"grid reading missing for {gone} min"
        if o.get(CONF_ST_BATT):
            self.watch.update("batt", self._num(CONF_ST_BATT), now)
            if self.watch.state("batt", now) == "missing":
                return f"battery power reading missing for {gone} min"
            if grid == "stuck" and self.watch.state("batt", now) is None:
                return None
        return f"grid reading {grid} for {mins} min" if grid else None

    def ladder_inputs(self, now: datetime) -> tuple[ladder.Inputs, dict[str, Any]]:
        """Facts for the decision ladder, plus the numbers its actions need."""
        o, plan = self.brain.opts, self.plan()
        mode_id = o.get(CONF_MODE)
        state = self.hass.states.get(mode_id) if mode_id else None
        mode = state.state if state else None
        forced = mode in (ladder.CHARGE, ladder.DISCHARGE)
        if not forced and self._source_at and (now - self._source_at).total_seconds() > SOURCE_GRACE_S:
            self.dispatch_source = None  # the dispatch ended on its own
        soc = self._num(CONF_SOC)
        cap, res = float(o[CONF_BATTERY_KWH]), float(o[CONF_RESERVE])
        need = self.house_needs(now)["until_cheap"] or 0.0
        usable = None if soc is None else max(soc - res, 0.0) / 100 * cap
        live = self.brain.live_flows()
        held = (now - self._house_only_at).total_seconds() if self._house_only_at else float("inf")
        tar = self.tariff_now(now)
        period, pays = tar.period(now), tar.export_pays(now)
        before = now - timedelta(seconds=EDGE_S)
        edge = (period != tar.period(before) or pays != tar.export_pays(before))
        inputs = ladder.Inputs(
            stale=self.stale_reason(now, forced or self.house_only),
            period=period,
            mode=mode, soc=soc, reserve=res, house_rule=bool(o.get(CONF_HOUSE_RULE)),
            spare_kwh=None if usable is None else usable - need,
            ev_kw=live["ev"], acting=self.brain.control_mode() in ("auto", "timers"),
            house_only=self.house_only, held_s=held,
            export_pays=pays, source=self.dispatch_source, edge=edge,
        )
        return inputs, {"plan": plan, "need": need, "res": res, "ev": live["ev"], "home": max(live["load"] - live["ev"], 0.0)}

    async def house_guard(self, now: datetime | None = None) -> str | None:
        """Run the decision ladder once and carry out its verdict. Called every minute.

        The rules and their order live in ladder.py: stale readings hand the battery back, peak
        never charges it from the grid, an EV on the off-peak grid leaves the battery covering only
        the house, a forced export stops at the reserve and at the house's share, and nothing is
        exported while feed-in is low. Every verdict goes to the journal when it changes.

        While the inverter's own schedule decides, Hearth judges nothing. In observe mode the verdict
        is logged and nothing is sent."""
        now = now or dt_util.now()
        if self.brain.face():
            return None  # the inverter's own schedule decides; Hearth (the face) does not judge it
        inputs, ctx = self.ladder_inputs(now)
        verdict = self.verdict = ladder.evaluate(inputs)
        writes = verdict.action in ladder.WRITES
        observe = self.brain.observe()
        self.brain.journal.note(verdict, now, soc=inputs.soc, mode=inputs.mode, observe=observe and writes)
        self.house_note = None
        if observe:
            return "observed" if writes else None
        return await self._carry_out(verdict, ctx, now)

    async def _carry_out(self, v: ladder.Verdict, ctx: dict[str, Any], now: datetime) -> str | None:
        cheap = f"{ctx['plan'].shoulder_window[0]:02d}:00"
        if v.action == ladder.HAND_BACK:
            self.house_only, self._house_only_at, self.ev_guard_note = False, None, None
            await self.stop()
            await self._tell_once("stale", f"Battery handed back to the inverter: {v.reason}.")
            return "handed_back"
        if v.action == ladder.STOP_CHARGE:
            await self.stop(only_mode=ladder.CHARGE)
            await self._tell_once("peak_charge", "Grid charging stopped: it is peak rate.")
            return "charge_stopped"
        if v.action == ladder.HOUSE_ONLY:
            return await self._run_house_only(now, ctx)
        if v.action == ladder.RESUME:
            return await self._end_house_only()
        if v.action == ladder.STOP_DISCHARGE:
            await self.stop(only_mode=ladder.DISCHARGE)
            self.ev_guard_note = None
            if v.rule == ladder.EXPORT_CAP:
                await self._tell_once("export_cap", "Export stopped: feed-in is low now, so the battery only covers the house.")
                return "export_capped"
            if v.rule == ladder.RESERVE:
                await self._tell_once("reserve", f"Export stopped: battery at the {ctx['res']:.0f}% reserve.")
            else:
                await self._tell_once("export", f"Export stopped: the battery keeps {ctx['need']:.0f} kWh for the house until "
                                                f"{cheap}, so the house won't buy grid power.")
            return "export_stopped"
        if v.action == ladder.PAUSE_EV:
            self.house_note = f"Peak: the battery can't carry the EV ({ctx['ev']:.1f} kW) and the house until {cheap}. Pause the EV."
            await self._tell_once("peak_ev", self.house_note)
            return "pause_ev"
        return None

    async def _run_house_only(self, now: datetime, ctx: dict[str, Any]) -> str:
        """Battery at the house's load, so the grid feeds only the EV."""
        o = self.brain.opts
        home, ev = ctx["home"], ctx["ev"]
        want = round(min(float(o.get(CONF_BATT_MAX_KW) or 10.0), home + float(o.get(CONF_EV_TRICKLE_KW) or 0.0)), 1)
        if not self.house_only:
            await self._set("number", "set_value", CONF_DURATION, value=240)
            await self._set("number", "set_value", CONF_DISCHARGE_TARGET, value=ctx["res"])
            await self._set("number", "set_value", CONF_POWER, value=want)
            if not await self._set("select", "select_option", CONF_MODE, option=ladder.DISCHARGE):
                return "failed"
            self.house_only, self._house_only_at = True, now
            self.gate.sent(now, "house_only")
            self.brain.log("energy", f"house rule: battery covers the house ({want:.1f} kW), grid charges the EV")
        else:
            current = self._num(CONF_POWER)
            # raising keeps the house off the grid, so it never waits; lowering waits out the dwell
            if self.gate.allow(current, want, now, "house_only", urgent=current is None or want > current):
                if await self._set("number", "set_value", CONF_POWER, value=want):
                    self.gate.sent(now, "house_only")
        self.house_note = (f"House rule: the battery covers only the house ({home:.1f} kW); the EV ({ev:.1f} kW) "
                           f"charges from the off-peak grid so the battery keeps {ctx['need']:.0f} kWh for the house.")
        return "house_only"

    async def _end_house_only(self) -> str:
        self.house_only, self._house_only_at = False, None
        self.house_note = None
        await self.stop(only_mode=ladder.DISCHARGE)
        self.brain.log("energy", "house rule: battery back to normal")
        return "ended"

    # ---- actions --------------------------------------------------------
    def _external_note(self) -> str:
        return f"skipped: {ENGINE_LABELS.get(self.brain.engine(), self.brain.engine())} drives the battery"

    async def _set(self, domain: str, service: str, key: str, **data: Any) -> bool:
        if self.brain.face():  # the inverter's own schedule decides; Hearth only shows and suggests
            _LOGGER.debug("Display only: not writing %s.%s", domain, service)
            return False
        if self.brain.observe():
            _LOGGER.debug("Observe mode: not writing %s.%s", domain, service)
            return False
        entity_id = self.brain.opts.get(key)
        if not entity_id:
            return False
        try:
            await self.hass.services.async_call(
                domain, service, {"entity_id": entity_id, **data}, blocking=True
            )
        except HomeAssistantError as err:
            _LOGGER.warning("%s.%s on %s failed: %s", domain, service, entity_id, err)
            return False
        return True

    async def start_topup(
        self, force: bool = False, kw: float | None = None, target: float | None = None, source: str = ladder.MANUAL
    ) -> str:
        """Charge the battery from the grid during the cheap shoulder window."""
        if self.brain.face():
            return self._external_note()
        if (guard := getattr(self.brain, "powerguard", None)) and (why := guard.blocks(source, export=False)):
            return why
        snap = self.snapshot()
        short = snap["pv_shortfall"]
        if not force and (short is None or short <= 0):
            return "skipped: forecast solar covers the battery and EV"
        o = self.brain.opts
        plan_hours = 4
        await self._set("number", "set_value", CONF_POWER, value=float(kw or o[CONF_TOPUP_KW]))
        await self._set("number", "set_value", CONF_DURATION, value=plan_hours * 60)
        await self._set("number", "set_value", CONF_CHARGE_TARGET, value=float(target or 100))
        ok = await self._set(
            "select", "select_option", CONF_MODE, option="Force Charge"
        )
        if ok:
            await self.brain.speaker.push(
                f"Grid top-up started: solar short by {short} kWh."
                if short is not None
                else "Grid top-up started.",
                title="Hearth energy",
            )
        if ok:
            self.dispatch_source, self._source_at = source, dt_util.now()
            self.brain.record("energy_actions")
            self.brain.log("energy", "battery action started")
            return "started"
        return OBSERVED if self.brain.observe() else "failed"

    async def start_export(
        self, force: bool = False, kw: float | None = None, floor: float | None = None, source: str = ladder.MANUAL
    ) -> str:
        """Discharge to the grid during the evening feed-in window."""
        if self.brain.face():
            return self._external_note()
        if (guard := getattr(self.brain, "powerguard", None)) and (why := guard.blocks(source, export=True)):
            return why
        o = self.brain.opts
        soc = self._num(CONF_SOC)
        if not force and (soc is None or soc <= float(o[CONF_EXPORT_MIN_SOC])):
            return "skipped: battery too low to export"
        if o.get(CONF_HOUSE_RULE):
            # never export what the house needs before the next cheap window
            cap, res = float(o[CONF_BATTERY_KWH]), float(o[CONF_RESERVE])
            keep = res + (self.house_needs()["until_cheap"] or 0.0) / cap * 100 + 2
            floor = max(float(floor or o[CONF_EXPORT_FLOOR]), min(round(keep), 100))
            if soc is not None and soc <= floor + 1:
                return f"skipped: the house needs the battery down to {floor:.0f}% until the cheap window"
        await self._set("number", "set_value", CONF_POWER, value=float(kw or o[CONF_EXPORT_KW]))
        await self._set("number", "set_value", CONF_DURATION, value=240)
        await self._set(
            "number", "set_value", CONF_DISCHARGE_TARGET, value=float(floor or o[CONF_EXPORT_FLOOR])
        )
        ok = await self._set(
            "select", "select_option", CONF_MODE, option="Force Discharge"
        )
        if ok:
            await self.brain.speaker.push(
                f"Export started at {self.tariff_now().feed_in_rate(dt_util.now()):g}c/kWh.", title="Hearth energy"
            )
        if ok:
            self.dispatch_source, self._source_at = source, dt_util.now()
            self.brain.record("energy_actions")
            self.brain.log("energy", "battery action started")
            return "started"
        return OBSERVED if self.brain.observe() else "failed"

    async def stop(self, only_mode: str | None = None) -> str:
        """Stop forced dispatch (optionally only when currently in ``only_mode``)."""
        if self.brain.face():
            return self._external_note()
        mode_id = self.brain.opts.get(CONF_MODE)
        state = self.hass.states.get(mode_id) if mode_id else None
        if only_mode and (state is None or state.state != only_mode):
            return "skipped: not in that mode"
        await self._set("button", "press", CONF_STOP)
        if await self._set("select", "select_option", CONF_MODE, option=ladder.NORMAL):
            self.dispatch_source, self._source_at = None, None
        return OBSERVED if self.brain.observe() else "stopped"

    async def ev_plugged_in(self, window: tuple[int, int]) -> str:
        """Gate EV charging to the cheap window."""
        now = dt_util.now()
        o = self.brain.opts
        soc, target = self._num(CONF_EV_SOC), self._num(CONF_EV_TARGET)
        start, end = window
        in_window = start <= now.hour < end and now < now.replace(
            hour=end, minute=0, second=0, microsecond=0
        ) - timedelta(minutes=15)
        if in_window and (soc is None or target is None or soc < target):
            if o.get(CONF_EV_START):
                await self._set("button", "press", CONF_EV_START)
            return "charging"
        await self.brain.speaker.say(
            f"The car is plugged in outside the {start}:00 to {end}:00 cheap window. "
            "Charging will wait.",
        )
        return "held"
