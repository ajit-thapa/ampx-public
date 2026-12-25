"""Constants and option defaults for Hearth."""

from __future__ import annotations

DOMAIN = "hearth"
STORAGE_VERSION = 1
SIGNAL_UPDATE = f"{DOMAIN}_update"
EVENT_SPOKEN = f"{DOMAIN}_spoken"

# --- general ---------------------------------------------------------------
CONF_SPEAKERS = "speakers"
CONF_TTS_ENGINE = "tts_engine"
CONF_NOTIFY = "notify"
CONF_MOTION = "motion_sensors"
CONF_QUIET_START = "quiet_start"
CONF_QUIET_END = "quiet_end"
CONF_BANNED = "banned_words"
CONF_DEDUPE = "dedupe_minutes"
CONF_AGENT = "conversation_agent"

# --- briefing, reports, AI -------------------------------------------------
CONF_BRIEF_MORNING = "briefing_morning"
CONF_BRIEF_EVENING = "briefing_evening"
CONF_BRIEF_SECTIONS = "briefing_sections"
CONF_BRIEF_AI = "briefing_ai"
CONF_WEATHER = "weather_entity"
CONF_WEEKLY_TIME = "weekly_time"
CONF_AUTO_BACKUP = "auto_backup"
CONF_AI_TASK = "ai_task"
CONF_AI_PER_HOUR = "ai_per_hour"
# Built-in AI gateway: any OpenAI-compatible server (OmniRoute, LiteLLM, Ollama, vLLM, LM Studio)
CONF_GW_URL = "gateway_url"
CONF_GW_KEY = "gateway_api_key"
CONF_GW_VERIFY = "gateway_verify_ssl"
CONF_GW_TIMEOUT = "gateway_timeout"
CONF_GW_MODEL = "gateway_model"  # the assistant
CONF_GW_TASK_MODEL = "gateway_task_model"  # AI tasks (camera looks, structured data); empty = same model
CONF_GW_LLM_API = "gateway_llm_api"  # tools the assistant may call
CONF_GW_PROMPT = "gateway_prompt"
CONF_GW_STREAM = "gateway_stream"
CONF_GW_TEMPERATURE = "gateway_temperature"
CONF_GW_STRUCTURED = "gateway_structured"
CONF_GW_PROVIDER = "gateway_provider"  # preset that filled the URL: custom | openrouter | openai | ...
GATEWAY_KEYS = (CONF_GW_PROVIDER, CONF_GW_URL, CONF_GW_KEY, CONF_GW_VERIFY, CONF_GW_TIMEOUT, CONF_GW_MODEL, CONF_GW_TASK_MODEL,
                CONF_GW_LLM_API, CONF_GW_PROMPT, CONF_GW_STREAM, CONF_GW_TEMPERATURE, CONF_GW_STRUCTURED)
CONF_AS_STYLE = "assistant_style"  # brief | normal | detailed
CONF_MUTE_PUSH = "mute_push"  # notification categories that are not pushed to the phone
PUSH_CATEGORIES = ("health", "autopilot", "energy", "routines", "suggestions", "speech")
CONF_AS_NOTES = "assistant_notes"  # the household's own standing instructions for the assistant
AS_STYLES = ("brief", "normal", "detailed")

# --- security, visitors, learning ------------------------------------------
CONF_NIGHT_WATCH = "night_watch"
CONF_NIGHT_START = "night_start"
CONF_NIGHT_END = "night_end"
CONF_DOORBELL = "doorbell_entities"
CONF_DOORBELL_CAMERA = "doorbell_camera"
CONF_LEARN = "learn_entities"
# Long history: hourly rows Hearth keeps itself, optionally mirrored to InfluxDB
CONF_HISTORY_DAYS = "history_days"
CONF_INFLUX_URL = "influx_url"
CONF_INFLUX_ORG = "influx_org"  # InfluxDB 2: the organisation. Empty means InfluxDB 1 (the bucket is then the database)
CONF_INFLUX_BUCKET = "influx_bucket"
CONF_INFLUX_TOKEN = "influx_token"
CONF_AW_URL = "appwrite_url"  # Appwrite connection; empty is off
CONF_AW_PROJECT = "appwrite_project"
CONF_AW_KEY = "appwrite_api_key"
CONF_AW_VERIFY = "appwrite_verify_ssl"
CONF_AW_BACKUP = "appwrite_backup"  # send a nightly copy there
APPWRITE_KEYS = (CONF_AW_URL, CONF_AW_PROJECT, CONF_AW_KEY, CONF_AW_VERIFY, CONF_AW_BACKUP)
CONF_CLOUD_URL = "cloud_url"  # Hearth Cloud: opt-in push of live readings to a linked web app. Empty is off
CONF_CLOUD_TOKEN = "cloud_token"  # the link token the web app showed once (hearth_...)
CONF_HEALTH_PUSH = "health_push"  # phone alert for house health (low device batteries, offline devices, updates)
CONF_HEALTH_IGNORE = "health_ignore"  # entities house health never reports

# Autopilot: local-AI energy decisions inside hard guardrails
CONF_AP_MODE = "autopilot_mode"  # off | shadow | auto
CONF_AP_LLM = "autopilot_use_ai"
CONF_AP_PLANNER = "autopilot_planner"  # Autopilot follows the 48-hour plan instead of the simple rules
CONF_MPC = "mpc_enabled"  # the 48-hour plan comes from the built-in optimiser instead of the rules
CONF_CYCLE_COST = "cycle_cost_c"  # battery wear, cents per kWh discharged
CONF_EV_ENERGY = "ev_energy"  # wall connector energy counter, used to take EV charging out of house history
CONF_AP_NIGHT = "autopilot_night_share"
CONF_AP_TIMEOUT = "autopilot_timeout"
AP_MODES = ["off", "shadow", "auto"]

# Energy Studio panel: live power sources and daily energy totals
CONF_ST_PV = "studio_pv"
CONF_ST_GRID = "studio_grid"
CONF_ST_BATT = "studio_battery"
CONF_ST_EV = "studio_ev"
CONF_ST_GRID_INVERT = "studio_grid_invert"
CONF_ST_BATT_INVERT = "studio_battery_invert"
CONF_ST_DAY_PV = "studio_day_pv"
CONF_ST_DAY_LOAD = "studio_day_load"
CONF_ST_DAY_EXPORT = "studio_day_export"
CONF_ST_DAY_IMPORT = "studio_day_import"

BRIEF_SECTIONS = ["energy", "weather", "reminders", "health", "security", "parcels"]

# --- energy entities -------------------------------------------------------
CONF_SOC = "battery_soc"
CONF_MODE = "dispatch_mode"
CONF_POWER = "dispatch_power"
CONF_DURATION = "dispatch_duration"
CONF_CHARGE_TARGET = "charge_target"
CONF_DISCHARGE_TARGET = "discharge_target"
CONF_STOP = "stop_button"
CONF_PV_TODAY = "pv_forecast_today"
CONF_PV_TOMORROW = "pv_forecast_tomorrow"
CONF_EV_SOC = "ev_soc"
CONF_EV_PLUG = "ev_plug"
CONF_EV_TARGET = "ev_target_soc"
CONF_EV_START = "ev_start_button"
CONF_HOLIDAYS = "holiday_calendar"

# --- energy numbers / switches --------------------------------------------
CONF_BATTERY_KWH = "battery_kwh"
CONF_EV_KWH = "ev_kwh"
CONF_RESERVE = "battery_reserve_pct"
CONF_LOW_SOLAR = "low_solar_kwh"
CONF_TOPUP_KW = "topup_kw"
CONF_EXPORT_KW = "export_kw"
CONF_EXPORT_MIN_SOC = "export_min_soc"
CONF_ENGINE = "decision_engine"  # hearth | inverter: who makes energy decisions
CONF_OBSERVE = "observe_only"  # Hearth decides and logs, but sends nothing to the battery or EV
ENGINE_HEARTH = "hearth"
ENGINE_INVERTER = "inverter"  # the inverter's own schedule (its app or time-of-use settings)
# When the inverter decides, Hearth is only the face: it shows, never writes, plans or judges.
EXTERNAL_ENGINES = (ENGINE_INVERTER,)
# Engines from before 0.53 that Hearth no longer talks to; an entry on one becomes display only.
RETIRED_ENGINES = ("hermes", "emhass")
ENGINE_LABELS = {ENGINE_INVERTER: "the inverter's own schedule"}
ENGINES = (ENGINE_HEARTH, *EXTERNAL_ENGINES)
EVENT_SNAPSHOT = "hearth_energy_snapshot"  # fired every refresh while Hearth only shows, for outside automations
CONF_HOUSE_RULE = "house_off_grid"  # never buy grid power for the house outside the cheap window
CONF_EV_PRIORITY = "ev_priority"  # while the EV charges, export only enough to cover the supply charge
CONF_BATT_PACKS = "battery_packs"  # kWh of each pack when every pack has its own inverter, e.g. [30, 20]; empty = one battery
CONF_BATT_PACK_NAMES = "battery_pack_names"  # what to call them; empty = Host and Follower
CONF_BATT_PACK_SOC = "battery_pack_soc"  # their charge sensors, same order; empty = found by name or assumed equal
CONF_BATT_MAX_KW = "battery_max_kw"  # most the battery can deliver at once
CONF_EV_TRICKLE_KW = "ev_trickle_kw"  # small export kept once the supply charge is covered (inverter overhead)
CONF_EXPORT_FLOOR = "export_floor_soc"
CONF_AUTO_TOPUP = "auto_topup"
CONF_AUTO_EXPORT = "auto_export"
CONF_EV_GATE = "ev_gate"
CONF_EV_WINDOW = "ev_window"

# --- your home: names, photos and extra sensors the panel shows --------------
CONF_NAME_BATTERY = "battery_name"
CONF_NAME_EV = "ev_name"
CONF_NAME_CHARGER = "charger_name"
CONF_PLAN_NAME = "plan_name"
CONF_PHOTO_EV = "photo_ev"
CONF_PHOTO_BATTERY = "photo_battery"
CONF_PHOTO_BG = "photo_background"
PHOTO_KINDS = {"ev": CONF_PHOTO_EV, "battery": CONF_PHOTO_BATTERY, "background": CONF_PHOTO_BG}
CONF_EV_CHARGER_KW = "ev_charger_kw"
# EV charging system (sealion7.py / sealion7_feature.py; the sl7_ keys keep their first names so
# older installs upgrade untouched). SOC, plug and start reuse the EV keys above.
CONF_SL7_ENABLED = "sl7_enabled"      # False = observe only (decisions shown, nothing sent to the car)
CONF_SL7_TARGET = "sl7_target"
CONF_SL7_MIN = "sl7_min"
CONF_SL7_KWH = "sl7_kwh"
CONF_SL7_WINDOW = "sl7_window"        # "10-14" grid-charge window; blank follows the tariff's cheap window
CONF_SL7_PEAK = "sl7_peak"            # "14-21" never charge from grid; blank follows the tariff's peak
CONF_SL7_POWER = "sl7_power"
CONF_SL7_VOLTAGE = "sl7_voltage"
CONF_SL7_CURRENT = "sl7_current"
CONF_SL7_CHARGING = "sl7_charging"
CONF_SL7_PURE_RANGE = "sl7_pure_range"
CONF_SL7_TOTAL_RANGE = "sl7_total_range"
CONF_SL7_FUEL = "sl7_fuel"
CONF_SL7_SCHEDULE = "sl7_schedule"
CONF_SL7_READY = "sl7_ready_hour"
CONF_BILL_BUDGET = "bill_budget"    # monthly bill budget in $; 0 = off (alert if projection exceeds it)
CONF_SL7_STOP = "sl7_stop"            # button or switch that stops charging
# How Hearth starts and stops charging when the car has no start/stop of its own (see ev_control.py)
CONF_EV_METHOD = "ev_method"          # auto | switch | buttons | current | plug | timer
EV_METHODS = ["auto", "switch", "buttons", "current", "plug", "timer"]
CONF_EV_AMPS_ENTITY = "ev_amps_entity"  # number: charge current; 0 A stops, the set amps start
CONF_EV_AMPS = "ev_amps"              # amps to start at
CONF_EV_PLUG_SWITCH = "ev_plug_switch"  # smart plug or contactor on the charger supply
CONF_EFFICIENCY = "battery_efficiency"
CONF_ST_DAY_CHARGE = "studio_day_charge"
CONF_ST_DAY_DISCHARGE = "studio_day_discharge"
CONF_ST_LOAD = "studio_load"  # house load power, optional (peak power history)
CONF_PV_NOW = "pv_forecast_now"  # forecast solar power right now, optional (solar vs forecast chart)
CONF_PV_TODAY_ALT = "pv_forecast_today_alt"        # second provider (e.g. Helios) day-ahead today
CONF_PV_TOMORROW_ALT = "pv_forecast_tomorrow_alt"
CONF_PV_SOURCE = "pv_source"                       # primary | alt | blend
CONF_PV_AUTO_SCALE = "pv_auto_scale"               # learn a correction from forecast vs actual
CONF_PV_SCALE = "pv_scale_manual"
CONF_SUMMARY = "summary_sensor"
CONF_BEST_TIME = "best_time_sensor"
CONF_HOUSE_SENSORS = "house_sensors"
CONF_BILL_SENSORS = "bill_sensors"
CONF_AUTOMATIONS = "related_automations"

# --- tariff ---------------------------------------------------------------
CONF_SHOULDER_START = "shoulder_start"
CONF_SHOULDER_END = "shoulder_end"
CONF_PEAK_START = "peak_start"
CONF_PEAK_END = "peak_end"
CONF_PEAK_DAYS = "peak_days"  # business | weekdays | everyday
PEAK_DAYS = ["business", "weekdays", "everyday"]
CONF_HIGH_MONTHS = "high_months"
CONF_FIT_EVENING_START = "fit_evening_start"
CONF_FIT_EVENING_END = "fit_evening_end"
CONF_FIT_MORNING_START = "fit_morning_start"
CONF_FIT_MORNING_END = "fit_morning_end"
WINDOW_KEYS = (CONF_SHOULDER_START, CONF_SHOULDER_END, CONF_PEAK_START, CONF_PEAK_END,
               CONF_FIT_EVENING_START, CONF_FIT_EVENING_END, CONF_FIT_MORNING_START, CONF_FIT_MORNING_END)
CONF_RATE_HIGH_PEAK = "rate_high_peak"
CONF_RATE_LOW_PEAK = "rate_low_peak"
CONF_RATE_SHOULDER = "rate_shoulder"
CONF_RATE_OFF_PEAK = "rate_off_peak"
CONF_SUPPLY = "supply_charge"
CONF_FIT_EVENING = "fit_evening"
CONF_FIT_MORNING = "fit_morning"
CONF_FIT_OTHER = "fit_other"
CONF_DEMAND_HIGH = "demand_rate_high"  # c/kW/day, high season; 0 = no demand charge
CONF_DEMAND_LOW = "demand_rate_low"  # c/kW/day, other months
# Kind of plan, and the retailer it came from. A retailer only fills the plan name and kind:
# rates and windows always come from the person's own bill.
CONF_TARIFF_TYPE = "tariff_type"
TARIFF_TYPES = ["tou", "flat", "dynamic"]
CONF_RETAILER = "retailer"
RETAILERS: dict[str, tuple[str, str]] = {  # key -> (plan name, kind)
    "agl": ("AGL", "tou"),
    "globird": ("GloBird", "tou"),
    "amber": ("Amber", "dynamic"),
    "localvolts": ("Localvolts", "dynamic"),
    "origin": ("Origin", "tou"),
    "energyaustralia": ("EnergyAustralia", "tou"),
    "red": ("Red Energy", "tou"),
    "alinta": ("Alinta", "tou"),
    "other": ("", ""),
}
CONF_FLAT_RATE = "rate_flat"
CONF_FLAT_FIT = "fit_flat"
CONF_PRICE_BUY = "price_buy_entity"  # live import price sensor (dynamic plans)
CONF_PRICE_SELL = "price_sell_entity"  # live feed-in price sensor
CONF_PRICE_SELL_NEGATIVE = "price_sell_negative"  # the feed-in sensor shows negative when you are paid
CONF_PRICE_CHEAP = "price_cheap"  # c/kWh at or under which a slot counts as the cheap window
CONF_PRICE_PEAK = "price_peak"  # c/kWh at or over which a slot counts as peak
# Live price rules: react to each new price (spike export, negative-price charge, curtail)
CONF_RULES_MODE = "price_rules_mode"  # off | shadow | auto
CONF_SPIKE_C = "price_spike_c"  # feed-in at or above this (c/kWh) is a spike; 0 = off
CONF_NEG_CHARGE = "price_negative_charge"  # charge from the grid when the import price is below zero
CONF_CURTAIL_NEG = "price_curtail_negative"  # stop solar export when feed-in is below zero
CONF_EXPORT_LIMIT = "export_limit_entity"  # inverter export limit (number, W or kW); set to 0 to curtail
CONF_RULES_CHARGE_TO = "price_charge_to"  # % a negative-price charge fills the battery to
CONF_PRICE_RULES = "price_rules"  # the owner's own rules (list), edited in the panel
RULES_MODES = ["off", "shadow", "auto"]
# Grid and storm guard, solar EV charging (powerguard.py)
CONF_GUARD_MODE = "guard_mode"  # off | shadow | auto
CONF_EV_MODE = "ev_mode"  # tariff | solar | prefer_solar | ready_by
EV_MODES = ["tariff", "solar", "prefer_solar", "ready_by"]
CONF_EV_VOLTS = "ev_volts"
CONF_EV_PHASES = "ev_phases"
CONF_EV_MIN_A = "ev_min_amps"
CONF_EV_MAX_A = "ev_max_amps"
CONF_SPORTS_TEAMS = "sports_teams"  # teams to put first on the Sports tab; empty = sports.DEFAULT_TEAMS
CONF_CARE_HOME_CHEM = "care_home_chem"  # battery care: chemistry of the home battery (see care.PROFILES)
CONF_CARE_HOME_TEMP = "care_home_temp"  # optional temperature sensor for the home battery
CONF_CARE_CAR_CHEM = "care_car_chem"
CONF_CARE_CAR_TEMP = "care_car_temp"
CONF_PEAK_READY = "peak_ready_soc"  # warn when the battery is under this % close to the peak; 0 = off
CONF_IMPORT_LIMIT = "import_limit_kw"  # grid import cap in kW; 0 = off
CONF_STORM_HOLD = "storm_hold"  # fill the battery when a storm is forecast
CONF_STORM_TARGET = "storm_target"  # % to fill to
CONF_STORM_WARNING = "storm_warning"  # optional binary sensor for a severe weather warning
CONF_GRID_STATUS = "grid_status"  # binary sensor, voltage sensor or inverter grid status
CONF_OUTAGE_PAUSE = "outage_pause"  # in an outage, pause exports and EV charging

DEFAULTS: dict[str, object] = {
    # Every entity id is blank: pick yours under Configure. Rates and windows are an example
    # time-of-use plan (cheap midday window, weekday evening peak); set your own.
    CONF_SPEAKERS: [],
    CONF_MOTION: [],
    CONF_BRIEF_MORNING: "07:30:00",
    CONF_BRIEF_EVENING: None,
    CONF_BRIEF_SECTIONS: ["energy", "weather", "reminders", "health", "security", "parcels"],
    CONF_BRIEF_AI: False,
    CONF_WEATHER: None,
    CONF_WEEKLY_TIME: "18:00:00",
    CONF_AUTO_BACKUP: True,
    CONF_AI_TASK: None,
    CONF_AI_PER_HOUR: 12,
    CONF_GW_URL: "",
    CONF_GW_KEY: "",
    CONF_GW_VERIFY: True,
    CONF_GW_TIMEOUT: 60,
    CONF_GW_MODEL: "auto",
    CONF_GW_TASK_MODEL: "",
    CONF_GW_LLM_API: ["assist", "hearth"],
    CONF_GW_PROMPT: "",
    CONF_GW_STREAM: True,
    CONF_GW_TEMPERATURE: None,
    CONF_GW_STRUCTURED: "auto",
    CONF_GW_PROVIDER: "custom",
    CONF_AS_STYLE: "brief",
    CONF_AS_NOTES: "",
    CONF_MUTE_PUSH: [],
    CONF_NIGHT_WATCH: True,
    CONF_NIGHT_START: "23:00:00",
    CONF_NIGHT_END: "06:00:00",
    CONF_DOORBELL: [],
    CONF_DOORBELL_CAMERA: None,
    CONF_LEARN: [],
    CONF_HEALTH_PUSH: False,
    CONF_HISTORY_DAYS: 400,
    CONF_INFLUX_URL: "",
    CONF_INFLUX_ORG: "",
    CONF_INFLUX_BUCKET: "",
    CONF_INFLUX_TOKEN: "",
    CONF_AW_URL: "",
    CONF_AW_PROJECT: "",
    CONF_AW_KEY: "",
    CONF_AW_VERIFY: True,
    CONF_AW_BACKUP: False,
    CONF_CLOUD_URL: "",
    CONF_CLOUD_TOKEN: "",
    CONF_HEALTH_IGNORE: [],
    CONF_AP_MODE: "shadow",
    CONF_AP_LLM: True,
    CONF_AP_PLANNER: False,
    CONF_MPC: False,
    CONF_CYCLE_COST: 3.0,
    CONF_EV_ENERGY: "",
    CONF_AP_NIGHT: 0.35,
    CONF_AP_TIMEOUT: 150,
    CONF_ST_PV: "",
    CONF_ST_GRID: "",
    CONF_ST_BATT: "",
    CONF_ST_EV: "",
    CONF_ST_GRID_INVERT: False,
    CONF_ST_BATT_INVERT: False,
    CONF_ST_DAY_PV: "",
    CONF_ST_DAY_LOAD: "",
    CONF_ST_DAY_EXPORT: "",
    CONF_ST_DAY_IMPORT: "",
    CONF_ST_DAY_CHARGE: "",
    CONF_ST_DAY_DISCHARGE: "",
    CONF_ST_LOAD: "",
    CONF_PV_NOW: "",
    CONF_QUIET_START: "22:00:00",
    CONF_QUIET_END: "07:00:00",
    CONF_BANNED: "",
    CONF_DEDUPE: 30,
    CONF_NOTIFY: "",
    CONF_SOC: "",
    CONF_MODE: "",
    CONF_POWER: "",
    CONF_DURATION: "",
    CONF_CHARGE_TARGET: "",
    CONF_DISCHARGE_TARGET: "",
    CONF_STOP: "",
    CONF_PV_TODAY: "",
    CONF_PV_TOMORROW: "",
    CONF_EV_SOC: "",
    CONF_EV_PLUG: "",
    CONF_EV_TARGET: "",
    CONF_EV_START: "",
    CONF_HOLIDAYS: "",
    CONF_BATTERY_KWH: 13.5,
    CONF_EV_KWH: 60.0,
    CONF_EV_CHARGER_KW: 7.0,
    CONF_SL7_ENABLED: False,
    CONF_EV_METHOD: "auto",
    CONF_EV_AMPS_ENTITY: "",
    CONF_EV_AMPS: 16.0,
    CONF_EV_PLUG_SWITCH: "",
    CONF_SL7_TARGET: 80.0,
    CONF_SL7_MIN: 20.0,
    CONF_SL7_KWH: 60.0,
    CONF_SL7_WINDOW: "",  # blank: the tariff's cheap window
    CONF_SL7_PEAK: "",  # blank: the tariff's peak window
    CONF_SL7_POWER: "",
    CONF_SL7_VOLTAGE: "",
    CONF_SL7_CURRENT: "",
    CONF_SL7_CHARGING: "",
    CONF_SL7_PURE_RANGE: "",
    CONF_SL7_TOTAL_RANGE: "",
    CONF_SL7_FUEL: "",
    CONF_SL7_SCHEDULE: "",
    CONF_SL7_STOP: "",
    CONF_EFFICIENCY: 90.0,
    CONF_RESERVE: 20.0,
    CONF_LOW_SOLAR: 20.0,
    CONF_PV_TODAY_ALT: "",
    CONF_PV_TOMORROW_ALT: "",
    CONF_PV_SOURCE: "primary",
    CONF_PV_AUTO_SCALE: True,
    CONF_PV_SCALE: 0.0,
    CONF_SL7_READY: "",
    CONF_BILL_BUDGET: 0.0,
    CONF_TOPUP_KW: 5.0,
    CONF_EXPORT_KW: 5.0,
    CONF_EXPORT_MIN_SOC: 35.0,
    CONF_HOUSE_RULE: True,
    CONF_ENGINE: ENGINE_HEARTH,
    CONF_OBSERVE: True,
    CONF_EV_PRIORITY: True,
    CONF_BATT_MAX_KW: 5.0,
    CONF_BATT_PACKS: [],
    CONF_BATT_PACK_SOC: [],
    CONF_BATT_PACK_NAMES: [],
    CONF_EV_TRICKLE_KW: 0.2,
    CONF_EXPORT_FLOOR: 30.0,
    CONF_AUTO_TOPUP: False,
    CONF_AUTO_EXPORT: False,
    CONF_EV_GATE: False,
    CONF_NAME_BATTERY: "Home battery",
    CONF_NAME_EV: "EV",
    CONF_NAME_CHARGER: "EV charger",
    CONF_PLAN_NAME: "My plan",
    CONF_PHOTO_EV: "",
    CONF_PHOTO_BATTERY: "",
    CONF_PHOTO_BG: "",
    CONF_SUMMARY: "",
    CONF_BEST_TIME: "",
    CONF_HOUSE_SENSORS: [],
    CONF_BILL_SENSORS: [],
    CONF_AUTOMATIONS: [],
    CONF_RATE_HIGH_PEAK: 45.0,
    CONF_RATE_LOW_PEAK: 45.0,
    CONF_RATE_SHOULDER: 15.0,
    CONF_RATE_OFF_PEAK: 30.0,
    CONF_SUPPLY: 110.0,
    CONF_FIT_EVENING: 10.0,
    CONF_FIT_MORNING: 5.0,
    CONF_FIT_OTHER: 5.0,
    CONF_DEMAND_HIGH: 0.0,
    CONF_DEMAND_LOW: 0.0,
    CONF_TARIFF_TYPE: "tou",
    CONF_RETAILER: "other",
    CONF_FLAT_RATE: 30.0,
    CONF_FLAT_FIT: 5.0,
    CONF_PRICE_BUY: "",
    CONF_PRICE_SELL: "",
    CONF_PRICE_SELL_NEGATIVE: False,
    CONF_PRICE_CHEAP: 15.0,
    CONF_PRICE_PEAK: 40.0,
    CONF_RULES_MODE: "shadow",
    CONF_SPIKE_C: 100.0,
    CONF_NEG_CHARGE: True,
    CONF_CURTAIL_NEG: True,
    CONF_EXPORT_LIMIT: "",
    CONF_RULES_CHARGE_TO: 100.0,
    CONF_PRICE_RULES: [],
    CONF_GUARD_MODE: "shadow",
    CONF_EV_MODE: "tariff",
    CONF_EV_VOLTS: 230.0,
    CONF_EV_PHASES: "1",
    CONF_EV_MIN_A: 6.0,
    CONF_EV_MAX_A: 32.0,
    CONF_IMPORT_LIMIT: 0.0,
    CONF_PEAK_READY: 50.0,
    CONF_CARE_HOME_CHEM: "lfp",
    CONF_SPORTS_TEAMS: [],
    CONF_CARE_HOME_TEMP: "",
    CONF_CARE_CAR_CHEM: "lfp",
    CONF_CARE_CAR_TEMP: "",
    CONF_STORM_HOLD: True,
    CONF_STORM_TARGET: 100.0,
    CONF_STORM_WARNING: "",
    CONF_GRID_STATUS: "",
    CONF_OUTAGE_PAUSE: True,
    CONF_SHOULDER_START: "10:00:00",
    CONF_SHOULDER_END: "14:00:00",
    CONF_PEAK_START: "16:00:00",
    CONF_PEAK_END: "20:00:00",
    CONF_PEAK_DAYS: "business",
    CONF_HIGH_MONTHS: ["11", "12", "1", "2", "3"],
    CONF_FIT_EVENING_START: "17:00:00",
    CONF_FIT_EVENING_END: "21:00:00",
    CONF_FIT_MORNING_START: "07:00:00",
    CONF_FIT_MORNING_END: "08:00:00",
}

SAFETY_CLASSES = {
    "smoke": "has detected smoke",
    "carbon_monoxide": "has detected carbon monoxide",
    "gas": "has detected gas",
    "moisture": "has detected water",
    "tamper": "has been tampered with",
    "safety": "has raised a safety alert",
}
