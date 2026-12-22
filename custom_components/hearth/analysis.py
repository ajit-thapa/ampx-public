"""Energy analysis: where each kWh came from and went, and what the system saved.

Pure Python, no Home Assistant imports. The websocket layer feeds it hourly (or
5-minute) mean power rows from the recorder; this module turns them into energy,
a source -> sink split (for the Sankey), and savings against a house with no
solar or battery:

    total savings  = cost without system - cost with system
                   = load * buy - (import * buy - export * sell)
    energy savings = (load - import) * buy      (negative when the grid charges the battery)
    feed-in income = export * sell
"""

from __future__ import annotations

import math
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any


def _num(v: Any, *, allow_negative: bool, name: str) -> float:
    try:
        f = float(v)
    except (TypeError, ValueError):
        raise ValueError(f"{name}: not a number: {v!r}") from None
    if not math.isfinite(f):
        raise ValueError(f"{name}: not finite: {v!r}")
    if f < 0 and not allow_negative:
        raise ValueError(f"{name}: negative: {f}")
    return f


def kwh(v: Any, *, allow_negative: bool = False) -> float:
    """Energy in kWh: finite, non-negative unless told otherwise."""
    return _num(v, allow_negative=allow_negative, name="kwh")


def kw(v: Any, *, allow_negative: bool = True) -> float:
    """Power in kW: finite; signed by default (battery and grid flow both ways)."""
    return _num(v, allow_negative=allow_negative, name="kw")


def rate(v: Any) -> float:
    """Tariff rate in c/kWh: finite, non-negative."""
    return _num(v, allow_negative=False, name="rate")


SOURCES = ("pv", "battery", "grid")
SINKS = ("load", "battery", "grid")


@dataclass
class Row:
    """One interval of mean power in kW. grid: + import, - export. battery: + discharge, - charge."""

    start: datetime
    hours: float
    pv: float = 0.0
    grid: float = 0.0
    battery: float = 0.0
    soc: float | None = None
    buy: float = 0.0  # c/kWh
    sell: float = 0.0  # c/kWh
    energy: dict[str, float] | None = None  # measured kWh: pv, imp, exp, chg, dis, load (wins over power)


@dataclass
class Totals:
    pv: float = 0.0
    imp: float = 0.0
    exp: float = 0.0
    charge: float = 0.0
    discharge: float = 0.0
    load: float = 0.0
    energy_savings: float = 0.0  # dollars
    feed_in: float = 0.0  # dollars
    import_cost: float = 0.0  # dollars paid for grid energy (no supply charge)
    flows: dict[str, float] = field(default_factory=dict)  # "pv>load" -> kWh

    @property
    def savings(self) -> float:
        return self.energy_savings + self.feed_in

    def add(self, other: Totals) -> None:
        for k in ("pv", "imp", "exp", "charge", "discharge", "load", "energy_savings", "feed_in", "import_cost"):
            setattr(self, k, getattr(self, k) + getattr(other, k))
        for k, v in other.flows.items():
            self.flows[k] = self.flows.get(k, 0.0) + v

    def as_dict(self) -> dict[str, Any]:
        r = lambda v, n=2: round(v, n)
        return {
            "pv": r(self.pv), "import": r(self.imp), "export": r(self.exp),
            "charge": r(self.charge), "discharge": r(self.discharge), "load": r(self.load),
            "energy_savings": r(self.energy_savings), "feed_in": r(self.feed_in), "import_cost": r(self.import_cost), "savings": r(self.savings),
            "flows": {k: r(v) for k, v in self.flows.items() if v >= 0.005},
        }


def interval(row: Row) -> Totals:
    """Energy, source -> sink split and money for one interval."""
    if row.energy is not None:
        e = {k: max(float(row.energy.get(k) or 0.0), 0.0) for k in ("pv", "imp", "exp", "chg", "dis")}
        pv, imp, exp, chg, dis = e["pv"], e["imp"], e["exp"], e["chg"], e["dis"]
        load = row.energy.get("load")
        load = max(float(load), 0.0) if load is not None else max(pv + imp + dis - exp - chg, 0.0)
    else:
        h = max(row.hours, 0.0)
        pv = max(row.pv, 0.0) * h
        imp, exp = max(row.grid, 0.0) * h, max(-row.grid, 0.0) * h
        dis, chg = max(row.battery, 0.0) * h, max(-row.battery, 0.0) * h
        load = max(pv + imp + dis - exp - chg, 0.0)

    supply = {"pv": pv, "battery": dis, "grid": imp}
    demand = {"load": load, "battery": chg, "grid": exp}
    flows: dict[str, float] = {}
    # Solar serves the house first, then the battery, then export; the battery serves the
    # house, then export; the grid serves the house, then the battery.
    for src, sinks in (("pv", ("load", "battery", "grid")), ("battery", ("load", "grid")), ("grid", ("load", "battery"))):
        for snk in sinks:
            take = min(supply[src], demand[snk])
            if take > 0:
                flows[f"{src}>{snk}"] = flows.get(f"{src}>{snk}", 0.0) + take
                supply[src] -= take
                demand[snk] -= take

    return Totals(
        pv=pv, imp=imp, exp=exp, charge=chg, discharge=dis, load=load,
        energy_savings=(load - imp) * row.buy / 100, feed_in=exp * row.sell / 100,
        import_cost=imp * row.buy / 100, flows=flows,
    )


def summarise(rows: Iterable[Row], bucket: Callable[[datetime], str]) -> tuple[Totals, list[dict[str, Any]]]:
    """Grand total plus one entry per bucket key (hour, day or month), in time order."""
    total, groups, order = Totals(), {}, []
    for row in rows:
        t = interval(row)
        total.add(t)
        key = bucket(row.start)
        if key not in groups:
            groups[key] = Totals()
            order.append(key)
        groups[key].add(t)
    return total, [{"key": k, **groups[k].as_dict()} for k in order]


def cumulative_savings(rows: Iterable[Row]) -> list[dict[str, Any]]:
    """Running total of savings in dollars through the period, one point per row."""
    run, out = 0.0, []
    for row in rows:
        run += interval(row).savings
        out.append({"t": row.start.isoformat(), "v": round(run, 3)})
    return out


# ---- bills: monthly gas / electricity sensors for the Trends view -------------
_USAGE_UNITS = {"kwh", "mwh", "mj", "m³", "m3", "ft³", "ccf"}


def classify_bill(entity_id: str, name: str, device_class: str | None, unit: str | None) -> tuple[str, str]:
    """('gas'|'elec', 'cost'|'usage') for a bill sensor, from its name, class and unit."""
    text = f"{entity_id} {name}".lower()
    kind = "gas" if "gas" in text else "elec"
    u = (unit or "").strip().lower()
    usage = u in _USAGE_UNITS or device_class in ("energy", "gas")
    return kind, "usage" if usage else "cost"


def to_kwh(v: float, unit: str | None) -> float:
    """Gas and electricity usage in kWh (MJ / 3.6; MWh x 1000; other units pass through)."""
    u = (unit or "").strip().lower()
    if u == "mj":
        return v / 3.6
    if u == "mwh":
        return v * 1000
    return v


def month_rows(year: int, changes: dict[str, float]) -> list[tuple[str, float | None]]:
    """Twelve (YYYY-MM, value|None) rows for a year; values rounded to 2 places."""
    out = []
    for m in range(1, 13):
        key = f"{year:04d}-{m:02d}"
        v = changes.get(key)
        out.append((key, None if v is None else round(v, 2)))
    return out
