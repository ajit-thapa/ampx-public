"""Hearth's nightly self-review: scores, lessons, and that it only ever writes scores and text."""

import asyncio
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from homeassistant.core import HomeAssistant

from custom_components.hearth import improve

SYD = ZoneInfo("Australia/Sydney")


def _slots(base: datetime, soc: float, n: int = 6):
    return [{"starts_at": (base + timedelta(hours=h)).isoformat(), "soc": soc} for h in range(n)]


def test_a_plan_is_scored_by_how_far_its_charge_was_off():
    base = datetime(2026, 12, 20, 0, 0, tzinfo=UTC)
    hours = {int((base + timedelta(hours=h)).timestamp()): 50.0 for h in range(6)}
    err = improve.soc_error(_slots(base, 60.0), hours)
    assert err and err["mae"] == 10.0 and err["bias"] == 10.0
    assert improve.plan_score(10.0) == 80.0 and improve.plan_score(80.0) == 0.0
    assert improve.soc_error(_slots(base, 60.0, 2), hours) is None          # too little to judge


def test_full_by_evening_counts_days_at_17_local():
    now = datetime(2026, 12, 26, 12, tzinfo=SYD)
    hours = {}
    for d, soc in ((20, 100.0), (21, 99.0), (22, 80.0), (23, 100.0), (24, 60.0), (25, 100.0)):
        hours[int(datetime(2026, 12, d, 17, tzinfo=SYD).timestamp())] = soc
    got = improve.full_by_evening(hours, SYD, 14, now)
    assert (got["days"], got["full"], got["rate"]) == (6, 4, 67) and got["low"][0] == 60.0


def test_lessons_name_the_goal_the_bias_the_rule_and_the_fault():
    full = {"days": 10, "full": 3, "rate": 30, "low": []}
    errors = [{"mae": 9.0, "bias": 8.0, "n": 10}] * 6
    rules = {"top-up": {"n": 12, "done": 3, "rate": 25}, "calm": {"n": 40, "done": 39, "rate": 98}}
    ids = [x["id"] for x in improve.lessons(errors, full, rules, ["Appwrite is away"])]
    assert ids[:2] == ["full-by-17", "plan-bias"] and "rule-top-up" in ids and "rule-calm" not in ids and any(i.startswith("health-") for i in ids)
    assert improve.lessons([], {"days": 2, "full": 0, "rate": 0, "low": []}, {}, []) == []   # too little data: no lesson


async def test_the_review_scores_plans_and_tells_once(hass: HomeAssistant):
    from .test_care_feature import _setup

    brain = await _setup(hass)
    assert await brain.database.sync(everything=True)
    await brain.improve.review()
    first = brain.improve.status()
    await brain.improve.review()
    assert first["at"] and brain.improve.status()["found"] == first["found"]
    assert brain.improve.told == sorted(set(brain.improve.told), key=brain.improve.told.index)   # each lesson told once


async def test_the_review_waits_for_the_database_writer(hass: HomeAssistant):
    from .test_care_feature import _setup

    brain = await _setup(hass)
    assert await brain.database.sync(everything=True)
    brain.improve.at = ""
    async with brain.database._lock:
        task = hass.async_create_task(brain.improve.review())
        await asyncio.sleep(0.2)
        assert not task.done() and not brain.improve.at
    await task
    assert brain.improve.at
