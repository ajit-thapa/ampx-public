"""Config and options flow."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.const import CONF_NAME
from homeassistant.core import callback
from homeassistant.helpers import selector as sel

from . import legacy
from .const import *
from .const import DEFAULTS, DOMAIN
from .migrate import SCHEMA


class _OptEntity(sel.EntitySelector):
    """EntitySelector that also accepts an empty value, so an optional entity can be left blank.

    The base selector rejects "" ("neither a valid entity ID nor a valid UUID"), which makes a
    whole options section impossible to save when any optional entity field is unset. We keep the
    selector type (so the UI still shows an entity picker) and only short-circuit the empty case."""

    def __call__(self, data: Any) -> Any:
        if data in (None, "", []):
            return [] if self.config.get("multiple") else ""
        return super().__call__(data)


def _entity(*domains: str, multiple: bool = False) -> sel.EntitySelector:
    return _OptEntity(sel.EntitySelectorConfig(domain=list(domains), multiple=multiple))


def _num(low: float, high: float, step: float = 0.1, unit: str | None = None) -> sel.NumberSelector:
    return sel.NumberSelector(
        sel.NumberSelectorConfig(min=low, max=high, step=step, unit_of_measurement=unit, mode=sel.NumberSelectorMode.BOX)
    )


# Each section: key -> selector. Optional entity keys can be cleared.
SECTIONS: dict[str, dict[str, Any]] = {
    "general": {
        CONF_SPEAKERS: _entity("assist_satellite", "media_player", multiple=True),
        CONF_TTS_ENGINE: _entity("tts"),
        CONF_NOTIFY: _entity("notify"),
        CONF_MOTION: _entity("binary_sensor", multiple=True),
        CONF_AGENT: sel.ConversationAgentSelector(),
        CONF_QUIET_START: sel.TimeSelector(),
        CONF_QUIET_END: sel.TimeSelector(),
        CONF_BANNED: sel.TextSelector(),
        CONF_DEDUPE: _num(0, 240, 1, "min"),
    },
    "briefing": {
        CONF_BRIEF_MORNING: sel.TimeSelector(),
        CONF_BRIEF_EVENING: sel.TimeSelector(),
        CONF_BRIEF_SECTIONS: sel.SelectSelector(
            sel.SelectSelectorConfig(options=BRIEF_SECTIONS, multiple=True, mode=sel.SelectSelectorMode.LIST, translation_key="briefing_sections")
        ),
        CONF_BRIEF_AI: sel.BooleanSelector(),
        CONF_WEATHER: _entity("weather"),
        CONF_WEEKLY_TIME: sel.TimeSelector(),
        CONF_AUTO_BACKUP: sel.BooleanSelector(),
    },
    "history": {
        CONF_HISTORY_DAYS: _num(30, 1000, 10, "days"),
        CONF_INFLUX_URL: sel.TextSelector(),
        CONF_INFLUX_ORG: sel.TextSelector(),
        CONF_INFLUX_BUCKET: sel.TextSelector(),
        CONF_INFLUX_TOKEN: sel.TextSelector(sel.TextSelectorConfig(type=sel.TextSelectorType.PASSWORD)),
        CONF_CLOUD_URL: sel.TextSelector(sel.TextSelectorConfig(type=sel.TextSelectorType.URL)),
        CONF_CLOUD_TOKEN: sel.TextSelector(sel.TextSelectorConfig(type=sel.TextSelectorType.PASSWORD)),
    },
    "house": {
        CONF_AI_TASK: _entity("ai_task"),
        CONF_AI_PER_HOUR: _num(0, 120, 1, "calls/h"),
        CONF_NIGHT_WATCH: sel.BooleanSelector(),
        CONF_NIGHT_START: sel.TimeSelector(),
        CONF_NIGHT_END: sel.TimeSelector(),
        CONF_DOORBELL: _entity("binary_sensor", "event", multiple=True),
        CONF_DOORBELL_CAMERA: _entity("camera"),
        CONF_LEARN: _entity("light", "switch", "lock", "cover", "binary_sensor", multiple=True),
        CONF_HEALTH_PUSH: sel.BooleanSelector(),
        CONF_HEALTH_IGNORE: sel.EntitySelector(sel.EntitySelectorConfig(multiple=True)),
    },
    "autopilot": {
        CONF_OBSERVE: sel.BooleanSelector(),
        CONF_AP_MODE: sel.SelectSelector(
            sel.SelectSelectorConfig(options=AP_MODES, mode=sel.SelectSelectorMode.LIST, translation_key="autopilot_mode")
        ),
        CONF_AP_LLM: sel.BooleanSelector(),
        CONF_AP_PLANNER: sel.BooleanSelector(),
        CONF_MPC: sel.BooleanSelector(),
        CONF_CYCLE_COST: _num(0, 20, 0.1, "c/kWh"),
        CONF_AP_NIGHT: _num(0.1, 0.7, 0.01, "of daily use"),
        CONF_AP_TIMEOUT: _num(10, 600, 5, "s"),
    },
    "price_rules": {
        CONF_RULES_MODE: sel.SelectSelector(
            sel.SelectSelectorConfig(options=RULES_MODES, mode=sel.SelectSelectorMode.LIST, translation_key="price_rules_mode")
        ),
        CONF_SPIKE_C: _num(0, 2000, 1, "c/kWh"),
        CONF_NEG_CHARGE: sel.BooleanSelector(),
        CONF_CURTAIL_NEG: sel.BooleanSelector(),
        CONF_RULES_CHARGE_TO: _num(20, 100, 1, "%"),
        CONF_EXPORT_LIMIT: _entity("number"),
    },
    "guard": {
        CONF_GUARD_MODE: sel.SelectSelector(
            sel.SelectSelectorConfig(options=RULES_MODES, mode=sel.SelectSelectorMode.LIST, translation_key="price_rules_mode")
        ),
        CONF_GRID_STATUS: _entity("binary_sensor", "sensor"),
        CONF_OUTAGE_PAUSE: sel.BooleanSelector(),
        CONF_STORM_HOLD: sel.BooleanSelector(),
        CONF_STORM_TARGET: _num(20, 100, 1, "%"),
        CONF_STORM_WARNING: _entity("binary_sensor"),
        CONF_IMPORT_LIMIT: _num(0, 100, 0.1, "kW"),
        CONF_PEAK_READY: _num(0, 100, 1, "%"),
        CONF_EV_MODE: sel.SelectSelector(
            sel.SelectSelectorConfig(options=EV_MODES, mode=sel.SelectSelectorMode.LIST, translation_key="ev_mode")
        ),
        CONF_EV_VOLTS: _num(100, 480, 1, "V"),
        CONF_EV_PHASES: sel.SelectSelector(sel.SelectSelectorConfig(options=["1", "3"], mode=sel.SelectSelectorMode.LIST)),
        CONF_EV_MIN_A: _num(1, 32, 1, "A"),
        CONF_EV_MAX_A: _num(6, 80, 1, "A"),
    },
    "profile": {
        CONF_NAME_BATTERY: sel.TextSelector(),
        CONF_NAME_EV: sel.TextSelector(),
        CONF_NAME_CHARGER: sel.TextSelector(),
        CONF_PHOTO_EV: sel.TextSelector(),
        CONF_PHOTO_BATTERY: sel.TextSelector(),
        CONF_PHOTO_BG: sel.TextSelector(),
        CONF_SUMMARY: _entity("sensor", "input_text"),
        CONF_BEST_TIME: _entity("sensor", "input_text"),
        CONF_HOUSE_SENSORS: sel.EntitySelector(sel.EntitySelectorConfig(multiple=True)),
        CONF_BILL_SENSORS: _entity("sensor", "input_number", multiple=True),
        CONF_AUTOMATIONS: _entity("automation", multiple=True),
    },
    "studio": {
        CONF_ST_PV: _entity("sensor"),
        CONF_ST_GRID: _entity("sensor"),
        CONF_ST_GRID_INVERT: sel.BooleanSelector(),
        CONF_ST_BATT: _entity("sensor"),
        CONF_ST_BATT_INVERT: sel.BooleanSelector(),
        CONF_ST_EV: _entity("sensor"),
        CONF_ST_DAY_PV: _entity("sensor"),
        CONF_ST_DAY_LOAD: _entity("sensor"),
        CONF_ST_DAY_EXPORT: _entity("sensor"),
        CONF_ST_DAY_IMPORT: _entity("sensor"),
        CONF_ST_DAY_CHARGE: _entity("sensor"),
        CONF_ST_DAY_DISCHARGE: _entity("sensor"),
        CONF_ST_LOAD: _entity("sensor"),
        CONF_PV_NOW: _entity("sensor"),
        CONF_EV_ENERGY: _entity("sensor"),
        CONF_SOC: _entity("sensor"),
        CONF_PV_TODAY: _entity("sensor"),
        CONF_PV_TOMORROW: _entity("sensor"),
        CONF_PV_TODAY_ALT: _entity("sensor"),
        CONF_PV_TOMORROW_ALT: _entity("sensor"),
        CONF_PV_SOURCE: sel.SelectSelector(sel.SelectSelectorConfig(options=["primary", "alt", "blend"], mode=sel.SelectSelectorMode.DROPDOWN, translation_key="pv_source")),
        CONF_PV_AUTO_SCALE: sel.BooleanSelector(),
        CONF_PV_SCALE: _num(0, 3, 0.01, "x"),
        CONF_EV_SOC: _entity("sensor"),
        CONF_EV_PLUG: _entity("binary_sensor"),
    },
    "energy": {
        CONF_MODE: _entity("select"),
        CONF_POWER: _entity("number"),
        CONF_DURATION: _entity("number"),
        CONF_CHARGE_TARGET: _entity("number"),
        CONF_DISCHARGE_TARGET: _entity("number"),
        CONF_STOP: _entity("button"),
        CONF_EV_TARGET: _entity("input_number", "number"),
        CONF_SL7_READY: _num(0, 23, 1, "h"),
        CONF_EV_START: _entity("button", "switch"),
        CONF_EV_METHOD: sel.SelectSelector(sel.SelectSelectorConfig(options=EV_METHODS, mode=sel.SelectSelectorMode.DROPDOWN, translation_key="ev_method")),
        CONF_EV_AMPS_ENTITY: _entity("number", "input_number"),
        CONF_EV_AMPS: _num(1, 80, 1, "A"),
        CONF_EV_PLUG_SWITCH: _entity("switch"),
        CONF_HOLIDAYS: _entity("calendar"),
        CONF_BATTERY_KWH: _num(1, 500, 0.1, "kWh"),
        CONF_EV_KWH: _num(1, 300, 0.1, "kWh"),
        CONF_EV_CHARGER_KW: _num(1, 50, 0.1, "kW"),
        CONF_EFFICIENCY: _num(50, 100, 1, "%"),
        CONF_RESERVE: _num(0, 100, 1, "%"),
        CONF_LOW_SOLAR: _num(0, 200, 1, "kWh"),
        CONF_TOPUP_KW: _num(0.5, 30, 0.1, "kW"),
        CONF_EXPORT_KW: _num(0.5, 30, 0.1, "kW"),
        CONF_EXPORT_MIN_SOC: _num(0, 100, 1, "%"),
        CONF_HOUSE_RULE: sel.BooleanSelector(),
        CONF_ENGINE: sel.SelectSelector(sel.SelectSelectorConfig(options=list(ENGINES), mode=sel.SelectSelectorMode.LIST)),
        CONF_EV_PRIORITY: sel.BooleanSelector(),
        CONF_BATT_MAX_KW: _num(1, 50, 0.1, "kW"),
        CONF_EV_TRICKLE_KW: _num(0, 2, 0.05, "kW"),
        CONF_EXPORT_FLOOR: _num(0, 100, 1, "%"),
        CONF_AUTO_TOPUP: sel.BooleanSelector(),
        CONF_AUTO_EXPORT: sel.BooleanSelector(),
        CONF_EV_GATE: sel.BooleanSelector(),
    },
    "tariff": {
        CONF_RATE_SHOULDER: _num(0, 200, 0.001, "c/kWh"),
        CONF_RATE_OFF_PEAK: _num(0, 200, 0.001, "c/kWh"),
        CONF_RATE_HIGH_PEAK: _num(0, 200, 0.001, "c/kWh"),
        CONF_RATE_LOW_PEAK: _num(0, 200, 0.001, "c/kWh"),
        CONF_SUPPLY: _num(0, 1000, 0.001, "c/day"),
        CONF_BILL_BUDGET: _num(0, 100000, 1, "$"),
        CONF_FIT_EVENING: _num(0, 200, 0.001, "c/kWh"),
        CONF_FIT_MORNING: _num(0, 200, 0.001, "c/kWh"),
        CONF_FIT_OTHER: _num(0, 200, 0.001, "c/kWh"),
        CONF_DEMAND_HIGH: _num(0, 500, 0.001, "c/kW/day"),
        CONF_DEMAND_LOW: _num(0, 500, 0.001, "c/kW/day"),
        CONF_SHOULDER_START: sel.TimeSelector(),
        CONF_SHOULDER_END: sel.TimeSelector(),
        CONF_PEAK_START: sel.TimeSelector(),
        CONF_PEAK_END: sel.TimeSelector(),
        CONF_PEAK_DAYS: sel.SelectSelector(
            sel.SelectSelectorConfig(options=PEAK_DAYS, mode=sel.SelectSelectorMode.LIST, translation_key="peak_days")
        ),
        CONF_HIGH_MONTHS: sel.SelectSelector(
            sel.SelectSelectorConfig(options=[str(m) for m in range(1, 13)], multiple=True, mode=sel.SelectSelectorMode.DROPDOWN, translation_key="months")
        ),
        CONF_FIT_EVENING_START: sel.TimeSelector(),
        CONF_FIT_EVENING_END: sel.TimeSelector(),
        CONF_FIT_MORNING_START: sel.TimeSelector(),
        CONF_FIT_MORNING_END: sel.TimeSelector(),
        CONF_FLAT_RATE: _num(0, 200, 0.001, "c/kWh"),
        CONF_FLAT_FIT: _num(0, 200, 0.001, "c/kWh"),
        CONF_PRICE_BUY: _entity("sensor"),
        CONF_PRICE_SELL: _entity("sensor"),
        CONF_PRICE_SELL_NEGATIVE: sel.BooleanSelector(),
        CONF_PRICE_CHEAP: _num(-100, 200, 0.1, "c/kWh"),
        CONF_PRICE_PEAK: _num(0, 500, 0.1, "c/kWh"),
    },
    "tariff_type": {
        CONF_RETAILER: sel.SelectSelector(
            sel.SelectSelectorConfig(options=list(RETAILERS), mode=sel.SelectSelectorMode.DROPDOWN, translation_key="retailer")
        ),
        CONF_TARIFF_TYPE: sel.SelectSelector(
            sel.SelectSelectorConfig(options=TARIFF_TYPES, mode=sel.SelectSelectorMode.LIST, translation_key="tariff_type")
        ),
        CONF_PLAN_NAME: sel.TextSelector(),
    },
}
TARIFF_COMMON = (CONF_SUPPLY, CONF_BILL_BUDGET)
TARIFF_FIELDS: dict[str, tuple[str, ...]] = {
    "flat": (CONF_FLAT_RATE, CONF_FLAT_FIT),
    "dynamic": (CONF_PRICE_BUY, CONF_PRICE_SELL, CONF_PRICE_SELL_NEGATIVE, CONF_PRICE_CHEAP, CONF_PRICE_PEAK),
}


def tariff_keys(kind: str | None) -> tuple[str, ...]:
    """Rate fields for a kind of plan. Time of use keeps every window and rate it always had."""
    if kind in TARIFF_FIELDS:
        return TARIFF_FIELDS[kind] + TARIFF_COMMON
    return tuple(k for k in SECTIONS["tariff"] if not any(k in f for f in TARIFF_FIELDS.values()))


def apply_retailer(data: dict[str, Any]) -> dict[str, Any]:
    """A retailer names the plan and, for live-price retailers, sets the kind. Rates are never filled in."""
    out = dict(data)
    name, kind = RETAILERS.get(str(out.get(CONF_RETAILER) or "other"), ("", ""))
    if kind == "dynamic":
        out[CONF_TARIFF_TYPE] = "dynamic"
    known = {n for n, _k in RETAILERS.values() if n} | {"", str(DEFAULTS[CONF_PLAN_NAME])}
    if name and str(out.get(CONF_PLAN_NAME) or "") in known:
        out[CONF_PLAN_NAME] = name
    return out


def guesses(hass, current: dict[str, Any]) -> dict[str, Any]:
    """Suggested values for empty fields, from the entities found in this home (see discovery.py)."""
    if hass is None:
        return {}
    from .discovery import discover, from_hass

    found = discover(from_hass(hass))
    return {k: v for k, v in found.items() if not current.get(k)}


def fields_schema(keys, current: dict[str, Any], hass=None, page: str | None = None) -> vol.Schema:
    """A form of the given option keys, with their selectors from SECTIONS. Keys the page folds away
    go into collapsed groups at the bottom."""
    from homeassistant.data_entry_flow import section

    selectors = {k: v for sect in SECTIONS.values() for k, v in sect.items()}
    hint = guesses(hass, current)
    fields: dict[Any, Any] = {}
    folded: dict[str, dict[Any, Any]] = {}
    for key in keys:
        value = current.get(key) or hint.get(key) or current.get(key, DEFAULTS.get(key))
        if current.get(key) in (0, 0.0, False) and key not in hint:
            value = current.get(key)
        if value == "" and isinstance(selectors[key], sel.NumberSelector):
            value = None  # an empty prefill is not a number: the browser would submit it and the page would refuse to save
        fold = fold_of(page, key)
        (folded.setdefault(fold, {}) if fold else fields)[vol.Optional(key, description={"suggested_value": value})] = selectors[key]
    for fold in FOLDS.get(page or "", {}):
        if folded.get(fold):
            fields[vol.Optional(fold)] = section(vol.Schema(folded[fold]), {"collapsed": True})
    return vol.Schema(fields)


CLEARABLE = {
    CONF_TTS_ENGINE, CONF_NOTIFY, CONF_AGENT, CONF_MODE, CONF_POWER, CONF_DURATION,
    CONF_CHARGE_TARGET, CONF_DISCHARGE_TARGET, CONF_STOP, CONF_PV_TODAY, CONF_PV_TOMORROW,
    CONF_EV_SOC, CONF_EV_PLUG, CONF_EV_TARGET, CONF_EV_START, CONF_HOLIDAYS, CONF_SOC,
    CONF_BRIEF_MORNING, CONF_BRIEF_EVENING, CONF_WEATHER, CONF_WEEKLY_TIME,
    CONF_AI_TASK, CONF_DOORBELL_CAMERA, CONF_ST_PV, CONF_ST_GRID, CONF_ST_BATT, CONF_ST_EV,
    CONF_ST_DAY_PV, CONF_ST_DAY_LOAD, CONF_ST_DAY_EXPORT, CONF_ST_DAY_IMPORT, CONF_EV_ENERGY,
    CONF_ST_DAY_CHARGE, CONF_ST_DAY_DISCHARGE, CONF_ST_LOAD, CONF_PV_NOW, CONF_SUMMARY, CONF_BEST_TIME,
    CONF_PHOTO_EV, CONF_PHOTO_BATTERY, CONF_PHOTO_BG, CONF_PRICE_BUY, CONF_PRICE_SELL,
    CONF_EV_AMPS_ENTITY, CONF_EV_PLUG_SWITCH, CONF_EXPORT_LIMIT,
}


# Energy settings that only matter when Hearth itself decides. Hidden while the inverter's own
# schedule decides and Hearth is only the face.
FACE_HIDDEN = frozenset({
    CONF_MODE, CONF_POWER, CONF_DURATION, CONF_CHARGE_TARGET, CONF_DISCHARGE_TARGET, CONF_STOP,
    CONF_EV_TARGET, CONF_EV_START, CONF_RESERVE, CONF_LOW_SOLAR, CONF_TOPUP_KW, CONF_EXPORT_KW,
    CONF_EXPORT_MIN_SOC, CONF_HOUSE_RULE, CONF_EV_PRIORITY, CONF_EV_TRICKLE_KW, CONF_EXPORT_FLOOR,
    CONF_AUTO_TOPUP, CONF_AUTO_EXPORT, CONF_EV_GATE,
})
# One setup. The settings menu has six entries; the two groups open a short menu of their own.
# Every sensor is picked once, on Sensors, and every feature and screen uses that pick.
MENU = ["studio", "energy", "tariff_type", "automation", "assistant", "profile"]
GROUPS: dict[str, list[str]] = {
    "automation": ["autopilot", "price_rules", "guard"],
    "assistant": ["general", "gateway", "briefing", "house", "history", "appwrite"],
}
AUTOMATION = ("autopilot", "price_rules", "guard")


def is_face(current: dict[str, Any]) -> bool:
    return current.get(CONF_ENGINE) in EXTERNAL_ENGINES


def menu(current: dict[str, Any]) -> list[str]:
    """The settings menu; Automation is gone while the inverter's own schedule decides."""
    return [m for m in MENU if not (m == "automation" and is_face(current))]


def group_menu(group: str, current: dict[str, Any]) -> list[str]:
    return [m for m in GROUPS[group] if not (m in AUTOMATION and is_face(current))]


# Each page shows what most homes need; the rest sits in folded groups below it ("More settings",
# "Battery control"), so a page reads short but nothing is lost. Keys not named here stay on top.
FOLDS: dict[str, dict[str, tuple[str, ...]]] = {
    "studio": {"more": (CONF_ST_GRID_INVERT, CONF_ST_BATT_INVERT, CONF_PV_NOW, CONF_EV_ENERGY, CONF_ST_DAY_PV,
                        CONF_ST_DAY_LOAD, CONF_ST_DAY_IMPORT, CONF_ST_DAY_EXPORT, CONF_ST_DAY_CHARGE,
                        CONF_ST_DAY_DISCHARGE, CONF_PV_TODAY_ALT, CONF_PV_TOMORROW_ALT, CONF_PV_SOURCE,
                        CONF_PV_AUTO_SCALE, CONF_PV_SCALE)},
    "energy": {"control": (CONF_MODE, CONF_POWER, CONF_DURATION, CONF_CHARGE_TARGET, CONF_DISCHARGE_TARGET, CONF_STOP,
                           CONF_EV_AMPS_ENTITY, CONF_EV_AMPS, CONF_EV_PLUG_SWITCH),
               "more": (CONF_EFFICIENCY, CONF_BATT_MAX_KW, CONF_SL7_READY, CONF_LOW_SOLAR, CONF_TOPUP_KW, CONF_EXPORT_KW,
                        CONF_EXPORT_MIN_SOC, CONF_EXPORT_FLOOR, CONF_AUTO_TOPUP, CONF_AUTO_EXPORT, CONF_HOUSE_RULE,
                        CONF_EV_PRIORITY, CONF_EV_TRICKLE_KW, CONF_EV_GATE, CONF_HOLIDAYS)},
    "tariff": {"more": (CONF_HIGH_MONTHS, CONF_FIT_EVENING_START, CONF_FIT_EVENING_END, CONF_FIT_MORNING_START,
                        CONF_FIT_MORNING_END, CONF_DEMAND_HIGH, CONF_DEMAND_LOW, CONF_PRICE_SELL_NEGATIVE,
                        CONF_PRICE_CHEAP, CONF_PRICE_PEAK, CONF_BILL_BUDGET)},
    "general": {"more": (CONF_MOTION, CONF_QUIET_START, CONF_QUIET_END, CONF_BANNED, CONF_DEDUPE)},
    "briefing": {"more": (CONF_BRIEF_SECTIONS, CONF_BRIEF_AI, CONF_WEEKLY_TIME, CONF_AUTO_BACKUP)},
    "house": {"more": (CONF_AI_PER_HOUR, CONF_NIGHT_START, CONF_NIGHT_END, CONF_LEARN, CONF_HEALTH_PUSH, CONF_HEALTH_IGNORE)},
    "autopilot": {"more": (CONF_AP_LLM, CONF_AP_PLANNER, CONF_MPC, CONF_CYCLE_COST, CONF_AP_NIGHT, CONF_AP_TIMEOUT)},
    "price_rules": {"more": (CONF_SPIKE_C, CONF_NEG_CHARGE, CONF_CURTAIL_NEG, CONF_RULES_CHARGE_TO, CONF_EXPORT_LIMIT)},
    "guard": {"more": (CONF_OUTAGE_PAUSE, CONF_STORM_TARGET, CONF_STORM_WARNING, CONF_IMPORT_LIMIT, CONF_PEAK_READY, CONF_EV_VOLTS,
                       CONF_EV_PHASES, CONF_EV_MIN_A, CONF_EV_MAX_A)},
    "profile": {"more": (CONF_PHOTO_EV, CONF_PHOTO_BATTERY, CONF_PHOTO_BG, CONF_SUMMARY, CONF_BEST_TIME,
                         CONF_HOUSE_SENSORS, CONF_BILL_SENSORS, CONF_AUTOMATIONS)},
}
# The top of each page, in the order it is shown (the rest keep SECTIONS order inside their fold).
TOP: dict[str, tuple[str, ...]] = {
    "studio": (CONF_ST_PV, CONF_ST_GRID, CONF_ST_BATT, CONF_ST_LOAD, CONF_ST_EV, CONF_SOC, CONF_EV_SOC, CONF_EV_PLUG,
               CONF_PV_TODAY, CONF_PV_TOMORROW),
    "energy": (CONF_ENGINE, CONF_BATTERY_KWH, CONF_RESERVE, CONF_EV_KWH, CONF_EV_CHARGER_KW, CONF_EV_METHOD,
               CONF_EV_START, CONF_EV_TARGET),
}
FOLD_IDS = frozenset(f for folds in FOLDS.values() for f in folds)


def fold_of(page: str | None, key: str) -> str | None:
    for fold, keys in FOLDS.get(page or "", {}).items():
        if key in keys:
            return fold
    return None


# Not asked anywhere: Hearth picks these itself (found at setup, learnt from the sensors) or keeps a
# fixed default. Values a home already has are kept; the controls that change them day to day
# live on the panel, so each one has a single home.
AUTO = frozenset({
    # found at setup, or learnt from the sensors (sign flips)
    "studio_grid_invert", "studio_battery_invert", "pv_forecast_now", "ev_energy", "studio_day_pv",
    "studio_day_load", "studio_day_import", "studio_day_export", "studio_day_charge", "studio_day_discharge",
    "motion_sensors",
    # one forecast, scaled to what the panels really make
    "pv_forecast_today_alt", "pv_forecast_tomorrow_alt", "pv_source", "pv_auto_scale", "pv_scale_manual",
    # battery, export and autopilot tuning: defaults, and set on the panel's Energy controls
    "battery_efficiency", "battery_max_kw", "low_solar_kwh", "topup_kw", "export_kw", "export_min_soc",
    "export_floor_soc", "auto_topup", "auto_export", "ev_priority", "ev_trickle_kw", "ev_gate",
    "autopilot_use_ai", "autopilot_planner", "mpc_enabled", "cycle_cost_c", "autopilot_night_share",
    "autopilot_timeout",
    # prices: thresholds follow the tariff
    "price_sell_negative", "price_cheap", "price_peak", "bill_budget", "price_spike_c",
    "price_negative_charge", "price_curtail_negative", "price_charge_to",
    # assistant: AI briefings follow the AI being set up
    "banned_words", "dedupe_minutes", "briefing_sections", "briefing_ai", "weekly_time", "auto_backup",
    "ai_per_hour", "night_start", "night_end", "learn_entities", "health_ignore",
    "outage_pause", "storm_target", "ev_volts", "ev_phases", "ev_min_amps", "ev_max_amps",
    # photos are added on the panel
    "photo_ev", "photo_battery", "photo_background", "summary_sensor", "best_time_sensor",
})


def section_keys(section: str, current: dict[str, Any]) -> list[str]:
    """The fields a section shows for this home (fewer while the inverter decides, rates by kind of plan)."""
    face = is_face(current)
    keep = tariff_keys(current.get(CONF_TARIFF_TYPE)) if section == "tariff" else None
    keys = [k for k in SECTIONS[section]
            if k not in AUTO and not (face and k in FACE_HIDDEN) and (keep is None or k in keep)]
    top = TOP.get(section, ())
    return sorted(keys, key=lambda k: (top.index(k) if k in top else len(top)))


def section_schema(section: str, current: dict[str, Any], hass=None) -> vol.Schema:
    """A section's form. With hass, empty entity fields are prefilled with what was found."""
    return fields_schema(section_keys(section, current), current, hass, page=section)


def clean(user_input: dict[str, Any]) -> dict[str, Any]:
    """Drop blank optional entity ids so a cleared field really clears."""
    out: dict[str, Any] = {}
    for key, value in user_input.items():
        if key in FOLD_IDS and isinstance(value, dict):
            out.update(value)  # a folded group comes back nested
        else:
            out[key] = value
    for key in CLEARABLE:
        if key in out and not out[key]:
            out[key] = ""
    return out


def _llm_apis(hass, current: dict[str, Any] | None = None) -> sel.SelectSelector:
    from homeassistant.helpers import llm

    apis = [sel.SelectOptionDict(value=a.id, label=a.name) for a in llm.async_get_apis(hass)]
    known = {a["value"] for a in apis}
    for api_id in (current or {}).get(CONF_GW_LLM_API) or []:
        if api_id not in known:  # e.g. "hearth" on first install: Hearth registers it after setup
            apis.append(sel.SelectOptionDict(value=api_id, label="Hearth" if api_id == "hearth" else str(api_id)))
    return sel.SelectSelector(sel.SelectSelectorConfig(options=apis, multiple=True))


def gateway_schema(hass, current: dict[str, Any], models: list[str]) -> vol.Schema:
    """The AI gateway page: where it is, how to reach it, which models Hearth uses."""
    from .gateway import OPENROUTER_AUTO
    from .gateway_llm import STRUCTURED_MODES

    if OPENROUTER_AUTO in models:  # OpenRouter: put its router first, the rest stay in the list
        picks = list(dict.fromkeys([OPENROUTER_AUTO, *models]))
    elif "auto" in models or not models:
        picks = list(dict.fromkeys(["auto", "auto/fast", "auto/cheap", *models]))
    else:
        picks = models
    model_sel = sel.SelectSelector(sel.SelectSelectorConfig(options=picks, custom_value=True, mode=sel.SelectSelectorMode.DROPDOWN))
    from .ai_providers import OPTIONS

    fields = {
        CONF_GW_PROVIDER: sel.SelectSelector(sel.SelectSelectorConfig(options=OPTIONS, translation_key="gateway_provider", mode=sel.SelectSelectorMode.DROPDOWN)),
        CONF_GW_URL: sel.TextSelector(sel.TextSelectorConfig(type=sel.TextSelectorType.URL)),
        CONF_GW_KEY: sel.TextSelector(sel.TextSelectorConfig(type=sel.TextSelectorType.PASSWORD)),
        CONF_GW_VERIFY: sel.BooleanSelector(),
        CONF_GW_TIMEOUT: _num(5, 600, 1, "s"),
        CONF_GW_MODEL: model_sel,
        CONF_GW_TASK_MODEL: model_sel,
        CONF_GW_LLM_API: _llm_apis(hass, current),
        CONF_GW_PROMPT: sel.TemplateSelector(),
        CONF_GW_STREAM: sel.BooleanSelector(),
        CONF_GW_TEMPERATURE: sel.NumberSelector(sel.NumberSelectorConfig(min=0, max=2, step=0.05, mode=sel.NumberSelectorMode.SLIDER)),
        CONF_GW_STRUCTURED: sel.SelectSelector(sel.SelectSelectorConfig(options=STRUCTURED_MODES, translation_key="gateway_structured", mode=sel.SelectSelectorMode.DROPDOWN)),
    }
    return vol.Schema({vol.Optional(k, description={"suggested_value": current.get(k, DEFAULTS.get(k))}): v for k, v in fields.items()})


def appwrite_schema(current: dict[str, Any]) -> vol.Schema:
    fields = {
        CONF_AW_URL: sel.TextSelector(),  # not a URL box: a bare host name is fine, Hearth completes it
        CONF_AW_PROJECT: sel.TextSelector(),
        CONF_AW_KEY: sel.TextSelector(sel.TextSelectorConfig(type=sel.TextSelectorType.PASSWORD)),
        CONF_AW_VERIFY: sel.BooleanSelector(),
        CONF_AW_BACKUP: sel.BooleanSelector(),
        SAVE_ANYWAY: sel.BooleanSelector(),
    }
    return vol.Schema({vol.Optional(k, description={"suggested_value": current.get(k, DEFAULTS.get(k, False))}): v for k, v in fields.items()})


SAVE_ANYWAY = "appwrite_save_anyway"
GATEWAY_BLANK = (CONF_GW_URL, CONF_GW_KEY, CONF_GW_PROMPT, CONF_GW_TASK_MODEL)


async def probe_gateway(hass, current: dict[str, Any], user_input: dict[str, Any]):
    """Check an AI gateway before it is saved. Returns (data or None, errors, detail, models)."""
    from homeassistant.helpers.aiohttp_client import async_get_clientsession

    from .gateway import (
        OPENROUTER_AUTO,
        GatewayAuthError,
        GatewayClient,
        GatewayConnectionError,
        GatewayError,
        default_model,
    )

    # Fields left empty are absent from the input: an emptied field must clear, not keep its old value.
    data = {k: user_input.get(k, "" if k in GATEWAY_BLANK else current.get(k)) for k in GATEWAY_KEYS}
    if CONF_GW_LLM_API not in user_input:
        data[CONF_GW_LLM_API] = []
    if CONF_GW_TEMPERATURE not in user_input:
        data[CONF_GW_TEMPERATURE] = None
    if not data[CONF_GW_URL]:
        return data, {}, "", []  # gateway off
    client = GatewayClient(
        async_get_clientsession(hass, verify_ssl=bool(data.get(CONF_GW_VERIFY, True))),
        data[CONF_GW_URL], data.get(CONF_GW_KEY) or None, float(data.get(CONF_GW_TIMEOUT) or 60),
    )
    try:
        models = await client.async_discover()
    except GatewayAuthError as err:
        return None, {"base": "invalid_auth"}, str(err), []
    except GatewayConnectionError as err:
        return None, {"base": "cannot_connect"}, str(err), []
    except GatewayError as err:
        return None, {"base": "not_openai_compatible"}, str(err), []
    data[CONF_GW_URL] = client.base_url  # with the /v1 it found
    if models and data.get(CONF_GW_MODEL) in (None, "", "auto", OPENROUTER_AUTO):
        # `auto` is OmniRoute's router; OpenRouter has its own, and other gateways have none
        data[CONF_GW_MODEL] = default_model(models, data[CONF_GW_URL])
    return data, {}, "", models


# The first-install wizard: the four pages every home needs. Everything else starts from what was
# found and the defaults, and is one tap away under Configure.
SETUP_PAGES = ("studio", "energy", "tariff_type", "tariff")


# What the "found" step names, in this order: a short read of the home, not a list of entity ids.
FOUND_ROLES: tuple[tuple[str, str], ...] = (
    ("solar", CONF_ST_PV), ("grid", CONF_ST_GRID), ("home battery", CONF_SOC), ("battery power", CONF_ST_BATT),
    ("house use", CONF_ST_LOAD), ("car", CONF_EV_SOC), ("EV charger", CONF_ST_EV), ("solar forecast", CONF_PV_TODAY),
    ("live prices", CONF_PRICE_BUY), ("weather", CONF_WEATHER), ("phone alerts", CONF_NOTIFY), ("speakers", CONF_SPEAKERS),
)


def found_summary(found: dict[str, Any]) -> tuple[str, str]:
    have = [label for label, key in FOUND_ROLES if found.get(key)]
    miss = [label for label, key in FOUND_ROLES if not found.get(key)]
    return (", ".join(have) or "nothing yet"), (", ".join(miss) or "nothing, all set")


class HearthConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    def __init__(self) -> None:
        self._title = "Hearth"
        self._opts: dict[str, Any] = dict(DEFAULTS)
        self._ui: dict[str, Any] = {}      # dashboard fields, flat "tile.key", handed to the panel on first start
        self._found: dict[str, Any] = {}

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """First install: name, then Hearth looks for your entities and asks four short pages with what
        it found filled in. Everything else starts from what was found and can be changed under
        Configure; Hearth starts in observe mode, so nothing is written yet."""
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        old = legacy.legacy_entries(self.hass)
        if old:  # an install under the old name (AmpX): adopt it, nothing to answer
            return self._adopt(old[0])
        if user_input is not None:
            self._title = user_input[CONF_NAME]
            self._discover()
            return await self.async_step_found()
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema({vol.Required(CONF_NAME, default="Hearth"): str}),
        )

    def _adopt(self, old: ConfigEntry) -> ConfigFlowResult:
        return self.async_create_entry(
            title=old.title.replace("AmpX", "Hearth"), data={**old.data, legacy.MARK: old.entry_id}, options=dict(old.options)
        )

    async def async_step_import(self, data: dict[str, Any]) -> ConfigFlowResult:
        old = legacy.legacy_entries(self.hass)
        if self._async_current_entries() or not old:
            return self.async_abort(reason="single_instance_allowed")
        return self._adopt(old[0])

    def _discover(self) -> None:
        from .dashboard import DASH_FIELDS
        from .discovery import discover, from_hass

        self._found = discover(from_hass(self.hass))
        dash = {f.key for f in DASH_FIELDS}
        for key, value in self._found.items():
            if key in dash:
                self._ui.setdefault(key, value)
            elif key == CONF_TARIFF_TYPE:
                self._opts[key] = value  # a live price sensor: start on the live price plan
            elif "." not in key and not self._opts.get(key):
                self._opts[key] = value

    async def async_step_found(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        have, missing = found_summary(self._found)
        return self.async_show_menu(
            step_id="found", menu_options=["review", "quick"],
            description_placeholders={"found": have, "missing": missing},
        )

    async def async_step_review(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._next(None)

    async def async_step_quick(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return self._finish()

    def _finish(self) -> ConfigFlowResult:
        data: dict[str, Any] = {"schema": SCHEMA}
        if self._ui:
            data["ui_seed"] = dict(self._ui)
        return self.async_create_entry(title=self._title, data=data, options=self._opts)

    async def _next(self, done: str | None) -> ConfigFlowResult:
        later = SETUP_PAGES[SETUP_PAGES.index(done) + 1:] if done in SETUP_PAGES else SETUP_PAGES
        if not later:
            return self._finish()
        return await getattr(self, f"async_step_{later[0]}")()

    async def _page(self, step: str, user_input: dict[str, Any] | None) -> ConfigFlowResult:
        if user_input is not None:
            self._opts.update(clean(user_input))
            return await self._next(step)
        return self.async_show_form(step_id=step, data_schema=section_schema(step, self._opts, self.hass))

    async def async_step_studio(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._page("studio", user_input)

    async def async_step_energy(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._page("energy", user_input)

    async def async_step_tariff_type(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            self._opts = apply_retailer({**self._opts, **user_input})
            return await self._next("tariff_type")
        return self.async_show_form(step_id="tariff_type", data_schema=section_schema("tariff_type", self._opts))

    async def async_step_tariff(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._page("tariff", user_input)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry) -> OptionsFlow:
        return HearthOptionsFlow()


class HearthOptionsFlow(OptionsFlow):
    def _current(self) -> dict[str, Any]:
        return {**DEFAULTS, **self.config_entry.options}

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return self.async_show_menu(step_id="init", menu_options=menu(self._current()))

    async def async_step_automation(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return self.async_show_menu(step_id="automation", menu_options=group_menu("automation", self._current()))

    async def async_step_assistant(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return self.async_show_menu(step_id="assistant", menu_options=group_menu("assistant", self._current()))

    async def _section(self, section: str, user_input: dict[str, Any] | None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data={**self._current(), **clean(user_input)})
        return self.async_show_form(
            step_id=section, data_schema=section_schema(section, self._current(), self.hass)
        )

    async def async_step_profile(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("profile", user_input)

    async def async_step_general(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("general", user_input)

    async def async_step_gateway(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """AI gateway: probed before saving, so a wrong URL or key never lands in the options."""
        from .ai_providers import fill_provider, key_help, provider_for

        current = self._current()
        errors: dict[str, str] = {}
        detail, models = "", []
        if user_input is not None:
            user_input = fill_provider(current, user_input)  # a picked provider fills in its API root
            data, errors, detail, models = await probe_gateway(self.hass, current, user_input)
            if data is not None:
                return self.async_create_entry(data={**current, **data})
            current = {**current, **user_input}
        provider = current.get(CONF_GW_PROVIDER)
        if provider in (None, "custom"):
            provider = provider_for(current.get(CONF_GW_URL))
        return self.async_show_form(
            step_id="gateway", data_schema=gateway_schema(self.hass, current, models), errors=errors,
            description_placeholders={"error": detail, "key_help": key_help(provider)},
        )

    async def async_step_briefing(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("briefing", user_input)

    async def async_step_history(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("history", user_input)

    async def async_step_appwrite(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Appwrite: tried before it is saved, so a typing mistake shows up here and not weeks later."""
        from . import appwrite

        current = self._current()
        errors: dict[str, str] = {}
        detail = ""
        if user_input is not None:
            data = {k: str(user_input.get(k) or "").strip() for k in (CONF_AW_URL, CONF_AW_PROJECT, CONF_AW_KEY)}
            data[CONF_AW_VERIFY] = bool(user_input.get(CONF_AW_VERIFY, True))
            data[CONF_AW_BACKUP] = bool(user_input.get(CONF_AW_BACKUP))
            if not any(data[k] for k in (CONF_AW_URL, CONF_AW_PROJECT, CONF_AW_KEY)):
                return self.async_create_entry(data={**current, **data})  # emptied: off
            result = await appwrite.check(self.hass, data)
            try:
                data[CONF_AW_URL] = appwrite.endpoint(data[CONF_AW_URL])
                usable = bool(data[CONF_AW_PROJECT] and data[CONF_AW_KEY])
            except appwrite.Fault:
                usable = False
            if result["ok"] or (usable and user_input.get(SAVE_ANYWAY)):
                return self.async_create_entry(data={**current, **data})
            errors, detail = {"base": appwrite.FORM_ERRORS.get(result["step"], "appwrite_address")}, result["text"]
            current = {**current, **data}
        return self.async_show_form(step_id="appwrite", data_schema=appwrite_schema(current), errors=errors,
                                    description_placeholders={"error": detail})

    async def async_step_house(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("house", user_input)

    async def async_step_autopilot(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("autopilot", user_input)

    async def async_step_price_rules(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("price_rules", user_input)

    async def async_step_guard(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("guard", user_input)

    async def async_step_studio(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("studio", user_input)

    async def async_step_energy(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("energy", user_input)

    async def async_step_tariff_type(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Kind of plan and retailer, then straight on to the rates that kind needs."""
        if user_input is not None:
            self._pending = apply_retailer({**self._current(), **user_input})
            return await self.async_step_tariff()
        return self.async_show_form(step_id="tariff_type", data_schema=section_schema("tariff_type", self._current()))

    async def async_step_tariff(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        current = getattr(self, "_pending", None) or self._current()
        if user_input is not None:
            return self.async_create_entry(data={**current, **clean(user_input)})
        return self.async_show_form(step_id="tariff", data_schema=section_schema("tariff", current, self.hass))
