"""WebSocket API for the sidebar panel."""

from __future__ import annotations

import base64
import binascii
import re
import secrets
from datetime import timedelta
from pathlib import Path
from typing import Any

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util

from . import analysis, care, sensor_check, sports
from .appwrite import Fault


def _frontend_version() -> str:
    try:
        from . import FRONTEND_VERSION
        return FRONTEND_VERSION
    except Exception:
        return ""
from . import tariff
from .const import *
from .const import (
    AP_MODES,
    AS_STYLES,
    CONF_AGENT,
    CONF_AI_PER_HOUR,
    CONF_AP_LLM,
    CONF_AP_MODE,
    CONF_AP_PLANNER,
    CONF_AS_NOTES,
    CONF_AS_STYLE,
    CONF_AUTO_EXPORT,
    CONF_AUTO_TOPUP,
    CONF_BATT_MAX_KW,
    CONF_BATT_PACK_NAMES,
    CONF_BATT_PACK_SOC,
    CONF_BATT_PACKS,
    CONF_EV_PRIORITY,
    CONF_EV_TRICKLE_KW,
    CONF_EXPORT_FLOOR,
    CONF_EXPORT_KW,
    CONF_HEALTH_IGNORE,
    CONF_MPC,
    CONF_MUTE_PUSH,
    CONF_SOC,
    CONF_ST_BATT,
    CONF_ST_BATT_INVERT,
    CONF_ST_GRID,
    CONF_ST_GRID_INVERT,
    CONF_ST_PV,
    CONF_TOPUP_KW,
    DOMAIN,
    PUSH_CATEGORIES,
)
from .memory import CATEGORIES
from .runtime import Hearth


def _brain(hass: HomeAssistant) -> Hearth | None:
    for value in hass.data.get(DOMAIN, {}).values():
        if isinstance(value, Hearth):
            return value
    return None


def _gateway(brain) -> dict[str, Any]:
    """AI gateway summary for the panel. Never the key."""
    o = brain.opts
    return {
        "configured": brain.gateway is not None,
        "url": brain.gateway.base_url if brain.gateway else "",
        "model": o.get(CONF_GW_MODEL) or "auto",
        "task_model": o.get(CONF_GW_TASK_MODEL) or o.get(CONF_GW_MODEL) or "auto",
        "agent": brain.gateway_agent or "",
        "task": brain.gateway_task or "",
        "provider": o.get(CONF_GW_PROVIDER) or "custom",
        "linked_agent": brain.agent_id() or "",   # what the assistant really talks to: chosen, Hearth's own, or one found in HA
        "linked_task": brain.task_id() or "",
    }


def _json_snapshot(snap: dict[str, Any]) -> dict[str, Any]:
    out = dict(snap)
    if "next_change" in out:
        out["next_change"] = out["next_change"].isoformat()
    return out


def async_register_websocket(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_overview)
    websocket_api.async_register_command(hass, ws_analysis)
    websocket_api.async_register_command(hass, ws_bills)
    websocket_api.async_register_command(hass, ws_ui_get)
    websocket_api.async_register_command(hass, ws_car)
    websocket_api.async_register_command(hass, ws_ev_timer)
    websocket_api.async_register_command(hass, ws_price_rules)
    websocket_api.async_register_command(hass, ws_price_rules_save)
    websocket_api.async_register_command(hass, ws_price_rules_replay)
    websocket_api.async_register_command(hass, ws_guard)
    websocket_api.async_register_command(hass, ws_guard_set)
    websocket_api.async_register_command(hass, ws_ui_set)
    websocket_api.async_register_command(hass, ws_orb)
    websocket_api.async_register_command(hass, ws_orb_ask)
    websocket_api.async_register_command(hass, ws_care_ask)
    websocket_api.async_register_command(hass, ws_sports)
    websocket_api.async_register_command(hass, ws_sports_table)
    websocket_api.async_register_command(hass, ws_bins_note)
    websocket_api.async_register_command(hass, ws_chore)
    websocket_api.async_register_command(hass, ws_solar_seed)
    websocket_api.async_register_command(hass, ws_load_seed)
    websocket_api.async_register_command(hass, ws_consumption_report)
    websocket_api.async_register_command(hass, ws_history)
    websocket_api.async_register_command(hass, ws_readiness)
    websocket_api.async_register_command(hass, ws_evidence)
    websocket_api.async_register_command(hass, ws_memory_add)
    websocket_api.async_register_command(hass, ws_memory_delete)
    websocket_api.async_register_command(hass, ws_hush)
    websocket_api.async_register_command(hass, ws_cancel)
    websocket_api.async_register_command(hass, ws_action)
    websocket_api.async_register_command(hass, ws_set_options)
    websocket_api.async_register_command(hass, ws_setup_check)
    websocket_api.async_register_command(hass, ws_repair)
    websocket_api.async_register_command(hass, ws_appwrite_check)
    websocket_api.async_register_command(hass, ws_appwrite_copy)
    websocket_api.async_register_command(hass, ws_setup_pick)
    websocket_api.async_register_command(hass, ws_plans_save)
    websocket_api.async_register_command(hass, ws_upload)


def _profile(brain: Hearth) -> dict[str, Any]:
    """Everything the panel needs to know about this home: names, photos, entities, tariff."""
    o, p = brain.opts, brain.energy.plan()
    f = lambda k, d=0.0: float(o.get(k) or d)
    lst = lambda k: [x for x in (o.get(k) or []) if isinstance(x, str) and x]
    return {
        "names": {"battery": o.get(CONF_NAME_BATTERY) or "Home battery", "ev": o.get(CONF_NAME_EV) or "EV",
                  "charger": o.get(CONF_NAME_CHARGER) or "EV charger", "plan": o.get(CONF_PLAN_NAME) or "My plan"},
        "photos": {k: o.get(v) or "" for k, v in PHOTO_KINDS.items()},
        "battery": {"soc": o.get(CONF_SOC) or "", "power": o.get(CONF_ST_BATT) or "", "mode": o.get(CONF_MODE) or "",
                    "capacity": f(CONF_BATTERY_KWH, 10), "reserve": f(CONF_RESERVE), "efficiency": f(CONF_EFFICIENCY, 90),
                    # picked once in the setup; dashboard tiles read the same sign instead of asking again
                    # only once a battery sensor is picked, so an unset setup never flips a tile
                    "invert": (1 if brain.flipped(CONF_ST_BATT_INVERT) else 0) if o.get(CONF_ST_BATT) else "",
                    "sign": (1 if brain.flipped(CONF_ST_BATT_INVERT) else -1) if o.get(CONF_ST_BATT) else ""},
        "ev": {"soc": o.get(CONF_EV_SOC) or "", "plug": o.get(CONF_EV_PLUG) or "", "target": o.get(CONF_EV_TARGET) or "",
               "target_pct": brain.ev_target(), "start": o.get(CONF_EV_START) or "", "capacity": f(CONF_EV_KWH, 60), "charger_kw": f(CONF_EV_CHARGER_KW, 7)},
        "charger": {"power": o.get(CONF_ST_EV) or "", "energy": o.get(CONF_EV_ENERGY) or ""},
        "solar": {"power": o.get(CONF_ST_PV) or "", "forecast_now": o.get(CONF_PV_NOW) or "",
                  "today": o.get(CONF_PV_TODAY) or "", "tomorrow": o.get(CONF_PV_TOMORROW) or ""},
        "grid": o.get(CONF_ST_GRID) or "",
        "grid_invert": (1 if brain.flipped(CONF_ST_GRID_INVERT) else 0) if o.get(CONF_ST_GRID) else "",
        "load": o.get(CONF_ST_LOAD) or "",
        "day": {"pv": o.get(CONF_ST_DAY_PV) or "", "load": o.get(CONF_ST_DAY_LOAD) or "", "export": o.get(CONF_ST_DAY_EXPORT) or "",
                "import": o.get(CONF_ST_DAY_IMPORT) or "", "charge": o.get(CONF_ST_DAY_CHARGE) or "",
                "discharge": o.get(CONF_ST_DAY_DISCHARGE) or ""},
        "holidays": o.get(CONF_HOLIDAYS) or "", "notify": o.get(CONF_NOTIFY) or "",
        "summary": o.get(CONF_SUMMARY) or "", "best_time": o.get(CONF_BEST_TIME) or "", "weather": o.get(CONF_WEATHER) or "",
        "house": lst(CONF_HOUSE_SENSORS), "bills": lst(CONF_BILL_SENSORS), "automations": lst(CONF_AUTOMATIONS),
        "tariff": {
            "shoulder": p.shoulder, "off": p.off_peak, "hi": p.high_season_peak, "lo": p.low_season_peak,
            "fitE": p.fit_evening, "fitM": p.fit_morning, "fitO": p.fit_off_peak, "supply": p.supply_charge,
            "sw": list(p.shoulder_window), "pw": list(p.peak_window), "few": list(p.fit_evening_window),
            "fmw": list(p.fit_morning_window), "months": list(p.high_months), "peak_days": p.peak_days,
            "kind": o.get(CONF_TARIFF_TYPE) or "tou", "retailer": o.get(CONF_RETAILER) or "other",
            "flat": p.flat_rate, "flatFit": p.flat_fit,
            "buy": o.get(CONF_PRICE_BUY) or "", "sell": o.get(CONF_PRICE_SELL) or "",
            "cheap": float(o.get(CONF_PRICE_CHEAP) or 15), "peak": float(o.get(CONF_PRICE_PEAK) or 40),
        },
    }


@websocket_api.websocket_command({vol.Required("type"): "hearth/overview"})
@websocket_api.async_response
async def ws_overview(hass: HomeAssistant, connection, msg) -> None:
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    brain.refresh()
    now = dt_util.now()
    hushed = brain.gate.hushed_until
    connection.send_result(
        msg["id"],
        {
            "energy": _json_snapshot(brain.snapshot),
            "schedule": [
                {"hour": h, "import": i, "feed_in": f}
                for h, i, f in brain.energy.tariff_now(now).schedule(now.date())
            ],
            "hour": now.hour,
            "memories": [vars(m) for m in brain.book.items],
            "categories": list(CATEGORIES),
            "watches": brain.watches,
            "reminders": brain.reminders,
            "health": brain.health,
            "speech": list(brain.speaker.log),
            "pushes": list(brain.speaker.push_log),
            "mute_push": list(brain.opts.get(CONF_MUTE_PUSH) or []),
            "hushed": bool(hushed and hushed > now),
            "routines": list(brain.routines.items.values()),
            "motion_lights": list(brain.motion_lights.rules.values()),
            "heating": list(brain.heating.rules.values()),
            "sealion7": brain.sealion7.status(),
            "care": brain.care.status(),
            "outlook": brain.charge_outlook.status(),
            "battery": brain.charge_outlook.battery(),
            "repair": brain.repair.status(),
            "database": brain.database.status(),
            "appwrite": brain.appwrite.status(),
            "improve": brain.improve.status(),
            "plan_review": brain.charge_outlook.report(),
            "suggestions": [x for x in brain.learning.suggestions if x["status"] == "new"],
            "visitors": {
                "log": brain.visitors.log[-15:][::-1],
                "parcels": brain.visitors.parcels_waiting,
                "today": brain.visitors.today_count(),
                "spots": brain.visitors.spots,
                "cameras": sorted(s.entity_id for s in hass.states.async_all("camera")),
            },
            "timeline": list(brain.timeline.items)[:30],
            "journal": list(brain.journal.items)[:30],
            "week": brain.timeline.week(),
            "security": brain.security.check(),
            "household": brain.household.status(),
            "money": brain.money.status(),
            "chores": brain.chores.status(),
            "solar_week": brain.solar_week.status(),
            "backups": await brain.backup.list(),
            "profile": _profile(brain),
            "entry_id": brain.entry.entry_id if getattr(brain, "entry", None) else None,
            "studio": {
                "pv": brain.opts.get("studio_pv"),
                "grid": brain.opts.get("studio_grid"),
                "battery": brain.opts.get("studio_battery"),
                "ev": brain.opts.get("studio_ev"),
                "grid_invert": brain.flipped(CONF_ST_GRID_INVERT),
                "battery_invert": brain.flipped(CONF_ST_BATT_INVERT),
                "soc": brain.opts.get("battery_soc"),
                "ev_soc": brain.opts.get("ev_soc"),
                "day_pv": brain.opts.get("studio_day_pv"),
                "day_load": brain.opts.get("studio_day_load"),
                "day_export": brain.opts.get("studio_day_export"),
                "day_import": brain.opts.get("studio_day_import"),
            },
            # every setting one screen may change, flat; secrets (API keys) are not in CONTROL_OPTIONS
            "options": {k: brain.opts.get(k) for k in CONTROL_OPTIONS},
            "control": {
                "autopilot_mode": brain.autopilot.mode,
                "use_ai": bool(brain.opts.get(CONF_AP_LLM)),
                "use_planner": bool(brain.opts.get(CONF_AP_PLANNER)),
                "use_optimizer": bool(brain.opts.get(CONF_MPC)),
                "auto_topup": bool(brain.opts[CONF_AUTO_TOPUP]),
                "auto_export": bool(brain.opts[CONF_AUTO_EXPORT]),
                "topup_kw": float(brain.opts[CONF_TOPUP_KW]),
                "export_kw": float(brain.opts[CONF_EXPORT_KW]),
                "export_floor": float(brain.opts[CONF_EXPORT_FLOOR]),
                "mode_entity": brain.opts.get("dispatch_mode"),
                "ev_priority": bool(brain.opts.get(CONF_EV_PRIORITY)),
                "house_rule": bool(brain.opts.get(CONF_HOUSE_RULE)),
                "decision_engine": brain.engine(),
                "face": brain.face(),
                "engine_label": ENGINE_LABELS.get(brain.engine(), "Hearth"),
                "observe": brain.observe(),
                "batt_max_kw": float(brain.opts.get(CONF_BATT_MAX_KW) or 10),
                "ev_trickle_kw": float(brain.opts.get(CONF_EV_TRICKLE_KW) or 0),
            },
            "autopilot": {
                "mode": brain.autopilot.mode,
                "active": brain.autopilot.active,
                "decisions": brain.autopilot.decisions[-6:][::-1],
            },
            "version": _frontend_version(),
            "advice": brain.advice(),
            "alerts": list(getattr(brain, "alerts", [])),
            "plan": brain.energy.plan_result,
            "plans": brain.plans,
            "gateway": _gateway(brain),
        "settings": {
                "agent": brain.opts.get(CONF_AGENT) or "",
                "ai_per_hour": int(brain.opts.get(CONF_AI_PER_HOUR) or 0),
                "style": brain.opts.get(CONF_AS_STYLE) or "brief",
                "notes": brain.opts.get(CONF_AS_NOTES) or "",
                "speakers": bool(brain.opts.get("speakers")),
                "ai_task": bool(brain.opts.get("ai_task")),
                "health_ignore": list(brain.opts.get(CONF_HEALTH_IGNORE) or []),
            },
            "automation": {
                "topup": brain.opts["auto_topup"],
                "export": brain.opts["auto_export"],
                "ev_gate": brain.opts["ev_gate"],
            },
        },
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): "hearth/memory_add",
        vol.Required("text"): str,
        vol.Optional("category", default="fact"): str,
    }
)
@websocket_api.async_response
async def ws_memory_add(hass: HomeAssistant, connection, msg) -> None:
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    memory = brain.remember(msg["text"], msg["category"], "panel")
    connection.send_result(msg["id"], vars(memory))


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/memory_delete", vol.Required("target"): str}
)
@websocket_api.async_response
async def ws_memory_delete(hass: HomeAssistant, connection, msg) -> None:
    brain = _brain(hass)
    gone = brain.forget(msg["target"]) if brain else None
    connection.send_result(msg["id"], {"deleted": bool(gone)})


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/hush", vol.Required("minutes"): vol.All(int, vol.Range(min=0))}
)
@websocket_api.async_response
async def ws_hush(hass: HomeAssistant, connection, msg) -> None:
    brain = _brain(hass)
    if brain:
        minutes = msg["minutes"]
        brain.gate.hush(dt_util.now() + timedelta(minutes=minutes) if minutes else None)
        brain.notify_update()
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/cancel", vol.Required("kind"): vol.In(["reminder", "watch"]), vol.Required("target"): str}
)
@websocket_api.async_response
async def ws_cancel(hass: HomeAssistant, connection, msg) -> None:
    brain = _brain(hass)
    ok = False
    if brain:
        ok = brain.cancel_reminder(msg["target"]) if msg["kind"] == "reminder" else brain.remove_watch(msg["target"])
    connection.send_result(msg["id"], {"ok": ok})


ACTIONS = (
    "autopilot_topup", "autopilot_export",
    "accept_suggestion", "dismiss_suggestion", "run_routine", "delete_routine",
    "set_spot", "parcels_collected", "security_check", "backup", "weekly_report",
    "manual_export", "manual_topup", "manual_stop",
)

# Actions that would make Hearth drive the battery: refused while an external engine is the brain.
ENERGY_ACTIONS = ("autopilot_topup", "autopilot_export", "manual_export", "manual_topup", "manual_stop")

# Actions that move energy, run saved routines or write backups. Household members without admin may still
# accept or dismiss suggestions, mark parcels collected and so on.
ADMIN_ACTIONS = ENERGY_ACTIONS + ("run_routine", "delete_routine", "backup", "weekly_report")

# Options the panel may change. Anything else is rejected.
CONTROL_OPTIONS = {
    CONF_AP_MODE: vol.In(AP_MODES),
    CONF_AP_LLM: bool,
    CONF_AP_PLANNER: bool,
    CONF_MPC: bool,
    CONF_AUTO_TOPUP: bool,
    CONF_AUTO_EXPORT: bool,
    CONF_TOPUP_KW: vol.All(vol.Coerce(float), vol.Range(min=0.5, max=15)),
    CONF_EXPORT_KW: vol.All(vol.Coerce(float), vol.Range(min=0.5, max=15)),
    CONF_EXPORT_FLOOR: vol.All(vol.Coerce(float), vol.Range(min=5, max=90)),
    CONF_HEALTH_IGNORE: vol.All([str], vol.Length(max=500)),
    CONF_MUTE_PUSH: vol.Schema([vol.In(PUSH_CATEGORIES)]),
    CONF_AGENT: vol.Any(None, "", str),
    CONF_AI_PER_HOUR: vol.All(vol.Coerce(int), vol.Range(min=0, max=120)),
    CONF_AS_STYLE: vol.In(AS_STYLES),
    CONF_EV_PRIORITY: bool,
    CONF_HOUSE_RULE: bool,
    CONF_ENGINE: vol.In(ENGINES),
    CONF_OBSERVE: vol.Schema(bool),  # a real true/false only: this switch decides whether Hearth writes at all
    CONF_EV_TRICKLE_KW: vol.All(vol.Coerce(float), vol.Range(min=0, max=2)),
    CONF_BATT_MAX_KW: vol.All(vol.Coerce(float), vol.Range(min=1, max=50)),
    CONF_AS_NOTES: vol.All(str, vol.Length(max=600)),
    CONF_SL7_ENABLED: bool,
    CONF_SL7_TARGET: vol.All(vol.Coerce(float), vol.Range(min=20, max=100)),
    CONF_SL7_MIN: vol.All(vol.Coerce(float), vol.Range(min=0, max=50)),
    CONF_SL7_KWH: vol.All(vol.Coerce(float), vol.Range(min=10, max=120)),
    CONF_SL7_WINDOW: vol.Any("", vol.Match(r"^\s*\d{1,2}\s*-\s*\d{1,2}\s*$")),  # blank: follow the tariff
    CONF_SL7_PEAK: vol.Any("", vol.Match(r"^\s*\d{1,2}\s*-\s*\d{1,2}\s*$")),
    **{k: vol.All(str, vol.Length(max=120)) for k in (
        CONF_SL7_POWER, CONF_SL7_VOLTAGE, CONF_SL7_CURRENT, CONF_SL7_CHARGING, CONF_SL7_PURE_RANGE,
        CONF_SL7_TOTAL_RANGE, CONF_SL7_FUEL, CONF_SL7_SCHEDULE, CONF_SL7_STOP, CONF_EV_SOC, CONF_EV_PLUG, CONF_EV_START,
        CONF_EV_AMPS_ENTITY, CONF_EV_PLUG_SWITCH)},
    CONF_EV_METHOD: vol.In(EV_METHODS),
    CONF_EV_AMPS: vol.All(vol.Coerce(float), vol.Range(min=1, max=80)),
}


# What the panel may not change while an external engine is the brain: Hearth's own energy
# decisions and limits. Display, house and assistant options stay editable, and so does the
# engine itself, which is the way back.
FACE_LOCKED = frozenset({
    CONF_AP_MODE, CONF_AP_LLM, CONF_AP_PLANNER, CONF_MPC, CONF_AUTO_TOPUP, CONF_AUTO_EXPORT,
    CONF_TOPUP_KW, CONF_EXPORT_KW, CONF_EXPORT_FLOOR, CONF_EV_PRIORITY, CONF_HOUSE_RULE,
    CONF_OBSERVE, CONF_EV_TRICKLE_KW, CONF_BATT_MAX_KW, CONF_SL7_ENABLED, CONF_SL7_TARGET,
    CONF_SL7_MIN, CONF_SL7_WINDOW, CONF_SL7_PEAK, CONF_SL7_STOP, CONF_EV_START,
})


def _hour_opt(value: Any) -> str:
    """0-24 or "HH:MM[:SS]" -> "HH:00:00" (24 means midnight)."""
    if isinstance(value, str) and ":" in value:
        value = value.split(":")[0]
    h = int(vol.Coerce(int)(value))
    if not 0 <= h <= 24:
        raise vol.Invalid("hour must be 0 to 24")
    return f"{h % 24:02d}:00:00"


def _months_opt(value: Any) -> list[str]:
    out = sorted({int(vol.Coerce(int)(m)) for m in value})
    if any(not 1 <= m <= 12 for m in out):
        raise vol.Invalid("months are 1 to 12")
    return [str(m) for m in out]


def _photo_opt(value: Any) -> str:
    value = str(value or "").strip()
    if value and not re.match(r"^(/|https?://)", value):
        raise vol.Invalid("photo must be a path or http(s) address")
    return value[:400]


_NAME = vol.All(str, vol.Strip, vol.Length(min=1, max=40))
_RATE = vol.All(vol.Coerce(float), vol.Range(min=-200, max=500))
CONTROL_OPTIONS.update({
    CONF_NAME_BATTERY: _NAME, CONF_NAME_EV: _NAME, CONF_NAME_CHARGER: _NAME, CONF_PLAN_NAME: _NAME,
    **{key: _photo_opt for key in PHOTO_KINDS.values()},
    CONF_BATTERY_KWH: vol.All(vol.Coerce(float), vol.Range(min=1, max=500)),
    CONF_EV_KWH: vol.All(vol.Coerce(float), vol.Range(min=1, max=300)),
    CONF_EV_CHARGER_KW: vol.All(vol.Coerce(float), vol.Range(min=1, max=50)),
    CONF_RESERVE: vol.All(vol.Coerce(float), vol.Range(min=0, max=100)),
    CONF_EFFICIENCY: vol.All(vol.Coerce(float), vol.Range(min=50, max=100)),
    CONF_RATE_SHOULDER: _RATE, CONF_RATE_OFF_PEAK: _RATE, CONF_RATE_HIGH_PEAK: _RATE, CONF_RATE_LOW_PEAK: _RATE,
    CONF_FIT_EVENING: _RATE, CONF_FIT_MORNING: _RATE, CONF_FIT_OTHER: _RATE,
    CONF_SUPPLY: vol.All(vol.Coerce(float), vol.Range(min=0, max=2000)),
    **{key: _hour_opt for key in WINDOW_KEYS},
    CONF_PEAK_DAYS: vol.In(PEAK_DAYS),
    CONF_HIGH_MONTHS: _months_opt,
    CONF_TARIFF_TYPE: vol.In(TARIFF_TYPES),
    CONF_RETAILER: vol.In(list(RETAILERS)),
    CONF_FLAT_RATE: _RATE, CONF_FLAT_FIT: _RATE,
    CONF_PRICE_CHEAP: _RATE, CONF_PRICE_PEAK: _RATE,
    CONF_PRICE_SELL_NEGATIVE: bool,
})

# Every entity Hearth reads, so one settings screen can wire the whole system (the config flow still works).
_ENT = vol.All(vol.Coerce(str), vol.Strip, vol.Length(max=120))
_ENT_LIST = vol.All([vol.All(vol.Coerce(str), vol.Strip, vol.Length(max=120))], vol.Length(max=60))
WIRING_OPTIONS = {
    **{k: _ENT for k in (
        CONF_ST_PV, CONF_ST_GRID, CONF_ST_BATT, CONF_ST_EV, CONF_ST_LOAD,
        CONF_ST_DAY_PV, CONF_ST_DAY_LOAD, CONF_ST_DAY_EXPORT, CONF_ST_DAY_IMPORT,
        CONF_ST_DAY_CHARGE, CONF_ST_DAY_DISCHARGE,
        CONF_SOC, CONF_MODE, CONF_PV_NOW, CONF_PV_TODAY, CONF_PV_TOMORROW,
        CONF_EV_ENERGY, CONF_EV_TARGET, CONF_WEATHER, CONF_NOTIFY,
        CONF_SUMMARY, CONF_BEST_TIME, CONF_HOLIDAYS,
        CONF_PV_TODAY_ALT, CONF_PV_TOMORROW_ALT, CONF_PRICE_BUY, CONF_PRICE_SELL)},
    CONF_PV_SOURCE: vol.In(("primary", "alt", "blend")),
    CONF_PV_AUTO_SCALE: bool,
    CONF_PV_SCALE: vol.All(vol.Coerce(float), vol.Range(min=0, max=3)),
    CONF_SL7_READY: vol.All(vol.Coerce(str), vol.Strip, vol.Length(max=8)),
    CONF_BILL_BUDGET: vol.All(vol.Coerce(float), vol.Range(min=0, max=100000)),
    CONF_ST_GRID_INVERT: bool,
    CONF_ST_BATT_INVERT: bool,
    CONF_HOUSE_SENSORS: _ENT_LIST,
    CONF_BILL_SENSORS: _ENT_LIST,
    CONF_AUTOMATIONS: _ENT_LIST,
}
# The AI gateway's address and model are settings like any other; the API key stays in the integration page.
WIRING_OPTIONS[CONF_GW_URL] = vol.All(vol.Coerce(str), vol.Strip, vol.Length(max=300))
WIRING_OPTIONS[CONF_GW_MODEL] = vol.All(vol.Coerce(str), vol.Strip, vol.Length(max=120))
CONTROL_OPTIONS.update(WIRING_OPTIONS)
_GUARD_ENT = vol.Any("", None, vol.All(vol.Coerce(str), vol.Strip, vol.Match(r"^(binary_sensor|sensor)\.[a-z0-9_]+$")))
CONTROL_OPTIONS.update({
    CONF_GUARD_MODE: vol.In(("off", "shadow", "auto")),
    CONF_EV_MODE: vol.In(("tariff", "solar", "prefer_solar", "ready_by")),
    CONF_EV_VOLTS: vol.All(vol.Coerce(float), vol.Range(min=100, max=480)),
    CONF_EV_PHASES: vol.All(vol.Coerce(str), vol.In(("1", "3"))),
    CONF_EV_MIN_A: vol.All(vol.Coerce(float), vol.Range(min=1, max=32)),
    CONF_EV_MAX_A: vol.All(vol.Coerce(float), vol.Range(min=6, max=80)),
    CONF_IMPORT_LIMIT: vol.All(vol.Coerce(float), vol.Range(min=0, max=100)),
    CONF_PEAK_READY: vol.All(vol.Coerce(float), vol.Range(min=0, max=100)),
    CONF_STORM_HOLD: bool,
    CONF_STORM_TARGET: vol.All(vol.Coerce(float), vol.Range(min=20, max=100)),
    CONF_STORM_WARNING: _GUARD_ENT,
    CONF_GRID_STATUS: _GUARD_ENT,
    CONF_OUTAGE_PAUSE: bool,
    CONF_BATT_PACKS: vol.All([vol.All(vol.Coerce(float), vol.Range(min=0.5, max=500))], vol.Length(max=6)),
    CONF_BATT_PACK_NAMES: vol.All([_NAME], vol.Length(max=6)),
    CONF_BATT_PACK_SOC: vol.All([vol.All(vol.Coerce(str), vol.Strip, vol.Match(r"^sensor\.[a-z0-9_]+$"))], vol.Length(max=6)),
    CONF_SPORTS_TEAMS: vol.All([_NAME], vol.Length(max=20)),
    CONF_CARE_HOME_CHEM: vol.In(tuple(care.PROFILES)),
    CONF_CARE_CAR_CHEM: vol.In(tuple(care.PROFILES)),
    CONF_CARE_HOME_TEMP: _GUARD_ENT,
    CONF_CARE_CAR_TEMP: _GUARD_ENT,
})

_BAND = vol.Schema({
    vol.Required("from"): vol.All(vol.Coerce(int), vol.Range(min=0, max=23)),
    vol.Required("to"): vol.All(vol.Coerce(int), vol.Range(min=1, max=24)),
    vol.Required("rate"): vol.All(vol.Coerce(float), vol.Range(min=-200, max=500)),
    vol.Optional("days", default="all"): vol.In(["all", "weekday", "weekend"]),
})
PLAN_SCHEMA = vol.Schema({
    vol.Required("id"): vol.All(str, vol.Length(min=1, max=40)),
    vol.Required("name"): vol.All(str, vol.Length(min=1, max=40)),
    vol.Required("supply"): vol.All(vol.Coerce(float), vol.Range(min=0, max=1000)),
    vol.Required("import_default"): vol.All(vol.Coerce(float), vol.Range(min=-200, max=500)),
    vol.Optional("import", default=[]): vol.All([_BAND], vol.Length(max=12)),
    vol.Required("fit_default"): vol.All(vol.Coerce(float), vol.Range(min=-200, max=500)),
    vol.Optional("fit", default=[]): vol.All([_BAND], vol.Length(max=12)),
}, extra=vol.REMOVE_EXTRA)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "hearth/action",
        vol.Required("action"): vol.In(ACTIONS),
        # "id" is reserved by the websocket protocol for the message number, so the object goes in "target"
        vol.Optional("target"): str,
        vol.Optional("camera"): str,
        vol.Optional("spot"): str,
        vol.Optional("kw"): vol.All(vol.Coerce(float), vol.Range(min=0.5, max=15)),
        vol.Optional("soc"): vol.All(vol.Coerce(float), vol.Range(min=5, max=100)),
    }
)
@websocket_api.async_response
async def ws_action(hass: HomeAssistant, connection, msg) -> None:
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    action, ident = msg["action"], msg.get("target", "")
    if action in ADMIN_ACTIONS and not connection.user.is_admin:
        connection.send_error(msg["id"], "unauthorized", "Only a Home Assistant admin can do that")
        return
    if action in ENERGY_ACTIONS and brain.face():
        connection.send_error(msg["id"], "external_engine", f"{ENGINE_LABELS.get(brain.engine(), brain.engine())} drives the battery; Hearth only shows it")
        return
    try:
        if action == "accept_suggestion":
            result: Any = brain.learning.accept(ident)
        elif action == "dismiss_suggestion":
            result = brain.learning.dismiss(ident)
        elif action == "run_routine":
            result = await brain.routines.run(ident)
        elif action == "delete_routine":
            result = brain.routines.delete(ident)
        elif action == "set_spot":
            brain.visitors.set_spot(msg.get("camera", ""), msg.get("spot", ""))
            result = True
        elif action == "parcels_collected":
            brain.visitors.collected()
            result = True
        elif action == "security_check":
            result = brain.security.check()
        elif action in ("autopilot_topup", "autopilot_export"):
            result = await brain.autopilot.decide(action.split("_", 1)[1], False)
        elif action == "manual_export":
            result = await brain.energy.start_export(True, msg.get("kw"), msg.get("soc"))
        elif action == "manual_topup":
            result = await brain.energy.start_topup(True, msg.get("kw"), msg.get("soc"))
        elif action == "manual_stop":
            brain.autopilot.active = None  # a manual stop ends whatever Autopilot started too
            result = await brain.energy.stop()
        elif action == "backup":
            result = await brain.backup.create()
        else:
            result = await brain.briefing.weekly_report()
    except Exception as err:
        connection.send_error(msg["id"], "failed", str(err))
        return
    connection.send_result(msg["id"], {"result": result})


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/repair", vol.Required("action"): vol.In(("scan", "apply", "dismiss", "undo")),
     vol.Optional("item"): vol.All(str, vol.Length(max=200))}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_repair(hass: HomeAssistant, connection, msg) -> None:
    """The orb's repairs: look again, carry out a fix it proposed, hide one, or put the last dashboard change back."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    done = ""
    try:
        if msg["action"] == "scan":
            await brain.repair.scan()
        elif msg["action"] == "dismiss":
            brain.repair.dismiss(msg.get("item", ""))
        else:
            done = await (brain.repair.undo_last() if msg["action"] == "undo" else brain.repair.apply(msg.get("item", "")))
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "failed", str(err))
        return
    connection.send_result(msg["id"], {"done": done, "repair": brain.repair.status()})


@websocket_api.websocket_command({vol.Required("type"): "hearth/appwrite_check"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_appwrite_check(hass: HomeAssistant, connection, msg) -> None:
    """Try the saved Appwrite connection now. It takes no address or key: those only come from the settings form."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    if not brain.appwrite.configured():
        connection.send_error(msg["id"], "not_configured", "Set up Appwrite first")
        return
    connection.send_result(msg["id"], await brain.appwrite.check())


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/appwrite_copy", vol.Required("action"): vol.In(("send", "find", "restore")),
     vol.Optional("item"): vol.All(str, vol.Length(max=40))}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_appwrite_copy(hass: HomeAssistant, connection, msg) -> None:
    """Send a copy now, look up the newest one, or bring one back."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    link = brain.appwrite
    if not link.configured() or (msg["action"] == "send" and not link.backing_up()):
        connection.send_error(msg["id"], "not_configured", "Turn on the nightly copy in the Appwrite settings first")
        return
    out: dict[str, Any] = {}
    try:
        if msg["action"] == "send":
            await link.send()
        elif msg["action"] == "find":
            out["newest"] = await link.newest()
        else:
            out["done"] = await link.restore(msg.get("item", ""))
    except Fault as fault:
        connection.send_error(msg["id"], "failed", fault.text)
        return
    connection.send_result(msg["id"], {**out, "appwrite": link.status()})


@websocket_api.websocket_command({vol.Required("type"): "hearth/setup_check"})
@websocket_api.async_response
async def ws_setup_check(hass: HomeAssistant, connection, msg) -> None:
    """What Hearth reads for solar, grid and battery right now, with the other sensors that fit each."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    connection.send_result(msg["id"], {"roles": sensor_check.report(hass.states.async_all(), brain.opts)})


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/setup_pick", vol.Required("key"): str, vol.Required("entity_id"): str}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_setup_pick(hass: HomeAssistant, connection, msg) -> None:
    """Choose which sensor Hearth reads for solar, grid or battery power. Only sensors that fit the role."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    if not sensor_check.pickable(hass.states.async_all(), brain.opts, msg["key"], msg["entity_id"]):
        connection.send_error(msg["id"], "invalid", "that sensor does not fit this role")
        return
    entry = brain.entry
    hass.config_entries.async_update_entry(entry, options={**entry.options, msg["key"]: msg["entity_id"]})  # reloads Hearth
    connection.send_result(msg["id"], {"saved": {msg["key"]: msg["entity_id"]}})


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/set_options", vol.Required("options"): dict}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_set_options(hass: HomeAssistant, connection, msg) -> None:
    """Change battery control settings (automatic or manual) from the panel."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    changes: dict[str, Any] = {}
    try:
        for key, value in msg["options"].items():
            if key not in CONTROL_OPTIONS:
                raise vol.Invalid(f"{key} cannot be changed here")
            changes[key] = CONTROL_OPTIONS[key](value)
    except vol.Invalid as err:
        connection.send_error(msg["id"], "invalid", str(err))
        return
    engine = changes.get(CONF_ENGINE, brain.engine())
    locked = sorted(k for k in changes if k in FACE_LOCKED)
    if engine in EXTERNAL_ENGINES and locked:
        connection.send_error(msg["id"], "external_engine", f"{ENGINE_LABELS.get(engine, engine)} is the brain; Hearth cannot change {', '.join(locked)}")
        return
    entry = brain.entry
    hass.config_entries.async_update_entry(entry, options={**entry.options, **changes})  # reloads Hearth
    connection.send_result(msg["id"], {"saved": changes})


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/plans_save", vol.Required("plans"): vol.All(list, vol.Length(max=8))}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_plans_save(hass: HomeAssistant, connection, msg) -> None:
    """Store the tariffs the panel compares the current plan against."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    try:
        plans = [PLAN_SCHEMA(p) for p in msg["plans"]]
    except vol.Invalid as err:
        connection.send_error(msg["id"], "invalid", str(err))
        return
    brain.plans = plans
    brain.save()
    connection.send_result(msg["id"], {"plans": plans})


# ---- EV charge timer -------------------------------------------------------------
@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/ev_timer", vol.Required("action"): vol.In(("start", "stop", "status")),
     vol.Optional("minutes"): vol.All(vol.Coerce(int), vol.Range(min=1, max=24 * 60)),
     vol.Optional("target"): vol.All(vol.Coerce(float), vol.Range(min=1, max=100))}
)
@websocket_api.async_response
async def ws_ev_timer(hass: HomeAssistant, connection, msg) -> None:
    """Charge now and stop after a time or at a target charge, by whatever route the home has."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    ev = brain.sealion7
    if msg["action"] != "status" and not connection.user.is_admin:
        connection.send_error(msg["id"], "unauthorized", "Only a Home Assistant admin can do that")
        return
    if msg["action"] == "start":
        out = await ev.start_timer(msg.get("minutes"), msg.get("target"))
    elif msg["action"] == "stop":
        out = await ev.stop_timer("stopped by you")
    else:
        out = {"ok": True}
    connection.send_result(msg["id"], {**out, "timer": ev.timer_status(), "method": ev.method()})


# ---- live price rules -------------------------------------------------------------
def _rules_payload(brain) -> dict[str, Any]:
    from .const import CONF_EXPORT_LIMIT, CONF_PRICE_BUY, CONF_PRICE_SELL

    feat = brain.price_rules
    s = feat.settings()
    return {
        "mode": feat.mode(), "rules": feat.rules(), "view": feat.view,
        "settings": {"spike_c": s.spike_c, "negative_charge": s.negative_charge,
                     "curtail_negative": s.curtail_negative, "charge_to": s.charge_to},
        "has_prices": bool(brain.opts.get(CONF_PRICE_BUY) or brain.opts.get(CONF_PRICE_SELL)),
        "has_limit": bool(brain.opts.get(CONF_EXPORT_LIMIT)),
    }


@websocket_api.websocket_command({vol.Required("type"): "hearth/price_rules"})
@websocket_api.async_response
async def ws_price_rules(hass: HomeAssistant, connection, msg) -> None:
    """The live price rules: settings, the owner's rules and what they want right now."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    connection.send_result(msg["id"], _rules_payload(brain))


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/price_rules_save", vol.Required("rules"): list,
     vol.Optional("mode"): vol.In(("off", "shadow", "auto"))}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_price_rules_save(hass: HomeAssistant, connection, msg) -> None:
    """Save the owner's rules. Broken rules are dropped; the saved list comes back."""
    from . import price_rules as pr
    from .const import CONF_PRICE_RULES, CONF_RULES_MODE

    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    rules = pr.clean_rules(msg["rules"])
    changes: dict[str, Any] = {CONF_PRICE_RULES: rules}
    if "mode" in msg:
        changes[CONF_RULES_MODE] = msg["mode"]
    entry = brain.entry
    hass.config_entries.async_update_entry(entry, options={**entry.options, **changes})  # reloads Hearth
    connection.send_result(msg["id"], {"rules": rules, "dropped": len(msg["rules"]) - len(rules)})


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/price_rules_replay",
     vol.Optional("days", default=14): vol.All(vol.Coerce(int), vol.Range(min=1, max=60)),
     vol.Optional("rules"): list}
)
@websocket_api.async_response
async def ws_price_rules_replay(hass: HomeAssistant, connection, msg) -> None:
    """Replay the rules (saved, or a draft) over the recorded prices and compare with self-consumption."""
    from datetime import timedelta

    from . import tariff as tar
    from .const import CONF_PRICE_BUY, CONF_PRICE_SELL, CONF_PRICE_SELL_NEGATIVE

    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    o = brain.opts
    ids = {k: o.get(k) for k in (CONF_PRICE_BUY, CONF_PRICE_SELL) if o.get(k)}
    if CONF_PRICE_BUY not in ids:
        connection.send_error(msg["id"], "no_prices", "Pick a live import price sensor in Hearth setup, on Tariff, first.")
        return
    end = dt_util.now()
    start = end - timedelta(days=msg["days"])
    try:
        from homeassistant.components.recorder import get_instance
        from homeassistant.components.recorder.history import get_significant_states

        rec = get_instance(hass)
        hist = await rec.async_add_executor_job(
            lambda: get_significant_states(hass, start, end, list(ids.values()), None, True, False, False, True)
        )
    except Exception as err:
        connection.send_error(msg["id"], "no_history", str(err))
        return

    def series(eid: str | None, negate: bool = False) -> list[tuple[float, float]]:
        out = []
        for st in hist.get(eid, []) if eid else []:
            state = getattr(st, "state", None)
            unit = getattr(st, "attributes", {}).get("unit_of_measurement") if hasattr(st, "attributes") else None
            when = getattr(st, "last_changed", None)
            v = tar.to_cents(state, unit) if state not in (None, "unknown", "unavailable") else None
            if v is None or when is None:
                continue
            out.append((when.timestamp(), -v if negate else v))
        return sorted(out)

    buy = series(ids.get(CONF_PRICE_BUY))
    sell = series(ids.get(CONF_PRICE_SELL), bool(o.get(CONF_PRICE_SELL_NEGATIVE)))
    if not buy:
        connection.send_error(msg["id"], "no_history", "No recorded prices yet for the import price sensor.")
        return
    result = await hass.async_add_executor_job(brain.price_rules.replay, buy, sell, msg["days"], msg.get("rules"))
    connection.send_result(msg["id"], result)


# ---- EV running costs ------------------------------------------------------------
@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/car", vol.Required("odometer"): str, vol.Required("soc"): str,
     vol.Optional("charger_energy"): str, vol.Optional("days", default=365): vol.All(int, vol.Range(min=1, max=1830)),
     vol.Optional("l_per_100", default=7.0): vol.Coerce(float), vol.Optional("fuel_price", default=1.8): vol.Coerce(float),
     vol.Optional("capacity"): vol.Coerce(float)}
)
@websocket_api.async_response
async def ws_car(hass: HomeAssistant, connection, msg) -> None:
    """Distance, efficiency, home charging cost and petrol comparison from hourly statistics."""
    from datetime import datetime as dtm

    from . import car

    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    o = brain.opts
    ids = {"km": msg["odometer"], "soc": msg["soc"], "kwh": msg.get("charger_energy") or o.get("ev_energy") or "",
           "grid": o.get("studio_day_import") or ""}
    ids = {k: v for k, v in ids.items() if v}
    end = dt_util.now()
    start = end - timedelta(days=msg["days"])
    try:
        from homeassistant.components.recorder import get_instance
        from homeassistant.components.recorder.statistics import (
            statistics_during_period,
        )

        stats = await get_instance(hass).async_add_executor_job(
            statistics_during_period, hass, start, end, set(ids.values()), "hour", None, {"change", "mean"}
        )
    except Exception as err:
        connection.send_error(msg["id"], "no_history", str(err))
        return
    tz = dt_util.get_default_time_zone()
    rows: dict[float, car.Hour] = {}
    for key, eid in ids.items():
        for r in stats.get(eid, []):
            ts = r["start"] if isinstance(r["start"], (int, float)) else r["start"].timestamp()
            h = rows.setdefault(ts, car.Hour(dt_util.as_local(dtm.fromtimestamp(ts, tz))))
            if key == "soc":
                h.soc = r.get("mean")
            else:
                v = r.get("change")
                if v is not None and 0 <= v < 1000:
                    setattr(h, key, v)
    plan = brain.energy.plan()
    for h in rows.values():
        h.rate = tariff.import_rate(h.start, plan, brain.energy.is_holiday(h.start.date()))
    cap = msg.get("capacity") or float(o.get("ev_kwh") or 60)
    out = car.summarise(rows.values(), cap, msg["l_per_100"], msg["fuel_price"])
    out.update(days=msg["days"], since=min((h.start for h in rows.values()), default=end).date().isoformat(), capacity=cap)
    connection.send_result(msg["id"], out)


# ---- dashboard tile settings -------------------------------------------------
UI_MAX = 32 * 1024


@websocket_api.websocket_command({vol.Required("type"): "hearth/ui_get"})
@websocket_api.async_response
async def ws_ui_get(hass: HomeAssistant, connection, msg) -> None:
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    connection.send_result(msg["id"], {"ui": brain.ui})


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/ui_set", vol.Required("tile"): vol.All(str, vol.Match(r"^[a-z0-9_]{1,32}$")),
     vol.Required("settings"): vol.Any(dict, None)}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_ui_set(hass: HomeAssistant, connection, msg) -> None:
    """Save (or with None, reset) one tile's settings for every screen."""
    import json

    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    ui = dict(brain.ui)
    if msg["settings"] is None:
        ui.pop(msg["tile"], None)
    else:
        ui[msg["tile"]] = msg["settings"]
    if len(json.dumps(ui)) > UI_MAX:
        connection.send_error(msg["id"], "too_big", "Tile settings are too large")
        return
    brain.ui = ui
    brain.save()
    connection.send_result(msg["id"], {"ui": ui})


# ---- analysis ----------------------------------------------------------------
PERIODS = ("day", "week", "month", "year", "total")


def period_range(period: str, day):
    """[start, end) local dates for the period that contains ``day``; weeks start Monday."""
    from datetime import date

    if period == "day":
        return day, day + timedelta(days=1)
    if period == "week":
        start = day - timedelta(days=day.weekday())
        return start, start + timedelta(days=7)
    if period == "month":
        start = day.replace(day=1)
        return start, (start + timedelta(days=32)).replace(day=1)
    if period == "year":
        return date(day.year, 1, 1), date(day.year + 1, 1, 1)
    return date(day.year - 4, 1, 1), date(day.year + 1, 1, 1)


def _kw(value: float, unit: str | None) -> float:
    return value / 1000 if (unit or "").lower() == "w" else value


def _power_series(hass, o, powers, hist, start, end, step_min: int = 5) -> list[dict[str, Any]]:
    """Raw state history resampled to one point every ``step_min`` minutes (last known value).
    kW with Hearth signs flipped to the chart's: grid + import, battery + discharge."""
    if not hist:
        return []
    units = {k: (hass.states.get(v).attributes.get("unit_of_measurement") if hass.states.get(v) else None) for k, v in powers.items()}
    sign = {"grid": -1 if o.get(CONF_ST_GRID_INVERT) else 1, "battery": 1 if o.get(CONF_ST_BATT_INVERT) else -1, "pv": 1}
    tracks: dict[str, list[tuple[float, float]]] = {}
    for key, eid in powers.items():
        pts = []
        for st in hist.get(eid, []):
            # minimal_response: the first row is a State, later rows are {"state", "last_changed"} dicts
            raw, when = (st.get("state"), st.get("last_changed")) if isinstance(st, dict) else (st.state, st.last_changed)
            try:
                v = float(raw)
            except (TypeError, ValueError):
                continue
            ts = when.timestamp() if hasattr(when, "timestamp") else (dt_util.parse_datetime(str(when)) or start).timestamp()
            pts.append((ts, v if key == "soc" else _kw(v, units[key]) * sign[key]))
        tracks[key] = pts
    out, t, idx = [], start.timestamp(), {k: 0 for k in tracks}
    last: dict[str, float | None] = {k: None for k in tracks}
    stop, day_end = end.timestamp(), start.timestamp() + 86400 - step_min * 60
    while t <= day_end:
        if t > stop:  # rest of today: empty slots so the chart keeps a 24-hour axis
            out.append({"t": dt_util.as_local(dt_util.utc_from_timestamp(t)).strftime("%H:%M"),
                        "pv": None, "grid": None, "battery": None, "load": None, "soc": None})
            t += step_min * 60
            continue
        for k, pts in tracks.items():
            while idx[k] < len(pts) and pts[idx[k]][0] <= t:
                last[k] = pts[idx[k]][1]
                idx[k] += 1
        pv, grid, bat = last.get("pv"), last.get("grid"), last.get("battery")
        load = None if pv is None and grid is None and bat is None else max((pv or 0) + (grid or 0) + (bat or 0), 0)
        rnd = lambda v, n=3: None if v is None else round(v, n)
        out.append({"t": dt_util.as_local(dt_util.utc_from_timestamp(t)).strftime("%H:%M"), "pv": rnd(pv), "grid": rnd(grid),
                    "battery": rnd(bat), "load": rnd(load), "soc": rnd(last.get("soc"), 1)})
        t += step_min * 60
    return out


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/analysis", vol.Required("period"): vol.In(PERIODS), vol.Optional("date"): str}
)
@websocket_api.async_response
async def ws_analysis(hass: HomeAssistant, connection, msg) -> None:
    """Energy, Sankey flows and savings from the daily energy counters' hourly statistics;
    for a day also the power and SoC curves from raw state history."""
    from datetime import datetime as dtm

    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    o = brain.opts
    counters = {k: o.get(c) for k, c in (("pv", "studio_day_pv"), ("imp", "studio_day_import"), ("exp", "studio_day_export"),
                                          ("chg", "studio_day_charge"), ("dis", "studio_day_discharge"), ("load", "studio_day_load"))}
    counters = {k: v for k, v in counters.items() if v}
    powers = {k: o.get(c) for k, c in (("pv", CONF_ST_PV), ("grid", CONF_ST_GRID), ("battery", CONF_ST_BATT), ("soc", CONF_SOC))}
    powers = {k: v for k, v in powers.items() if v}
    if not counters and not powers:
        connection.send_error(msg["id"], "no_sensors", "Pick the energy sensors in Hearth options")
        return
    tz = dt_util.get_default_time_zone()
    try:
        day = dt_util.parse_date(msg.get("date") or "") or dt_util.now().date()
    except ValueError:
        day = dt_util.now().date()
    period = msg["period"]
    first, last = period_range(period, day)
    start = dtm.combine(first, dtm.min.time(), tz)
    end = min(dtm.combine(last, dtm.min.time(), tz), dt_util.now())
    tar = brain.energy.plan()
    try:
        from homeassistant.components.recorder import get_instance
        from homeassistant.components.recorder.history import get_significant_states
        from homeassistant.components.recorder.statistics import (
            statistics_during_period,
        )

        rec = get_instance(hass)
        stats = await rec.async_add_executor_job(
            statistics_during_period, hass, start, end, set(counters.values()), "hour", None, {"change"}
        ) if counters else {}
        hist = await rec.async_add_executor_job(
            lambda: get_significant_states(hass, start, end, list(powers.values()), None, True, False, True, True)
        ) if period == "day" and powers and start < end else {}
    except Exception as err:
        connection.send_error(msg["id"], "no_history", str(err))
        return

    hourly: dict[float, dict[str, float]] = {}
    for key, eid in counters.items():
        for r in stats.get(eid, []):
            ts = r["start"] if isinstance(r["start"], (int, float)) else r["start"].timestamp()
            ch = r.get("change")
            if ch is not None and 0 <= ch < 1000:  # a counter reset reads as a big negative change
                hourly.setdefault(ts, {})[key] = ch
    rows = []
    for ts in sorted(hourly):
        at = dt_util.as_local(dtm.fromtimestamp(ts, tz))
        hol = brain.energy.is_holiday(at.date())
        rows.append(analysis.Row(at, 1.0, energy=hourly[ts], buy=tariff.import_rate(at, tar, hol), sell=tariff.feed_in_rate(at, tar)))

    bucket = {"day": lambda s: s.strftime("%H:00"), "week": lambda s: s.date().isoformat(),
              "month": lambda s: s.date().isoformat(), "year": lambda s: s.strftime("%Y-%m"),
              "total": lambda s: s.strftime("%Y")}[period]
    total, buckets = analysis.summarise(rows, bucket)
    out: dict[str, Any] = {"period": period, "date": day.isoformat(), "start": first.isoformat(),
                           "end": last.isoformat(), "total": total.as_dict(), "buckets": buckets}
    if period == "day":
        out["series"] = _power_series(hass, o, powers, hist, start, end)
        out["cumulative"] = analysis.cumulative_savings(rows)
        out["prices"] = [{"hour": h, "import": i, "feed_in": f}
                         for h, i, f in tariff.schedule(day, tar, brain.energy.is_holiday(day))]
    connection.send_result(msg["id"], out)


# ---- bills (Trends view) -------------------------------------------------------
@websocket_api.websocket_command({vol.Required("type"): "hearth/bills", vol.Optional("year"): vol.All(int, vol.Range(min=2000, max=2100))})
@websocket_api.async_response
async def ws_bills(hass: HomeAssistant, connection, msg) -> None:
    """Monthly change of each configured bill sensor (gas, electricity...) from long-term statistics."""
    from datetime import datetime as dtm

    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    ids = [e for e in (brain.opts.get(CONF_BILL_SENSORS) or []) if isinstance(e, str)]
    tz = dt_util.get_default_time_zone()
    year = msg.get("year") or dt_util.now().year
    start, end = dtm(year, 1, 1, tzinfo=tz), min(dtm(year + 1, 1, 1, tzinfo=tz), dt_util.now())
    stats: dict = {}
    if ids and start < end:
        try:
            from homeassistant.components.recorder import get_instance
            from homeassistant.components.recorder.statistics import (
                statistics_during_period,
            )

            stats = await get_instance(hass).async_add_executor_job(
                statistics_during_period, hass, start, end, set(ids), "month", None, {"change"})
        except Exception as err:
            connection.send_error(msg["id"], "no_history", str(err))
            return
    out = []
    for eid in ids:
        st = hass.states.get(eid)
        attrs = st.attributes if st else {}
        name = attrs.get("friendly_name") or eid
        unit = attrs.get("unit_of_measurement")
        kind, what = analysis.classify_bill(eid, name, attrs.get("device_class"), unit)
        changes: dict[str, float] = {}
        for r in stats.get(eid, []):
            ts = r["start"] if isinstance(r["start"], (int, float)) else r["start"].timestamp()
            ch = r.get("change")
            if ch is not None:
                key = dt_util.as_local(dtm.fromtimestamp(ts, tz)).strftime("%Y-%m")
                changes[key] = changes.get(key, 0.0) + (analysis.to_kwh(ch, unit) if what == "usage" else ch)
        out.append({"entity_id": eid, "name": name, "kind": kind, "what": what,
                    "months": [{"key": k, "v": v} for k, v in analysis.month_rows(year, changes)]})
    connection.send_result(msg["id"], {"year": year, "sensors": out})


# ---- photos ------------------------------------------------------------------
MAX_PHOTO = 4 * 1024 * 1024
_MAGIC = ((b"\x89PNG", "png"), (b"\xff\xd8\xff", "jpg"), (b"GIF8", "gif"), (b"RIFF", "webp"))


def _photo_ext(raw: bytes) -> str | None:
    for magic, ext in _MAGIC:
        if raw.startswith(magic) and (ext != "webp" or raw[8:12] == b"WEBP"):
            return ext
    return None


@websocket_api.websocket_command(
    {
        vol.Required("type"): "hearth/upload",
        vol.Required("kind"): vol.In(list(PHOTO_KINDS)),
        vol.Optional("data"): vol.Any(None, str),  # base64 or a data: URL; leave out to remove the photo
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_upload(hass: HomeAssistant, connection, msg) -> None:
    """Save a photo (car, battery or background) under <config>/hearth and point the option at it."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    key, url = PHOTO_KINDS[msg["kind"]], ""
    folder = Path(hass.config.path(DOMAIN))
    old = str(brain.opts.get(key) or "")
    data = msg.get("data")
    if data:
        try:
            raw = base64.b64decode(data.split(",", 1)[1] if data.startswith("data:") else data, validate=True)
        except (binascii.Error, ValueError, IndexError):
            connection.send_error(msg["id"], "invalid", "Not a valid image")
            return
        ext = _photo_ext(raw)
        if not ext or len(raw) > MAX_PHOTO:
            connection.send_error(msg["id"], "invalid", "Use a PNG, JPEG, WebP or GIF under 4 MB")
            return
        name = f"{msg['kind']}-{secrets.token_hex(6)}.{ext}"

        def write() -> None:
            folder.mkdir(exist_ok=True)
            (folder / name).write_bytes(raw)

        await hass.async_add_executor_job(write)
        url = f"/{DOMAIN}_files/{name}"
    prefix = f"/{DOMAIN}_files/"
    if old.startswith(prefix):  # remove the photo this one replaces
        stale = folder / Path(old[len(prefix):]).name
        await hass.async_add_executor_job(lambda: stale.unlink(missing_ok=True))
    entry = brain.entry
    hass.config_entries.async_update_entry(entry, options={**entry.options, key: url})
    connection.send_result(msg["id"], {"url": url})


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/orb", vol.Optional("vibe"): dict, vol.Optional("force", default=False): bool}
)
@websocket_api.async_response
async def ws_orb(hass: HomeAssistant, connection, msg) -> None:
    """The orb's current read of the home (AI when available)."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    connection.send_result(msg["id"], await brain.orb_read(msg.get("vibe"), msg["force"]))


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/orb_ask", vol.Required("question"): vol.All(str, vol.Length(min=1, max=500)), vol.Optional("vibe"): dict}
)
@websocket_api.async_response
async def ws_orb_ask(hass: HomeAssistant, connection, msg) -> None:
    """Ask the home a question; the answer comes from the conversation agent with live context."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    try:
        connection.send_result(msg["id"], {"answer": await brain.orb_ask(msg["question"], msg.get("vibe"))})
    except Exception as err:
        connection.send_error(msg["id"], "orb_failed", str(err))


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/care_ask", vol.Required("pack"): vol.In(("home", "car")), vol.Optional("force", default=False): bool}
)
@websocket_api.async_response
async def ws_care_ask(hass: HomeAssistant, connection, msg) -> None:
    """The AI agent's plain-language read of one battery's care score."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    try:
        connection.send_result(msg["id"], await brain.care.coach(msg["pack"], msg["force"]))
    except Exception as err:
        connection.send_error(msg["id"], "care_failed", str(err))


@websocket_api.websocket_command({vol.Required("type"): "hearth/sports"})
@websocket_api.async_response
async def ws_sports(hass: HomeAssistant, connection, msg) -> None:
    """Fixtures, live scores and results for the Sports tab."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    try:
        connection.send_result(msg["id"], await brain.sports.overview())
    except Exception as err:
        connection.send_error(msg["id"], "sports_failed", str(err))


@websocket_api.websocket_command({vol.Required("type"): "hearth/sports_table", vol.Required("key"): vol.In(sports.TABLES)})
@websocket_api.async_response
async def ws_sports_table(hass: HomeAssistant, connection, msg) -> None:
    """One league table."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    try:
        connection.send_result(msg["id"], {"rows": await brain.sports.table(msg["key"])})
    except Exception as err:
        connection.send_error(msg["id"], "sports_failed", str(err) or "no answer")


@websocket_api.websocket_command({vol.Required("type"): "hearth/bins_note", vol.Optional("force", default=False): bool})
@websocket_api.async_response
async def ws_bins_note(hass: HomeAssistant, connection, msg) -> None:
    """Hearth's short note about waste for bin day."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    connection.send_result(msg["id"], await brain.bins_note(msg["force"]))


@websocket_api.websocket_command({
    vol.Required("type"): "hearth/chore", vol.Required("chore"): vol.All(str, vol.Length(max=80)), vol.Optional("done", default=True): bool})
@websocket_api.async_response
async def ws_chore(hass: HomeAssistant, connection, msg) -> None:
    """Tick or untick one of today's chores. Open to every user, so a wall tablet's own account can."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    if not await brain.chores.tick(msg["chore"], msg["done"]):
        connection.send_error(msg["id"], "not_found", "That chore is not on today's list")
        return
    connection.send_result(msg["id"], brain.chores.status())


@websocket_api.websocket_command({
    vol.Required("type"): "hearth/solar_seed",
    vol.Required("days"): [{vol.Required("d"): str, vol.Optional("forecast"): vol.Any(float, int, None), vol.Optional("actual"): vol.Any(float, int, None)}],
})
@websocket_api.async_response
async def ws_solar_seed(hass: HomeAssistant, connection, msg) -> None:
    """Backfill the solar forecast-vs-actual history (admin)."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    for row in msg["days"]:
        entry = brain.solar.days.setdefault(row["d"], {})
        if row.get("forecast") is not None:
            entry["forecast"] = round(float(row["forecast"]), 2)
        if row.get("actual") is not None:
            entry["actual"] = round(float(row["actual"]), 2)
    brain.save()
    connection.send_result(msg["id"], {"days": len(brain.solar.days), "factor": brain.solar.factor})


_ROW = {vol.Required("t"): str, vol.Required("v"): vol.Any(float, int)}


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "hearth/load_seed",
    vol.Required("temp"): [_ROW],
    vol.Required("load"): [_ROW],
    vol.Optional("slot_h", default=1.0): vol.All(vol.Coerce(float), vol.Range(min=0.05, max=24)),
})
@websocket_api.async_response
async def ws_load_seed(hass: HomeAssistant, connection, msg) -> None:
    """Backfill daily house load against outdoor temperature (admin). Rows are {t: ISO local time, v}."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    n = brain.consumption.seed(msg["temp"], msg["load"], slot_h=msg["slot_h"])
    brain.save()
    model = brain.consumption.model()
    connection.send_result(msg["id"], {
        "days": n, "fitted": model is not None,
        "mape": round(model.mape, 3) if model else None, "rmse": round(model.rmse, 2) if model else None,
    })


@websocket_api.websocket_command({
    vol.Required("type"): "hearth/consumption_report",
    vol.Optional("now_temp"): vol.Any(float, int),
})
@websocket_api.async_response
async def ws_consumption_report(hass: HomeAssistant, connection, msg) -> None:
    """The 'Your house's needs' report; null until enough history is seeded."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    series = [brain.consumption.days[k] for k in sorted(brain.consumption.days)]
    now_temp = msg.get("now_temp")
    if now_temp is None and series:
        now_temp = series[-1]["temp_c"]
    connection.send_result(msg["id"], {"report": brain.consumption.report(float(now_temp)) if now_temp is not None else None,
                                       "status": brain.consumption.status()})


@websocket_api.websocket_command({
    vol.Required("type"): "hearth/history",
    vol.Optional("days", default=90): vol.All(int, vol.Range(min=1, max=1000)),
})
@websocket_api.async_response
async def ws_history(hass: HomeAssistant, connection, msg) -> None:
    """Long history: how much Hearth holds and the days rolled up (kWh, prices in cents)."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    connection.send_result(msg["id"], {"status": brain.history.status(), "daily": brain.history.daily(msg["days"])})


@websocket_api.websocket_command({vol.Required("type"): "hearth/readiness"})
@websocket_api.async_response
async def ws_readiness(hass: HomeAssistant, connection, msg) -> None:
    """Engine readiness: data collected, backtest results, and what still blocks MPC."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    connection.send_result(msg["id"], brain.readiness.status())


@websocket_api.websocket_command({vol.Required("type"): "hearth/evidence"})
@websocket_api.async_response
async def ws_evidence(hass: HomeAssistant, connection, msg) -> None:
    """Watch-only evidence: real battery calibration, forecast scores, metered vs modelled cost, hindsight."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    connection.send_result(msg["id"], brain.evidence.status())


# ---- grid and storm guard ---------------------------------------------------------
def _guard_payload(brain) -> dict[str, Any]:
    from .const import CONF_GRID_STATUS, CONF_WEATHER

    ev = brain.sealion7
    return {**brain.powerguard.status(), "ev_mode": ev.ev_mode(), "solar": ev.solar,
            "has_grid_status": bool(brain.opts.get(CONF_GRID_STATUS)), "has_weather": bool(brain.opts.get(CONF_WEATHER))}


@websocket_api.websocket_command({vol.Required("type"): "hearth/guard"})
@websocket_api.async_response
async def ws_guard(hass: HomeAssistant, connection, msg) -> None:
    """Grid outage, storm hold, battery hold, import limit and the EV charging mode."""
    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    connection.send_result(msg["id"], _guard_payload(brain))


@websocket_api.websocket_command(
    {vol.Required("type"): "hearth/guard_set",
     vol.Optional("hold"): bool,
     vol.Optional("minutes"): vol.Any(None, vol.All(int, vol.Range(min=1, max=24 * 60))),
     vol.Optional("mode"): vol.In(("off", "shadow", "auto")),
     vol.Optional("ev_mode"): vol.In(("tariff", "solar", "prefer_solar", "ready_by"))}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_guard_set(hass: HomeAssistant, connection, msg) -> None:
    """Turn the battery hold on or off, or change the guard's mode or the EV charging mode."""
    from .const import CONF_EV_MODE, CONF_GUARD_MODE

    brain = _brain(hass)
    if brain is None:
        connection.send_error(msg["id"], "not_loaded", "Hearth is not set up")
        return
    out: dict[str, Any] = {"ok": True}
    if "hold" in msg:
        out = await brain.powerguard.set_hold(msg["hold"], msg.get("minutes"))
        await brain.powerguard.run()
    changes = {k: msg[m] for m, k in (("mode", CONF_GUARD_MODE), ("ev_mode", CONF_EV_MODE)) if m in msg}
    if changes:
        entry = brain.entry
        hass.config_entries.async_update_entry(entry, options={**entry.options, **changes})  # reloads Hearth
        out.setdefault("message", "Saved")
    connection.send_result(msg["id"], {**out, **(_guard_payload(brain) if not changes else {})})

