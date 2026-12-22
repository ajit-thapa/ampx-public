"""Tariff engine. Pure Python, no Home Assistant imports.

Three kinds of plan:

* ``tou``: time of use (cheap window, peak, off-peak, two feed-in windows), all set in ``Plan``.
* ``flat``: one import rate and one feed-in rate all day.
* ``dynamic``: live prices from a price sensor and its forecast (Amber and similar), see ``Dynamic``.
  Hours with no price fall back to the time-of-use plan.

Rates are in cents per kWh.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import date, datetime, timedelta
from typing import Any

PEAK = "peak"
SHOULDER = "shoulder"
OFF_PEAK = "off_peak"


@dataclass(frozen=True)
class Plan:
    """Tariff rates and windows."""

    kind: str = "tou"  # tou | flat | dynamic (dynamic prices live in ``Dynamic``; this plan is its fallback)
    flat_rate: float = 30.0
    flat_fit: float = 5.0

    high_season_peak: float = 41.91
    low_season_peak: float = 42.416
    shoulder: float = 11.11
    off_peak: float = 32.12
    supply_charge: float = 166.617  # cents per day
    fit_evening: float = 28.0
    fit_morning: float = 3.0
    fit_off_peak: float = 3.0
    high_months: tuple[int, ...] = (11, 12, 1, 2, 3)
    shoulder_window: tuple[int, int] = (10, 14)
    peak_window: tuple[int, int] = (16, 20)
    fit_evening_window: tuple[int, int] = (17, 21)
    fit_morning_window: tuple[int, int] = (7, 8)
    peak_days: str = "business"  # business (weekdays, not holidays) | weekdays | everyday
    # Demand charge (a network demand tariff): highest 30-minute import in the window sets a
    # per-kW-per-day charge for the whole month. 0 = plan has no demand charge.
    demand_rate_high: float = 0.0  # c/kW/day in high season (high_months)
    demand_rate_low: float = 0.0  # c/kW/day otherwise
    demand_window_summer: tuple[int, int] = (14, 20)  # high season, Nov-Mar
    demand_window_winter: tuple[int, int] = (17, 21)  # Jun-Aug
    demand_window_other: tuple[int, int] = (14, 20)
    winter_months: tuple[int, ...] = (6, 7, 8)


def _in(hour: int, window: tuple[int, int]) -> bool:
    start, end = window
    if start <= end:
        return start <= hour < end
    return hour >= start or hour < end


def is_business_day(day: date, is_holiday: bool = False) -> bool:
    """Peak only applies Monday to Friday, excluding public holidays."""
    return day.weekday() < 5 and not is_holiday


def demand_rate(day: date, plan: Plan) -> float:
    """c/kW/day for the month ``day`` is in."""
    return plan.demand_rate_high if day.month in plan.high_months else plan.demand_rate_low


def demand_window(day: date, plan: Plan) -> tuple[int, int]:
    if day.month in plan.high_months:
        return plan.demand_window_summer
    if day.month in plan.winter_months:
        return plan.demand_window_winter
    return plan.demand_window_other


def in_demand_window(now: datetime, plan: Plan, is_holiday: bool = False) -> bool:
    """True while grid import counts toward the month's demand peak (business days only)."""
    if demand_rate(now.date(), plan) <= 0 or not is_business_day(now.date(), is_holiday):
        return False
    return _in(now.hour, demand_window(now.date(), plan))


def demand_cost(max_kw: float, day: date, plan: Plan) -> float:
    """Dollars for the month: peak kW x days in the month x rate."""
    import calendar

    days = calendar.monthrange(day.year, day.month)[1]
    return max(max_kw, 0.0) * days * demand_rate(day, plan) / 100


def peak_day(day: date, plan: Plan, is_holiday: bool = False) -> bool:
    if plan.peak_days == "everyday":
        return True
    if plan.peak_days == "weekdays":
        return day.weekday() < 5
    return is_business_day(day, is_holiday)


def is_high_season(day: date, plan: Plan) -> bool:
    return day.month in plan.high_months


def period(now: datetime, plan: Plan, is_holiday: bool = False) -> str:
    """Return the import period active at ``now``. A flat plan is one period all day."""
    if plan.kind == "flat":
        return SHOULDER
    hour = now.hour
    if _in(hour, plan.shoulder_window):
        return SHOULDER
    if _in(hour, plan.peak_window) and peak_day(now.date(), plan, is_holiday):
        return PEAK
    return OFF_PEAK


def import_rate(now: datetime, plan: Plan, is_holiday: bool = False) -> float:
    if plan.kind == "flat":
        return plan.flat_rate
    current = period(now, plan, is_holiday)
    if current == SHOULDER:
        return plan.shoulder
    if current == PEAK:
        return plan.high_season_peak if is_high_season(now.date(), plan) else plan.low_season_peak
    return plan.off_peak


def feed_in_rate(now: datetime, plan: Plan) -> float:
    if plan.kind == "flat":
        return plan.flat_fit
    if _in(now.hour, plan.fit_evening_window):
        return plan.fit_evening
    if _in(now.hour, plan.fit_morning_window):
        return plan.fit_morning
    return plan.fit_off_peak


def export_pays(now: datetime, plan: Plan) -> bool:
    """True while the feed-in rate is at the plan's best. A flat feed-in always pays."""
    if plan.kind == "flat":
        return True
    return feed_in_rate(now, plan) >= max(plan.fit_evening, plan.fit_morning, plan.fit_off_peak)


def next_change(
    now: datetime,
    plan: Plan,
    holiday: Callable[[date], bool] | None = None,
) -> tuple[datetime, str]:
    """Return when the import period next changes, and what it changes to.

    ``holiday`` answers whether a given date is a public holiday; unknown future
    dates should return False.
    """
    holiday = holiday or (lambda _d: False)
    current = period(now, plan, holiday(now.date()))
    probe = now.replace(minute=0, second=0, microsecond=0)
    for _ in range(24 * 8):
        probe += timedelta(hours=1)
        found = period(probe, plan, holiday(probe.date()))
        if found != current:
            return probe, found
    return probe, current


def schedule(
    day: date, plan: Plan, is_holiday: bool = False
) -> list[tuple[int, float, float]]:
    """24 rows of (hour, import c/kWh, feed-in c/kWh) for charting."""
    rows = []
    for hour in range(24):
        stamp = datetime(day.year, day.month, day.day, hour)
        rows.append(
            (hour, import_rate(stamp, plan, is_holiday), feed_in_rate(stamp, plan))
        )
    return rows


def export_kwh_to_cover(plan: Plan) -> float:
    """kWh to export at the best feed-in rate to cover the daily supply charge."""
    fit = plan.flat_fit if plan.kind == "flat" else plan.fit_evening
    if fit <= 0:
        return 0.0
    return round(plan.supply_charge / fit, 2)


def solar_day(forecast_kwh: float | None, threshold_kwh: float) -> str:
    if forecast_kwh is None:
        return "unknown"
    return "low" if forecast_kwh < threshold_kwh else "ok"


def pv_shortfall(
    forecast_kwh: float,
    battery_soc: float,
    battery_capacity_kwh: float,
    ev_plugged: bool = False,
    ev_soc: float | None = None,
    ev_target: float | None = None,
    ev_capacity_kwh: float = 0.0,
) -> float:
    """kWh the sun is not forecast to cover (battery room plus EV need)."""
    need = max(0.0, 100 - battery_soc) / 100 * battery_capacity_kwh
    if ev_plugged and ev_soc is not None and ev_target is not None:
        need += max(0.0, ev_target - ev_soc) / 100 * ev_capacity_kwh
    return round(need - forecast_kwh, 1)


def stored_kwh(soc: float, capacity_kwh: float) -> float:
    return round(max(0.0, min(100.0, soc)) / 100 * capacity_kwh, 1)


def usable_kwh(soc: float, capacity_kwh: float, reserve_pct: float = 20.0) -> float:
    return round(max(0.0, soc - reserve_pct) / 100 * capacity_kwh, 1)


def room_kwh(soc: float, capacity_kwh: float) -> float:
    return round(capacity_kwh - stored_kwh(soc, capacity_kwh), 1)


def battery_runtime(
    now: datetime,
    soc: float | None,
    capacity_kwh: float,
    reserve_pct: float,
    profile: list[float] | None,
    house_kwh_per_day: float,
    plan: Plan,
) -> dict | None:
    """How long the battery carries the house on its own: no solar, no grid.

    Walks the hour-of-day load profile (kWh per hour) from now until the usable
    energy above the reserve runs out, capped at two days. ``covers_cheap`` says
    whether it lasts until the next cheap (shoulder) window opens.
    """
    if soc is None:
        return None
    left = max(soc - reserve_pct, 0.0) / 100 * capacity_kwh
    rates = profile if profile and len(profile) == 24 else [house_kwh_per_day / 24] * 24
    t, hours, cap = now, 0.0, 48.0
    while left > 1e-9 and hours < cap:
        step = min(1 - (t.minute * 60 + t.second) / 3600, cap - hours) or 1.0
        rate = max(rates[t.hour], 1e-6)
        if rate * step >= left:
            step = left / rate
            left = 0.0
        else:
            left -= rate * step
        hours += step
        t = now + timedelta(hours=hours)
    hours = round(min(hours, cap), 2)
    empty = now + timedelta(hours=hours)
    if _in(now.hour, plan.shoulder_window):
        cheap = now
    else:
        cheap = now.replace(hour=plan.shoulder_window[0], minute=0, second=0, microsecond=0)
        if cheap <= now:
            cheap += timedelta(days=1)
    return {"hours": hours, "empty_at": empty, "covers_cheap": empty >= cheap}


def battery_budget(
    now: datetime,
    soc: float | None,
    capacity_kwh: float,
    reserve_pct: float,
    plan: Plan,
    house_kwh_per_day: float,
    supply_left_dollars: float,
    profile: list[float] | None = None,
) -> dict | None:
    """What the home battery has to cover until the next cheap (shoulder) window.

    Needs, in order: the house until the shoulder window opens, then enough evening
    export to cover what is left of the daily supply charge. Whatever remains is
    spare: safe to put into the EV or to export. Inside the shoulder window the grid
    is cheap, so nothing needs covering.
    """
    if soc is None:
        return None
    usable = max(soc - reserve_pct, 0.0) / 100 * capacity_kwh
    start, end = plan.shoulder_window
    if _in(now.hour, plan.shoulder_window):
        hours = 0.0
    else:
        nxt = now.replace(hour=start, minute=0, second=0, microsecond=0)
        if nxt <= now:
            nxt += timedelta(days=1)
        hours = (nxt - now).total_seconds() / 3600
    if profile and len(profile) == 24 and hours:
        # walk the hour-of-day profile (kWh per hour) from now to the window
        house, t, left = 0.0, now, hours
        while left > 1e-6:
            step = min(left, 1 - t.minute / 60) or 1.0
            house += profile[t.hour] * step
            t = t.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
            left -= step
    else:
        house = house_kwh_per_day / 24 * hours
    fit_end = plan.fit_evening_window[1]
    supply = 0.0
    if plan.fit_evening > 0 and now.hour < fit_end and supply_left_dollars > 0:
        supply = supply_left_dollars / (plan.fit_evening / 100)
    spare = usable - house - supply
    return {
        "usable": round(usable, 1),
        "house": round(house, 1),
        "hours": round(hours, 1),
        "until": f"{start:02d}:00",
        "supply": round(supply, 1),
        "spare": round(spare, 1),
        "ok": spare >= 0,
    }


class FixedTOU:
    """Tariff interface used by the planner.

    Any tariff (a dynamic one such as Amber later) only needs ``rate`` and ``slots``
    and the ``deterministic`` flag; the planner never looks inside the tariff.
    """

    deterministic = True

    def __init__(self, plan: Plan, holiday: Callable[[date], bool] | None = None) -> None:
        self.plan = plan
        self.holiday = holiday or (lambda _d: False)

    def rate(self, ts: datetime) -> tuple[float, float, str]:
        """(import c/kWh, feed-in c/kWh, period) at ``ts``."""
        hol = self.holiday(ts.date())
        return import_rate(ts, self.plan, hol), feed_in_rate(ts, self.plan), period(ts, self.plan, hol)

    def slots(self, start: datetime, hours: int = 48, minutes: int = 30) -> list[tuple[datetime, float, float, str]]:
        first = start.replace(minute=(start.minute // minutes) * minutes, second=0, microsecond=0)
        n = hours * 60 // minutes
        return [(t, *self.rate(t)) for t in (first + timedelta(minutes=minutes * i) for i in range(n))]

    # What the rest of Hearth asks of a tariff: the period, rates and windows at a moment.
    def period(self, ts: datetime) -> str:
        return period(ts, self.plan, self.holiday(ts.date()))

    def import_rate(self, ts: datetime) -> float:
        return import_rate(ts, self.plan, self.holiday(ts.date()))

    def feed_in_rate(self, ts: datetime) -> float:
        return feed_in_rate(ts, self.plan)

    def export_pays(self, ts: datetime) -> bool:
        return export_pays(ts, self.plan)

    def next_change(self, ts: datetime) -> tuple[datetime, str]:
        return next_change(ts, self.plan, self.holiday)

    def schedule(self, day: date) -> list[tuple[int, float, float]]:
        return schedule(day, self.plan, self.holiday(day))


# ---- dynamic (live) prices ---------------------------------------------------------------

Interval = tuple[datetime, datetime, float]  # start, end, cents per kWh


def to_cents(value: Any, unit: str | None = None) -> float | None:
    """A price in cents per kWh. Units with a $ (or a bare number under 3, which can only be
    dollars for a household price) are dollars; c/kWh and ¢ are cents. Per-MWh prices (AEMO
    wholesale spot, $/MWh) are scaled down to per kWh."""
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    u = (unit or "").lower()
    if "mwh" in u:
        per_kwh = v / 1000
        return per_kwh if u.startswith(("c", "¢")) else per_kwh * 100
    if "$" in u or "aud" in u or "eur" in u or "gbp" in u or "usd" in u:
        return v * 100
    if "c" in u or "¢" in u:
        return v
    return v * 100 if abs(v) < 3 else v


def _stamp(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None


def parse_prices(state: Any, attributes: dict[str, Any] | None, unit: str | None, now: datetime,
                 negate: bool = False) -> list[Interval]:
    """Price intervals from a price sensor: its ``forecasts`` (Amber) or ``forecast`` / ``prices``
    list, plus the current state for the slot that is running now. Each item needs a start, and an
    end or a duration in minutes; the price is ``per_kwh``, ``price`` or ``value``. ``negate``
    flips the sign, for a feed-in sensor that shows negative when you are paid."""
    sign = -1.0 if negate else 1.0
    out: list[Interval] = []
    attrs = attributes or {}
    items = attrs.get("forecasts") or attrs.get("forecast") or attrs.get("prices") or []
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict):
            continue
        start = _stamp(item.get("start_time") or item.get("start") or item.get("period_start"))
        end = _stamp(item.get("end_time") or item.get("end") or item.get("period_end"))
        if start and end is None and item.get("duration"):
            end = start + timedelta(minutes=float(item["duration"]))
        raw = next((item[k] for k in ("per_kwh", "price", "value") if item.get(k) is not None), None)
        cents = to_cents(raw, unit)
        if start and end and end > start and cents is not None:
            out.append((start, end, sign * cents))
    current = to_cents(state, unit)
    if current is not None:
        # the running slot: from the start of this half hour to the first forecast, or 30 minutes
        first = now.replace(minute=(now.minute // 30) * 30, second=0, microsecond=0)
        if first.tzinfo is None and out and out[0][0].tzinfo is not None:
            first = first.replace(tzinfo=out[0][0].tzinfo)
        end = min((s for s, _e, _c in out if s > first), default=first + timedelta(minutes=30))
        out = [(s, e, c) for s, e, c in out if e > end or s >= end]
        out.insert(0, (first, end, sign * current))
    return sorted(out)


def _lookup(intervals: list[Interval], ts: datetime) -> float | None:
    for start, end, cents in intervals:
        try:
            if start <= ts < end:
                return cents
        except TypeError:  # naive and aware times: compare wall clock
            if start.replace(tzinfo=None) <= ts.replace(tzinfo=None) < end.replace(tzinfo=None):
                return cents
    return None


class Dynamic(FixedTOU):
    """Live prices. A slot is the cheap window (``shoulder``) at or under ``cheap_c``, and
    ``peak`` at or over ``peak_c``. Hours the price sensor doesn't reach use the time-of-use plan.

    ``plan`` is the fallback plan with its evening feed-in window moved onto the best export
    prices of the next day, so the rules planner exports when exporting pays most."""

    deterministic = False

    def __init__(self, fallback: Plan, buy: list[Interval], sell: list[Interval] | None = None,
                 cheap_c: float = 15.0, peak_c: float = 40.0,
                 holiday: Callable[[date], bool] | None = None, now: datetime | None = None) -> None:
        super().__init__(fallback, holiday)
        self.fallback = fallback
        self.buy, self.sell = buy, sell or []
        self.cheap_c, self.peak_c = cheap_c, peak_c
        if self.sell and now is not None:
            window = best_window(self.sell, now, hours=(fallback.fit_evening_window[1] - fallback.fit_evening_window[0]) % 24 or 4)
            if window:
                self.plan = replace(fallback, fit_evening_window=window)

    def live(self, ts: datetime) -> bool:
        return _lookup(self.buy, ts) is not None

    def import_rate(self, ts: datetime) -> float:
        cents = _lookup(self.buy, ts)
        return cents if cents is not None else import_rate(ts, self.fallback, self.holiday(ts.date()))

    def feed_in_rate(self, ts: datetime) -> float:
        cents = _lookup(self.sell, ts)
        return cents if cents is not None else feed_in_rate(ts, self.fallback)

    def period(self, ts: datetime) -> str:
        cents = _lookup(self.buy, ts)
        if cents is None:
            return period(ts, self.fallback, self.holiday(ts.date()))
        if cents <= self.cheap_c:
            return SHOULDER
        if cents >= self.peak_c:
            return PEAK
        return OFF_PEAK

    def rate(self, ts: datetime) -> tuple[float, float, str]:
        return self.import_rate(ts), self.feed_in_rate(ts), self.period(ts)

    def export_pays(self, ts: datetime) -> bool:
        """Feed-in now is within 10% of the best price in the next 12 hours, and positive."""
        now = self.feed_in_rate(ts)
        ahead = [self.feed_in_rate(ts + timedelta(minutes=30 * i)) for i in range(24)]
        return now > 0 and now >= 0.9 * max(ahead)

    def next_change(self, ts: datetime) -> tuple[datetime, str]:
        current = self.period(ts)
        probe = ts.replace(minute=(ts.minute // 30) * 30, second=0, microsecond=0)
        for _ in range(48 * 4):
            probe += timedelta(minutes=30)
            found = self.period(probe)
            if found != current:
                return probe, found
        return probe, current

    def schedule(self, day: date) -> list[tuple[int, float, float]]:
        tz = self.buy[0][0].tzinfo if self.buy else None
        stamps = [datetime(day.year, day.month, day.day, h, tzinfo=tz) for h in range(24)]
        return [(t.hour, self.import_rate(t), self.feed_in_rate(t)) for t in stamps]


def best_window(sell: list[Interval], now: datetime, hours: int = 4) -> tuple[int, int] | None:
    """The run of ``hours`` whole hours in the next 24 with the highest average feed-in price."""
    def at(h: int) -> float | None:
        ts = now.replace(minute=0, second=0, microsecond=0) + timedelta(hours=h)
        return _lookup(sell, ts)

    prices = [at(h) for h in range(24)]
    best, best_start = None, None
    for i in range(24 - hours + 1):
        run = prices[i:i + hours]
        if any(p is None for p in run):
            continue
        avg = sum(run) / hours
        if best is None or avg > best:
            best, best_start = avg, i
    if best_start is None:
        return None
    first = (now.hour + best_start) % 24
    return first, (first + hours) % 24
