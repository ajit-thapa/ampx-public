"""Chores: the one-line list, stars and the weekly goal, tags and buttons, appliances."""

from datetime import date, timedelta

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.hearth import chores

from .test_household import _setup

MON = date(2026, 12, 28)


def test_parse_days_and_repeats():
    got = chores.parse("🛏️ Make bed, Pack bag (Mon-Fri), Bins out (Wed, Sun); Tidy (weekends)\nmake BED, Swim (at 5), , Late (Fri-Mon)")
    assert [(c["name"], c["days"]) for c in got] == [
        ("🛏️ Make bed", chores.ALL), ("Pack bag", (0, 1, 2, 3, 4)), ("Bins out", (2, 6)), ("Tidy", (5, 6)),
        ("Swim (at 5)", chores.ALL), ("Late", (0, 4, 5, 6))]
    assert chores.parse(None) == []


@pytest.mark.parametrize(("name", "label"), [("Dishwasher", "Dishwasher"), ("Run the dishwasher", "Dishwasher"), ("Turn on dryer", "Dryer"),
                                             ("Washing machine", "Washer"), ("Unload dishwasher", None), ("Make bed", None)])
def test_appliance_chores(name, label):
    assert chores.appliance(name) == label


def test_stars_week_and_goal():
    items = chores.parse("Bed, Bag (Mon-Fri), Dishwasher")
    done = {"2026-12-27": {"bed": "tag"}, "2026-12-28": {"bed": "tag", "dishwasher": "auto"}, "2027-01-03": {"bed": "screen"}}
    s = chores.status(items, done, MON)
    assert s["stars"] == 2, "Sunday before is last week; the machine earns none"
    assert s["left"] == 1
    assert s["goal"] == 9  # 70% of 7 + 5
    assert chores.goal(items, "20") == 20
    assert chores.goal(items, "x") == 9
    assert chores.prune({"2020-01-01": {"bed": "tag"}, "2026-12-28": {}}, MON) == {}


async def test_nothing_set_is_empty(hass: HomeAssistant):
    brain, _ = await _setup(hass)
    assert brain.chores.status()["items"] == []
    assert not await brain.chores.tick("bed")


async def test_tag_button_and_goal(hass: HomeAssistant):
    brain, pushes = await _setup(hass)
    brain.ui = {"chores": {"list": "Make bed, Brush teeth", "goal": 2, "who": "Sam", "reward": "park"}}
    now = dt_util.utcnow()
    hass.states.async_set("tag.a", (now - timedelta(days=2)).isoformat(), {"friendly_name": "Make bed"})
    hass.states.async_set("input_button.b", "unknown", {"friendly_name": "Brush teeth"})
    await hass.async_block_till_done()
    hass.states.async_set("tag.a", "unavailable", {"friendly_name": "Make bed"})
    hass.states.async_set("tag.a", (now - timedelta(days=2)).isoformat(), {"friendly_name": "Make bed"})
    await hass.async_block_till_done()
    assert brain.chores.status()["stars"] == 0, "an old scan coming back is not a new one"
    hass.states.async_set("tag.a", now.isoformat(), {"friendly_name": "Make bed"})
    await hass.async_block_till_done()
    assert brain.chores.status()["stars"] == 1
    hass.states.async_set("tag.a", (now + timedelta(seconds=1)).isoformat(), {"friendly_name": "Make bed"})
    hass.states.async_set("input_button.b", now.isoformat(), {"friendly_name": "Brush teeth"})
    await hass.async_block_till_done()
    assert brain.chores.status()["stars"] == 2, "a second scan does not add or undo"
    assert pushes[-1].data["title"] == "⭐ Star goal reached"
    assert pushes[-1].data["message"] == "Sam has 2 stars this week. Reward: park."
    n = len(pushes)
    await brain.chores.tick("make-bed", False)
    await brain.chores.tick("make-bed")
    await hass.async_block_till_done()
    assert len(pushes) == n, "told once a week"
    kept = brain.chores.dump()
    brain.chores.load(kept)
    assert brain.chores.status()["stars"] == 2


async def test_appliance_ticks_itself_and_hints(hass: HomeAssistant, monkeypatch):
    hass.states.async_set("sensor.dishwasher_status", "idle")
    brain, _ = await _setup(hass)
    brain.ui = {"chores": {"list": "Dishwasher, Unload dishwasher"}}
    monkeypatch.setattr(brain, "live_flows", lambda: {"pv": 5.0, "grid": -2.0, "batt": 0.0, "ev": 0.0, "load": 1.0})
    assert [i.get("hint") for i in brain.chores.status()["items"]] == ["solar", None]
    hass.states.async_set("sensor.dishwasher_status", "running")
    assert brain.chores.status()["items"][0]["hint"] == "running"
    await brain.household._finished("Dishwasher")
    s = brain.chores.status()
    assert [i["done"] for i in s["items"]] == [True, False]
    assert s["stars"] == 0


async def test_websocket_tick(hass: HomeAssistant, hass_ws_client):
    brain, _ = await _setup(hass)
    brain.ui = {"chores": {"list": "Make bed"}}
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "hearth/chore", "chore": "make-bed"})
    assert (await ws.receive_json())["result"]["left"] == 0
    await ws.send_json({"id": 2, "type": "hearth/chore", "chore": "make-bed", "done": False})
    assert (await ws.receive_json())["result"]["stars"] == 0
    await ws.send_json({"id": 3, "type": "hearth/chore", "chore": "nope"})
    assert (await ws.receive_json())["error"]["code"] == "not_found"
