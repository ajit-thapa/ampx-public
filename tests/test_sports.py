"""Sports tab: reading the feeds, what counts as a followed team, and fetching only when it should."""

import json
from datetime import timedelta

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.hearth import sports

from .test_care_feature import _setup

TEAMS = ["Nepal", "Australia"]


def _match(id_="1", home="Fulham", away="Arsenal", state="pre", date="2026-12-26T15:00Z", score=("0", "0"), **extra):
    side = lambda n, where, s: {"homeAway": where, "score": s, "winner": state == "post" and int(s or 0) > 0,
                                "team": {"displayName": n, "shortDisplayName": n, "logo": f"http://a.espncdn.com/{n}.png"}}
    return {"id": id_, "date": date, "competitions": [{
        "competitors": [side(away, "away", score[1]), side(home, "home", score[0])], "venue": {"fullName": "Craven Cottage"},
        "status": {"type": {"state": state, "shortDetail": "12/26 - 10:00 AM EST" if state == "pre" else "FT"}}}], **extra}


def _cricket(*events, league="New Zealand tour of Australia 2026/27"):
    return {"sports": [{"leagues": [{"name": league, "events": list(events)}]}]}


def _cm(a, b, status="in", id_="9"):
    return {"id": id_, "date": "2026-12-26T23:30:00Z", "status": status, "summary": "Live", "location": "MCG, Melbourne", "description": "3rd Test",
            "fullStatus": {"longSummary": "Stumps - Australia lead by 90 runs"},
            "competitors": [{"displayName": a, "homeAway": "home", "score": "312/6", "logo": "https://a/x.png"}, {"displayName": b, "score": "222"}]}


def test_scoreboard_puts_home_first_and_hides_scores_before_the_start():
    e = sports.scoreboard("epl", {"events": [_match()]}, TEAMS)[0]
    assert [s["name"] for s in e["sides"]] == ["Fulham", "Arsenal"] and [s["score"] for s in e["sides"]] == ["", ""]
    assert e["comp"] == "Premier League" and e["detail"] == "" and e["sides"][0]["logo"].startswith("https://")
    done = sports.scoreboard("epl", {"events": [_match(state="post", score=("2", "0"))]}, TEAMS)[0]
    assert done["detail"] == "FT" and done["sides"][0]["score"] == "2" and done["sides"][0]["winner"]


def test_broken_matches_are_skipped_not_fatal():
    bad = [None, 3, {}, {"id": "2", "date": "soon"}, {"id": "3", "date": "2026-12-26T15:00Z", "competitions": [{"competitors": [{}]}]}]
    assert len(sports.scoreboard("afl", {"events": [*bad, _match()]}, TEAMS)) == 1
    for junk in (None, [], "x", {"events": {}}, {"sports": [None]}):
        assert sports.scoreboard("epl", junk, TEAMS) == [] and sports.cricket(junk, TEAMS) == [] and sports.table(junk, TEAMS) == []
        assert sports.race(junk) is None


@pytest.mark.parametrize(("name", "mine"), [("Nepal", True), ("Australia Women", True), ("Australia U19", True), ("South Australia", False), ("Australian Capital", False)])
def test_followed_teams(name, mine):
    assert sports.follows(name, TEAMS) is mine


def test_cricket_keeps_followed_teams_and_the_big_leagues():
    assert len(sports.cricket(_cricket(_cm("Australia", "New Zealand")), TEAMS)) == 1
    assert sports.cricket(_cricket(_cm("Bengal", "Odisha"), league="Vijay Hazare Trophy"), TEAMS) == []
    assert len(sports.cricket(_cricket(_cm("Sydney Sixers", "Hobart Hurricanes"), league="Big Bash League"), TEAMS)) == 1
    e = sports.cricket(_cricket(_cm("Nepal", "Oman", "pre"), league="ICC Cricket World Cup League Two"), TEAMS)[0]
    assert e["mine"] and e["detail"] == "" and e["sides"][0]["score"] == ""


def test_tables_from_both_shapes():
    row = lambda n, r, p: {"team": {"displayName": n, "logos": [{"href": "https://a/l.png"}]},
                           "stats": [{"name": "rank", "displayValue": str(r)}, {"name": "points", "displayValue": str(p)}], "note": {"description": "Champions League"}}
    soccer = sports.table({"children": [{"standings": {"entries": [row("Liverpool", 2, 29), row("Arsenal", 1, 37)]}}]}, TEAMS)
    assert [r["name"] for r in soccer] == ["Arsenal", "Liverpool"] and soccer[0]["points"] == "37" and soccer[0]["zone"] == "Champions League"
    assert sports.table({"standings": {"entries": [row("Fremantle", 1, 76)]}}, TEAMS)[0]["name"] == "Fremantle"


def test_order_is_live_next_then_newest_result():
    ev = lambda i, state, date: sports.scoreboard("epl", {"events": [_match(i, state=state, date=date)]}, TEAMS)[0]
    a, b, c, d = ev("a", "post", "2026-12-20T10:00Z"), ev("b", "post", "2026-12-22T10:00Z"), ev("c", "pre", "2026-12-28T10:00Z"), ev("d", "in", "2026-12-25T10:00Z")
    assert [e["id"][-1] for e in sports.order([a, b, c, d, d])] == ["d", "c", "b", "a"]


async def test_one_dead_source_keeps_the_rest_and_its_last_answer(hass: HomeAssistant):
    brain = await _setup(hass)
    s, calls, down = brain.sports, [], set()

    async def fake(path, params=None):
        calls.append(path)
        if any(d in path for d in down):
            raise TimeoutError
        if "header" in path:
            return _cricket(_cm("Australia", "New Zealand", "post"))
        if "f1" in path:
            return {"events": [{"id": "1", "name": "Australian Grand Prix", "date": "2027-03-12T01:30Z", "competitions": [{"type": {"abbreviation": "FP1"}, "date": "2027-03-12T01:30Z"}]}]}
        return {"events": [_match(path, date="2030-01-01T10:00Z")]} if "eng.1" in path else {"events": []}

    s._get = fake
    assert calls == []  # nothing is fetched until someone opens the tab
    first = await s.overview()
    assert len(first["events"]) == 2 and first["race"]["name"] == "Australian Grand Prix" and first["failed"] == []
    json.dumps(first)
    n = len(calls)
    await s.overview()
    assert len(calls) == n  # calm: kept for ten minutes
    s._at -= timedelta(minutes=11)
    down.add("eng.1")
    again = await s.overview()
    assert again["failed"] == ["Premier League"] and len(again["events"]) == 2


async def test_live_matches_refresh_every_minute_and_tables_are_kept(hass: HomeAssistant):
    brain = await _setup(hass)
    s, now = brain.sports, dt_util.now()
    s._parts, s._at = {"cricket": sports.cricket(_cricket(_cm("Australia", "India")), TEAMS)}, now
    assert s._fresh(now + timedelta(seconds=30)) and not s._fresh(now + timedelta(seconds=90))
    calls = []

    async def fake(path, params=None):
        calls.append(path)
        return {"standings": {"entries": [{"team": {"displayName": "Fremantle"}, "stats": []}]}}

    s._get = fake
    assert (await s.table("afl"))[0]["name"] == "Fremantle" and await s.table("afl") and len(calls) == 1
