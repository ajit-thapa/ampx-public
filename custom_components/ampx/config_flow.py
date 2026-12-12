"""Config and options flow."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.const import CONF_NAME
from homeassistant.core import callback
from homeassistant.helpers import selector as sel

from .const import *  # noqa: F403 - option keys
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
    "house": {
        CONF_AI_TASK: _entity("ai_task"),
        CONF_AI_PER_HOUR: _num(0, 120, 1, "calls/h"),
        CONF_NIGHT_WATCH: sel.BooleanSelector(),
        CONF_NIGHT_START: sel.TimeSelector(),
        CONF_NIGHT_END: sel.TimeSelector(),
        CONF_DOORBELL: _entity("binary_sensor", "event", multiple=True),
        CONF_DOORBELL_CAMERA: _entity("camera"),
        CONF_LEARN: _entity("light", "switch", "lock", "cover", "binary_sensor", multiple=True),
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
        CONF_AGENT: sel.ConversationAgentSelector(),
        CONF_AI_PER_HOUR: _num(0, 120, 1, "calls/h"),
    },
    "profile": {
        CONF_NAME_BATTERY: sel.TextSelector(),
        CONF_NAME_EV: sel.TextSelector(),
        CONF_NAME_CHARGER: sel.TextSelector(),
        CONF_PLAN_NAME: sel.TextSelector(),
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
    },
    "energy": {
        CONF_SOC: _entity("sensor"),
        CONF_MODE: _entity("select"),
        CONF_POWER: _entity("number"),
        CONF_DURATION: _entity("number"),
        CONF_CHARGE_TARGET: _entity("number"),
        CONF_DISCHARGE_TARGET: _entity("number"),
        CONF_STOP: _entity("button"),
        CONF_PV_TODAY: _entity("sensor"),
        CONF_PV_TOMORROW: _entity("sensor"),
        CONF_PV_TODAY_ALT: _entity("sensor"),
        CONF_PV_TOMORROW_ALT: _entity("sensor"),
        CONF_PV_SOURCE: sel.SelectSelector(sel.SelectSelectorConfig(options=["primary", "alt", "blend"], mode=sel.SelectSelectorMode.DROPDOWN, translation_key="pv_source")),
        CONF_PV_AUTO_SCALE: sel.BooleanSelector(),
        CONF_PV_SCALE: _num(0, 3, 0.01, "x"),
        CONF_EV_SOC: _entity("sensor"),
        CONF_EV_PLUG: _entity("binary_sensor"),
        CONF_EV_TARGET: _entity("input_number", "number"),
        CONF_SL7_READY: _num(0, 23, 1, "h"),
        CONF_EV_START: _entity("button"),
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
    },
}
CLEARABLE = {
    CONF_TTS_ENGINE, CONF_NOTIFY, CONF_AGENT, CONF_MODE, CONF_POWER, CONF_DURATION,
    CONF_CHARGE_TARGET, CONF_DISCHARGE_TARGET, CONF_STOP, CONF_PV_TODAY, CONF_PV_TOMORROW,
    CONF_EV_SOC, CONF_EV_PLUG, CONF_EV_TARGET, CONF_EV_START, CONF_HOLIDAYS, CONF_SOC,
    CONF_BRIEF_MORNING, CONF_BRIEF_EVENING, CONF_WEATHER, CONF_WEEKLY_TIME,
    CONF_AI_TASK, CONF_DOORBELL_CAMERA, CONF_ST_PV, CONF_ST_GRID, CONF_ST_BATT, CONF_ST_EV,
    CONF_ST_DAY_PV, CONF_ST_DAY_LOAD, CONF_ST_DAY_EXPORT, CONF_ST_DAY_IMPORT, CONF_EV_ENERGY,
    CONF_ST_DAY_CHARGE, CONF_ST_DAY_DISCHARGE, CONF_ST_LOAD, CONF_PV_NOW, CONF_SUMMARY, CONF_BEST_TIME,
    CONF_PHOTO_EV, CONF_PHOTO_BATTERY, CONF_PHOTO_BG,
}


# Energy settings that only matter when AmpX itself decides. Hidden while the inverter's own
# schedule decides and AmpX is only the face.
FACE_HIDDEN = frozenset({
    CONF_MODE, CONF_POWER, CONF_DURATION, CONF_CHARGE_TARGET, CONF_DISCHARGE_TARGET, CONF_STOP,
    CONF_EV_TARGET, CONF_EV_START, CONF_RESERVE, CONF_LOW_SOLAR, CONF_TOPUP_KW, CONF_EXPORT_KW,
    CONF_EXPORT_MIN_SOC, CONF_HOUSE_RULE, CONF_EV_PRIORITY, CONF_EV_TRICKLE_KW, CONF_EXPORT_FLOOR,
    CONF_AUTO_TOPUP, CONF_AUTO_EXPORT, CONF_EV_GATE,
})
MENU = ["profile", "general", "gateway", "briefing", "house", "autopilot", "studio", "energy", "tariff",
        "dash_alerts", "dash_car", "dash_tiles"]


def is_face(current: dict[str, Any]) -> bool:
    return current.get(CONF_ENGINE) in EXTERNAL_ENGINES


def menu(current: dict[str, Any]) -> list[str]:
    """Options pages; Autopilot is gone while an external engine plans."""
    return [m for m in MENU if not (m == "autopilot" and is_face(current))]


def section_schema(section: str, current: dict[str, Any]) -> vol.Schema:
    fields: dict[Any, Any] = {}
    face = is_face(current)
    for key, selector in SECTIONS[section].items():
        if face and key in FACE_HIDDEN:
            continue
        value = current.get(key, DEFAULTS.get(key))
        marker = vol.Optional(key, description={"suggested_value": value})
        fields[marker] = selector
    return vol.Schema(fields)


def clean(user_input: dict[str, Any]) -> dict[str, Any]:
    """Drop blank optional entity ids so a cleared field really clears."""
    out = dict(user_input)
    for key in CLEARABLE:
        if key in out and not out[key]:
            out[key] = ""
    return out


def _llm_apis(hass) -> sel.SelectSelector:
    from homeassistant.helpers import llm

    apis = [sel.SelectOptionDict(value=a.id, label=a.name) for a in llm.async_get_apis(hass)]
    return sel.SelectSelector(sel.SelectSelectorConfig(options=apis, multiple=True))


def gateway_schema(hass, current: dict[str, Any], models: list[str]) -> vol.Schema:
    """The AI gateway page: where it is, how to reach it, which models AmpX uses."""
    from .gateway_llm import STRUCTURED_MODES

    from .gateway import OPENROUTER_AUTO

    if OPENROUTER_AUTO in models:  # OpenRouter: put its router first, the rest stay in the list
        picks = list(dict.fromkeys([OPENROUTER_AUTO, *models]))
    elif "auto" in models or not models:
        picks = list(dict.fromkeys(["auto", "auto/fast", "auto/cheap", *models]))
    else:
        picks = models
    model_sel = sel.SelectSelector(sel.SelectSelectorConfig(options=picks, custom_value=True, mode=sel.SelectSelectorMode.DROPDOWN))
    fields = {
        CONF_GW_URL: sel.TextSelector(sel.TextSelectorConfig(type=sel.TextSelectorType.URL)),
        CONF_GW_KEY: sel.TextSelector(sel.TextSelectorConfig(type=sel.TextSelectorType.PASSWORD)),
        CONF_GW_VERIFY: sel.BooleanSelector(),
        CONF_GW_TIMEOUT: _num(5, 600, 1, "s"),
        CONF_GW_MODEL: model_sel,
        CONF_GW_TASK_MODEL: model_sel,
        CONF_GW_LLM_API: _llm_apis(hass),
        CONF_GW_PROMPT: sel.TemplateSelector(),
        CONF_GW_STREAM: sel.BooleanSelector(),
        CONF_GW_TEMPERATURE: sel.NumberSelector(sel.NumberSelectorConfig(min=0, max=2, step=0.05, mode=sel.NumberSelectorMode.SLIDER)),
        CONF_GW_STRUCTURED: sel.SelectSelector(sel.SelectSelectorConfig(options=STRUCTURED_MODES, translation_key="gateway_structured", mode=sel.SelectSelectorMode.DROPDOWN)),
    }
    return vol.Schema({vol.Optional(k, description={"suggested_value": current.get(k, DEFAULTS.get(k))}): v for k, v in fields.items()})


class AmpXConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if user_input is not None:
            return self.async_create_entry(title=user_input[CONF_NAME], data={"schema": SCHEMA}, options=DEFAULTS)
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema({vol.Required(CONF_NAME, default="AmpX"): str}),
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry) -> OptionsFlow:
        return AmpXOptionsFlow()


class AmpXOptionsFlow(OptionsFlow):
    def _current(self) -> dict[str, Any]:
        return {**DEFAULTS, **self.config_entry.options}

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return self.async_show_menu(step_id="init", menu_options=menu(self._current()))

    async def _section(self, section: str, user_input: dict[str, Any] | None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data={**self._current(), **clean(user_input)})
        return self.async_show_form(
            step_id=section, data_schema=section_schema(section, self._current())
        )

    async def async_step_profile(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("profile", user_input)

    async def async_step_general(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("general", user_input)

    async def async_step_gateway(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """AI gateway: probed before saving, so a wrong URL or key never lands in the options."""
        from homeassistant.helpers.aiohttp_client import async_get_clientsession

        from .gateway import GatewayAuthError, GatewayClient, GatewayConnectionError, GatewayError
        from .gateway import OPENROUTER_AUTO, default_model

        current = self._current()
        errors: dict[str, str] = {}
        detail = ""
        models: list[str] = []
        if user_input is not None:
            # Fields left empty are absent from the input: an emptied field must clear, not keep its old value.
            data = {k: user_input.get(k, "" if k in (CONF_GW_URL, CONF_GW_KEY, CONF_GW_PROMPT, CONF_GW_TASK_MODEL) else current.get(k)) for k in GATEWAY_KEYS}
            if CONF_GW_LLM_API not in user_input:
                data[CONF_GW_LLM_API] = []
            if CONF_GW_TEMPERATURE not in user_input:
                data[CONF_GW_TEMPERATURE] = None
            if not data[CONF_GW_URL]:
                return self.async_create_entry(data={**current, **data})  # gateway off
            client = GatewayClient(
                async_get_clientsession(self.hass, verify_ssl=bool(data.get(CONF_GW_VERIFY, True))),
                data[CONF_GW_URL], data.get(CONF_GW_KEY) or None, float(data.get(CONF_GW_TIMEOUT) or 60),
            )
            try:
                models = await client.async_discover()
            except GatewayAuthError as err:
                errors["base"], detail = "invalid_auth", str(err)
            except GatewayConnectionError as err:
                errors["base"], detail = "cannot_connect", str(err)
            except GatewayError as err:
                errors["base"], detail = "not_openai_compatible", str(err)
            else:
                data[CONF_GW_URL] = client.base_url  # with the /v1 it found
                if models and data.get(CONF_GW_MODEL) in (None, "", "auto", OPENROUTER_AUTO):
                    # `auto` is OmniRoute's router; OpenRouter has its own, and other gateways have none
                    data[CONF_GW_MODEL] = default_model(models, data[CONF_GW_URL])
                return self.async_create_entry(data={**current, **data})
            current = {**current, **data}
        return self.async_show_form(
            step_id="gateway", data_schema=gateway_schema(self.hass, current, models), errors=errors,
            description_placeholders={"error": detail},
        )

    async def async_step_briefing(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("briefing", user_input)

    async def async_step_house(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("house", user_input)

    async def async_step_autopilot(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("autopilot", user_input)

    async def async_step_studio(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("studio", user_input)

    async def async_step_energy(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("energy", user_input)

    async def async_step_tariff(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._section("tariff", user_input)

    # Aura (dashboard) settings: stored with the panel's own, so both screens show one set.
    def _brain(self):
        return (self.hass.data.get(DOMAIN) or {}).get(self.config_entry.entry_id)

    async def _dash(self, category: str, user_input: dict[str, Any] | None) -> ConfigFlowResult:
        from .dashboard import DASH_FIELDS, flatten, unflatten

        brain = self._brain()
        if brain is None:
            return self.async_abort(reason="not_loaded")
        fields = [f for f in DASH_FIELDS if f.category == category]
        if user_input is not None:
            edits = {f.key: user_input.get(f.key) for f in fields}
            brain.ui = unflatten(edits, dict(brain.ui))
            brain.save()
            return self.async_create_entry(data=self._current())
        current = flatten(dict(brain.ui))
        schema: dict[Any, Any] = {}
        for f in fields:
            marker = vol.Optional(f.key, description={"suggested_value": current.get(f.key)})
            if f.kind == "entity":
                schema[marker] = _entity(f.domain)
            elif f.kind == "number":
                schema[marker] = sel.NumberSelector(sel.NumberSelectorConfig(mode=sel.NumberSelectorMode.BOX, step="any"))
            else:
                schema[marker] = sel.TextSelector()
        return self.async_show_form(step_id=f"dash_{category}", data_schema=vol.Schema(schema))

    async def async_step_dash_alerts(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._dash("alerts", user_input)

    async def async_step_dash_car(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._dash("car", user_input)

    async def async_step_dash_tiles(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._dash("tiles", user_input)
