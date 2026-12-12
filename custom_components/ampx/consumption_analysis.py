"""Historical house-consumption report: the 'Your house's needs' card. Pure, no HA imports."""

from __future__ import annotations

from .load_model import Model, predict

SCENARIOS = (5, 15, 25, 35)  # cold, cool, warm, hot
BANDS = [(0, 5), (5, 10), (10, 15), (15, 20), (20, 25), (25, 30)]


def report(days: list[dict], model: Model, now_temp: float, last_month_kwh_day: float) -> dict:
    by_band = []
    for lo, hi in BANDS:
        sel = [d for d in days if lo <= d["temp_c"] < hi]
        if sel:
            by_band.append({"band": f"{lo}–{hi} °C", "days": len(sel),
                            "kwh_day": round(sum(d["kwh"] for d in sel) / len(sel), 1)})
    now_pred = predict(model, now_temp)
    vs = (now_pred - last_month_kwh_day) / last_month_kwh_day * 100.0 if last_month_kwh_day else 0.0
    return {
        "by_band": by_band,
        "now_temp": round(now_temp, 1),
        "now_pred_kwh_day": round(now_pred, 1),
        "vs_last_month_pct": round(vs, 1),
        "model_rmse": round(model.rmse, 1),
        "model_mape": round(model.mape, 3),
        "scenarios": [{"temp_c": t, "kwh_day": round(predict(model, t), 1)} for t in SCENARIOS],
        "sensitivity": {"heating_kwh_per_C": round(model.heating_slope, 2),
                        "cooling_kwh_per_C": round(model.cooling_slope, 2)},
    }
