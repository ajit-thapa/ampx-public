"""Will the battery reach 100% today? Pure Python, no Home Assistant imports.

Walks the rest of the day in quarter hours: forecast solar (scaled by how the panels are really doing today)
minus the usual house use, into a battery with a charge limit. From that: the peak level, when it is full,
whether a cheap-window grid top-up pays, and how much is safe to export once it is full. When a top-up pays,
``charge_plan`` finds the least grid energy and the latest start that still has the battery full by the evening
feed-in window, leaving room for the afternoon sun. Advice only.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from typing import Any

STEP = timedelta(minutes=15)
FULL = 99.0  # % that counts as full: many inverters stop a little short of 100
NEAR = 97.0  # a forecast peak at or above this is "about full"
MIN_KWH = 1.5  # smaller gaps are not worth a grid top-up
SUN_TRUST = 0.9  # plan the grid charge on 90% of the solar still to come
MIN_GAIN_C = 3.0  # cents per kWh a top-up must earn before it is worth cycling the battery


@dataclass(frozen=True)
class Inputs:
    soc: float
    cap_kwh: float
    reserve: float
    max_kw: float
    pv_day: float  # today's corrected solar forecast, kWh
    profile: list[float]  # house kWh per hour of day
    sunrise: float = 6.0  # local hours
    sunset: float = 18.0
    pv_made: float | None = None
    ev_kw: float = 0.0  # the car, only while it is charging
    ev_kwh: float = 0.0
    efficiency: float = 0.9  # round trip
    packs: tuple[tuple[float, float], ...] = ()  # (kWh, %) of each pack with its own inverter; they share ``max_kw`` equally


def share(energy: float, room: list[float], lim: float) -> list[float]:
    """Split ``energy`` over packs: equal shares, each at most ``lim`` and its own room; what one can't take the
    others get, up to their limit. So once the small pack is full only the other inverters still charge."""
    out, left = [0.0] * len(room), max(energy, 0.0)
    for _ in room:
        free = [k for k, r in enumerate(room) if min(r, lim) - out[k] > 1e-9]
        if not free or left <= 1e-9:
            break
        part = left / len(free)
        for k in free:
            add = min(part, min(room[k], lim) - out[k])
            out[k] += add
            left -= add
    return out


def _packs(i: Inputs) -> tuple[list[float], list[float]]:
    """Capacity and stored kWh of each pack (one pack when none are given)."""
    if len(i.packs) < 2:
        return [i.cap_kwh], [i.soc / 100 * i.cap_kwh]
    return [c for c, _ in i.packs], [c * s / 100 for c, s in i.packs]


def with_level(i: Inputs, soc: float) -> Inputs:
    """The same battery at ``soc`` % overall, moved there the way it charges: equal energy into each pack."""
    if len(i.packs) < 2:
        return replace(i, soc=soc)
    caps, have = _packs(i)
    move = soc / 100 * sum(caps) - sum(have)
    if move >= 0:
        have = [h + d for h, d in zip(have, share(move, [c - h for c, h in zip(caps, have)], math.inf), strict=True)]
    else:
        have = [h - d for h, d in zip(have, share(-move, have, math.inf), strict=True)]
    return replace(i, soc=soc, packs=tuple((c, h / c * 100) for c, h in zip(caps, have, strict=True)))


def _hour(t: datetime) -> float:
    return t.hour + t.minute / 60 + t.second / 3600


def sun_share(hour: float, rise: float, sets: float) -> float:
    """Share of the day's solar made by ``hour`` (0 to 1), from a bell between sunrise and sunset."""
    if hour <= rise or sets <= rise:
        return 0.0
    if hour >= sets:
        return 1.0
    x = (hour - rise) / (sets - rise)
    return x - math.sin(2 * math.pi * x) / (2 * math.pi)


def pace(made: float | None, day_kwh: float, hour: float, rise: float, sets: float) -> float:
    """How the panels are doing against the forecast so far. 1.0 until enough of the day has passed to tell."""
    due = day_kwh * sun_share(hour, rise, sets)
    if made is None or due < 2.0 or sun_share(hour, rise, sets) < 0.12:
        return 1.0
    return min(max(made / due, 0.2), 1.4)


@dataclass(frozen=True)
class Grid:
    """A forced charge: from ``start`` to ``end`` at ``kw`` into the battery, stopping at ``level`` %."""

    start: datetime
    end: datetime
    kw: float
    level: float


def project(i: Inputs, now: datetime, *, speed: float | None = None, grid: Grid | None = None) -> dict[str, Any]:
    """Battery level through to midnight: the peak, when it comes, and the level by time."""
    half = math.sqrt(min(max(i.efficiency, 0.5), 1.0))
    speed = pace(i.pv_made, i.pv_day, _hour(now), i.sunrise, i.sunset) if speed is None else speed
    bought, bought_end = 0.0, None
    caps, have = _packs(i)
    lows = [c * i.reserve / 100 for c in caps]
    fulls: list[datetime | None] = [now if h >= c * FULL / 100 else None for c, h in zip(caps, have, strict=True)]
    ev_left = i.ev_kwh
    peak, peak_at, full_at = i.soc, now, now if i.soc >= FULL else None
    levels = [(now, i.soc)]
    by_pack = [(now, [h / c * 100 for c, h in zip(caps, have, strict=True)])]
    t, end = now, now.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)
    while t < end:
        # steps end on the quarter hour, so a charge never runs past the end of the cheap window
        nxt = t.replace(minute=t.minute // 15 * 15, second=0, microsecond=0) + STEP
        dt = (nxt - t).total_seconds() / 3600
        a, b, lim = _hour(t), min(_hour(t) + dt, 24.0), i.max_kw / len(caps) * dt
        pv = i.pv_day * speed * (sun_share(b, i.sunrise, i.sunset) - sun_share(a, i.sunrise, i.sunset))
        ev = min(i.ev_kw * dt, ev_left)
        ev_left -= ev
        net = pv - i.profile[t.hour] * dt - ev
        stored, want = sum(have), max(net, 0.0)
        target = grid.level / 100 * sum(caps) if grid and grid.start <= t < grid.end else 0.0
        forced = grid is not None and stored < target - 0.01
        if grid and forced:  # the inverters hold this rate; sun counts towards it
            want = max(min(grid.kw * dt, (target - stored) / half), want)
        if net >= 0 or forced:
            into = share(want, [(c - h) / half for c, h in zip(caps, have, strict=True)], lim)
            have = [h + d * half for h, d in zip(have, into, strict=True)]
            if forced and sum(into) > net + 1e-6:
                bought += sum(into) - max(net, 0.0)
                bought_end = nxt
        else:
            out = share(-net, [max(h - low, 0.0) * half for h, low in zip(have, lows, strict=True)], lim)
            have = [h - d / half for h, d in zip(have, out, strict=True)]
        t = nxt
        fulls = [f or (t if h >= c * FULL / 100 else None) for f, c, h in zip(fulls, caps, have, strict=True)]
        soc = sum(have) / sum(caps) * 100
        levels.append((t, soc))
        by_pack.append((t, [h / c * 100 for c, h in zip(caps, have, strict=True)]))
        if soc > peak + 0.05:
            peak, peak_at = soc, t
        if full_at is None and soc >= FULL:
            full_at = t
    return {"peak": round(peak, 1), "peak_at": peak_at, "full_at": full_at, "pace": round(speed, 2), "levels": levels,
            "grid_kwh": round(bought, 1), "grid_end": bought_end, "pack_full": fulls, "pack_levels": by_pack}


def level_at(p: dict[str, Any], when: datetime) -> float:
    """The forecast level at ``when`` (the first step at or after it)."""
    return next((soc for t, soc in p["levels"] if t >= when), p["levels"][-1][1])


def packs_at(p: dict[str, Any], when: datetime) -> list[float]:
    """Each pack's forecast level at ``when``."""
    row = next((v for t, v in p["pack_levels"] if t >= when), p["pack_levels"][-1][1])
    return [round(v, 1) for v in row]


def topup(gap_kwh: float, short_kwh: float, spare_kwh: float, *, buy: float, sell: float, sell_kwh: float,
          window_kwh: float, half: float, wear: float = 0.0) -> dict[str, Any]:
    """Is a cheap-window top-up worth it?

    ``gap_kwh`` is the room solar leaves, ``short_kwh`` what the house lacks until the next cheap window,
    ``spare_kwh`` what is already free to sell and ``sell_kwh`` the most the feed-in window can take."""
    room = min(gap_kwh, window_kwh)
    if room < MIN_KWH:
        return {"do": False, "why": "none", "kwh": 0.0}
    gain = sell * half - buy / half - wear
    lift = max(-spare_kwh, 0.0) / half  # the first part only refills what the house needs, it can't be sold
    extra = max(min(room - lift, max(sell_kwh - max(spare_kwh, 0.0), 0.0) / half), 0.0) if gain >= MIN_GAIN_C else 0.0
    if short_kwh >= MIN_KWH:
        return {"do": True, "why": "house", "kwh": round(max(min(short_kwh, room), extra), 1)}
    if extra >= MIN_KWH:
        return {"do": True, "why": "export", "kwh": round(extra, 1), "dollars": round(extra * gain / 100, 2)}
    return {"do": False, "why": "margin", "kwh": 0.0}


def stop_level(i: Inputs, at: datetime, ready: datetime, speed: float, goal: float = 100.0) -> float:
    """The lowest level (%) at ``at`` from which the sun still reaches ``goal`` by ``ready``,
    with the house and a charging car (what ``i`` says it still takes) served first."""
    if at >= ready:
        return goal
    lo, hi = i.reserve, goal
    for _ in range(12):
        mid = (lo + hi) / 2
        if level_at(project(with_level(i, mid), at, speed=speed), ready) >= min(goal, FULL):
            hi = mid
        else:
            lo = mid
    return round(hi, 1)


def charge_plan(i: Inputs, now: datetime, opens: datetime, closes: datetime, ready: datetime, kw: float,
                goal: float = 100.0, kw_max: float | None = None) -> dict[str, Any] | None:
    """The smallest, latest grid charge in the cheap window that has the battery at ``goal`` by ``ready``.

    Late, because the forecast is surest then and an early charge would fill the room the sun needs; the sun
    after now is trusted only to ``SUN_TRUST`` and the start is one step early, so a passing cloud does not
    spoil it. ``kw`` is the usual charge power; it is raised in whole kW up to ``kw_max`` only when the window is
    too short for it. None once the window has closed."""
    first = max(now, opens)
    if first >= closes or kw <= 0:
        return None
    speed = pace(i.pv_made, i.pv_day, _hour(now), i.sunrise, i.sunset) * SUN_TRUST
    # the car keeps taking sun after the window until it has what it needs
    car_left = max(i.ev_kwh - i.ev_kw * (closes - now).total_seconds() / 3600, 0.0)
    stop = stop_level(replace(i, ev_kwh=car_left), closes, ready, speed, goal)
    out = {"do": False, "stop": stop, "kwh": 0.0, "kw": kw, "ready": ready, "start": None, "end": None, "short": False}
    alone = project(i, now, speed=speed)
    if level_at(alone, closes) >= stop - 1:
        return {**out, "at_ready": round(level_at(alone, ready), 1), "pack_full": alone["pack_full"]}
    full = lambda power: level_at(project(i, now, speed=speed, grid=Grid(first, closes, power, stop)), closes) >= stop - 0.5
    top = max(kw, min(kw_max or kw, i.max_kw))
    while kw < top and not full(kw):
        kw = min(math.floor(kw) + 1.0, top)
    out["kw"] = kw
    start = closes - STEP
    while start > first and level_at(project(i, now, speed=speed, grid=Grid(start, closes, kw, stop)), closes) < stop - 0.5:
        start -= STEP
    start = max(start - STEP, first)
    p = project(i, now, speed=speed, grid=Grid(start, closes, kw, stop))
    got = level_at(p, closes)
    if p["grid_kwh"] < MIN_KWH and level_at(alone, ready) >= NEAR:  # too small to bother with, unless the battery would end short
        return {**out, "at_ready": round(level_at(alone, ready), 1), "pack_full": alone["pack_full"]}
    return {**out, "do": True, "start": start, "end": p["grid_end"] or closes, "kwh": p["grid_kwh"],
            "at_ready": round(level_at(p, ready), 1), "short": got < stop - 1, "pack_full": p["pack_full"], "packs_ready": packs_at(p, ready),
            "minutes": round(((p["grid_end"] or closes) - start).total_seconds() / 60)}


# ---- plan against what happened ---------------------------------------------------------------------------

GOOD_MISS, FAIR_MISS = 5.0, 10.0  # points of charge between the forecast and the battery
ENOUGH_DAYS = 5


def expected(pred: dict[str, Any], grid_kwh: float) -> dict[str, Any]:
    """What the morning forecast says for the grid charge that really happened: none, part or all of the plan."""
    done = min(grid_kwh / pred["kwh"], 1.0) if pred.get("kwh") else 0.0
    mix = lambda a, b: round(a + (b - a) * done, 1)
    packs = [mix(a, b) for a, b in zip(pred["packs_sun"], pred["packs_plan"], strict=False)]
    return {"soc": mix(pred["sun"], pred["plan"]), "packs": packs, "followed": round(done, 2) if pred.get("kwh") else None}


def score(days: list[dict[str, Any]]) -> dict[str, Any]:
    """How far the last two weeks of forecasts were from the battery at the start of the feed-in window."""
    miss = [d["actual"] - d["expected"] for d in days[-14:]]
    if not miss:
        return {"days": 0, "miss": None, "bias": None, "good": 0, "verdict": "learning"}
    mae = sum(abs(m) for m in miss) / len(miss)
    verdict = "learning" if len(miss) < ENOUGH_DAYS else "good" if mae <= GOOD_MISS else "fair" if mae <= FAIR_MISS else "poor"
    return {"days": len(miss), "miss": round(mae, 1), "bias": round(sum(miss) / len(miss), 1),
            "good": sum(abs(m) <= GOOD_MISS for m in miss), "verdict": verdict}


# ---- wording ------------------------------------------------------------------------------------------------


def _hm(t: datetime) -> str:
    return t.strftime("%H:%M")


def took(minutes: int) -> str:
    h, m = divmod(int(minutes), 60)
    return f"{h} h {m} min" if h and m else f"{h} h" if h else f"{m} min"


def plan_text(c: dict[str, Any]) -> str:
    """The grid charge in one or two sentences."""
    cost = f", about ${c['cost']:.2f}" if c.get("cost") else ""
    ready = _hm(c["ready"])
    head = f"Charge from the grid {_hm(c['start'])} to {_hm(c['end'])} ({took(c['minutes'])}) at {c['kw']:g} kW, {c['kwh']:.0f} kWh{cost}"
    if c["short"] or c["at_ready"] < NEAR:
        return f"{head}. Even so it gets to about {c['at_ready']:.0f}% by {ready}: hold the car and heavy loads."
    if c["stop"] >= 99:
        return f"{head} to be full by {ready}."
    return f"{head} and stop at {c['stop']:.0f}%. The sun does the rest by {ready}."


def no_charge_text(c: dict[str, Any]) -> str:
    """No grid charge: promise a full battery only when the forecast reaches one."""
    if c["at_ready"] >= NEAR:
        return f"No grid charge needed: the sun should fill it by {_hm(c['ready'])}."
    return f"No grid charge planned. Heading for about {c['at_ready']:.0f}% by {_hm(c['ready'])}."


def start_text(c: dict[str, Any], soc: float) -> str:
    return f"Start charging the battery now ({soc:.0f}%). {plan_text(c)}"


def stop_text(soc: float, ready: datetime) -> str:
    return f"Stop the grid charge now: at {soc:.0f}% the sun can fill the battery by {_hm(ready)}."


def late_text(soc: float, level: float, ready: datetime) -> str:
    return (f"Battery is at {soc:.0f}% and heading for about {level:.0f}% by {_hm(ready)}. "
            "The cheap window is over, so hold the car and heavy loads to let the sun catch up.")


def _advice(o: dict[str, Any]) -> str:
    t, c = o["topup"], o.get("charge")
    if c and c["do"]:
        return plan_text(c)
    if c:
        return no_charge_text(c)
    if t["do"]:
        why = ("so the house does not buy dearer power before the next cheap window" if t["why"] == "house"
               else f"to sell tonight, about ${t['dollars']:.2f} ahead")
        return f"Top up about {t['kwh']:.0f} kWh from the grid between {o['window']}, {why}."
    if t["why"] == "margin":
        return "A grid top-up is not worth it: the house is covered and the export margin is too thin."
    return "No grid top-up needed."


def morning_text(o: dict[str, Any]) -> str:
    if o["full_at"]:
        head = f"Battery should reach 100% around {_hm(o['full_at'])}"
    elif o["peak"] >= NEAR:
        head = f"Battery should get to about {o['peak']:.0f}% around {_hm(o['peak_at'])}"
    else:
        head = f"Battery won't reach 100% on solar today: about {o['peak']:.0f}% around {_hm(o['peak_at'])}"
    return f"{head} ({o['soc']:.0f}% now, {o['pv']:.0f} kWh of solar forecast). {_advice(o)}"


def behind(o: dict[str, Any], was: float) -> bool:
    """Midday check: is the day now clearly worse than the morning said?"""
    return o["peak"] < NEAR and was - o["peak"] >= 5


def midday_text(o: dict[str, Any], was: float, extra_use: float | None) -> str:
    why = []
    if o["pace"] < 0.85:
        why.append(f"solar is running {(1 - o['pace']) * 100:.0f}% under forecast")
    if extra_use is not None and extra_use >= 2:
        why.append(f"{extra_use:.0f} kWh more used than usual since this morning")
    reason = f" ({' and '.join(why)})" if why else ""
    return (f"Battery is behind: now heading for about {o['peak']:.0f}% instead of {min(was, 100):.0f}%{reason}. {_advice(o)}")


def full_text(o: dict[str, Any]) -> str:
    e = o["export"]
    if e["kwh"] < 1:
        return f"Battery is full. Keep it for the house: it needs about {e['house']:.0f} kWh until {e['until']}, so there is little to export tonight."
    worth = f", worth about ${e['dollars']:.2f}" if e.get("dollars") else ""
    start = f" from {e['start']}" if e.get("start") else ""
    return (f"Battery is full. Safe to export tonight: about {e['kwh']:.0f} kWh{start}{worth}, down to {e['floor']:.0f}%. "
            f"That keeps {e['house']:.0f} kWh for the house until {e['until']}.")
