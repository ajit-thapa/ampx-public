"""Runtime object tying memory, speech, energy, safety, watches and reminders."""

from __future__ import annotations

import hashlib
import logging
import re
import uuid
from collections import deque
from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import (
    async_track_point_in_time,
    async_track_state_change_event,
    async_track_time_change,
    async_track_time_interval,
)
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from . import advisor, ai_providers, ladder, sensor_check, sensor_health, watch_rules
from . import alerts as alerts_mod
from . import orb as orb_mod
from .appwrite_feature import AppwriteLink
from .appwrite_log_feature import AppwriteLog
from .autopilot import Autopilot
from .backup import Backup
from .briefing import Briefing
from .care_feature import Care
from .charge_outlook_feature import ChargeOutlook
from .chores_feature import Chores
from .cloud_feature import CloudSync
from .const import (
    CONF_AGENT,
    CONF_AI_PER_HOUR,
    CONF_AI_TASK,
    CONF_AUTO_EXPORT,
    CONF_AUTO_TOPUP,
    CONF_BANNED,
    CONF_DEDUPE,
    CONF_ENGINE,
    CONF_EV_GATE,
    CONF_EV_PLUG,
    CONF_EV_SOC,
    CONF_EV_TARGET,
    CONF_GW_KEY,
    CONF_GW_TIMEOUT,
    CONF_GW_URL,
    CONF_GW_VERIFY,
    CONF_HEALTH_IGNORE,
    CONF_HEALTH_PUSH,
    CONF_HOLIDAYS,
    CONF_MODE,
    CONF_NAME_BATTERY,
    CONF_OBSERVE,
    CONF_PEAK_READY,
    CONF_PEAK_START,
    CONF_PV_TODAY,
    CONF_PV_TOMORROW,
    CONF_QUIET_END,
    CONF_QUIET_START,
    CONF_RESERVE,
    CONF_SOC,
    CONF_ST_BATT,
    CONF_ST_BATT_INVERT,
    CONF_ST_EV,
    CONF_ST_GRID,
    CONF_ST_GRID_INVERT,
    CONF_ST_LOAD,
    CONF_ST_PV,
    DEFAULTS,
    DOMAIN,
    ENGINE_HEARTH,
    ENGINE_INVERTER,
    EVENT_SNAPSHOT,
    EXTERNAL_ENGINES,
    SAFETY_CLASSES,
    SIGNAL_UPDATE,
    STORAGE_VERSION,
)
from .consumption_feature import Consumption
from .database_feature import HearthDatabase
from .energy import EnergyBrain
from .energy import hour as hour_of
from .evidence_feature import Evidence
from .gate import SpeechGate, parse_time
from .gateway import GatewayClient
from .heating import Heating
from .history_feature import History
from .household import Household
from .improve_feature import Improve
from .journal import Journal
from .learning import Learning
from .memory import MemoryBook
from .money_feature import Money
from .motion_lights import MotionLights
from .powerguard_feature import PowerGuard
from .price_rules_feature import PriceRules
from .rates_feature import Rates
from .readiness_feature import Readiness
from .repair_feature import Repair
from .routines import Routines
from .sealion7_feature import Sealion7Feature
from .security import Security
from .signs import SignLearner
from .solar_feature import Solar
from .solarweek_feature import SolarWeek
from .speech import Speaker
from .sports_feature import Sports
from .timeline import Timeline
from .visitors import PROMPT as LOOK_PROMPT
from .visitors import Visitors

_LOGGER = logging.getLogger(__name__)
HEALTH_EVERY = timedelta(minutes=5)
SOURCE_KEYS = (
    CONF_SOC, CONF_PV_TODAY, CONF_PV_TOMORROW, CONF_EV_SOC, CONF_EV_PLUG,
    CONF_EV_TARGET, CONF_HOLIDAYS,
)
LOW_BATTERY = 15
# Sensors that borrow the battery device class but are energy counters or settings, not a device battery
NOT_A_BATTERY = re.compile(r"export|import|consumption|consumed|feed.?in|generated|charged|discharged|energy|kwh|_today|cutoff|minimum soc|reserve|target", re.IGNORECASE)
WATCH_AFTER = timedelta(minutes=10)  # a dead energy sensor or an off-schedule battery, after this long
OFFLINE_AFTER = timedelta(minutes=30)  # a restart or a Wi-Fi blip is not a fault
VOICE_STATES = {"listening", "processing", "responding"}


class Hearth:
    """One per config entry."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.opts: dict[str, Any] = {}
        self.store: Store[dict[str, Any]] = Store(
            hass, STORAGE_VERSION, f"{DOMAIN}.{entry.entry_id}"
        )
        self.book = MemoryBook()
        self.watches: list[dict[str, Any]] = []
        self.reminders: list[dict[str, Any]] = []
        self.plans: list[dict[str, Any]] = []
        self.ui: dict[str, Any] = {}  # dashboard tile settings, shared by every screen
        self.alerts: list[dict[str, Any]] = []
        self.orb_cache: dict[str, Any] = {}
        self._gw_ok: bool | None = None
        self._gw_at: datetime | None = None
        self._ev_asked: Any = None
        self._live_at: datetime | None = None
        self._alert_hold = alerts_mod.Sustain()
        self._load_at = False  # other tariffs to compare against, edited in the panel
        self.gate = SpeechGate()
        self.speaker = Speaker(hass, self, self.gate)
        self.energy = EnergyBrain(hass, self)
        self.timeline = Timeline(self)
        self.journal = Journal(self)
        self.routines = Routines(self)
        self.learning = Learning(self)
        self.solar = Solar(self)
        self.solar_week = SolarWeek(self)
        self.consumption = Consumption(self)
        self.history = History(self)
        self.care = Care(self)
        self.charge_outlook = ChargeOutlook(self)
        self.cloud = CloudSync(self)
        self.sports = Sports(self)
        self.repair = Repair(self)
        self.rates = Rates(self)
        self.database = HearthDatabase(self)
        self.appwrite = AppwriteLink(self)
        self.appwrite_log = AppwriteLog(self)
        self.improve = Improve(self)
        self.readiness = Readiness(self)
        self.motion_lights = MotionLights(self)
        self.heating = Heating(self)
        self.security = Security(self)
        self.visitors = Visitors(self)
        self.household = Household(self)
        self.money = Money(self)
        self.chores = Chores(self)
        self.briefing = Briefing(self)
        self.backup = Backup(self)
        self.autopilot = Autopilot(self)
        self.sealion7 = Sealion7Feature(self)
        self.price_rules = PriceRules(self)
        self.powerguard = PowerGuard(self)
        self.evidence = Evidence(self)
        self._ai_calls: deque[datetime] = deque()
        self.snapshot: dict[str, Any] = {}
        self.health: list[str] = []
        self._repair_ids: set[str] = set()
        self._unsubs: list[Callable[[], None]] = []
        self._timers: dict[str, Callable[[], None]] = {}
        self._known_issues: set[str] = set()
        self._offline_since: dict[str, datetime] = {}
        self._watch_since: dict[str, datetime] = {}  # energy sensors down / battery off its schedule

    @property
    def features(self):
        return (
            self.timeline, self.journal, self.routines, self.learning, self.motion_lights,
            self.heating, self.security, self.visitors, self.briefing, self.backup, self.autopilot,
            self.sealion7, self.household, self.money, self.chores, self.solar, self.solar_week, self.consumption, self.readiness, self.price_rules,
            self.powerguard, self.history, self.care, self.charge_outlook, self.cloud, self.evidence,
            self.sports, self.repair, self.rates, self.database, self.appwrite, self.appwrite_log, self.improve,
        )

    # ---- lifecycle ------------------------------------------------------
    def load_options(self) -> None:
        self.opts = {**DEFAULTS, **self.entry.data, **self.entry.options}
        # Built-in AI gateway (OmniRoute, LiteLLM, Ollama, vLLM, LM Studio): Hearth's own agent and AI task
        self.gateway: GatewayClient | None = None
        self.gateway_agent: str | None = getattr(self, "gateway_agent", None)  # set when the entity is added
        self.gateway_task: str | None = getattr(self, "gateway_task", None)
        if url := self.opts.get(CONF_GW_URL):
            self.gateway = GatewayClient(
                async_get_clientsession(self.hass, verify_ssl=bool(self.opts.get(CONF_GW_VERIFY, True))),
                url,
                self.opts.get(CONF_GW_KEY) or None,
                float(self.opts.get(CONF_GW_TIMEOUT) or 60),
            )
        self.gate.quiet_start = parse_time(str(self.opts[CONF_QUIET_START]))
        self.gate.quiet_end = parse_time(str(self.opts[CONF_QUIET_END]))
        self.gate.dedupe_minutes = int(self.opts[CONF_DEDUPE])
        self.gate.banned_words = tuple(
            w.strip() for w in str(self.opts[CONF_BANNED]).split(",") if w.strip()
        )

    async def async_start(self) -> None:
        self.load_options()
        data = await self.store.async_load() or {}
        self.book = MemoryBook.from_data(data.get("memory"))
        self.watches = list(data.get("watches", []))
        self.reminders = list(data.get("reminders", []))
        self.plans = list(data.get("plans", []))
        self.ui = dict(data.get("ui") or {})
        self.ui_seeded = bool(data.get("ui_seeded"))
        self.signs = SignLearner(data.get("signs"))
        if self.entry.data.get("ui_seed") and not self.ui_seeded:
            from .dashboard import (
                seed,  # what the setup wizard found for the dashboard, applied once
            )

            self.ui = seed(self.entry.data["ui_seed"], self.ui)
            self.ui_seeded = True
            self.save()
        if isinstance(data.get("export_day"), dict):
            self.energy.earned.update(data["export_day"])
        if isinstance(data.get("demand"), dict):
            self.energy.demand.update(data["demand"])
        saved = data.get("features", {})
        for feature in self.features:
            feature.load(saved.get(feature.name))
        self._schedule_reminders()
        self._track_watches()
        self._schedule_energy()
        self._track_safety()
        self._unsubs.append(
            async_track_time_interval(self.hass, self._tick_health, HEALTH_EVERY)
        )
        self._unsubs.append(
            async_track_time_change(self.hass, self._tick_minute, second=5)
        )
        self._unsubs.append(self.hass.bus.async_listen("mobile_app_notification_action", self._on_push_action))
        self._track_sources()
        self._track_voice()
        for feature in self.features:
            await feature.start()
        self.refresh()
        self.hass.async_create_task(self.run_health())

    def _track_sources(self) -> None:
        """Refresh as soon as any energy input appears or changes.

        Hearth can start before the battery, EV and forecast integrations, so
        waiting for the minute tick leaves sensors unknown after a restart.
        """
        ids = sorted(
            {
                self.opts[key]
                for key in SOURCE_KEYS
                if self.opts.get(key)
            }
        )
        if ids:
            self._unsubs.append(
                async_track_state_change_event(self.hass, ids, self._on_source)
            )

    @callback
    def _on_source(self, _event: Event) -> None:
        self.refresh()

    @callback
    def async_stop(self) -> None:
        for feature in self.features:
            feature.stop()
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        for unsub in self._timers.values():
            unsub()
        self._timers.clear()
        self.store.async_delay_save(self._data, 0)

    def _data(self) -> dict[str, Any]:
        return {
            "memory": self.book.to_data(),
            "watches": self.watches,
            "reminders": self.reminders,
            "plans": self.plans,
            "ui": self.ui,
            "ui_seeded": getattr(self, "ui_seeded", False),
            "signs": self.signs.dump() if hasattr(self, "signs") else {},
            "export_day": self.energy.earned,
            "demand": self.energy.demand,
            "features": {f.name: f.dump() for f in self.features},
        }

    def export_data(self) -> dict[str, Any]:
        return self._data()

    async def import_data(self, data: dict[str, Any]) -> None:
        """Replace everything remembered with ``data`` (from a backup)."""
        for feature in self.features:
            feature.stop()
        for unsub in self._timers.values():
            unsub()
        self._timers.clear()
        self.book = MemoryBook.from_data(data.get("memory"))
        self.watches = list(data.get("watches", []))
        self.reminders = list(data.get("reminders", []))
        self.plans = list(data.get("plans", []))
        self.ui = dict(data.get("ui") or {})
        if isinstance(data.get("export_day"), dict):
            self.energy.earned.update(data["export_day"])
        if isinstance(data.get("demand"), dict):
            self.energy.demand.update(data["demand"])
        saved = data.get("features", {})
        for feature in self.features:
            feature.load(saved.get(feature.name))
        self._schedule_reminders()
        self._track_watches()
        for feature in self.features:
            await feature.start()
        self.save()

    # ---- bookkeeping ----------------------------------------------------
    def log(self, kind: str, text: str) -> None:
        self.timeline.add(kind, text)

    def record(self, key: str, value: float = 1) -> None:
        self.timeline.record(key, value)

    # ---- AI helpers (the user's HA agent, or Hearth's own gateway agent) --
    def ai_allowed(self) -> bool:
        """True if another model call fits the hourly budget; counts the call."""
        now = dt_util.utcnow()
        while self._ai_calls and now - self._ai_calls[0] > timedelta(hours=1):
            self._ai_calls.popleft()
        if len(self._ai_calls) >= int(self.opts.get(CONF_AI_PER_HOUR) or 0):
            return False
        self._ai_calls.append(now)
        return True

    def _orb_context(self, vibe: dict[str, Any] | None) -> str:
        from .const import CONF_NAME_EV
        text = orb_mod.context(self.snapshot or {}, self.live_flows(), self.alerts, dt_util.now(), vibe=vibe,
                               names={"battery": self.opts.get(CONF_NAME_BATTERY) or "", "ev": self.opts.get(CONF_NAME_EV) or ""})
        return f"{text}\n{self.repair.brief()}"

    async def orb_read(self, vibe: dict[str, Any] | None = None, force: bool = False) -> dict[str, Any]:
        """The orb's take on the home: AI when available and in budget, rules otherwise. Cached 20 min."""
        from .const import CONF_GW_MODEL
        now = dt_util.now()
        c = self.orb_cache
        alert_ids = sorted(a["id"] for a in self.alerts)
        fresh = c.get("at") and now - c["at"] < timedelta(minutes=20) and c.get("alerts") == alert_ids
        if fresh and not force:
            return c["data"]
        ctx = self._orb_context(vibe)
        data = None
        if (self.gateway or self.agent_id()) and self.ai_allowed():
            try:
                text = ""
                if self.gateway:
                    try:
                        r = await self.gateway.async_chat({"model": self.opts.get(CONF_GW_MODEL) or "auto", "temperature": 0.4, "max_tokens": 300,
                                                           "messages": [{"role": "system", "content": orb_mod.SYSTEM}, {"role": "user", "content": ctx}]})
                        text = ((r.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
                    except Exception as err:
                        self._gw_ok, self._gw_at = False, None
                        _LOGGER.debug("Gateway read failed, trying the conversation agent: %s", err)
                if not text:
                    text = await self.ask_agent(orb_mod.SYSTEM + "\n\n" + ctx)
                data = orb_mod.parse(text)
                self._gw_ok = True
                if data:
                    data["source"] = "ai"
            except Exception as err:
                self._gw_ok, self._gw_at = False, None
                _LOGGER.debug("Orb AI read failed: %s", err)
        if not data:
            data = orb_mod.fallback(self.snapshot or {}, self.alerts, vibe, now)
        data["at"] = now.isoformat(timespec="seconds")
        self.orb_cache = {"at": now, "alerts": alert_ids, "data": data}
        return data

    async def bins_note(self, force: bool = False) -> dict[str, Any]:
        """A short note from Hearth about waste for bin day; cached for the day, rules when no AI."""
        from .const import CONF_GW_MODEL

        now = dt_util.now()
        cache = getattr(self, "_bins_note", None)
        if cache and cache.get("day") == now.date() and not force:
            return cache["data"]
        bins = self.household.bins()
        ctx = orb_mod.bins_context(bins, now)
        text = ""
        if self.ai_allowed():
            try:
                if self.gateway:
                    r = await self.gateway.async_chat({"model": self.opts.get(CONF_GW_MODEL) or "auto", "temperature": 0.7, "max_tokens": 160,
                                                       "messages": [{"role": "system", "content": orb_mod.BINS_SYSTEM}, {"role": "user", "content": ctx}]})
                    text = ((r.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
                elif self.agent_id():
                    text = await self.ask_agent(orb_mod.BINS_SYSTEM + "\n\n" + ctx)
            except Exception as err:
                _LOGGER.debug("Bin note failed: %s", err)
        note = orb_mod.clean_note(text)
        data = {"note": note or orb_mod.bins_fallback(bins, now), "source": "ai" if note else "rules",
                "topic": orb_mod.bins_topic(now), "at": now.isoformat(timespec="seconds")}
        self._bins_note = {"day": now.date(), "data": data}
        return data

    async def orb_ask(self, question: str, vibe: dict[str, Any] | None = None) -> str:
        """Ask the home anything; the agent gets the live picture first and can act through its tools."""
        if not self.ai_allowed():
            raise HomeAssistantError("AI call budget used up for this hour")
        prompt = ("Live state of my home (use it, do not repeat it back):\n" + self._orb_context(vibe)
                  + "\n\nAnswer briefly and practically, with times and numbers where useful.\nQuestion: " + question.strip()[:500])
        return await self.ask_agent(prompt) or "I could not get an answer just now."

    def agent_id(self) -> str | None:
        """The chosen agent, else Hearth's own gateway agent, else an AI agent already installed in Home Assistant."""
        return self.opts.get(CONF_AGENT) or self.gateway_agent or ai_providers.auto_agent(self.hass)

    def task_id(self) -> str | None:
        return self.opts.get(CONF_AI_TASK) or self.gateway_task or ai_providers.auto_task(self.hass)

    async def ask_agent(self, prompt: str) -> str:
        data: dict[str, Any] = {"text": prompt}
        # The chosen agent wins; otherwise Hearth's own gateway agent; otherwise one already installed; otherwise HA's default.
        if agent := self.agent_id():
            data["agent_id"] = agent
        result = await self.hass.services.async_call(
            "conversation", "process", data, blocking=True, return_response=True
        )
        return (
            ((result or {}).get("response", {}).get("speech", {}).get("plain", {}).get("speech", ""))
            or ""
        ).strip()

    async def look(self, camera: str, question: str | None) -> str:
        """Describe what a camera sees using the configured AI Task entity."""
        task = self.task_id()
        if not task:
            raise HomeAssistantError("No AI Task entity configured")
        if not self.ai_allowed():
            raise HomeAssistantError("AI call budget used up for this hour")
        spot = self.visitors.spots.get(camera)
        where = f" ({spot})" if spot else ""
        instructions = (
            LOOK_PROMPT.format(where=where)
            if question is None
            else f"This is a still image from a home camera{where}. {question} Answer briefly."
        )
        result = await self.hass.services.async_call(
            "ai_task",
            "generate_data",
            {
                "entity_id": task,
                "task_name": "hearth look",
                "instructions": instructions,
                "attachments": [
                    {"media_content_id": f"media-source://camera/{camera}", "media_content_type": "image/jpeg"}
                ],
            },
            blocking=True,
            return_response=True,
        )
        return str((result or {}).get("data", "")).strip()

    @callback
    def save(self) -> None:
        self.store.async_delay_save(self._data, 3)
        self.notify_update()

    # ---- sensor signs ---------------------------------------------------
    def flipped(self, option: str) -> bool:
        """Whether a power sensor counts the other way. Learnt from the sensors once sure; the saved
        option until then."""
        side = {CONF_ST_BATT_INVERT: "battery", CONF_ST_GRID_INVERT: "grid"}.get(option)
        learnt = self.signs.invert(side) if side and hasattr(self, "signs") else None
        return bool(self.opts.get(option)) if learnt is None else learnt

    def _raw_kw(self, key: str) -> float | None:
        state = self.hass.states.get(self.opts.get(key) or "")
        try:
            value = float(state.state)  # type: ignore[union-attr]
        except (AttributeError, TypeError, ValueError):
            return None
        return value / 1000 if (state.attributes.get("unit_of_measurement") or "kW").lower() == "w" else value

    def _learn_signs(self) -> None:
        if not hasattr(self, "signs"):
            return
        soc_state = self.hass.states.get(self.opts.get(CONF_SOC) or "")
        try:
            soc = float(soc_state.state)  # type: ignore[union-attr]
        except (AttributeError, TypeError, ValueError):
            soc = None
        changed = self.signs.battery(soc, self._raw_kw(CONF_ST_BATT))
        raw_batt = self._raw_kw(CONF_ST_BATT)
        if not self.opts.get(CONF_ST_BATT):
            batt: float | None = 0.0  # no battery: nothing to subtract
        elif raw_batt is None or self.signs.invert("battery") is None:
            batt = None  # grid waits until the battery side is known
        else:
            batt = -raw_batt if self.signs.invert("battery") else raw_batt
        pv = max(self._raw_kw(CONF_ST_PV) or 0.0, 0.0)
        load = self._raw_kw(CONF_ST_LOAD) if self.opts.get(CONF_ST_LOAD) else None
        ev = max(self._raw_kw(CONF_ST_EV) or 0.0, 0.0) if self.opts.get(CONF_ST_EV) and "placeholder" not in str(self.opts.get(CONF_ST_EV)) else 0.0
        changed = self.signs.grid(self._raw_kw(CONF_ST_GRID), pv, batt, load, ev) or changed
        if changed:
            self.log("energy", f"Learnt sensor directions: {self.signs.decided}")
            self.save()

    # ---- snapshot -------------------------------------------------------
    @callback
    def live_flows(self) -> dict[str, float]:
        """Live power in kW. Grid + is import, battery + is charging."""
        def kw(key: str, invert: str | None = None) -> float:
            state = self.hass.states.get(self.opts.get(key) or "")
            try:
                value = float(state.state)  # type: ignore[union-attr]
            except (AttributeError, TypeError, ValueError):
                return 0.0
            if (state.attributes.get("unit_of_measurement") or "kW").lower() == "w":
                value /= 1000
            return -value if invert and self.flipped(invert) else value

        pv, ev = max(kw(CONF_ST_PV), 0.0), max(kw(CONF_ST_EV), 0.0)
        if not ev and "placeholder" in str(self.opts.get(CONF_ST_EV) or "placeholder"):
            # the studio EV is a placeholder: read the charger power chosen in the dashboard (charge tile)
            st = self.hass.states.get(((self.ui.get("charge") or {}).get("ev_kw")) or "")
            try:
                ev = max(float(st.state) / (1000 if (st.attributes.get("unit_of_measurement") or "kW").lower() == "w" else 1), 0.0)  # type: ignore[union-attr]
            except (AttributeError, TypeError, ValueError):
                ev = 0.0
        grid, batt = kw(CONF_ST_GRID, CONF_ST_GRID_INVERT), kw(CONF_ST_BATT, CONF_ST_BATT_INVERT)
        return {"pv": pv, "grid": grid, "batt": batt, "ev": ev, "load": max(pv + grid - batt, 0.0)}

    def engine(self) -> str:
        return self.opts.get(CONF_ENGINE) or ENGINE_HEARTH

    def face(self) -> bool:
        """True when the inverter's own schedule decides and Hearth is only the face:
        it shows, but never writes the battery or car, plans, or judges."""
        return self.engine() in EXTERNAL_ENGINES

    def observe(self) -> bool:
        """True when Hearth only watches: it decides and logs, but writes nothing to the battery or EV."""
        return bool(self.opts.get(CONF_OBSERVE))

    def control_mode(self) -> str:
        mode = self.autopilot.mode
        if mode in ("auto", "shadow"):
            return mode
        return "timers" if self.opts.get(CONF_AUTO_TOPUP) or self.opts.get(CONF_AUTO_EXPORT) else "off"

    def ev_target(self) -> float:
        """The car's charge target, set in one place: the car's own target entity, else the figure on the car tile."""
        from .const import CONF_EV_TARGET
        ui = self.ui
        for value in (self.energy._num(CONF_EV_TARGET), (ui.get("charge") or {}).get("target"), (ui.get("alerts") or {}).get("ev_target")):
            try:
                if value is not None and 0 < float(value) <= 100:
                    return float(value)
            except (TypeError, ValueError):
                continue
        return 80.0

    def _batteries(self) -> list[alerts_mod.Battery]:
        """Home battery, EV and every other battery-level sensor in the house."""
        from .const import (
            CONF_BATT_MAX_KW,
            CONF_BATTERY_KWH,
            CONF_EV_CHARGER_KW,
            CONF_EV_KWH,
            CONF_NAME_EV,
        )
        snap, o = self.snapshot or {}, self.opts
        f = lambda k, d: float(o.get(k) or d)
        out = [alerts_mod.Battery("battery", o.get(CONF_NAME_BATTERY) or "Home battery", snap.get("battery_soc"),
                                  f(CONF_BATTERY_KWH, 13.5), f(CONF_BATT_MAX_KW, 5.0), 100.0),
               alerts_mod.Battery("ev", o.get(CONF_NAME_EV) or "EV", snap.get("ev_soc"), f(CONF_EV_KWH, 60.0),
                                  f(CONF_EV_CHARGER_KW, 7.0), self.ev_target())]
        skip = {o.get(CONF_SOC), o.get(CONF_EV_SOC), *(o.get(CONF_HEALTH_IGNORE) or [])}
        for st in self.hass.states.async_all("sensor"):
            a = st.attributes
            if st.entity_id in skip or a.get("device_class") != "battery" or a.get("unit_of_measurement") != "%":
                continue
            try:
                out.append(alerts_mod.Battery("device", a.get("friendly_name") or st.entity_id, float(st.state)))
            except (TypeError, ValueError):
                continue
        return out

    async def check_alerts(self, now: datetime) -> None:
        """Low SoC anywhere, grid import or cheap export outside the cheap window; new warnings go to the phone."""
        from .const import CONF_SHOULDER_END, CONF_SHOULDER_START
        c = self.ui.get("alerts") or {}
        num = lambda k, d: float(c[k]) if c.get(k) not in (None, "") else d
        hour = lambda v, d: int(str(v or d).split(":")[0])
        hide = {"Home battery low": "soc_battery", "EV low": "soc_ev", "Grid import": "grid_import",
                "Cheap feed-in": "grid_export", "Device batteries": "soc_devices", "Bill over budget": "bill_budget"}
        skip = tuple(v for k, v in hide.items() if k in (c.get("hide") or []))
        live = self.live_flows()
        new = alerts_mod.evaluate(self.snapshot or {}, live, now, self._batteries(),
                                  window=(hour(self.opts.get(CONF_SHOULDER_START), 10), hour(self.opts.get(CONF_SHOULDER_END), 14)),
                                  soc_low=num("soc_low", 30.0), import_kw=num("import_kw", 0.3), export_kw=num("export_kw", 0.3),
                                  export_ok_c=num("export_ok_c", 20.0), sustain=self._alert_hold, skip=skip,
                                  big_kw=0.0 if "Big loads" in (c.get("hide") or []) else num("big_kw", 2.0))
        new += await self._gateway_alert(now)
        new += self._budget_alert()
        before = {a["id"] for a in self.alerts}
        self.alerts = new
        if num("push", 1.0) >= 1:
            for a in new:
                if a["level"] == "warn" and a["id"] not in before:
                    await self.speaker.push(f"{a['title']}. {a['advice']}", title="Hearth energy alert")
        await self._offer_ev_schedule(now, c)
        await self._live_push(now, live)
        await self._battery_push(now, live, c, num, hour)

    async def _battery_push(self, now: datetime, live: dict[str, float], c: dict[str, Any], num: Any, hour: Any) -> None:
        """Quiet in-place notification for the home battery, rebuilt from the sensors whenever the story changes."""
        from .const import CONF_SHOULDER_END, CONF_SHOULDER_START
        svc = self._mobile_service()
        if not svc or float(c.get("live_push", 1) or 0) < 1:
            return
        home = next((b for b in self._batteries() if b.kind == "battery"), None)
        st = alerts_mod.battery_status(home.name, home.soc, home.capacity_kwh, live, now, soc_low=num("soc_low", 30.0),
                                       window=(hour(self.opts.get(CONF_SHOULDER_START), 10), hour(self.opts.get(CONF_SHOULDER_END), 14))) if home else None
        last = getattr(self, "_batt_push", None)
        if st is None:
            if last:
                self._batt_push = None
                await self.hass.services.async_call("notify", svc, {"message": "clear_notification", "data": {"tag": "hearth-battery"}}, blocking=False)
            return
        if last and last[0] == st["key"] and now - last[1] < timedelta(minutes=30):
            return
        if last and now - last[1] < timedelta(minutes=5):
            return
        self._batt_push = (st["key"], now)
        await self.hass.services.async_call("notify", svc, {"title": "🔋 " + st["title"], "message": st["message"],
            "data": {"tag": "hearth-battery", "group": "hearth-live", "push": {"interruption-level": "passive"}}}, blocking=False)

    def _mobile_service(self) -> str | None:
        """The phone's notify service (notify.mobile_app_*) for pushes with buttons; the one matching Hearth's notify target wins."""
        names = [n for n in self.hass.services.async_services().get("notify", {}) if n.startswith("mobile_app_")]
        want = str(self.opts.get("notify") or "").split(".")[-1]
        return next((n for n in names if want and want in n), names[0] if names else None)

    def _budget_alert(self) -> list[dict[str, Any]]:
        """Warn when the retailer's projected bill is heading over the budget the user set."""
        from .const import CONF_BILL_BUDGET
        budget = float(self.opts.get(CONF_BILL_BUDGET) or 0)
        if budget <= 0:
            return []
        proj = (self.ui.get("price") or {}).get("bill_projection") or ""
        st = self.hass.states.get(proj) if proj else None
        try:
            projected = float(st.state)
        except (AttributeError, TypeError, ValueError):
            return []
        if projected <= budget:
            return []
        over = projected - budget
        return [{"id": "bill_budget", "level": "warn", "title": f"Bill heading to ${projected:.0f}",
                 "text": f"${over:.0f} over your ${budget:.0f} budget.",
                 "advice": "Shift big loads into the cheap window and lean on solar and the battery to pull it back."}]

    async def _gateway_alert(self, now: datetime) -> list[dict[str, Any]]:
        if not self.gateway:
            return []
        # Probe only while it looks down (a real AI call marks it): no heavy model list every 10 minutes.
        if self._gw_ok is not False:
            return []
        if not self._gw_at or now - self._gw_at > timedelta(minutes=10):
            self._gw_at = now
            try:
                await self.gateway.async_ping()
                self._gw_ok = True
            except Exception:
                self._gw_ok = False
        if self._gw_ok is False:
            return [{"id": "ai_gateway", "level": "info", "title": "AI gateway offline",
                     "text": "Hearth is using its built-in rules.", "advice": "Check the AI gateway or conversation agent; Hearth retries every 10 minutes."}]
        return []

    def _car_schedule(self) -> tuple[str | None, str | None, str | None]:
        """The car's own charge schedule: switch plus start/end time entities next to it."""
        from .const import CONF_SL7_SCHEDULE
        sw = self.opts.get(CONF_SL7_SCHEDULE) or ""
        if not sw.startswith("switch."):
            return None, None, None
        base = sw.split(".", 1)[1].rsplit("_schedule", 1)[0]
        start, end = f"time.{base}_start_time", f"time.{base}_end_time"
        return sw, (start if self.hass.states.get(start) else None), (end if self.hass.states.get(end) else None)

    async def _offer_ev_schedule(self, now: datetime, c: dict[str, Any]) -> None:
        from .const import (
            CONF_EV_PLUG,
            CONF_NAME_EV,
            CONF_SHOULDER_END,
            CONF_SHOULDER_START,
        )
        sw, start, end = self._car_schedule()
        svc = self._mobile_service()
        if not (sw and start and end and svc) or float(c.get("offer_ev") if c.get("offer_ev") not in (None, "") else 1) < 1:
            return
        snap = self.snapshot or {}
        plug = self.hass.states.get(self.opts.get(CONF_EV_PLUG) or "")
        w = (int(str(self.opts.get(CONF_SHOULDER_START) or "10").split(":")[0]), int(str(self.opts.get(CONF_SHOULDER_END) or "14").split(":")[0]))
        target = self.ev_target()
        if not alerts_mod.offer_ev_schedule(snap.get("ev_soc"), bool(plug and plug.state == "on"),
                                            (self.hass.states.get(sw) or {}).state == "on" if self.hass.states.get(sw) else False,
                                            now, w, target, self._ev_asked):
            return
        self._ev_asked = now.date()
        name = self.opts.get(CONF_NAME_EV) or "EV"
        await self.hass.services.async_call("notify", svc, {
            "title": f"🚗 {name} plugged in at {snap['ev_soc']:.0f}%",
            "message": f"Charge it in the cheap window {w[0]:02d}:00–{w[1]:02d}:00 using the car's own schedule?",
            "data": {"tag": "hearth-ev-offer", "actions": [{"action": "HEARTH_EV_SCHEDULE", "title": f"Yes, {w[0]:02d}:00–{w[1]:02d}:00"},
                                                          {"action": "HEARTH_EV_SKIP", "title": "Not today"}]}}, blocking=False)
        self.log("ev", f"Asked to schedule {name} charging {w[0]:02d}-{w[1]:02d}")

    async def _on_push_action(self, event: Event) -> None:
        """Phone button presses: only the user's own tap on Hearth's own question acts."""
        action = event.data.get("action")
        if action != "HEARTH_EV_SCHEDULE":
            if action == "HEARTH_EV_SKIP":
                self.log("ev", "Charge offer skipped")
            return
        from .const import CONF_SHOULDER_END, CONF_SHOULDER_START
        sw, start, end = self._car_schedule()
        if not (sw and start and end):
            return
        hhmm = lambda v, d: f"{int(str(v or d).split(':')[0]):02d}:00:00"
        await self.hass.services.async_call("time", "set_value", {"entity_id": start, "time": hhmm(self.opts.get(CONF_SHOULDER_START), 10)}, blocking=True)
        await self.hass.services.async_call("time", "set_value", {"entity_id": end, "time": hhmm(self.opts.get(CONF_SHOULDER_END), 14)}, blocking=True)
        await self.hass.services.async_call("switch", "turn_on", {"entity_id": sw}, blocking=True)
        self.log("ev", "Car charge schedule set to the cheap window (approved on phone)")
        await self.speaker.push("Done: the car will charge in the cheap window.", title="Hearth energy")

    async def _live_push(self, now: datetime, live: dict[str, float]) -> None:
        """While the EV charges, one quiet notification that updates in place every 30 min (lock screen / watch)."""
        from .const import CONF_NAME_EV
        svc = self._mobile_service()
        ev_kw = live.get("ev") or 0.0
        if not svc or float((self.ui.get("alerts") or {}).get("live_push", 1) or 0) < 1:
            return
        if ev_kw < 0.5:
            if self._live_at:
                self._live_at = None
                await self.hass.services.async_call("notify", svc, {"message": "clear_notification", "data": {"tag": "hearth-live"}}, blocking=False)
            return
        if self._live_at and now - self._live_at < timedelta(minutes=30):
            return
        self._live_at = now
        snap, grid = self.snapshot or {}, max(live.get("grid") or 0.0, 0.0)
        src = "grid" if grid > 0.5 else "solar / battery"
        soc = snap.get("ev_soc")
        await self.hass.services.async_call("notify", svc, {
            "title": f"🚗 {self.opts.get(CONF_NAME_EV) or 'EV'} {soc:.0f}% · charging {ev_kw:.1f} kW" if soc is not None else f"🚗 Charging {ev_kw:.1f} kW",
            "message": f"From {src} at {snap.get('import_rate') or 0:.0f}c. Home battery {snap.get('battery_soc') or 0:.0f}%.",
            "data": {"tag": "hearth-live", "group": "hearth-live", "push": {"interruption-level": "passive"}}}, blocking=False)

    def advice(self) -> list[dict[str, str]]:
        """Instant rule-based tips for right now (no AI call)."""
        return advisor.tips(self.snapshot, self.live_flows(), dt_util.now(), mode="face" if self.face() else self.control_mode(),
                            reserve=float(self.opts.get(CONF_RESERVE) or 20))

    def refresh(self) -> None:
        self.snapshot = self.energy.snapshot()
        snap = self.snapshot
        if snap.get("battery_soc") is not None:
            self.timeline.record("soc_min", snap["battery_soc"])
            self.timeline.record("soc_max", snap["battery_soc"])
        if snap.get("pv_today") is not None:
            self.timeline.record("pv_forecast", snap["pv_today"])
        if self.face():
            self.hass.bus.async_fire(EVENT_SNAPSHOT, {
                "snapshot": snap,
                "flows": self.live_flows(),
                "shoulder_window": snap.get("shoulder_window"),
                "generated": dt_util.now().isoformat(),
            })
        self.notify_update()

    @callback
    def notify_update(self) -> None:
        async_dispatcher_send(self.hass, f"{SIGNAL_UPDATE}_{self.entry.entry_id}")

    async def _tick_minute(self, _now: datetime) -> None:
        self._learn_signs()
        first = not self._load_at
        if _now.minute == 7 or first:
            self._load_at = True
            try:
                self.energy.house_kwh_day = await self.autopilot.avg_daily_load()
                await self.energy.refresh_profile()  # overrides the average when there is enough history
            except Exception as err:
                _LOGGER.debug("Average load not refreshed: %s", err)
        if first or (_now.hour == 3 and _now.minute == 13):
            await self.energy.refresh_holidays()
        if first or _now.minute % 15 == 3:
            try:
                self.energy.run_planner()
            except Exception as err:
                _LOGGER.warning("Battery planner failed: %s", err)
        before = self.energy.earned["cents"]
        if self.energy.track_export() != before:
            self.save()
        if self.energy.track_demand():
            self.save()
        try:
            await self.check_alerts(_now)
        except Exception as err:
            _LOGGER.warning("Energy alerts failed: %s", err)
        try:
            await self.energy.house_guard()
        except Exception as err:
            _LOGGER.warning("House rule guard failed: %s", err)
        try:
            await self.energy.ev_guard()
        except Exception as err:
            _LOGGER.warning("EV-first export guard failed: %s", err)
        self.refresh()

    # ---- memory ---------------------------------------------------------
    def remember(self, text: str, category: str = "fact", source: str | None = None):
        memory = self.book.add(text, category, source)
        self.save()
        return memory

    def forget(self, ident: str):
        memory = self.book.forget(ident)
        if memory:
            self.save()
        return memory

    # ---- reminders ------------------------------------------------------
    def add_reminder(self, message: str, at: datetime) -> dict[str, Any]:
        item = {"id": uuid.uuid4().hex[:8], "message": message, "at": at.isoformat()}
        self.reminders.append(item)
        self._arm(item)
        self.save()
        return item

    def _schedule_reminders(self) -> None:
        for item in list(self.reminders):
            self._arm(item)

    def _arm(self, item: dict[str, Any]) -> None:
        when = dt_util.parse_datetime(item["at"])
        if when is None:
            self.reminders.remove(item)
            return
        if when <= dt_util.now():
            # Missed while offline: fire shortly, it is still worth saying.
            when = dt_util.now() + timedelta(seconds=20)

        async def _fire(_now: datetime, item=item) -> None:
            self._timers.pop(item["id"], None)
            if item in self.reminders:
                self.reminders.remove(item)
            self.record("reminders")
            self.save()
            await self.speaker.say(f"Reminder: {item['message']}", urgent=True, push=True)

        self._timers[item["id"]] = async_track_point_in_time(self.hass, _fire, when)

    def cancel_reminder(self, ident: str) -> bool:
        for item in self.reminders:
            if item["id"] == ident:
                self.reminders.remove(item)
                unsub = self._timers.pop(ident, None)
                if unsub:
                    unsub()
                self.save()
                return True
        return False

    # ---- watches --------------------------------------------------------
    def add_watch(
        self,
        entity_id: str,
        message: str,
        to_state: str | None = None,
        cooldown: int = 600,
        urgent: bool = False,
        ai: bool = False,
        camera: str | None = None,
    ) -> dict[str, Any]:
        item = {
            "id": uuid.uuid4().hex[:8],
            "entity_id": entity_id,
            "message": message,
            "to_state": to_state,
            "cooldown": cooldown,
            "urgent": urgent,
            "ai": ai,
            "camera": camera,
            "last": None,
        }
        self.watches.append(item)
        self._track_watches()
        self.save()
        return item

    def remove_watch(self, ident: str) -> bool:
        before = len(self.watches)
        self.watches = [w for w in self.watches if w["id"] != ident]
        if len(self.watches) != before:
            self._track_watches()
            self.save()
            return True
        return False

    def _track_watches(self) -> None:
        unsub = self._timers.pop("watches", None)
        if unsub:
            unsub()
        ids = sorted({w["entity_id"] for w in self.watches})
        if ids:
            self._timers["watches"] = async_track_state_change_event(
                self.hass, ids, self._on_watched
            )

    async def _on_watched(self, event: Event) -> None:
        new = event.data.get("new_state")
        if new is None:
            return
        now = dt_util.utcnow()
        for item in self.watches:
            if item["entity_id"] != new.entity_id:
                continue
            if item["to_state"] and new.state != item["to_state"]:
                continue
            last = dt_util.parse_datetime(item["last"]) if item["last"] else None
            if last and (now - last).total_seconds() < item["cooldown"]:
                continue
            item["last"] = now.isoformat()
            name = new.attributes.get("friendly_name", new.entity_id)
            text = item["message"].format(name=name, state=new.state)
            if item.get("camera"):
                try:
                    text += " " + (await self.look(item["camera"], "What is happening? One short sentence.")).rstrip(".") + "."
                except HomeAssistantError:
                    pass
            if item.get("ai") and self.ai_allowed():
                try:
                    remark = await self.ask_agent(
                        f"In one short, calm sentence, add a helpful remark about this household alert: {text}"
                    )
                    if remark:
                        text += " " + remark
                except HomeAssistantError:
                    pass
            self.save()
            await self.speaker.say(text, urgent=item["urgent"])

    # ---- energy schedule ------------------------------------------------
    def _schedule_energy(self) -> None:
        plan = self.energy.plan()
        o = self.opts

        async def top_start(_n: datetime) -> None:
            if o[CONF_AUTO_TOPUP] and not self.autopilot.controls:
                await self.energy.start_topup(source=ladder.PLAN)

        async def top_stop(_n: datetime) -> None:
            if o[CONF_AUTO_TOPUP] and not self.autopilot.controls:
                await self.energy.stop("Force Charge")

        async def exp_start(_n: datetime) -> None:
            if o[CONF_AUTO_EXPORT] and not self.autopilot.controls:
                await self.energy.start_export(source=ladder.PLAN)

        async def exp_stop(_n: datetime) -> None:
            if o[CONF_AUTO_EXPORT] and not self.autopilot.controls:
                await self.energy.stop("Force Discharge")

        s_start, s_end = plan.shoulder_window
        f_start, f_end = plan.fit_evening_window
        for fn, hour in ((top_start, s_start), (top_stop, s_end), (exp_start, f_start), (exp_stop, f_end % 24)):
            self._unsubs.append(
                async_track_time_change(self.hass, fn, hour=hour, minute=0, second=0)
            )
        plug = o.get(CONF_EV_PLUG)
        if plug:

            async def on_plug(event: Event) -> None:
                new = event.data.get("new_state")
                if o[CONF_EV_GATE] and new is not None and new.state == "on":
                    await self.energy.ev_plugged_in(plan.shoulder_window)

            self._unsubs.append(async_track_state_change_event(self.hass, [plug], on_plug))

    # ---- safety and health ---------------------------------------------
    def _safety_entities(self) -> list[str]:
        return [
            s.entity_id
            for s in self.hass.states.async_all("binary_sensor")
            if s.attributes.get("device_class") in SAFETY_CLASSES
        ]

    def _track_safety(self) -> None:
        ids = self._safety_entities()
        if ids:
            self._unsubs.append(async_track_state_change_event(self.hass, ids, self._on_alarm))

    async def _on_alarm(self, event: Event) -> None:
        new, old = event.data.get("new_state"), event.data.get("old_state")
        if new is None or new.state != "on" or (old is not None and old.state == "on"):
            return
        self.record("alerts")
        phrase = SAFETY_CLASSES.get(new.attributes.get("device_class", ""), "has raised an alert")
        name = new.attributes.get("friendly_name", new.entity_id)
        await self.speaker.say(f"Warning. {name} {phrase}.", urgent=True, push=True)

    async def _tick_health(self, _now: datetime) -> None:
        await self.run_health()

    def _sync_repairs(self, problems: list[str]) -> None:
        """Mirror sensor and schedule faults into Home Assistant's Repairs page, and clear them when they mend."""
        want = {hashlib.sha1(re.sub(r"\d+", "#", text).encode()).hexdigest()[:12]: text for text in problems}
        for issue_id, text in want.items():
            ir.async_create_issue(
                self.hass, DOMAIN, f"watch_{issue_id}", is_fixable=False, severity=ir.IssueSeverity.WARNING,
                translation_key="energy_watch", translation_placeholders={"detail": text},
            )
        for issue_id in self._repair_ids - set(want):
            ir.async_delete_issue(self.hass, DOMAIN, f"watch_{issue_id}")
        self._repair_ids = set(want)

    def _energy_watch(self, now: datetime) -> list[str]:
        """Sensor guard and schedule watchdog.

        Hearth's numbers are only as good as its energy sensors, so a power or SoC sensor
        that stops reporting is a fault. With the inverter's own schedule in charge, the
        dispatch mode must sit in Normal: anything else (a forced charge or discharge
        left behind by an app, an old automation or a person) overrides the schedule."""
        o, out, watching = self.opts, [], set()

        def held(eid: str) -> bool:
            watching.add(eid)
            return now - self._watch_since.setdefault(eid, now) >= WATCH_AFTER

        ignore = set(o.get(CONF_HEALTH_IGNORE) or [])
        for key in (CONF_ST_PV, CONF_ST_GRID, CONF_ST_BATT, CONF_ST_LOAD, CONF_SOC):
            eid = o.get(key)
            st = self.hass.states.get(eid) if eid else None
            if not eid or eid in ignore or "placeholder" in eid:
                continue
            if (st is None or st.state in ("unavailable", "unknown")) and held(eid):
                out.append(f"Energy sensor {eid} is not reporting: Hearth figures may be wrong")
        if self.engine() == ENGINE_INVERTER and (eid := o.get(CONF_MODE)):
            st = self.hass.states.get(eid)
            if st and st.state not in ("unavailable", "unknown") and not st.state.lower().startswith("normal") and held(eid):
                name = o.get(CONF_NAME_BATTERY) or "The battery"
                out.append(f"{name} is in {st.state} mode, not following its own schedule")
        # two sensors that look like the same thing but disagree for a while: say which, with the numbers
        states = list(self.hass.states.async_all("sensor"))
        names = {st.entity_id: st.attributes.get("friendly_name", st.entity_id) for st in states}
        for item in sensor_check.disagreements(states, o, skip=tuple(ignore)):
            if held(f"rival:{item[2]}:{item[3]}"):
                out.append(sensor_check.describe(item, names))
        for gone in set(self._watch_since) - watching:
            del self._watch_since[gone]
        return out

    def _clock_watch(self, ignore: set[str]) -> list[str]:
        """Rules that depend on the time of day: battery before the peak, the car overnight, the internet link."""
        o, out = self.opts, []
        local = dt_util.now()
        hour = local.hour + local.minute / 60

        def number(eid: str | None) -> float | None:
            st = self.hass.states.get(eid) if eid else None
            try:
                return float(st.state) if st is not None else None
            except ValueError:
                return None

        soc = number(o.get(CONF_SOC)) if o.get(CONF_SOC) not in ignore else None
        if (text := watch_rules.battery_before_peak(soc, hour, hour_of(o[CONF_PEAK_START]), float(o.get(CONF_PEAK_READY) or 0))):
            out.append(text)
        plug = self.hass.states.get(o.get(CONF_EV_PLUG) or "")
        plugged = None if plug is None or plug.state in ("unavailable", "unknown") else plug.state == "on"
        if (text := watch_rules.ev_not_plugged(plugged, hour, number(o.get(CONF_EV_SOC)), number(o.get(CONF_EV_TARGET)) or 80.0)):
            out.append(text)
        links = [
            (s.entity_id, s.attributes.get("friendly_name", s.entity_id), s.state, s.attributes.get("device_class"))
            for s in self.hass.states.async_all("binary_sensor") if s.entity_id not in ignore
        ]
        if (text := watch_rules.link_down(links)):
            out.append(text)
        return out

    async def run_health(self) -> list[str]:
        issues: list[str] = []
        ignore = set(self.opts.get(CONF_HEALTH_IGNORE) or [])
        for state in self.hass.states.async_all():
            if state.entity_id in ignore:
                continue
            domain = state.domain
            name = state.attributes.get("friendly_name", state.entity_id)
            dc = state.attributes.get("device_class")
            if domain == "binary_sensor" and dc == "battery" and state.state == "on":
                issues.append(f"{name} has a low battery")
            elif (domain == "sensor" and dc == "battery" and state.attributes.get("unit_of_measurement") == "%"
                  and not NOT_A_BATTERY.search(f"{state.entity_id} {name}")):
                try:
                    if float(state.state) < LOW_BATTERY:
                        label = re.sub(r"(\s*battery( level)?)+\s*$", "", name, flags=re.I) or name
                        issues.append(f"{label} battery at {float(state.state):.0f}%")
                except ValueError:
                    pass
            elif domain == "update" and state.state == "on":
                issues.append(f"Update available for {name}")
        now = dt_util.utcnow()
        offline: list[str] = []
        seen: set[str] = set()
        for s in self.hass.states.async_all(("light", "switch", "climate", "lock", "cover")):
            if s.state != "unavailable" or s.entity_id in ignore:
                continue
            seen.add(s.entity_id)
            since = self._offline_since.setdefault(s.entity_id, now)
            if now - since >= OFFLINE_AFTER:
                offline.append(s.attributes.get("friendly_name", s.entity_id))
        for gone in set(self._offline_since) - seen:
            del self._offline_since[gone]
        if offline:
            offline.sort()
            if len(offline) <= 3:
                issues.append(f"{', '.join(offline)} {'is' if len(offline) == 1 else 'are'} offline")
            else:
                issues.append(f"{len(offline)} devices are offline: {', '.join(offline[:3])} and {len(offline) - 3} more")
        issues += self._clock_watch(ignore)
        issues += sensor_health.problems({s.entity_id: s for s in self.hass.states.async_all("sensor")}, self.opts, now, ignore)
        watch = self._energy_watch(now)
        issues += watch
        self._sync_repairs(watch)
        issues += self.household.issues()
        self.health = sorted(issues)
        # Compare without numbers so "battery at 12%" then "battery at 11%" is one issue, not a new alert each run.
        key = lambda i: re.sub(r"\d+(\.\d+)?", "#", i)
        current = {key(i): i for i in issues if "Update available" not in i}
        fresh = {txt for k, txt in current.items() if k not in self._known_issues}
        self._known_issues = set(current)
        if fresh and self.opts.get(CONF_HEALTH_PUSH):
            await self.speaker.push("; ".join(sorted(fresh)), title="Hearth house health")
        self.notify_update()
        return self.health

    # ---- briefing -------------------------------------------------------
    def briefing_text(self) -> str:
        return self.briefing.build()

    # ---- voice activity -------------------------------------------------
    def _track_voice(self) -> None:
        ids = [s.entity_id for s in self.hass.states.async_all("assist_satellite")]
        if ids:
            self._unsubs.append(async_track_state_change_event(self.hass, ids, self._on_voice))

    @callback
    def _on_voice(self, event: Event) -> None:
        new = event.data.get("new_state")
        if new is not None and new.state in VOICE_STATES:
            self.speaker.note_voice(new.entity_id)
