"""Grid and storm guard, and solar EV charging. Pure Python, no Home Assistant imports.

Five small decisions the PowerGuard feature carries out:

* ``ev_amps``: how many amps the EV may draw from spare solar (modes ``solar`` and ``prefer_solar``)
* ``import_cap``: what to trim so the house stays under a grid import limit (EV first, then the battery)
* ``storm``: whether the weather calls for a full battery
* ``grid_down``: whether the grid is out, from a status entity
* ``Hysteresis``: a signal must hold for a while before Hearth switches, so a passing cloud changes nothing

Signs follow ``live_flows``: grid + is import, battery + is charging, all in kW.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

# EV charging modes
TARIFF = "tariff"            # Hearth's cheap-window plan (sealion7.decide), the old behaviour
SOLAR = "solar"              # spare solar only; stops when there is not enough
PREFER_SOLAR = "prefer_solar"  # spare solar, never below the charger's minimum while plugged in
READY_BY = "ready_by"        # the cheapest hours that reach the target by the ready time
EV_MODES = (TARIFF, SOLAR, PREFER_SOLAR, READY_BY)
SOLAR_MODES = (SOLAR, PREFER_SOLAR)

BATT_FULL = 95.0      # above this, power the battery is soaking up counts as spare for the EV
STEP_A = 1.0          # amps are set in whole steps; smaller changes are not sent

STORM_STATES = frozenset({"lightning", "lightning-rainy", "hail", "exceptional"})
DOWN_WORDS = ("off-grid", "off_grid", "offgrid", "off grid", "island", "outage", "grid lost", "grid down",
              "disconnected", "no grid", "backup", "blackout")
DOWN_EXACT = ("eps", "down", "fault", "lost", "absent")
UP_WORDS = ("on-grid", "on_grid", "ongrid", "on grid", "grid connected", "grid ok")
UP_EXACT = ("connected", "grid", "normal", "up", "ok", "present", "available")
UNKNOWN = ("unknown", "unavailable", "none", "")
MIN_GRID_V = 100.0    # a grid voltage below this means the grid is out


@dataclass(frozen=True)
class Charger:
    volts: float = 230.0
    phases: int = 1
    min_a: float = 6.0
    max_a: float = 32.0

    def kw(self, amps: float) -> float:
        return amps * self.volts * self.phases / 1000

    def amps(self, kw: float) -> float:
        return kw * 1000 / (self.volts * max(self.phases, 1))


def spare_kw(grid_kw: float, ev_kw: float, batt_kw: float = 0.0, soc: float | None = None) -> float:
    """Solar the EV could use: what is exported now, plus what the EV already draws, plus what a
    nearly full battery is soaking up. Negative means the house is importing even without the EV."""
    spare = ev_kw - grid_kw
    if soc is not None and soc >= BATT_FULL and batt_kw > 0:
        spare += batt_kw
    return spare


def ev_amps(mode: str, spare: float, charger: Charger, *, peak: bool = False) -> float:
    """Amps the EV should draw. 0 means stop.

    ``solar`` charges only from spare solar and stops below the charger's minimum. ``prefer_solar``
    follows spare solar but keeps the minimum going, except in the peak, where it acts like ``solar``."""
    amps = math.floor(charger.amps(max(spare, 0.0)) / STEP_A) * STEP_A
    amps = min(amps, charger.max_a)
    if amps >= charger.min_a:
        return amps
    if mode == PREFER_SOLAR and not peak:
        return charger.min_a
    return 0.0


@dataclass(frozen=True)
class Trim:
    ev_amps: float | None   # new EV amps (0 = stop), or None to leave the EV alone
    batt_kw: float | None   # new battery charge power (0 = stop the top-up), or None to leave it
    over_kw: float          # how far the grid import is above the limit, before trimming
    reason: str


def import_cap(limit_kw: float, grid_kw: float, *, ev_kw: float, ev_amps_now: float | None,
               charger: Charger, topup_kw: float | None) -> Trim | None:
    """What to trim so grid import stays under ``limit_kw``. None when under the limit or the limit is off.

    The EV gives way first: its amps drop, down to the charger's minimum, then it stops. If that is not
    enough and Hearth is charging the battery from the grid, the charge power drops, then the top-up stops."""
    if limit_kw <= 0 or grid_kw <= limit_kw:
        return None
    over = grid_kw - limit_kw
    left = over
    new_amps = None
    if ev_kw > 0.3:
        now_a = ev_amps_now if ev_amps_now is not None else charger.amps(ev_kw)
        want = math.floor(charger.amps(max(charger.kw(now_a) - left, 0.0)) / STEP_A) * STEP_A
        new_amps = want if want >= charger.min_a else 0.0
        left -= charger.kw(now_a) - charger.kw(new_amps)
    new_batt = None
    if left > 0 and topup_kw:
        new_batt = round(topup_kw - left, 1)
        if new_batt < 0.5:
            new_batt = 0.0
        left -= topup_kw - new_batt
    if new_amps is None and new_batt is None:
        return Trim(None, None, over, f"grid import {grid_kw:.1f} kW is over the {limit_kw:g} kW limit, and nothing Hearth runs can give way")
    parts = []
    if new_amps is not None:
        parts.append("EV stopped" if new_amps == 0 else f"EV to {new_amps:g} A")
    if new_batt is not None:
        parts.append("battery top-up stopped" if new_batt == 0 else f"battery charge to {new_batt:g} kW")
    return Trim(new_amps, new_batt, over, f"grid import {grid_kw:.1f} kW is over the {limit_kw:g} kW limit: {', '.join(parts)}")


def storm(weather: str | None, warning: str | None = None) -> bool:
    """True when the weather or a warning entity calls for a full battery."""
    if warning is not None and str(warning).lower() in ("on", "true", "warning", "active"):
        return True
    return weather is not None and str(weather).lower() in STORM_STATES


def grid_down(state: str | None, unit: str | None = None, device_class: str | None = None) -> bool | None:
    """True when the grid is out, False when it is up, None when the entity can't tell.

    Takes a binary sensor (on = grid present), a voltage sensor, or a text status like ``On Grid`` or
    ``Off-Grid``. A status Hearth does not recognise reads as unknown, never as an outage."""
    if state is None:
        return None
    s = str(state).strip().lower()
    if s in UNKNOWN:
        return None
    if (unit or "").lower() in ("v", "volt", "volts") or device_class == "voltage":
        try:
            return float(s) < MIN_GRID_V
        except ValueError:
            return None
    if s in ("on", "true", "1"):
        return device_class == "problem"  # a "problem" sensor is on when the grid is lost
    if s in ("off", "false", "0"):
        return device_class != "problem"
    if s in DOWN_EXACT or any(w in s for w in DOWN_WORDS):
        return True
    if s in UP_EXACT or any(w in s for w in UP_WORDS):
        return False
    return None


class Hysteresis:
    """A condition must hold for ``hold_s`` seconds before it counts, so short blips are ignored."""

    def __init__(self, hold_s: float) -> None:
        self.hold_s = hold_s
        self._since: dict[str, float] = {}

    def held(self, key: str, active: bool, now_s: float) -> bool:
        if not active:
            self._since.pop(key, None)
            return False
        start = self._since.setdefault(key, now_s)
        return now_s - start >= self.hold_s

    def clear(self) -> None:
        self._since.clear()
