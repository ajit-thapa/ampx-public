"""Energy alerts: low state of charge anywhere, and grid import / cheap feed-in outside the cheap window.

Pure Python. ``evaluate`` turns the energy snapshot, live flows (kW, grid + import, batt + charging)
and a list of batteries into alerts, each with plain advice on when to charge and what the house
is using. ``Sustain`` remembers how long a grid condition has lasted so a kettle does not raise an alert.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any


@dataclass
class Battery:
    kind: str  # battery (home), ev, device
    name: str
    soc: float | None
    capacity_kwh: float = 0.0
    charge_kw: float = 0.0
    target: float = 100.0


@dataclass
class Sustain:
    since: dict[str, datetime] = field(default_factory=dict)

    def held(self, key: str, active: bool, now: datetime, minutes: int) -> bool:
        if not active:
            self.since.pop(key, None)
            return False
        start = self.since.setdefault(key, now)
        return now - start >= timedelta(minutes=minutes)


def _in_window(now: datetime, window: tuple[int, int]) -> bool:
    a, b = window
    return a <= now.hour < b if a <= b else (now.hour >= a or now.hour < b)


def _next_window(now: datetime, window: tuple[int, int]) -> datetime:
    start = now.replace(hour=window[0] % 24, minute=0, second=0, microsecond=0)
    return start if start > now else start + timedelta(days=1)


def _hm(t: datetime) -> str:
    return t.strftime("%H:%M")


def evaluate(snap: dict[str, Any], live: dict[str, float], now: datetime, batteries: list[Battery], *,
             window: tuple[int, int] = (10, 14), soc_low: float = 30.0, import_kw: float = 0.3,
             export_kw: float = 0.3, export_ok_c: float = 20.0, sustain: Sustain | None = None,
             minutes: int = 10, skip: tuple[str, ...] = (), big_kw: float = 0.0) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    add = lambda id_, level, title, text, advice: out.append(
        {"id": id_, "level": level, "title": title, "text": text, "advice": advice})
    inside = _in_window(now, window)
    nxt = _next_window(now, window)
    win = f"{window[0]:02d}:00–{window[1]:02d}:00"
    to_win = (nxt - now).total_seconds() / 3600
    rate, fit = float(snap.get("import_rate") or 0), float(snap.get("feed_in_rate") or 0)
    load, grid = float(live.get("load") or 0), float(live.get("grid") or 0)
    ev_kw = float(live.get("ev") or 0)

    devices = []
    for b in batteries:
        if b.soc is None or b.soc >= soc_low:
            continue
        if b.kind == "device":
            devices.append(b)
            continue
        if f"soc_{b.kind}" in skip:
            continue
        need = max(b.target - b.soc, 0) / 100 * b.capacity_kwh
        hours = need / b.charge_kw if b.charge_kw else None
        dur = f"{hours:.1f} h" if hours is not None else "a while"
        if inside:
            left = (now.replace(hour=window[1] % 24, minute=0, second=0, microsecond=0) - now).total_seconds() / 3600
            when = f"Charge now: the cheap window runs until {window[1]:02d}:00 ({left:.1f} h left)."
        else:
            when = f"Next cheap window {win}, in {to_win:.1f} h (from {_hm(nxt)})."
        if b.kind == "ev":
            extra = f" {b.target:.0f}% needs {need:.1f} kWh, about {dur} at {b.charge_kw:g} kW."
            if hours and inside and hours > left:
                extra += " Not enough time today: plug in now and top up the rest from solar or tomorrow."
            add("soc_ev", "warn", f"{b.name} at {b.soc:.0f}%", f"{b.name} is below {soc_low:.0f}%.", when + extra)
        else:
            rt = snap.get("battery_runtime") or {}
            use = f" The house is using {load:.1f} kW" if load else " "
            last = ""
            if rt.get("hours"):
                try:
                    empty = datetime.fromisoformat(rt["empty_at"]).strftime("%H:%M")
                except (KeyError, TypeError, ValueError):
                    empty = None
                last = f"; at the usual load the battery lasts about {rt['hours']:.1f} h{f' (to {empty})' if empty else ''}"
            tip = "" if inside else " Hold heavy loads (EV, dryer, pool) until the window."
            batt, pv = float(live.get("batt") or 0), float(live.get("pv") or 0)
            if batt > import_kw:
                src = [n for n, on in (("solar", pv > import_kw), ("the grid", grid > import_kw)) if on]
                frm = " and ".join(src) if src else "the house"
                eta = f" {b.target:.0f}% in about {need / batt:.1f} h at this rate." if need > 0 else ""
                add("soc_battery", "info", f"{b.name} at {b.soc:.0f}%, charging",
                    f"{b.name} is below {soc_low:.0f}% and already charging.",
                    f"Charging {batt:.1f} kW from {frm}.{eta}{use.rstrip()}.".replace(" .", "."))
            else:
                add("soc_battery", "warn", f"{b.name} at {b.soc:.0f}%", f"{b.name} is below {soc_low:.0f}%.",
                    f"{when}{use.rstrip()}{last}.{tip}".replace(" .", "."))

    if devices and "soc_devices" not in skip:
        devices.sort(key=lambda d: d.soc)
        add("soc_devices", "info", f"{len(devices)} device batter{'y' if len(devices) == 1 else 'ies'} low",
            ", ".join(f"{d.name} {d.soc:.0f}%" for d in devices[:6]) + ("…" if len(devices) > 6 else ""),
            "Charge them soon.")

    s = sustain or Sustain()
    importing = not inside and grid > import_kw
    if s.held("import", importing, now, minutes) and "grid_import" not in skip:
        cause = f" The EV is drawing {ev_kw:.1f} kW: pause it until {_hm(nxt)}." if ev_kw > 0.5 else " Move heavy loads to the window."
        add("grid_import", "warn", f"Importing {grid:.1f} kW at {rate:.0f}c",
            f"Buying from the grid outside the cheap window ({win}).",
            f"Cheap power from {_hm(nxt)} ({to_win:.1f} h).{cause}")
    exporting = not inside and -grid > export_kw and fit < export_ok_c
    if s.held("export", exporting, now, minutes) and "grid_export" not in skip:
        add("grid_export", "info", f"Exporting {-grid:.1f} kW at {fit:.0f}c",
            "Selling cheap outside the cheap window.",
            f"Worth more kept: charge the home battery or the EV, or run loads now instead of buying at {rate:.0f}c later.")
    house = load - ev_kw
    if s.held("big", big_kw > 0 and not inside and house > big_kw, now, 15) and "big_load" not in skip:
        mins = int((now - s.since["big"]).total_seconds() // 60)
        cost = house * mins / 60 * rate / 100
        add("big_load", "info", f"Big load {house:.1f} kW for {mins} min",
            f"Running at {rate:.0f}c, about ${cost:.2f} so far.",
            f"If it can wait (dryer, pool, dishwasher), run it from {_hm(nxt)} in the cheap window.")
    return out


def offer_ev_schedule(soc: float | None, plugged: bool, schedule_on: bool, now: datetime, window: tuple[int, int],
                      target: float, asked_on: Any) -> bool:
    """Ask once a day to set the car's own charge schedule to the cheap window when it is plugged in, low and waiting."""
    return (soc is not None and plugged and not schedule_on and soc < target - 10
            and not _in_window(now, window) and asked_on != now.date())


def battery_status(name: str, soc: float | None, cap_kwh: float, live: dict[str, float], now: datetime, *,
                   window: tuple[int, int] = (10, 14), soc_low: float = 30.0, target: float = 100.0,
                   flow_kw: float = 0.3) -> dict[str, str] | None:
    """One live line for the home battery, read from the sensors: where it charges from, how fast, how long to go.
    None when there is nothing worth showing (not charging and not low). ``key`` changes only when the story does."""
    if soc is None:
        return None
    batt, pv = float(live.get("batt") or 0), float(live.get("pv") or 0)
    grid, load = float(live.get("grid") or 0), float(live.get("load") or 0)
    charging, draining = batt > flow_kw, batt < -flow_kw
    if not charging and soc >= soc_low:
        return None
    if charging:
        solar_in, grid_in = min(pv, batt) if pv > flow_kw else 0.0, max(grid, 0.0) if grid > flow_kw else 0.0
        src = " + ".join(n for n, on in (("solar", solar_in > 0), ("grid", grid_in > 0)) if on) or "house surplus"
        need = max(target - soc, 0) / 100 * cap_kwh
        eta = f" · {target:.0f}% in {need / batt:.1f} h" if need > 0.2 else " · full"
        title, body, state = f"{name} {soc:.0f}% · charging {batt:.1f} kW", f"From {src}{eta}. House {load:.1f} kW.", f"chg:{src}"
    elif draining:
        title, body, state = (f"{name} {soc:.0f}% · low, draining {-batt:.1f} kW",
                              f"House {load:.1f} kW, not charging from solar or grid.", "drain")
        if window[0] <= now.hour < window[1]:
            body += " Cheap window is open: charge now."
    else:
        title, body, state = f"{name} {soc:.0f}% · low, idle", "No solar or grid flowing into the battery.", "idle"
        if window[0] <= now.hour < window[1]:
            body += " Cheap window is open: charge now."
    return {"title": title, "message": body, "key": f"{state}:{int(soc // 5)}"}
