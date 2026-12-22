from custom_components.hearth.solar import Day, accuracy, blend, corrected, scale

# forecast was high: actual ~0.8x forecast on sunny days
DAYS = [Day(f"2026-11-{d:02d}", forecast=60.0, actual=48.0) for d in range(1, 15)]


def test_scale_is_the_rolling_ratio_of_actual_to_forecast():
    assert scale(DAYS) == 0.8


def test_scale_ignores_dark_days_and_incomplete_ones():
    days = DAYS + [Day("2026-11-20", forecast=2.0, actual=0.1), Day("2026-11-21", forecast=55.0, actual=None)]
    assert scale(days) == 0.8


def test_scale_needs_a_few_days_then_clamps():
    assert scale(DAYS[:2]) is None
    assert scale([Day(f"d{i}", 10.0, 90.0) for i in range(5)]) == 1.5   # ceiling
    assert scale([Day(f"d{i}", 100.0, 10.0) for i in range(5)]) == 0.5  # floor


def test_corrected_applies_the_factor():
    assert corrected(60.0, 0.8) == 48.0
    assert corrected(None, 0.8) is None
    assert corrected(60.0, None) == 60.0


def test_blend_weighted_average_skipping_missing():
    assert blend([60.0, 50.0], [1, 1]) == 55.0
    assert blend([60.0, None], [1, 1]) == 60.0
    assert blend([None, None], [1, 1]) is None


def test_accuracy_is_mean_absolute_percentage_error():
    days = [Day("a", 100.0, 90.0), Day("b", 100.0, 110.0)]
    assert accuracy(days) == 10.0
    assert accuracy([]) is None


def test_score_day_is_scored_on_the_planned_forecast_and_rejects_silly_readings():
    from custom_components.hearth.solar import score_day

    ok = score_day(20.0, 15.0)
    assert ok and ok["err_pct"] == 33.3 and ok["ratio"] == 0.75
    assert score_day(20.0, 100.0) is None and score_day(1.0, 1.0) is None and score_day(None, 5.0) is None


def test_running_bias_moves_slowly():
    from custom_components.hearth.solar import MAX_DAY_MOVE, running_bias

    assert running_bias([]) is None
    out = running_bias([1.0, 3.0, 3.0])
    assert out is not None and out - 1.0 <= 2 * MAX_DAY_MOVE + 1e-6
