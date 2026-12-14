"""Live price rules feature: run price_rules.py on every new price and carry out what it decides.

It listens to the live import and feed-in price sensors, so a spike or a negative price is met
within seconds instead of at the next planned window, and checks once a minute for rules that hang
on the battery level or the hour. In shadow mode it only shows and logs what it would do.

Everything it starts goes through energy.py's own dispatch (start_export, start_topup, stop), tagged
as a price rule, so the decision ladder's limits (reserve, the house's share, peak grid charging)
apply to it like any other dispatch.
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

from . import ladder, tariff
from . import price_rules as pr
from .const import (
    CONF_BATTERY_KWH,
    CONF_CURTAIL_NEG,
    CONF_EXPORT_FLOOR,
    CONF_EXPORT_LIMIT,
    CONF_HOUSE_RULE,
    CONF_MODE,
    CONF_NEG_CHARGE,
    CONF_PRICE_BUY,
    CONF_PRICE_RULES,
    CONF_PRICE_SELL,
    CONF_PRICE_SELL_NEGATIVE,
    CONF_RESERVE,
    CONF_RULES_CHARGE_TO,
    CONF_RULES_MODE,
    CONF_SOC,
    CONF_SPIKE_C,
)
from .feature import Feature

_LOGGER = logging.getLogger(__name__)
UNKNOWN = ("unknown", "unavailable", "none", "")
EVERY = timedelta(minutes=1)
DEBOUNCE_S = 5          # a burst of price updates (buy and sell land together) runs once
LOAD_HOLD_S = 300       # a device a rule switched stays as it is at least this long


class PriceRules(Feature):
    name = "price_rules"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.active: str | None = None          # rule whose battery action is running
        self.active_action: str | None = None
        self.started: datetime | None = None
        self.limit_before: float | None = None  # export limit to restore after a curtail
        self.view: dict[str, Any] = {}           # what the panel shows
        self._last_run: datetime | None = None
        self._loads: dict[str, datetime] = {}    # entity -> when a rule last switched it
        self._said: tuple | None = None

    # persistence -----------------------------------------------------------
    def load(self, data) -> None:
        data = data or {}
        self.limit_before = data.get("limit_before")
        self.active = data.get("active")
        self.active_action = data.get("active_action")
        started = data.get("started")
        self.started = dt_util.parse_datetime(started) if started else None

    def dump(self) -> dict[str, Any]:
        return {"limit_before": self.limit_before, "active": self.active, "active_action": self.active_action,
                "started": self.started.isoformat() if self.started else None}

    # lifecycle -------------------------------------------------------------
    async def start(self) -> None:
        o = self.brain.opts
        ids = [e for e in (o.get(CONF_PRICE_BUY), o.get(CONF_PRICE_SELL)) if e]
        if ids:
            self._unsubs.append(async_track_state_change_event(self.hass, ids, self._on_price))
        self._unsubs.append(async_track_time_interval(self.hass, self._tick, EVERY))

    @callback
    def _on_price(self, _event: Event) -> None:
        self.hass.async_create_task(self.run(reason="price"))

    async def _tick(self, _now=None) -> None:
        await self.run(reason="minute")

    # inputs ----------------------------------------------------------------
    def mode(self) -> str:
        if self.brain.face():
            return "off"  # the inverter's own schedule decides; AmpX only shows
        return str(self.brain.opts.get(CONF_RULES_MODE) or "shadow")

    def rules(self) -> list[dict[str, Any]]:
        return pr.clean_rules(self.brain.opts.get(CONF_PRICE_RULES) or [])

    def settings(self) -> pr.Settings:
        o = self.brain.opts
        return pr.Settings(spike_c=float(o.get(CONF_SPIKE_C) or 0), negative_charge=bool(o.get(CONF_NEG_CHARGE)),
                           curtail_negative=bool(o.get(CONF_CURTAIL_NEG)),
                           charge_to=float(o.get(CONF_RULES_CHARGE_TO) or 100))

    def _price(self, key: str, negate: bool = False) -> float | None:
        entity_id = self.brain.opts.get(key)
        state = self.hass.states.get(entity_id) if entity_id else None
        if state is None or state.state in UNKNOWN:
            return None
        value = tariff.to_cents(state.state, state.attributes.get("unit_of_measurement"))
        return -value if (value is not None and negate) else value

    def floor(self, soc: float | None) -> float:
        """Lowest level a rule's export may reach: the export floor, raised to keep the house's share."""
        energy, o = self.brain.energy, self.brain.opts
        floor = max(float(o.get(CONF_EXPORT_FLOOR) or 30), float(o.get(CONF_RESERVE) or 20))
        if o.get(CONF_HOUSE_RULE):
            cap = float(o.get(CONF_BATTERY_KWH) or 0) or 1.0
            try:
                need = energy.house_needs().get("until_cheap") or 0.0
            except Exception:  # noqa: BLE001 - no profile yet: the export floor stands
                need = 0.0
            floor = max(floor, min(round(float(o.get(CONF_RESERVE) or 20) + need / cap * 100 + 2), 100))
        return float(floor)

    def inputs(self, now: datetime) -> pr.Now:
        o = self.brain.opts
        soc = self.brain.energy._num(CONF_SOC)
        return pr.Now(
            buy=self._price(CONF_PRICE_BUY),
            sell=self._price(CONF_PRICE_SELL, negate=bool(o.get(CONF_PRICE_SELL_NEGATIVE))),
            soc=soc, hour=now.hour + now.minute / 60, floor=self.floor(soc),
        )

    # the loop --------------------------------------------------------------
    async def run(self, now: datetime | None = None, reason: str = "") -> str | None:
        now = now or dt_util.now()
        mode = self.mode()
        if mode == "off":
            self.view = {"mode": "off"}
            if self.active or self.limit_before is not None:
                await self._end(now)
            return None
        if reason == "price" and self._last_run and (now - self._last_run).total_seconds() < DEBOUNCE_S:
            return None
        self._last_run = now
        rules, settings = self.rules(), self.settings()
        current = self.inputs(now)
        if current.buy is None and current.sell is None and not rules:
            self.view = {"mode": mode, "note": "No live price sensor set (AmpX setup, Tariff)."}
            return None
        res = pr.decide(current, rules, settings, active=self.active)
        acting = mode == "auto" and not self.brain.observe()
        self.view = {
            "mode": mode, "acting": acting, "buy": current.buy, "sell": current.sell, "soc": current.soc,
            "floor": current.floor, "rules": len(rules), "active": self.active,
            "battery": res.battery and {"action": res.battery.action, "rule": res.battery.rule, "reason": res.battery.reason},
            "loads": [{"entity": d.entity, "action": d.action, "rule": d.rule, "reason": d.reason} for d in res.loads],
            "at": now.isoformat(timespec="seconds"),
        }
        self._log(res, now, observe=not acting, soc=current.soc)
        if not acting:
            return "shadow"
        out = await self._battery(res.battery, now)
        await self._switch_loads(res.loads, now)
        return out

    def _log(self, res: pr.Result, now: datetime, *, observe: bool, soc: float | None) -> None:
        d = res.battery
        key = (d.rule, d.action) if d else None
        if key == self._said:
            return
        self._said = key
        if d:
            self.brain.journal.add(ladder.PRICE_RULE, d.action, d.reason, now, soc=soc, observe=observe)
        elif self.active:
            self.brain.journal.add(ladder.PRICE_RULE, "end", "price back to normal: the rule's action ends", now,
                                   soc=soc, observe=observe)

    async def _battery(self, want: pr.Decision | None, now: datetime) -> str | None:
        energy = self.brain.energy
        started_s = self.started.timestamp() if self.started else None
        if self.active and self.active_action in (pr.EXPORT, pr.CHARGE):
            state = self.hass.states.get(self.brain.opts.get(CONF_MODE) or "")
            forced = state is not None and state.state in (ladder.CHARGE, ladder.DISCHARGE)
            if not forced and (started_s is None or now.timestamp() - started_s > 60):
                # the ladder (reserve, the house's share, peak) or the owner stopped it
                self._clear()
        if self.active and pr.should_end(self.active, started_s, want, now.timestamp()):
            await self._end(now)
        if want is None or want.rule == self.active:
            return None
        if self.active:  # another rule wants something else: let the running one hold its interval
            return None
        if energy.dispatch_source not in (None, ladder.PRICE_RULE):
            return "skipped: another dispatch is running"
        result = None
        if want.action == pr.EXPORT:
            result = await energy.start_export(force=True, kw=want.kw, floor=self.floor(energy._num(CONF_SOC)),
                                               source=ladder.PRICE_RULE)
        elif want.action == pr.CHARGE:
            result = await energy.start_topup(force=True, kw=want.kw, target=self.settings().charge_to,
                                              source=ladder.PRICE_RULE)
        elif want.action == pr.CURTAIL:
            result = "started" if await self._curtail() else "failed: no export limit set"
        elif want.action == pr.NORMAL:
            result = await energy.stop()
        if result and str(result).startswith(("started", "stopped")):
            self.active, self.active_action, self.started = want.rule, want.action, now
            self.brain.save()
        return result

    async def _end(self, now: datetime) -> None:
        energy, action = self.brain.energy, self.active_action
        if action == pr.EXPORT:
            await energy.stop(only_mode=ladder.DISCHARGE)
        elif action == pr.CHARGE:
            await energy.stop(only_mode=ladder.CHARGE)
        if self.limit_before is not None:
            await self._restore_limit()
        self._clear()

    def _clear(self) -> None:
        if self.brain.energy.dispatch_source == ladder.PRICE_RULE:
            self.brain.energy.dispatch_source = None
        self.active = self.active_action = self.started = None
        self.brain.save()

    async def _curtail(self) -> bool:
        entity_id = self.brain.opts.get(CONF_EXPORT_LIMIT)
        state = self.hass.states.get(entity_id) if entity_id else None
        if state is None or state.state in UNKNOWN:
            return False
        if self.limit_before is None:
            try:
                self.limit_before = float(state.state)
            except ValueError:
                return False
        return await self._set_limit(0)

    async def _restore_limit(self) -> None:
        if self.limit_before is not None and await self._set_limit(self.limit_before):
            self.limit_before = None
            self.brain.save()

    async def _set_limit(self, value: float) -> bool:
        if self.brain.observe() or self.brain.face():
            return False
        entity_id = self.brain.opts.get(CONF_EXPORT_LIMIT)
        if not entity_id:
            return False
        try:
            await self.hass.services.async_call("number", "set_value", {"entity_id": entity_id, "value": value},
                                                blocking=True)
        except HomeAssistantError as err:
            _LOGGER.warning("Export limit on %s failed: %s", entity_id, err)
            return False
        return True

    async def _switch_loads(self, loads: list[pr.Decision], now: datetime) -> None:
        for d in loads:
            entity_id = d.entity or ""
            state = self.hass.states.get(entity_id)
            want_on = d.action == pr.LOAD_ON
            if state is None or state.state in UNKNOWN or (state.state == "on") == want_on:
                continue
            last = self._loads.get(entity_id)
            if last and (now - last).total_seconds() < LOAD_HOLD_S:
                continue
            domain = entity_id.split(".", 1)[0]
            service = "turn_on" if want_on else "turn_off"
            if domain not in ("switch", "input_boolean", "light", "fan", "climate", "water_heater"):
                domain = "homeassistant"
            try:
                await self.hass.services.async_call(domain, service, {"entity_id": entity_id}, blocking=True)
            except HomeAssistantError as err:
                _LOGGER.warning("Price rule could not switch %s: %s", entity_id, err)
                continue
            self._loads[entity_id] = now
            self.brain.log("energy", f"price rule: {d.reason} ({entity_id})")

    # replay ----------------------------------------------------------------
    def replay(self, buy: list[tuple[float, float]], sell: list[tuple[float, float]], days: int,
               rules: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        """Score the rules on the last ``days`` days of recorded prices. Runs in the executor."""
        o, energy = self.brain.opts, self.brain.energy
        end = dt_util.now().replace(minute=0 if dt_util.now().minute < 30 else 30, second=0, microsecond=0)
        start = end - timedelta(days=days)
        offset = (end.utcoffset() or timedelta()).total_seconds() / 3600
        load = list(energy.profile or []) or [float(energy.house_kwh_day) / 24] * 24
        pv = {d: (s or {}).get("actual") for d, s in self.brain.solar.days.items()}
        rows = pr.to_slots(buy, sell, load, pv, start.timestamp(), end.timestamp(), offset)
        spec = energy.spec()
        battery = pr.Battery(spec.capacity_kwh, spec.efficiency, spec.reserve_pct, spec.max_kw)
        floor = max(float(o.get(CONF_EXPORT_FLOOR) or 30), spec.reserve_pct)
        rules = self.rules() if rules is None else pr.clean_rules(rules)
        out = pr.replay(rows, rules, self.settings(), battery, floor=floor)
        out["priced_slots"] = sum(1 for r in rows if r["buy"] is not None)
        return out
