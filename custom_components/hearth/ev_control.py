"""Starting and stopping EV charging, and the charge timer. Pure Python, no Home Assistant imports.

Many cars and chargers have no start/stop command. Hearth uses the first route a home has:

1. ``switch``: a charging switch on the car or charger (turn on / turn off)
2. ``buttons``: separate start and stop buttons
3. ``current``: the charge current (a number entity): set amps to start, 0 A (or its minimum) to stop
4. ``plug``: a smart plug or contactor on the charger's supply
5. ``timer``: nothing to press, so Hearth tells the person when to plug in and when to unplug

The timer works on top of any route: start now, stop after a set time or at a target charge.
"""

from __future__ import annotations

import math
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta
from typing import Any

SWITCH, BUTTONS, CURRENT, PLUG, TIMER = "switch", "buttons", "current", "plug", "timer"
START, STOP = "start", "stop"
MAX_MINUTES = 24 * 60
Call = tuple[str, str, dict[str, Any]]  # domain, service, data


def pick_method(method: str | None, start: str | None, stop: str | None,
                amps_entity: str | None, plug_switch: str | None) -> str:
    """The route in use. ``auto`` takes the first one this home has wired; a chosen route that
    isn't wired falls back to auto."""
    have = {
        SWITCH: bool(start and start.startswith("switch.")) or bool(stop and stop.startswith("switch.")),
        BUTTONS: any(e and e.startswith("button.") for e in (start, stop)),
        CURRENT: bool(amps_entity),
        PLUG: bool(plug_switch),
        TIMER: True,
    }
    if method in have and method != "auto" and have[method]:
        return method
    return next(m for m in (SWITCH, BUTTONS, CURRENT, PLUG, TIMER) if have[m])


def calls(method: str, action: str, *, start: str | None = None, stop: str | None = None,
          amps_entity: str | None = None, amps: float = 16.0, amps_min: float = 0.0,
          plug_switch: str | None = None) -> list[Call]:
    """Home Assistant service calls that start or stop charging by ``method``. Empty for ``timer``."""
    on = action == START
    if method == SWITCH:
        sw = [e for e in ((start, stop) if on else (stop, start)) if e and e.startswith("switch.")]
        entity = sw[0] if sw else None
        return [("switch", "turn_on" if on else "turn_off", {"entity_id": entity})] if entity else []
    if method == BUTTONS:
        entity = start if on else stop
        return [("button", "press", {"entity_id": entity})] if entity and entity.startswith("button.") else []
    if method == CURRENT and amps_entity:
        domain = amps_entity.split(".")[0] if "." in amps_entity else "number"
        domain = domain if domain in ("number", "input_number") else "number"
        return [(domain, "set_value", {"entity_id": amps_entity, "value": float(amps) if on else max(float(amps_min), 0.0)})]
    if method == PLUG and plug_switch:
        domain = plug_switch.split(".")[0] if "." in plug_switch else "switch"
        return [(domain, "turn_on" if on else "turn_off", {"entity_id": plug_switch})]
    return []


def minutes_for(soc: float | None, target: float, kwh: float, charger_kw: float,
                efficiency: float = 0.9) -> int | None:
    """Minutes of charging to go from ``soc`` to ``target`` %."""
    if soc is None or charger_kw <= 0 or kwh <= 0:
        return None
    need = max(target - soc, 0.0) / 100 * kwh
    if need <= 0:
        return 0
    return min(math.ceil(need / (charger_kw * efficiency) * 60), MAX_MINUTES)


def soc_after(soc: float | None, minutes: float, kwh: float, charger_kw: float,
              efficiency: float = 0.9) -> float | None:
    """Charge % expected after ``minutes`` at the charger's rate."""
    if soc is None or kwh <= 0:
        return None
    return round(min(soc + charger_kw * efficiency * minutes / 60 / kwh * 100, 100.0), 1)


@dataclass
class Session:
    """A timed charge: started at ``start``, stops at ``end`` or when the car reaches ``target``."""

    start: str
    end: str
    minutes: int
    method: str
    soc_start: float | None = None
    target: float | None = None
    kw: float = 7.0
    kwh: float = 60.0

    @classmethod
    def plan(cls, now: datetime, method: str, *, soc: float | None, kwh: float, charger_kw: float,
             minutes: int | None = None, target: float | None = None, efficiency: float = 0.9) -> Session:
        """Charge for ``minutes``, or long enough to reach ``target``. Raises ValueError when
        neither can be worked out."""
        if minutes is None:
            if target is None:
                raise ValueError("give a time or a target charge")
            minutes = minutes_for(soc, target, kwh, charger_kw, efficiency)
            if minutes is None:
                raise ValueError("the car's charge level is unknown, so give a time")
            if minutes == 0:
                raise ValueError(f"already at {soc:.0f}%")
        minutes = max(1, min(int(minutes), MAX_MINUTES))
        if target is None:
            target = soc_after(soc, minutes, kwh, charger_kw, efficiency)
        return cls(now.isoformat(), (now + timedelta(minutes=minutes)).isoformat(), minutes, method,
                   soc, target, charger_kw, kwh)

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)

    def ends(self) -> datetime:
        return datetime.fromisoformat(self.end)

    def done(self, now: datetime, soc: float | None) -> str | None:
        """Why the session should stop now, or None."""
        if now >= self.ends():
            return "time is up"
        if soc is not None and self.target is not None and self.soc_start is not None and soc >= self.target:
            return f"reached {soc:.0f}%"
        return None

    def progress(self, now: datetime, soc: float | None, efficiency: float = 0.9) -> dict[str, Any]:
        """For the clock: minutes left, how far round the dial (0-100), and the charge expected."""
        begun = datetime.fromisoformat(self.start)
        total = max((self.ends() - begun).total_seconds(), 1.0)
        gone = min(max((now - begun).total_seconds(), 0.0), total)
        left = math.ceil((total - gone) / 60)
        est = soc if soc is not None else soc_after(self.soc_start, gone / 60, self.kwh, self.kw, efficiency)
        return {**self.as_dict(), "minutes_left": left, "dial": round(gone / total * 100, 1), "soc_now": est}
