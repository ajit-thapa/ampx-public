"""Battery care: chemistry profiles and a stress score. Pure Python, no Home Assistant imports.

A battery ages by how it is used: time held full or empty, heat, charging in the cold, charging hard, and
the number of cycles. How much each of those matters depends on the cell chemistry, so every number lives in
a ``Chem`` profile and the maths below is the same for all packs. Pick the profile that matches your pack
(LFP, NMC, NCA, LTO, lead-acid) and the score and advice follow.

The profile numbers are typical ranges from manufacturer guidance and published research, not a datasheet
for your exact pack. They are starting points: check them against your battery's own documentation.

Sampling is done by the caller: it hands ``integrate`` each pair of consecutive readings (SoC %, power kW
with + meaning charging, optional temperature) and gets a small per-day tally back. ``assess`` turns the
last two weeks of tallies into a score from 0 to 100, a grade and a short list of advice. Read-only: nothing
here controls a device.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

MAX_GAP_S = 900.0  # a longer gap between readings is a sensor outage, not time spent at that state
WINDOW_DAYS = 14  # how far back the score looks
MIN_HOURS = 6.0  # less recorded time than this and the score is still learning
GOOD, FAIR = 85, 65  # grade cut-offs
R_GAS = 8.314  # J/(mol K)
REF_C = 25.0  # the temperature the ageing multiplier is quoted against


@dataclass(frozen=True)
class Chem:
    """One cell chemistry: the limits that matter and how heavily each stress counts (the w_* points)."""

    id: str
    name: str
    soc_high: float  # at or above this % counts as time held full
    dwell_high_h: float  # hours a day at that level before the full penalty applies
    soc_low: float  # at or below this % counts as time held empty
    dwell_low_h: float
    full_soc: float  # this % or more counts as a full charge
    full_every_days: int  # 0 = this chemistry does not need periodic full charges
    t_charge_min: float  # never charge below this temperature (lithium plating), degrees C
    t_warn: float  # above this temperature ageing speeds up sharply, degrees C
    ea_kj: float  # activation energy for the heat model, kJ/mol
    c_charge: float  # charging faster than this C-rate counts as hard
    c_discharge: float
    cycle_life: int  # equivalent full cycles to about 80% health (typical)
    storage_lo: int  # best resting SoC range when the pack sits unused
    storage_hi: int
    w_high: float
    w_low: float
    w_hot: float
    w_cold: float
    w_fast: float
    w_cal: float
    notes: str = ""


PROFILES: dict[str, Chem] = {c.id: c for c in (
    Chem("lfp", "LFP (lithium iron phosphate)", soc_high=90, dwell_high_h=12, soc_low=10, dwell_low_h=6,
         full_soc=99, full_every_days=14, t_charge_min=0, t_warn=40, ea_kj=50, c_charge=0.5, c_discharge=1.0,
         cycle_life=4000, storage_lo=40, storage_hi=60,
         w_high=8, w_low=10, w_hot=15, w_cold=25, w_fast=10, w_cal=12,
         notes="Tolerates full charge well. A full charge every couple of weeks lets the battery management "
               "system recalibrate its SoC reading. Never charge below freezing."),
    Chem("nmc", "NMC (nickel manganese cobalt)", soc_high=80, dwell_high_h=6, soc_low=10, dwell_low_h=6,
         full_soc=99, full_every_days=0, t_charge_min=0, t_warn=35, ea_kj=55, c_charge=1.0, c_discharge=2.0,
         cycle_life=1500, storage_lo=30, storage_hi=60,
         w_high=25, w_low=10, w_hot=20, w_cold=25, w_fast=15, w_cal=0,
         notes="Wears faster when held near full. Keep the daily range roughly 20-80% and charge to 100% only "
               "for a long trip."),
    Chem("nca", "NCA (nickel cobalt aluminium)", soc_high=80, dwell_high_h=6, soc_low=10, dwell_low_h=6,
         full_soc=99, full_every_days=0, t_charge_min=0, t_warn=35, ea_kj=55, c_charge=1.0, c_discharge=2.0,
         cycle_life=1200, storage_lo=30, storage_hi=60,
         w_high=25, w_low=10, w_hot=20, w_cold=25, w_fast=15, w_cal=0,
         notes="Similar to NMC: avoid sitting full, avoid heat."),
    Chem("lto", "LTO (lithium titanate)", soc_high=100, dwell_high_h=24, soc_low=0, dwell_low_h=24,
         full_soc=99, full_every_days=0, t_charge_min=-30, t_warn=55, ea_kj=40, c_charge=4.0, c_discharge=6.0,
         cycle_life=15000, storage_lo=30, storage_hi=70,
         w_high=0, w_low=0, w_hot=10, w_cold=10, w_fast=5, w_cal=0,
         notes="Very tolerant of depth, speed and cold. Heat is still the main stress."),
    Chem("lead_acid", "Lead-acid (AGM or flooded)", soc_high=100, dwell_high_h=24, soc_low=50, dwell_low_h=6,
         full_soc=98, full_every_days=7, t_charge_min=-10, t_warn=30, ea_kj=40, c_charge=0.2, c_discharge=0.3,
         cycle_life=500, storage_lo=80, storage_hi=100,
         w_high=0, w_low=25, w_hot=20, w_cold=10, w_fast=10, w_cal=20,
         notes="Hates sitting part-charged (sulfation). Recharge fully often and keep it cool."),
)}


def profile(chem_id: str | None) -> Chem | None:
    """The profile for an id such as "lfp" (any case), or None for blank or unknown."""
    return PROFILES.get(str(chem_id or "").strip().lower())


def profile_list() -> list[dict[str, Any]]:
    """What the panel needs to offer the choice and show the limits being used."""
    return [{"id": c.id, "name": c.name, "notes": c.notes, "soc_high": c.soc_high, "soc_low": c.soc_low,
             "full_every_days": c.full_every_days, "t_warn": c.t_warn, "t_charge_min": c.t_charge_min,
             "cycle_life": c.cycle_life, "storage": [c.storage_lo, c.storage_hi]} for c in PROFILES.values()]


def arrhenius(temp_c: float, ea_kj: float, ref_c: float = REF_C) -> float:
    """How many times faster the cells age at temp_c than at ref_c (Arrhenius), clamped to 0.05..20."""
    t, t0 = temp_c + 273.15, ref_c + 273.15
    if t <= 0:
        return 0.05
    x = ea_kj * 1000.0 / R_GAS * (1.0 / t0 - 1.0 / t)
    return min(20.0, max(0.05, math.exp(min(x, 50.0))))


@dataclass(frozen=True)
class Sample:
    ts: float  # epoch seconds
    soc: float | None  # %
    kw: float | None  # + charging, - discharging
    temp_c: float | None = None


def new_day(day: str) -> dict[str, Any]:
    """An empty tally for one local day (hours and kWh are running sums)."""
    return {"d": day, "h": 0.0, "high_h": 0.0, "low_h": 0.0, "hot_h": 0.0, "t_h": 0.0, "arr_h": 0.0,
            "cold_chg_h": 0.0, "fast_h": 0.0, "in_kwh": 0.0, "out_kwh": 0.0, "full": 0,
            "soc_min": None, "soc_max": None, "t_max": None}


def integrate(day: dict[str, Any], prev: Sample, cur: Sample, chem: Chem, cap_kwh: float,
              max_gap_s: float = MAX_GAP_S) -> None:
    """Add the interval from prev to cur to the day's tally, holding prev's state across it."""
    if prev.soc is None:
        return
    dt_h = min(max(cur.ts - prev.ts, 0.0), max_gap_s) / 3600.0
    if dt_h <= 0:
        return
    soc, kw, temp = prev.soc, prev.kw or 0.0, prev.temp_c
    day["h"] += dt_h
    if soc >= chem.soc_high:
        day["high_h"] += dt_h
    if soc <= chem.soc_low:
        day["low_h"] += dt_h
    if soc >= chem.full_soc:
        day["full"] = 1
    day["soc_min"] = soc if day["soc_min"] is None else min(day["soc_min"], soc)
    day["soc_max"] = soc if day["soc_max"] is None else max(day["soc_max"], soc)
    if kw > 0:
        day["in_kwh"] += kw * dt_h
    elif kw < 0:
        day["out_kwh"] += -kw * dt_h
    if cap_kwh > 0:
        c = kw / cap_kwh
        if (c > chem.c_charge) or (-c > chem.c_discharge):
            day["fast_h"] += dt_h
    if temp is not None:
        day["t_h"] += dt_h
        day["arr_h"] += dt_h * arrhenius(temp, chem.ea_kj)
        day["t_max"] = temp if day["t_max"] is None else max(day["t_max"], temp)
        if temp > chem.t_warn:
            day["hot_h"] += dt_h
        if kw > 0.05 and temp < chem.t_charge_min:
            day["cold_chg_h"] += dt_h


def tally_hourly(rows: list[list[Any]], chem: Chem, cap_kwh: float, day_of: Callable[[float], str]) -> list[dict[str, Any]]:
    """Day tallies from stored hourly history rows ([hour, pv, load, grid, batt, soc, ...], batt + = charging).

    An hour is a mean, so a short spell at 100% inside it reads a little under full: this under-counts full
    charges and high-SoC time slightly. Hours with a gap before them are skipped. There is no temperature
    in the history, so heat and cold-charging stay unscored for the past."""
    days: dict[str, dict[str, Any]] = {}
    prev: Sample | None = None
    for r in sorted(rows, key=lambda r: r[0]):
        cur = Sample(float(r[0]), r[5], r[4])
        if prev is not None and cur.ts - prev.ts <= 3600.0 + 1.0:
            key = day_of(prev.ts)
            integrate(days.setdefault(key, new_day(key)), prev, cur, chem, cap_kwh, max_gap_s=3600.0 + 1.0)
        prev = cur
    return [days[k] for k in sorted(days)]


def _advice(code: str, level: str, text: str, **params: Any) -> dict[str, Any]:
    return {"code": code, "level": level, "text": text, "params": params}


def assess(chem: Chem, days: list[dict[str, Any]], cap_kwh: float, now_ts: float,
           last_full_ts: float | None) -> dict[str, Any]:
    """Score the last WINDOW_DAYS of tallies. Returns state "learning" until enough time is recorded."""
    rows = sorted(days, key=lambda d: d["d"])[-WINDOW_DAYS:]
    hrs = sum(d["h"] for d in rows)
    days_since = None if last_full_ts is None else max(0.0, (now_ts - last_full_ts) / 86400.0)
    out: dict[str, Any] = {"state": "learning", "score": None, "grade": None, "penalties": {}, "advice": [],
                           "unscored": [], "aging_x": None, "efc_per_day": None, "cycle_years": None,
                           "days_since_full": None if days_since is None else round(days_since, 1),
                           "hours": round(hrs, 1), "chem": chem.id}
    if hrs < MIN_HOURS:
        return out
    n_days = hrs / 24.0
    total = {k: sum(d[k] for d in rows) for k in ("high_h", "low_h", "hot_h", "t_h", "arr_h", "cold_chg_h",
                                                   "fast_h", "in_kwh", "out_kwh")}
    pen: dict[str, float] = {}
    advice: list[dict[str, Any]] = []

    high_avg = total["high_h"] / n_days
    load = min(1.0, high_avg / chem.dwell_high_h) if chem.w_high else 0.0
    pen["high_soc"] = chem.w_high * load
    if load >= 0.5:
        advice.append(_advice("dwell_high", "warn",
                              f"Held above {chem.soc_high:g}% for {high_avg:.1f} h a day. Charge later in the day "
                              "or lower the daily cap if you can.", hours=round(high_avg, 1), soc=chem.soc_high))

    low_avg = total["low_h"] / n_days
    load = min(1.0, low_avg / chem.dwell_low_h) if chem.w_low else 0.0
    pen["low_soc"] = chem.w_low * load
    if load >= 0.5:
        advice.append(_advice("dwell_low", "warn",
                              f"Held below {chem.soc_low:g}% for {low_avg:.1f} h a day. Keep a reserve above that.",
                              hours=round(low_avg, 1), soc=chem.soc_low))

    covered = total["t_h"] >= 0.5 * hrs
    if covered:
        hot_frac = total["hot_h"] / total["t_h"]
        pen["heat"] = chem.w_hot * min(1.0, hot_frac * 4.0)
        out["aging_x"] = round(total["arr_h"] / total["t_h"], 2)
        if hot_frac >= 0.05:
            advice.append(_advice("hot", "warn",
                                  f"Above {chem.t_warn:g}°C for {hot_frac * 100:.0f}% of the time. Heat is the main "
                                  "ageing driver: improve shade or airflow.", pct=round(hot_frac * 100), temp=chem.t_warn))
        cold_h = total["cold_chg_h"]
        pen["cold_charge"] = chem.w_cold * min(1.0, cold_h / 2.0)
        if cold_h > 0.25:
            advice.append(_advice("cold_charge", "alert",
                                  f"Charged for {cold_h:.1f} h below {chem.t_charge_min:g}°C. Cold charging damages "
                                  "the cells (lithium plating): pause charging until it warms.",
                                  hours=round(cold_h, 1), temp=chem.t_charge_min))
    else:
        out["unscored"].append("temperature")
        advice.append(_advice("no_temp", "info",
                              "No temperature reading: heat and cold-charging are not scored. Add a battery "
                              "temperature sensor for a full picture."))

    fast_frac = total["fast_h"] / hrs
    pen["fast"] = chem.w_fast * min(1.0, fast_frac * 10.0)
    if fast_frac >= 0.05:
        advice.append(_advice("fast", "warn",
                              f"Charging or discharging faster than {chem.c_charge:g}C for {fast_frac * 100:.0f}% of "
                              "the time. Lower power where you can.", pct=round(fast_frac * 100)))

    if chem.full_every_days and days_since is not None:
        every = chem.full_every_days
        pen["calibration"] = chem.w_cal * min(1.0, max(0.0, days_since - every) / every)
        if days_since >= every:
            advice.append(_advice("full_due", "warn" if days_since >= 1.5 * every else "info",
                                  f"No full charge for {days_since:.0f} days (this chemistry likes one every "
                                  f"{every}). Charge to 100% and hold briefly so the battery can recalibrate.",
                                  days=round(days_since), every=every))

    efc = (total["in_kwh"] + total["out_kwh"]) / (2.0 * cap_kwh) / n_days if cap_kwh > 0 else 0.0
    out["efc_per_day"] = round(efc, 2)
    if efc > 0.01:
        out["cycle_years"] = round(chem.cycle_life / (efc * 365.0), 1)

    score = max(0.0, min(100.0, 100.0 - sum(pen.values())))
    out.update(state="ok", score=round(score), grade="good" if score >= GOOD else "fair" if score >= FAIR else "poor",
               penalties={k: round(v, 1) for k, v in pen.items() if v > 0}, advice=advice)
    return out
