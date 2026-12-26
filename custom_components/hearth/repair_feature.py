"""The orb looks after its own system: watches every integration, link and setting, mends what is safe, and asks about the rest.

Mended without asking (each one reversible and logged): reload an integration that went completely silent, read a
stand-in sensor while an energy sensor is dead, and follow Hearth's own renamed entities in Hearth's own settings.
Rates set themselves (rates_feature: tariff sensors, then a saved copy). Everything else that changes saved settings, dashboards or the voice assistant is a proposal a person taps.
Never: battery or car commands, passwords and keys, deleting anything, or editing code."""

from __future__ import annotations

import logging
import re
from collections import deque
from copy import deepcopy
from datetime import datetime, timedelta
from typing import Any

from homeassistant.config_entries import SOURCE_REAUTH, ConfigEntryState
from homeassistant.core import CoreState
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.util import dt as dt_util

from . import repair, sensor_check
from .const import CONF_HEALTH_IGNORE, CONF_MODE, CONF_SOC, CONF_ST_BATT, CONF_ST_GRID, CONF_ST_PV, CONF_SUPPLY, DOMAIN
from .discovery import CAR, RULES, _ok
from .feature import Feature

_LOGGER = logging.getLogger(__name__)
TICK = timedelta(minutes=1)
SCAN_EVERY = timedelta(minutes=15)
SETTLE = timedelta(minutes=5)       # after a start other integrations are still coming up: judge nothing yet
DEAD_FOR = timedelta(minutes=3)     # an energy sensor silent this long gets a stand-in
SILENT_FOR = timedelta(minutes=10)  # an integration silent this long gets a reload
BACK_FOR = timedelta(minutes=5)     # and the real sensor must be back this long before it is trusted again
HISTORY_DAYS = 120
ROLES = {CONF_ST_PV: "Solar power", CONF_ST_GRID: "Grid power", CONF_ST_BATT: "Battery power", CONF_SOC: "Battery level"}
# Reloading these would take the whole house's lights, locks or phones down with them.
HANDS_OFF = {DOMAIN, "ampx", "hacs", "hassio", "cloud", "mobile_app", "zha", "zwave_js", "mqtt", "matter", "thread", "otbr", "homekit",
             "homekit_controller", "bluetooth", "esphome", "backup", "recorder", "sun", "group", "template", "google_assistant", "alexa"}
GONE = ("unavailable", "unknown")
RATE_SENSORS = {"import": ("sensor.hearth_import_rate", "sensor.ampx_import_rate", "sensor.cortex_import_rate"),
                "feed": ("sensor.hearth_feed_in_rate", "sensor.ampx_feed_in_rate", "sensor.cortex_feed_in_rate")}


class Repair(Feature):
    name = "repair"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.log: deque[dict[str, Any]] = deque(maxlen=40)
        self.items: dict[str, dict[str, Any]] = {}       # what is wrong now, by id
        self.dismissed: set[str] = set()
        self.told: set[str] = set()
        self.tallies: dict[str, dict[str, list[int]]] = {}
        self.snap: dict[str, Any] = {}
        self.undo: dict[str, Any] | None = None          # the last dashboard change, so it can be put back
        self.standing: dict[str, dict[str, str]] = {}    # option key -> {"was", "now"}; lives in memory only
        self.checked: dict[str, Any] = {}
        self._reloads: dict[str, dict[str, Any]] = {}
        self._since: dict[str, datetime] = {}
        self._notes: list[str] = []
        self._ready_at: datetime | None = None
        self._scan_at: datetime | None = None
        self._busy = False

    # ---- storage ------------------------------------------------------------------
    def load(self, data: dict[str, Any] | None) -> None:
        d = data or {}
        self.log.extend(d.get("log") or [])
        self.dismissed, self.told = set(d.get("dismissed") or []), set(d.get("told") or [])
        self.tallies, self.snap, self.undo = dict(d.get("tallies") or {}), dict(d.get("snap") or {}), d.get("undo")

    def dump(self) -> dict[str, Any]:
        return {"log": list(self.log), "dismissed": sorted(self.dismissed), "told": sorted(self.told), "tallies": self.tallies,
                "snap": self.snap, "undo": self.undo}

    async def start(self) -> None:
        self._unsubs.append(async_track_time_interval(self.hass, self._tick, TICK))

    # ---- the loop -----------------------------------------------------------------
    async def _tick(self, _now: datetime) -> None:
        now = dt_util.utcnow()
        if self.hass.state is not CoreState.running:
            return
        self._ready_at = self._ready_at or now + SETTLE
        if now < self._ready_at or self._busy:
            return
        self._busy = True
        try:
            self.watch_sensors(now)
            if self._scan_at is None or now - self._scan_at >= SCAN_EVERY:
                await self.scan(now)
        except Exception:
            _LOGGER.exception("The repair check failed")
        finally:
            self._busy = False
        await self._tell()

    async def scan(self, now: datetime | None = None) -> None:
        now = now or dt_util.utcnow()
        self._scan_at = now
        found: dict[str, dict[str, Any]] = {}
        for check in (self._integrations, self._own_links, self._outside_links, self._voice, self._rates, self._settings, self._storage):
            try:
                for item in await check(now):
                    found[item["id"]] = item
            except Exception:
                _LOGGER.warning("Repair check %s failed", check.__name__, exc_info=True)
                found.update({k: v for k, v in self.items.items() if v.get("from") == check.__name__})  # not checked is not fixed
        for gone in set(self.items) - set(found):
            if gone not in self.dismissed:
                self._note("fixed", f"{self.items[gone]['title']}: cleared", tell=gone in self.told)
            self.told.discard(gone)
        self.dismissed &= set(found)
        self.items = found
        self.checked["at"] = dt_util.now().isoformat(timespec="seconds")
        for item in found.values():
            if item["id"] not in self.told and item["id"] not in self.dismissed and item.get("tell", True):
                self.told.add(item["id"])
                self._notes.append(item["title"])
        self.brain.save()

    def _note(self, kind: str, text: str, tell: bool = False) -> None:
        self.log.appendleft({"at": dt_util.now().isoformat(timespec="seconds"), "kind": kind, "text": text})
        self.brain.log("repair", text)
        if tell:
            self._notes.append(text)

    async def _tell(self) -> None:
        """One message for everything new, not one each."""
        notes, self._notes = self._notes, []
        if not notes:
            return
        more = f" and {len(notes) - 3} more" if len(notes) > 3 else ""
        await self.brain.speaker.push("; ".join(notes[:3]) + more + ". Tap the orb for details.", title="Hearth health repair")

    # ---- energy sensors: compare, stand in, switch back ------------------------------
    def _alive(self, eid: str | None) -> bool:
        st = self.hass.states.get(eid) if eid else None
        return st is not None and st.state not in GONE

    def _value(self, key: str, st: Any) -> float | None:
        if key != CONF_SOC:
            return sensor_check.kw(st)
        try:
            return float(st.state)
        except (AttributeError, TypeError, ValueError):
            return None

    def _twins(self, key: str, chosen: str) -> dict[str, float]:
        """Other live sensors that could be reading the same thing."""
        ev = str(self.brain.opts.get("ev_name") or "").strip().lower()
        ignore = set(self.brain.opts.get(CONF_HEALTH_IGNORE) or [])
        out = {}
        for st in self.hass.states.async_all("sensor"):
            if st.entity_id == chosen or st.entity_id in ignore or st.entity_id.startswith("sensor.hearth_"):
                continue
            ent = sensor_check._ent(st)
            if not _ok(ent, RULES[key]) or re.search(CAR, ent.text) or (ev and ev in ent.text):
                continue
            if (value := self._value(key, st)) is not None:
                out[st.entity_id] = value
        return out

    def watch_sensors(self, now: datetime) -> None:
        for key, label in ROLES.items():
            stand = self.standing.get(key)
            real = stand["was"] if stand else self.brain.opts.get(key)
            if not real or "placeholder" in real:
                continue
            alive = self._alive(real)
            mark = f"{key}:{alive}"
            self._since.pop(f"{key}:{not alive}", None)
            held = now - self._since.setdefault(mark, now)
            if alive:
                if stand and held >= BACK_FOR:
                    self.brain.opts[key] = real
                    del self.standing[key]
                    self._note("fixed", f"{label}: {self._name(real)} is back, reading it again", tell=True)
                elif not stand:
                    self._compare(key, real)
                continue
            if stand and self._alive(stand["now"]):
                continue
            if held < DEAD_FOR:
                continue
            twins = self._twins(key, real)
            other = repair.stand_in(self.tallies.get(f"{key}|{real}", {}), set(twins))
            if other:
                self.standing[key] = {"was": real, "now": other}
                self.brain.opts[key] = other  # in memory only: the saved choice stays, and a restart returns to it
                self._note("fixed", f"{label}: {self._name(real)} stopped, reading {self._name(other)} for now", tell=not stand)
                self.brain.refresh()
            elif stand:
                self.brain.opts[key] = real
                del self.standing[key]

    def _compare(self, key: str, chosen: str) -> None:
        value = self._value(key, self.hass.states.get(chosen))
        if value is None:
            return
        rows = self.tallies.setdefault(f"{key}|{chosen}", {})
        for eid, other in self._twins(key, chosen).items():
            same = repair.agrees(value, other, percent=key == CONF_SOC)
            if same is not None:
                rows[eid] = repair.tally(rows.get(eid), same)

    def _name(self, eid: str) -> str:
        st = self.hass.states.get(eid)
        return str(st.attributes.get("friendly_name") or eid) if st else eid

    # ---- integrations -------------------------------------------------------------
    async def _integrations(self, now: datetime) -> list[dict[str, Any]]:
        reg = er.async_get(self.hass)
        groups: dict[str, list[str]] = {}
        for ent in reg.entities.values():
            if ent.config_entry_id and not ent.disabled_by and (st := self.hass.states.get(ent.entity_id)):
                groups.setdefault(ent.config_entry_id, []).append(st.state)
        used = {reg.entities[e].config_entry_id for e in self._own() if e in reg.entities}
        reauth = {f["context"].get("entry_id") for f in self.hass.config_entries.flow.async_progress()
                  if f["context"].get("source") == SOURCE_REAUTH}
        self.checked.update(entities=len(self.hass.states.async_entity_ids()), integrations=len(groups))
        mode = self.hass.states.get(self.brain.opts.get(CONF_MODE) or "")
        battery_busy = mode is not None and mode.state not in GONE and not mode.state.lower().startswith("normal")
        out, quiet = [], []
        for entry in self.hass.config_entries.async_entries():
            eid, name = entry.entry_id, entry.title or entry.domain
            if entry.disabled_by or entry.domain == DOMAIN:
                continue
            ours = eid in used
            item = {"id": f"int:{eid}", "from": "_integrations", "kind": "integration", "tell": ours}
            if eid in reauth:
                out.append({**item, "title": f"{name} needs you to sign in again", "tell": True,
                            "text": "Home Assistant has a sign-in waiting. Only you can enter it.", "link": "/config/integrations/dashboard"})
                continue
            broken = entry.state is ConfigEntryState.SETUP_ERROR
            silent = entry.state is ConfigEntryState.LOADED and repair.dead(groups.get(eid, []))
            if not broken and not silent:
                self._since.pop(eid, None)
                done = self._reloads.pop(eid, None)
                if done and entry.state is ConfigEntryState.LOADED:
                    if ours or now.timestamp() - done["last"] < 300:  # a TV switched on hours later was not a repair
                        self._note("fixed", f"{name} is working again", tell=item["id"] in self.told)
                elif done:
                    self._reloads[eid] = done
                continue
            if now - self._since.setdefault(eid, now) < SILENT_FOR:
                continue
            row = self._reloads.setdefault(eid, {"tries": 0, "last": 0.0})
            held = entry.domain in HANDS_OFF or (battery_busy and ours)
            if not ours and not broken:
                quiet.append(name)  # a TV or printer that is off looks just like this: one try, and no fuss
                held = held or row["tries"] >= 1
            if not held and repair.reload_due(row["tries"], row["last"], now.timestamp()):
                row["tries"], row["last"] = row["tries"] + 1, now.timestamp()
                if ours or broken:
                    self._note("try", f"{name} went silent: reloading it (try {row['tries']} of {len(repair.RETRY_MINUTES)})")
                self.hass.async_create_task(self._reload(eid, name))
            gave_up = row["tries"] >= len(repair.RETRY_MINUTES)
            if ours or broken:
                why = ("Reloading this one would disturb the rest of the house, so Hearth leaves it to you." if entry.domain in HANDS_OFF
                       else "Hearth waits until the battery is back in Normal before touching it." if held
                       else "Reloading did not help. Check the device, its network or the account." if gave_up else "Reloading it now.")
                out.append({**item, "tell": ours and (held or gave_up), "title": f"{name} is not responding", "text": why,
                            "link": f"/config/integrations/integration/{entry.domain}"})
        self.checked["quiet"] = sorted(quiet)[:8]
        return out

    async def _reload(self, entry_id: str, name: str) -> None:
        try:
            await self.hass.config_entries.async_reload(entry_id)
        except Exception as err:  # an integration may raise anything here
            self._note("failed", f"{name} could not be reloaded: {type(err).__name__}")

    # ---- links --------------------------------------------------------------------
    def _known(self) -> set[str]:
        return set(self.hass.states.async_entity_ids()) | set(er.async_get(self.hass).entities)

    def _own(self) -> set[str]:
        """Every entity Hearth's saved setup and tiles point to."""
        return {e for e in repair.links({"o": {**self.brain.entry.data, **self.brain.entry.options}, "u": self.brain.ui})
                if "placeholder" not in e}

    async def _own_links(self, _now: datetime) -> list[dict[str, Any]]:
        known, entry = self._known(), self.brain.entry
        own = self._own()
        missing = own - known - set(self.brain.opts.get(CONF_HEALTH_IGNORE) or [])
        self.checked["links"] = len(own)
        sure = {m: n for m in missing if (n := repair.renamed(m, known))}
        if sure:
            self.brain.ui = repair.swap(self.brain.ui, sure)
            self._note("fixed", f"Followed {len(sure)} renamed Hearth {'entity' if len(sure) == 1 else 'entities'} in the settings", tell=True)
            self.brain.save()
            options, data = repair.swap(dict(entry.options), sure), repair.swap(dict(entry.data), sure)
            if options != dict(entry.options) or data != dict(entry.data):
                self.hass.config_entries.async_update_entry(entry, options=options, data=data)  # reloads Hearth
        out = []
        for eid in sorted(missing - set(sure)):
            guess = repair.lookalike(eid, known)
            out.append({"id": f"own:{eid}", "from": "_own_links", "kind": "own_link", "title": f"Hearth is set to use {eid}, which is gone",
                        "text": f"{self._name(guess)} ({guess}) looks like the same thing." if guess else "Pick another sensor in Hearth setup.",
                        **({"names": {eid: guess}, "button": "Use it"} if guess else {"link": f"/config/integrations/integration/{DOMAIN}"})})
        return out

    async def _dashboards(self) -> list[tuple[str, Any, dict[str, Any]]]:
        """(name, dashboard, config) of every dashboard that is stored in Home Assistant rather than in YAML files."""
        from homeassistant.components.lovelace.const import LOVELACE_DATA, MODE_STORAGE

        data = self.hass.data.get(LOVELACE_DATA)
        out = []
        for path, board in (data.dashboards if data else {}).items():
            if board is None or board.mode != MODE_STORAGE:
                continue
            try:
                config = await board.async_load(False)
            except HomeAssistantError:
                continue  # never edited: Home Assistant builds it itself
            out.append((path or "lovelace", board, config))
        return out

    async def _outside_links(self, _now: datetime) -> list[dict[str, Any]]:
        known, out, count = self._known(), [], 0
        for path, _board, config in await self._dashboards():
            found = repair.links(config)
            count += len(found)
            missing = sorted(found - known)
            if not missing:
                continue
            names = {m: n for m in missing if (n := repair.renamed(m, known) or repair.lookalike(m, known))}
            text = ", ".join(f"{m} → {names[m]}" if m in names else m for m in missing[:4]) + (f" and {len(missing) - 4} more" if len(missing) > 4 else "")
            out.append({"id": f"dash:{path}", "from": "_outside_links", "kind": "dashboard", "path": path, "names": names, "text": text,
                        "title": f"Dashboard {path} points to {len(missing)} missing {'entity' if len(missing) == 1 else 'entities'}",
                        "link": f"/{path}", **({"button": f"Fix {len(names)} {'link' if len(names) == 1 else 'links'}"} if names else {})})
        for domain in ("automation", "script"):
            if self.hass.data.get(domain) is None:
                continue
            module = __import__(f"homeassistant.components.{domain}", fromlist=["x"])
            for eid in self.hass.states.async_entity_ids(domain):
                found = {e for e in getattr(module, f"entities_in_{domain}")(self.hass, eid) if repair.ENTITY.match(e)}
                count += len(found)
                if missing := sorted(found - known):
                    names = {m: n for m in missing if (n := repair.renamed(m, known) or repair.lookalike(m, known))}
                    out.append({"id": f"auto:{eid}", "from": "_outside_links", "kind": "automation", "link": f"/config/{domain}/dashboard",
                                "title": f"{self._name(eid)} uses {missing[0]}{f' and {len(missing) - 1} more' if len(missing) > 1 else ''}, which is gone",
                                "text": "Change it to " + ", ".join(names.values()) + " in the editor." if names else "Open it and pick another entity."})
        self.checked["links"] = self.checked.get("links", 0) + count
        return out

    async def _voice(self, _now: datetime) -> list[dict[str, Any]]:
        if "assist_pipeline" not in self.hass.config.components:
            return []
        from homeassistant.components import conversation
        from homeassistant.components.assist_pipeline import async_get_pipelines

        out, agent = [], self.brain.agent_id()
        for p in async_get_pipelines(self.hass):
            if conversation.async_get_agent_info(self.hass, p.conversation_engine) is not None:
                continue
            good = agent and conversation.async_get_agent_info(self.hass, agent) is not None
            out.append({"id": f"voice:{p.id}", "from": "_voice", "kind": "voice", "pipeline": p.id, "agent": agent if good else None,
                        "title": f"Voice assistant {p.name} has no working brain", "link": "/config/voice-assistants/assistants",
                        "text": f"{p.conversation_engine} is gone. " + (f"Hearth's assistant is {self._name(agent)}." if good else "Pick another one."),
                        **({"button": "Use Hearth's assistant"} if good else {})})
        return out

    # ---- rates and settings ---------------------------------------------------------
    async def _rates(self, _now: datetime) -> list[dict[str, Any]]:
        if left := repair.left_examples(self.brain.opts):
            found = {k: v for k, v in (await self._old_rates()).items() if k in left}
            names = ", ".join(f"{repair.RATE_NAMES[k]} {float(self.brain.opts[k]):g}c" for k in left)
            item = {"id": f"rates:{','.join(left)}", "from": "_rates", "kind": "rates", "title": "Some prices are still Hearth's examples",
                    "text": f"Still at the example value: {names}. Check them against your bill, or tap Ignore if they are right.",
                    "link": f"/config/integrations/integration/{DOMAIN}"}
            if found:
                item |= {"rates": found, "button": "Use my old rates", "text": f"{item['text']} Your price history says {repair.rates_text(found)}."}
            return [item]
        if not repair.example_rates(self.brain.opts):
            return []
        held = self.items.get("rates") or {}
        saved = None if held.get("rates") else await self.brain.backup.old_rates()
        rates, where = (held["rates"], held["where"]) if held.get("rates") else (saved[0], f"the backup of {saved[1]}") if saved else (
            await self._old_rates(), "your price history")
        base = {"id": "rates", "from": "_rates", "kind": "rates", "title": "Prices shown are examples, not your plan"}
        if not rates:
            return [{**base, "text": "Enter the rates from your bill once in Hearth setup. Every price, plan and saving uses them.",
                     "link": f"/config/integrations/integration/{DOMAIN}"}]
        supply = "" if CONF_SUPPLY in rates else " The daily supply charge has to be typed in."
        return [{**base, "rates": rates, "where": where, "button": "Use my old rates",
                 "text": f"Found in {where}: {repair.rates_text(rates)}. Check them against your bill.{supply}"}]

    async def _old_rates(self) -> dict[str, float]:
        if "recorder" not in self.hass.config.components:
            return {}
        from homeassistant.components.recorder import get_instance
        from homeassistant.components.recorder.statistics import statistics_during_period

        ids = {e for group in RATE_SENSORS.values() for e in group}
        stats = await get_instance(self.hass).async_add_executor_job(
            statistics_during_period, self.hass, dt_util.utcnow() - timedelta(days=HISTORY_DAYS), None, ids, "hour", None, {"mean"})

        def rows(group: str) -> list[tuple[datetime, float]]:
            return [(dt_util.as_local(dt_util.utc_from_timestamp(r["start"])), float(r["mean"]))
                    for e in RATE_SENSORS[group] for r in stats.get(e, []) if r.get("mean") is not None]

        return repair.recover_rates(rows("import"), rows("feed"), self.brain.energy.plan(), self.brain.energy.is_holiday)

    async def _settings(self, _now: datetime) -> list[dict[str, Any]]:
        options = {**self.brain.entry.data, **self.brain.entry.options}
        lost = repair.lost_settings(self.snap.get("options") or {}, options)
        if lost and "settings" not in self.dismissed:
            return [{"id": "settings", "from": "_settings", "kind": "settings", "lost": lost, "button": "Put them back",
                     "title": f"{len(lost)} Hearth settings went missing at once",
                     "text": f"The copy from {self.snap.get('day')} still has them: {', '.join(k.replace('_', ' ') for k in list(lost)[:5])}."}]
        today = dt_util.now().date().isoformat()
        if self.snap.get("day") != today:
            self.snap = {"day": today, "options": repair.snapshot(options)}
        return []

    async def _storage(self, _now: datetime) -> list[dict[str, Any]]:
        out = []
        if late := self.brain.appwrite.overdue():
            out.append({"id": "appwrite_copy", "from": "_storage", "kind": "storage", "title": "No copy has reached Appwrite for days", "text": late})
        if not (error := self.brain.database.status()["error"]):
            return out
        return [*out, {"id": "database", "from": "_storage", "kind": "storage", "title": "Hearth's database can't be written",
                 "text": f"{error}. Nothing is lost: the older files still hold everything. Check the free disk space."}]

    # ---- what a person can tap ------------------------------------------------------
    async def apply(self, item_id: str) -> str:
        """Carry out one proposal exactly as it was shown. Returns what was done."""
        item = self.items.get(item_id)
        if item is None or not item.get("button"):
            raise HomeAssistantError("That fix is no longer needed")
        kind, entry = item["kind"], self.brain.entry
        changes: dict[str, Any] | None = None
        if kind == "rates":
            changes, done = item["rates"], f"Rates set: {repair.rates_text(item['rates'])}"
        elif kind == "settings":
            changes, done = item["lost"], f"Put back {len(item['lost'])} settings"
        elif kind == "own_link":
            changes, done = repair.swap(dict(entry.options), item["names"]), "Now using " + ", ".join(item["names"].values())
            self.brain.ui = repair.swap(self.brain.ui, item["names"])
            if (data := repair.swap(dict(entry.data), item["names"])) != dict(entry.data):
                changes = {**{k: v for k, v in data.items() if v != entry.data[k] and k not in entry.options}, **changes}
        elif kind == "dashboard":
            done = await self._fix_dashboard(item)
        elif kind == "voice":
            from homeassistant.components.assist_pipeline import async_get_pipeline, async_update_pipeline
            await async_update_pipeline(self.hass, async_get_pipeline(self.hass, item["pipeline"]), conversation_engine=item["agent"])
            done = "The voice assistant uses Hearth's assistant again"
        else:
            raise HomeAssistantError("Only you can fix this one")
        self.items.pop(item_id)
        self.told.discard(item_id)
        self._note("fixed", done)
        self.brain.save()
        if changes is not None:
            self.hass.config_entries.async_update_entry(entry, options={**entry.options, **changes})  # reloads Hearth
        return done

    async def _fix_dashboard(self, item: dict[str, Any]) -> str:
        for path, board, config in await self._dashboards():
            if path == item["path"]:
                before = deepcopy(config)
                after = repair.swap(before, item["names"])
                await board.async_save(after)
                self.undo = {"path": path, "before": before, "after": after}
                return f"Fixed {len(item['names'])} links on dashboard {path}"
        raise HomeAssistantError("That dashboard is gone")

    async def undo_last(self) -> str:
        """Put the last dashboard change back, unless somebody has edited the dashboard since."""
        if not self.undo:
            raise HomeAssistantError("Nothing to undo")
        for path, board, config in await self._dashboards():
            if path == self.undo["path"]:
                if config != self.undo["after"]:
                    raise HomeAssistantError("The dashboard was edited since, so it was left alone")
                await board.async_save(self.undo["before"])
                self.undo = None
                self._note("undone", f"Dashboard {path} is back as it was")
                self.brain.save()
                return f"Dashboard {path} is back as it was"
        raise HomeAssistantError("That dashboard is gone")

    def dismiss(self, item_id: str) -> None:
        if item_id in self.items:
            self.dismissed.add(item_id)
            self.brain.save()

    # ---- for the panel and the assistant ----------------------------------------------
    def status(self) -> dict[str, Any]:
        shown = [{k: i[k] for k in ("id", "kind", "title", "text", "button", "link") if i.get(k)}
                 for i in self.items.values() if i["id"] not in self.dismissed]
        shown.sort(key=lambda i: (i["kind"] not in ("rates", "settings", "integration"), "button" not in i, i["title"]))
        working = bool(self.standing)
        return {"state": "attention" if shown else "working" if working else "ok", "items": shown[:20], "total": len(shown),
                "log": list(self.log)[:12], "undo": bool(self.undo), "checked": dict(self.checked),
                "standing": [{"label": ROLES[k], "was": self._name(v["was"]), "now": self._name(v["now"])} for k, v in self.standing.items()]}

    def brief(self) -> str:
        """A few plain lines for the assistant, so "what is wrong?" gets a true answer."""
        st = self.status()
        lines = [f"- {i['title']}. {i['text']}" for i in st["items"][:6]] + [f"- {s['label']} reads {s['now']} while {s['was']} is down" for s in st["standing"]]
        lines += [f"- done {r['at'][5:16].replace('T', ' ')}: {r['text']}" for r in st["log"][:4]]
        return "System repair (you cannot apply fixes; the person taps them on the orb):\n" + ("\n".join(lines) or "- nothing wrong found")
