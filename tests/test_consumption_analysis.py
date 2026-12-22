import pytest

from custom_components.hearth import consumption_analysis as ca
from custom_components.hearth import load_model as lm


def _days():
    return [{"temp_c": 3, "kwh": 38}, {"temp_c": 3, "kwh": 36}, {"temp_c": 12, "kwh": 22},
            {"temp_c": 22, "kwh": 13}, {"temp_c": 28, "kwh": 18}]


def test_report_shape_and_bands():
    m = lm.fit_degree_day(_days() * 4)
    r = ca.report(_days(), m, now_temp=22.0, last_month_kwh_day=15.0)
    assert set(r) == {"by_band", "now_temp", "now_pred_kwh_day", "vs_last_month_pct",
                      "model_rmse", "model_mape", "sensitivity", "scenarios"}
    assert set(r["sensitivity"]) == {"heating_kwh_per_C", "cooling_kwh_per_C"}
    assert all(set(b) == {"band", "days", "kwh_day"} for b in r["by_band"])
    assert r["by_band"][0] == {"band": "0–5 °C", "days": 2, "kwh_day": 37.0}
    assert r["now_pred_kwh_day"] == pytest.approx(lm.predict(m, 22.0), abs=0.05)


def test_vs_last_month_sign_and_zero_guard():
    m = lm.fit_degree_day(_days() * 4)
    assert ca.report(_days(), m, 22.0, 20.0)["vs_last_month_pct"] < 0
    assert ca.report(_days(), m, 22.0, 0.0)["vs_last_month_pct"] == 0.0


def test_empty_bands_are_skipped():
    m = lm.fit_degree_day(_days() * 4)
    bands = [b["band"] for b in ca.report(_days(), m, 22.0, 15.0)["by_band"]]
    assert "0–5 °C" in bands and "10–15 °C" in bands
    assert "5–10 °C" not in bands and "15–20 °C" not in bands


def test_scenarios_cold_mild_hot():
    m = lm.fit_degree_day(_days() * 4)
    sc = ca.report(_days(), m, 22.0, 15.0)["scenarios"]
    assert [x["temp_c"] for x in sc] == [5, 15, 25, 35]
    assert all(set(x) == {"temp_c", "kwh_day"} for x in sc)
    assert sc[0]["kwh_day"] == round(lm.predict(m, 5), 1) and sc[0]["kwh_day"] > sc[1]["kwh_day"]
    assert sc[3]["kwh_day"] > sc[2]["kwh_day"]
