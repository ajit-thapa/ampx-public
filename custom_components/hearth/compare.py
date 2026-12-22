"""Metered vs modelled cost, five minutes at a time (pure Python, no Home Assistant imports).

Watch-only evidence: it never writes anything. For every clean five-minute window it adds up
  metered  - what the house really paid: import less paid export, at the sampled tariffs
  modelled - what the same window would have cost with a virtual battery that follows the plan's
             decision for that slot (top-up, export, self-use or hold)
A window is thrown away if a sample gap passes 90 s, a reading is missing, or the clock goes back.
At local midnight the day is closed and the model starts again from the real charge.

  modelled = raw model - stock credit + wear difference
  stock credit = extra energy the model holds at the end of the day, valued at the cheapest
                 forecast buy price over the next day divided by charge efficiency (never below 0)

A positive saving means the plan would have cost less. It is evidence, not a verified bill saving.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

WINDOW_S = 300.0
MAX_GAP_S = 90.0
KEEP_DAYS = 120


@dataclass
class Spec:
    capacity_kwh: float = 13.5
    efficiency: float = 0.90      # round trip, split evenly between charge and discharge
    reserve_pct: float = 20.0
    max_kw: float = 5.0
    topup_kw: float = 5.0
    export_kw: float = 5.0
    wear_c: float = 0.0           # cents per kWh discharged


@dataclass
class Sample:
    ts: float
    pv: float
    load: float
    grid: float                   # + import
    batt: float                   # + charging
    soc: float
    buy_c: float
    sell_c: float
    action: str = "self-use"


def model_batt_kw(action: str, net: float, spec: Spec) -> float:
    """Battery power (+ charging) the virtual battery would run, given the load less solar (``net``)."""
    if action == "top-up":
        return min(spec.topup_kw, spec.max_kw)
    if action == "export":
        return -min(spec.export_kw, spec.max_kw)
    if net < 0:  # surplus solar always fills the battery
        return min(-net, spec.max_kw)
    if action == "hold":
        return 0.0
    return -min(net, spec.max_kw)  # self-use: the battery covers the house


@dataclass
class Compare:
    spec: Spec = field(default_factory=Spec)
    model_kwh: float | None = None
    day: str = ""
    win: dict[str, float] = field(default_factory=dict)
    last_ts: float | None = None
    metered_c: float = 0.0
    modelled_c: float = 0.0
    real_dis_kwh: float = 0.0
    model_dis_kwh: float = 0.0
    windows: int = 0
    dropped: int = 0
    ran: bool = False
    last_soc: float | None = None
    days: list[dict[str, Any]] = field(default_factory=list)

    # ---- persistence -----------------------------------------------------
    def dump(self) -> dict[str, Any]:
        return {"days": self.days[-KEEP_DAYS:]}

    def load(self, data: dict[str, Any] | None) -> None:
        self.days = list((data or {}).get("days", []))[-KEEP_DAYS:]

    # ---- the window machinery -------------------------------------------
    def _drop(self) -> None:
        if self.win:
            self.dropped += 1
        self.win = {}

    def feed(self, s: Sample | None, day: str, *, hearth_ran: bool, cheapest_next_c: float | None = None) -> None:
        """One sample a minute or faster. ``None`` is a missing reading. ``day`` is the local date."""
        if day != self.day:
            self.close_day(self.day, hearth_ran=self.ran, cheapest_next_c=cheapest_next_c)
            self.day = day
            self.model_kwh = None
            self.last_ts = None
            self.win = {}
        self.ran = hearth_ran
        if s is None:
            self._drop()
            self.last_ts = None
            return
        self.last_soc = s.soc
        if self.model_kwh is None:
            self.model_kwh = s.soc / 100 * self.spec.capacity_kwh
        if self.last_ts is not None and (s.ts <= self.last_ts or s.ts - self.last_ts > MAX_GAP_S):
            self._drop()
            if s.ts <= self.last_ts:
                self.last_ts = s.ts
                return
        dt = 0.0 if self.last_ts is None else s.ts - self.last_ts
        self.last_ts = s.ts
        if dt <= 0:
            return
        h = dt / 3600.0
        half = self.spec.efficiency ** 0.5
        net = s.load - s.pv
        mkw = model_batt_kw(s.action, net, self.spec)
        if mkw > 0:   # charging: stored energy grows by what reaches the cells
            mkw = min(mkw, (self.spec.capacity_kwh - self.model_kwh) / (h * half)) if h else mkw
            self.model_kwh += mkw * h * half
        else:         # discharging: the cells give up more than reaches the house
            floor = self.spec.reserve_pct / 100 * self.spec.capacity_kwh
            mkw = -min(-mkw, max(self.model_kwh - floor, 0.0) * half / h) if h else mkw
            self.model_kwh += mkw * h / half
        mgrid = net + mkw
        w = self.win
        w["t"] = w.get("t", 0.0) + dt
        w["metered"] = w.get("metered", 0.0) + (max(s.grid, 0.0) * s.buy_c - max(-s.grid, 0.0) * s.sell_c) * h
        w["modelled"] = w.get("modelled", 0.0) + (max(mgrid, 0.0) * s.buy_c - max(-mgrid, 0.0) * s.sell_c) * h
        w["real_dis"] = w.get("real_dis", 0.0) + max(-s.batt, 0.0) * h
        w["model_dis"] = w.get("model_dis", 0.0) + max(-mkw, 0.0) * h
        if w["t"] >= WINDOW_S:
            self.metered_c += w["metered"]
            self.modelled_c += w["modelled"]
            self.real_dis_kwh += w["real_dis"]
            self.model_dis_kwh += w["model_dis"]
            self.windows += 1
            self.win = {}

    def close_day(self, day: str, *, hearth_ran: bool, cheapest_next_c: float | None, real_end_kwh: float | None = None) -> None:
        if day and self.windows:
            credit = 0.0
            if real_end_kwh is None and self.last_soc is not None:
                real_end_kwh = self.last_soc / 100 * self.spec.capacity_kwh
            if cheapest_next_c is not None and self.model_kwh is not None and real_end_kwh is not None:
                credit = max(self.model_kwh - real_end_kwh, 0.0) * cheapest_next_c / self.spec.efficiency
            wear_diff = (self.model_dis_kwh - self.real_dis_kwh) * self.spec.wear_c
            modelled = self.modelled_c - credit + wear_diff
            self.days.append({
                "d": day, "metered_c": round(self.metered_c, 1), "modelled_c": round(modelled, 1),
                "saving_c": round(self.metered_c - modelled, 1), "windows": self.windows,
                "dropped": self.dropped, "by": "hearth" if hearth_ran else "other",
            })
            self.days = self.days[-KEEP_DAYS:]
        self.metered_c = self.modelled_c = self.real_dis_kwh = self.model_dis_kwh = 0.0
        self.windows = self.dropped = 0


def summary(days: list[dict[str, Any]], last: int = 30) -> dict[str, Any]:
    """Average daily saving (cents) overall and split by who was running the battery."""
    recent = days[-last:]

    def mean(rows: list[dict[str, Any]]) -> float | None:
        return round(sum(r["saving_c"] for r in rows) / len(rows), 1) if rows else None

    a = [r for r in recent if r.get("by") == "hearth"]
    o = [r for r in recent if r.get("by") != "hearth"]
    return {"days": len(recent), "saving_c_per_day": mean(recent), "hearth_days": len(a), "other_days": len(o),
            "hearth_saving_c_per_day": mean(a), "other_saving_c_per_day": mean(o),
            "note": "Positive means the plan would have cost less. Evidence only, not a verified bill saving."}
