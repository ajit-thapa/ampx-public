"""Sports fixtures, scores and tables. Pure Python, no Home Assistant imports.

Reads the public JSON behind espn.com (no key). It is undocumented and may change, so every field is optional
here: a match that can't be read is skipped, never an error.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any

SITE = "https://site.api.espn.com/apis"
DEFAULT_TEAMS = ["Nepal", "Australia"]

# key: (sport, name, path); the order is the order on the page
COMPS: dict[str, tuple[str, str, str]] = {
    "ucl": ("football", "Champions League", "soccer/uefa.champions"),
    "epl": ("football", "Premier League", "soccer/eng.1"),
    "laliga": ("football", "La Liga", "soccer/esp.1"),
    "seriea": ("football", "Serie A", "soccer/ita.1"),
    "bundesliga": ("football", "Bundesliga", "soccer/ger.1"),
    "ligue1": ("football", "Ligue 1", "soccer/fra.1"),
    "uel": ("football", "Europa League", "soccer/uefa.europa"),
    "aleague": ("football", "A-League Men", "soccer/aus.1"),
    "afl": ("afl", "AFL", "australian-football/afl"),
    "nrl": ("nrl", "NRL", "rugby-league/3"),
}
TABLES = tuple(k for k in COMPS if k != "nrl")
SEASONAL = ("afl", "nrl")  # asked without dates, so the next round shows even months ahead
CRICKET_LEAGUES = ("big bash", "nepal premier league", "world cup", "champions trophy", "asia cup", "world test championship")


def _text(value: Any, limit: int = 120) -> str:
    return str(value).strip()[:limit] if isinstance(value, (str, int, float)) else ""


def _dict(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _https(value: Any) -> str:
    url = _text(value, 400).replace("http://", "https://", 1)
    return url if url.startswith("https://") else ""


def when(value: Any) -> datetime | None:
    try:
        t = datetime.fromisoformat(_text(value, 40).replace("Z", "+00:00"))
    except ValueError:
        return None
    return t if t.tzinfo else None


def follows(name: str, teams: list[str]) -> bool:
    """Is this one of the followed teams? "Australia" also covers Australia Women and U19, not South Australia."""
    low = name.lower()
    return any(low == t or low.startswith(t + " ") for t in (x.strip().lower() for x in teams) if t)


def _side(raw: dict[str, Any], teams: list[str]) -> dict[str, Any]:
    team = _dict(raw.get("team")) or raw  # scoreboards nest the team, the cricket feed does not
    name = _text(team.get("displayName") or team.get("name"), 60)
    logo = _https(team.get("logo")) or next((_https(_dict(x).get("href")) for x in _list(team.get("logos"))), "")
    return {"name": name, "short": _text(team.get("shortDisplayName") or team.get("abbreviation") or name, 30), "logo": logo,
            "score": _text(raw.get("score"), 60), "winner": raw.get("winner") is True, "mine": follows(name, teams)}


def _event(sport: str, key: str, comp: str, raw: dict[str, Any], sides: list[Any], state: Any, detail: Any, venue: Any,
           note: Any, teams: list[str]) -> dict[str, Any] | None:
    start = when(raw.get("date"))
    pair = [_side(s, teams) for s in sides if isinstance(s, dict)][:2]
    if start is None or len(pair) != 2 or not all(s["name"] for s in pair):
        return None
    state = state if state in ("pre", "in", "post") else "pre"
    if state == "pre":
        for s in pair:
            s["score"] = ""  # feeds say 0-0 before the start
    return {"id": f"{key}:{_text(raw.get('id'), 30)}", "sport": sport, "key": key, "comp": comp, "start": start.isoformat(), "state": state,
            "detail": _text(detail, 160), "venue": _text(venue, 80), "note": _text(note, 160), "sides": pair, "mine": any(s["mine"] for s in pair)}


def scoreboard(key: str, data: Any, teams: list[str]) -> list[dict[str, Any]]:
    """Matches from a league scoreboard (football, AFL, NRL)."""
    sport, name, _ = COMPS[key]
    out = []
    for raw in _list(_dict(data).get("events")):
        raw = _dict(raw)
        comp = _dict(next(iter(_list(raw.get("competitions"))), None))
        kind = _dict(_dict(comp.get("status") or raw.get("status")).get("type"))
        sides = sorted((_dict(s) for s in _list(comp.get("competitors"))), key=lambda s: s.get("homeAway") != "home")
        venue = _dict(comp.get("venue")).get("fullName") or _dict(raw.get("venue")).get("displayName")
        note = comp.get("altGameNote") or _dict(next(iter(_list(comp.get("notes"))), None)).get("headline")
        # a start time in the feed's own zone would mislead, so only live and finished matches carry the detail
        detail = "" if kind.get("state") == "pre" else kind.get("shortDetail") or kind.get("description")
        if e := _event(sport, key, name, raw, sides, kind.get("state"), detail, venue, note, teams):
            out.append(e)
    return out


def cricket(data: Any, teams: list[str]) -> list[dict[str, Any]]:
    """Matches of the followed teams, and of the leagues worth having, from the cricket feed."""
    out = []
    for sport in _list(_dict(data).get("sports")):
        for league in _list(_dict(sport).get("leagues")):
            league = _dict(league)
            name = _text(league.get("name"), 80)
            wanted = any(k in name.lower() for k in CRICKET_LEAGUES)
            for raw in _list(league.get("events")):
                raw = _dict(raw)
                full = _dict(raw.get("fullStatus"))
                detail = full.get("longSummary") or full.get("summary") or raw.get("summary")
                if raw.get("status") == "pre":
                    detail = ""
                e = _event("cricket", "cricket", name, raw, _list(raw.get("competitors")), raw.get("status"), detail,
                           raw.get("location"), raw.get("description") or raw.get("title"), teams)
                if e and (wanted or e["mine"]):
                    out.append(e)
    return out


def race(data: Any) -> dict[str, Any] | None:
    """The Formula 1 weekend in the feed, with its sessions."""
    raw = _dict(next(iter(_list(_dict(data).get("events"))), None))
    start = when(raw.get("date"))
    if start is None:
        return None
    sessions = []
    for c in _list(raw.get("competitions")):
        c = _dict(c)
        if t := when(c.get("date")):
            state = _dict(_dict(c.get("status")).get("type")).get("state")
            sessions.append({"name": _text(_dict(c.get("type")).get("abbreviation"), 20) or "Session", "start": t.isoformat(),
                             "state": state if state in ("pre", "in", "post") else "pre"})
    done = _dict(_dict(raw.get("status")).get("type")).get("completed") is True
    return {"name": _text(raw.get("name"), 80), "start": start.isoformat(), "end": (when(raw.get("endDate")) or start).isoformat(),
            "done": done, "sessions": sessions}


def table(data: Any, teams: list[str]) -> list[dict[str, Any]]:
    """A league table, best first."""
    data = _dict(data)
    groups = [_dict(_dict(c).get("standings")) for c in _list(data.get("children"))] or [_dict(data.get("standings"))]
    rows = []
    for g in groups[:1]:
        for raw in _list(g.get("entries")):
            raw, stats = _dict(raw), {}
            for s in _list(_dict(raw).get("stats")):
                s = _dict(s)
                stats[s.get("name")] = _text(s.get("displayValue"), 12)
            side = _side({"team": raw.get("team")}, teams)
            if not side["name"]:
                continue
            get = lambda *names, stats=stats: next((stats[n] for n in names if stats.get(n)), "")
            rows.append({"name": side["short"] or side["name"], "logo": side["logo"], "mine": side["mine"], "played": get("gamesPlayed"),
                         "won": get("wins"), "drawn": get("ties"), "lost": get("losses"), "diff": get("percentage", "pointDifferential"),
                         "points": get("points"), "rank": get("rank"), "zone": _text(_dict(raw.get("note")).get("description"), 40)})
    rank = lambda r: int(r["rank"]) if r["rank"].isdigit() else 999
    return sorted(rows, key=rank)


def order(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Live first, then the next to start, then the newest results. One entry per match."""
    seen: dict[str, dict[str, Any]] = {}
    for e in events:
        seen.setdefault(e["id"], e)
    ts = lambda e: datetime.fromisoformat(e["start"]).timestamp()
    rank = {"in": 0, "pre": 1, "post": 2}
    return sorted(seen.values(), key=lambda e: (rank[e["state"]], -ts(e) if e["state"] == "post" else ts(e)))
