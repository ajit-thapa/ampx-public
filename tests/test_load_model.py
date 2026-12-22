import pytest

from custom_components.hearth import load_model as lm


def _synth():
    days = []
    for t in range(0, 35):
        kwh = 14.0
        if t < 15:
            kwh += (15 - t) * 1.4
        if t > 22:
            kwh += (t - 22) * 1.2
        days.append({"temp_c": float(t), "kwh": kwh})
    return days


def test_fit_recovers_slopes():
    m = lm.fit_degree_day(_synth())
    assert m.heating_slope == pytest.approx(1.4, abs=0.1)
    assert m.cooling_slope == pytest.approx(1.2, abs=0.1)
    assert m.base_kwh == pytest.approx(14.0, abs=0.5)


def test_predict_and_mape():
    m = lm.fit_degree_day(_synth())
    assert lm.predict(m, 30.0) == pytest.approx(14 + 8 * 1.2, abs=0.6)
    assert lm.mape(m, _synth()) < 0.05
    assert m.mape == pytest.approx(lm.mape(m, _synth()))


def test_profile_sums_to_daily():
    m = lm.fit_degree_day(_synth())
    prof = lm.predict_profile(m, 22.0, [1.0] * 24)
    assert len(prof) == 24
    assert sum(prof) == pytest.approx(lm.predict(m, 22.0), rel=1e-6)


def test_fit_needs_data():
    with pytest.raises(ValueError):
        lm.fit_degree_day([])


def test_bucket_days_groups_by_day_and_temp():
    temp = [{"t": "2026-12-01T12:00", "v": 10.0}, {"t": "2026-12-02T12:00", "v": 25.0}]
    load = [{"t": f"2026-12-0{d}T{h:02d}:00", "v": 2.0} for d in (1, 2) for h in range(24)]
    days, shape = lm.bucket_days(temp, load, slot_h=1.0)
    assert [d["d"] for d in days] == ["2026-12-01", "2026-12-02"]
    assert [round(d["temp_c"]) for d in days] == [10, 25]
    assert all(d["kwh"] == pytest.approx(48.0) for d in days)
    assert len(shape) == 24 and all(s == pytest.approx(2.0) for s in shape)


def test_fit_with_only_warm_days_drops_heating():
    days = [{"temp_c": float(t), "kwh": 14.0 + max(0, t - 22) * 1.2} for t in range(18, 34)]
    m = lm.fit_degree_day(days)
    assert m.heating_slope == 0.0
    assert m.cooling_slope == pytest.approx(1.2, abs=0.1) and m.base_kwh == pytest.approx(14.0, abs=0.5)


def test_fit_with_flat_temperature_is_base_only():
    m = lm.fit_degree_day([{"temp_c": 24.0, "kwh": 15.0 + i % 2} for i in range(20)])
    assert m.heating_slope == 0.0 and m.cooling_slope == 0.0 and m.base_kwh == pytest.approx(15.5, abs=0.1)


def test_bucket_days_drops_partial_days():
    temp = [{"t": f"2026-12-0{d}T12:00", "v": 20.0} for d in (1, 2)]
    load = [{"t": f"2026-12-01T{h:02d}:00", "v": 2.0} for h in range(24)]
    load += [{"t": f"2026-12-02T{h:02d}:00", "v": 2.0} for h in range(6)]  # only a quarter of day 2
    days, _ = lm.bucket_days(temp, load, slot_h=1.0)
    assert [d["d"] for d in days] == ["2026-12-01"]
