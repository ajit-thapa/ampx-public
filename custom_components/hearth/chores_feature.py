"""Chores for the home: ticked on screen, by an NFC tag or button, or by an appliance finishing.

A tag or button needs no setup in Hearth: name it in Home Assistant like the chore ("Make bed").
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from homeassistant.core import Event, callback
from homeassistant.util import dt as dt_util

from . import chores
from .feature import Feature

PRESSED = ("tag.", "event.", "button.", "input_button.")  # their state is the time they were last used
FRESH = timedelta(minutes=2)
SPARE_KW = 1.5


class Chores(Feature):
    name = "chores"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.done: dict[str, dict[str, str]] = {}
        self.told = ""  # the week whose goal was already announced

    def load(self, data: dict[str, Any] | None) -> None:
        data = data or {}
        self.done = {d: dict(v) for d, v in (data.get("done") or {}).items() if isinstance(v, dict)}
        self.told = str(data.get("told") or "")

    def dump(self) -> dict[str, Any]:
        return {"done": self.done, "told": self.told}

    @property
    def cfg(self) -> dict[str, Any]:
        return self.brain.ui.get("chores") or {}

    def list(self) -> list[dict[str, Any]]:
        return chores.parse(self.cfg.get("list"))

    def status(self) -> dict[str, Any]:
        items = self.list()
        out = chores.status(items, self.done, dt_util.now().date(), self.cfg.get("goal"))
        if any(i["appliance"] and not i["done"] for i in out["items"]):
            running = {a["name"] for a in self.brain.household.appliances() if a["running"]}
            spare = -self.brain.live_flows()["grid"] >= SPARE_KW  # really going to the grid now
            for i in out["items"]:
                if i["appliance"] and not i["done"]:
                    i["hint"] = "running" if i["appliance"] in running else "solar" if spare else None
        names = {i["id"] for i in items}
        # the tags and buttons named like a chore, so a screen can show a scan at once
        out["tags"] = sorted(st.entity_id for st in self.hass.states.async_all() if st.entity_id.startswith(PRESSED)
                             and chores.key(st.name) in names) if names else []
        return {**out, "who": str(self.cfg.get("who") or ""), "reward": str(self.cfg.get("reward") or "")}

    async def start(self) -> None:
        @callback
        def wanted(data) -> bool:
            return data["entity_id"].startswith(PRESSED)

        self._unsubs.append(self.hass.bus.async_listen("state_changed", self._pressed, event_filter=wanted))

    async def _pressed(self, event: Event) -> None:
        old, new = event.data.get("old_state"), event.data.get("new_state")
        if new is None or old is None or old.state == new.state:
            return
        when = dt_util.parse_datetime(new.state)
        # a restart or a returning device brings back an old press; only one from just now counts
        if when is None or abs(dt_util.utcnow() - dt_util.as_utc(when)) > FRESH:
            return
        name = chores.key(new.name)
        if any(c["id"] == name for c in self.list()):
            await self.tick(name, how="tag")

    async def appliance_done(self, label: str) -> None:
        for c in self.list():
            if c["appliance"] == label:
                await self.tick(c["id"], how=chores.AUTO)

    async def tick(self, chore_id: str, done: bool = True, how: str = "screen") -> bool:
        """Tick or untick one of today's chores. False when it is not on today's list."""
        today = dt_util.now().date()
        items = self.list()
        if not any(c["id"] == chore_id and today.weekday() in c["days"] for c in items):
            return False
        day = self.done.setdefault(today.isoformat(), {})
        if done == (chore_id in day):
            return True
        if done:
            day[chore_id] = how
        else:
            day.pop(chore_id)
        self.done = chores.prune(self.done, today)
        week, target = chores.week_start(today).isoformat(), chores.goal(items, self.cfg.get("goal"))
        reached = done and target > 0 and self.told != week and chores.stars(self.done, today) >= target
        if reached:
            self.told = week
        self.brain.save()
        if reached:
            who, reward = str(self.cfg.get("who") or "").strip(), str(self.cfg.get("reward") or "").strip()
            await self.brain.speaker.push(
                f"{who + ' has' if who else 'All'} {target} stars this week." + (f" Reward: {reward}." if reward else ""),
                title="Star goal reached")
        return True
