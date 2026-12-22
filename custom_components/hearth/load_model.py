"""Degree-day house-load model and intraday profile. Pure Python, no HA imports."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass

BALANCE_LO, BALANCE_HI = 15.0, 22.0


@dataclass
class Model:
    base_kwh: float
    heating_slope: float  # kWh/day per degree C below balance_lo
    cooling_slope: float  # kWh/day per degree C above balance_hi
    balance_lo: float = BALANCE_LO
    balance_hi: float = BALANCE_HI
    rmse: float = 0.0
    mape: float = 0.0


def _features(t: float) -> tuple[float, float, float]:
    return 1.0, max(0.0, BALANCE_LO - t), max(0.0, t - BALANCE_HI)


def _solve(a: list[list[float]], b: list[float]) -> list[float]:
    n = len(b)
    m = [row[:] + [b[i]] for i, row in enumerate(a)]
    for i in range(n):
        piv = max(range(i, n), key=lambda r: abs(m[r][i]))
        m[i], m[piv] = m[piv], m[i]
        if abs(m[i][i]) < 1e-9:
            raise ValueError("degenerate load fit")
        for r in range(n):
            if r != i:
                f = m[r][i] / m[i][i]
                m[r] = [m[r][c] - f * m[i][c] for c in range(n + 1)]
    return [m[i][n] / m[i][i] for i in range(n)]


def fit_degree_day(days: list[dict]) -> Model:
    """Least squares: kwh = base + heating*max(0, lo-T) + cooling*max(0, T-hi).
    A slope with no variation behind it (no cold or no hot days yet) stays 0."""
    if not days:
        raise ValueError("no days to fit")
    x = [_features(d["temp_c"]) for d in days]
    y = [d["kwh"] for d in days]
    cols = [0] + [j for j in (1, 2) if max(r[j] for r in x) > min(r[j] for r in x)]  # needs variation, else it is just the base
    a = [[sum(r[i] * r[j] for r in x) for j in cols] for i in cols]
    b = [sum(r[i] * yy for r, yy in zip(x, y)) for i in cols]
    coef = dict(zip(cols, _solve(a, b)))
    m = Model(coef[0], coef.get(1, 0.0), coef.get(2, 0.0))
    m.rmse = (sum((predict(m, d["temp_c"]) - d["kwh"]) ** 2 for d in days) / len(days)) ** 0.5
    m.mape = mape(m, days)
    return m


def predict(m: Model, temp_c: float) -> float:
    _, h, c = _features(temp_c)
    return max(0.0, m.base_kwh + m.heating_slope * h + m.cooling_slope * c)


def mape(m: Model, days: list[dict]) -> float:
    errs = [abs(predict(m, d["temp_c"]) - d["kwh"]) / d["kwh"] for d in days if d["kwh"] > 0]
    return sum(errs) / len(errs) if errs else 0.0


def predict_profile(m: Model, temp_c: float, hour_shape: list[float]) -> list[float]:
    """Spread the predicted daily kWh over 24 hours using the historical hour shape (kW per hour)."""
    daily = predict(m, temp_c)
    s = sum(hour_shape) or 1.0
    return [daily * w / s for w in hour_shape]


def bucket_days(temp_rows: list[dict], load_rows: list[dict], *, slot_h: float) -> tuple[list[dict], list[float]]:
    """Rows are {t: 'YYYY-MM-DDTHH:MM...', v: number}; load v is mean kW over the slot.
    Returns per-day {d, temp_c, kwh} for complete days (days with both signals) and the mean kW by hour of day."""
    day_kwh: dict[str, float] = defaultdict(float)
    day_n: dict[str, int] = defaultdict(int)
    day_temp: dict[str, list[float]] = defaultdict(list)
    hsum, hn = [0.0] * 24, [0] * 24
    for r in load_rows:
        day_kwh[r["t"][:10]] += r["v"] * slot_h
        day_n[r["t"][:10]] += 1
        hh = int(r["t"][11:13])
        hsum[hh] += r["v"]
        hn[hh] += 1
    for r in temp_rows:
        day_temp[r["t"][:10]].append(r["v"])
    days = [{"d": d, "temp_c": sum(day_temp[d]) / len(day_temp[d]), "kwh": day_kwh[d]}
            for d in sorted(day_kwh) if day_temp.get(d) and day_n[d] * slot_h >= 0.9 * 24]  # complete days only
    return days, [hsum[h] / hn[h] if hn[h] else 0.0 for h in range(24)]
