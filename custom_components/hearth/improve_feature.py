"""Hearth reviews itself every night from hearth.db: plan accuracy, the full-by-17:00 goal, how rules fared, its own health.

It scores plans, writes plain lessons, and tells the owner once per new lesson. It changes no setting and sends no
command to the battery or the car; fixing what a lesson points at stays a tap-to-apply proposal or the job of the
learners that already adjust themselves (solar correction, battery calibration)."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any

from homeassistant.helpers.event import async_call_later, async_track_time_change
from homeassistant.util import dt as dt_util

from . import improve
from .feature import Feature

_LOGGER = logging.getLogger(__name__)
LOOK_BACK_DAYS = 16


class Improve(Feature):
    name = "improve"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.found: list[dict[str, Any]] = []
        self.told: list[str] = []
        self.at = ""
        self.scored = 0
        self.summary: dict[str, Any] = {}

    def load(self, data: dict[str, Any] | None) -> None:
        d = data or {}
        self.found, self.told = list(d.get("found") or []), list(d.get("told") or [])[-60:]
        self.at, self.scored, self.summary = str(d.get("at") or ""), int(d.get("scored") or 0), dict(d.get("summary") or {})

    def dump(self) -> dict[str, Any]:
        return {"found": self.found, "told": self.told, "at": self.at, "scored": self.scored, "summary": self.summary}

    async def start(self) -> None:
        self._unsubs.append(async_call_later(self.hass, 900, self.review))
        self._unsubs.append(async_track_time_change(self.hass, self.review, hour=3, minute=40, second=15))

    async def review(self, _now: datetime | None = None) -> None:
        if not self.brain.database._ready:
            return
        try:
            await self._review()
        except Exception:
            _LOGGER.warning("Hearth's nightly self-review failed", exc_info=True)

    async def _review(self) -> None:
        db, now = self.brain.database.db, dt_util.now()
        since = int((now - timedelta(days=LOOK_BACK_DAYS)).timestamp())
        since_iso = (now - timedelta(days=LOOK_BACK_DAYS)).isoformat()

        def gather() -> tuple[dict[int, float], list[dict[str, Any]], list[dict[str, Any]], dict[int, list[dict[str, Any]]]]:
            hours = {r["ts"]: r["soc"] for r in db.pull("SELECT ts, soc FROM reading WHERE res = 'hour' AND ts >= ?", (since,))}
            plans = db.pull("SELECT id, made_at FROM plan WHERE made_at >= ? ORDER BY made_at", (since_iso,))
            decisions = db.pull("SELECT rule, carried_out FROM decision WHERE at >= ?", (since_iso,))
            slots: dict[int, list[dict[str, Any]]] = {p["id"]: [] for p in plans}
            for r in db.pull("SELECT plan_id, starts_at, soc FROM plan_slot WHERE plan_id IN (SELECT id FROM plan WHERE made_at >= ?)", (since_iso,)):
                if r["plan_id"] in slots:
                    slots[r["plan_id"]].append(r)
            return hours, plans, decisions, slots

        async with self.brain.database._lock:   # the five-minute writer waits here instead of timing out on the file
            hours, plans, decisions, slots = await self.hass.async_add_executor_job(gather)
            errors, scores = [], []
            for p in plans:
                err = improve.soc_error(slots[p["id"]], hours)
                if err:
                    errors.append(err)
                    scores.append((improve.plan_score(err["mae"]), p["id"]))
            if scores:
                await self.hass.async_add_executor_job(db.score_plans, scores)
        full = improve.full_by_evening(hours, now.tzinfo or dt_util.get_default_time_zone(), 14, now)
        rules = improve.rule_outcomes(decisions)
        health = []
        if self.brain.appwrite.configured() and self.brain.appwrite_log.error:
            health.append("Hearth's database in Appwrite could not be updated: " + self.brain.appwrite_log.error)
        if self.brain.database.fails >= 3:
            health.append("hearth.db could not be written: " + self.brain.database.error)
        self.found = improve.lessons(errors, full, rules, health)
        self.scored += len(scores)
        self.at = now.isoformat(timespec="seconds")
        self.summary = {"plans": len(errors), "mae": round(sum(e["mae"] for e in errors) / len(errors), 1) if errors else None,
                        "full_by_17": full, "rules": rules}
        for lesson in self.found:
            if lesson["id"] not in self.told:
                self.told.append(lesson["id"])
                self.brain.log("improve", lesson["text"])
        self.brain.save()

    def status(self) -> dict[str, Any]:
        return {"at": self.at, "found": self.found, "scored": self.scored, **self.summary}
