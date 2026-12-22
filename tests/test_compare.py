"""Metered vs modelled five-minute comparison. Pure logic."""

from custom_components.hearth.compare import MAX_GAP_S, Compare, Sample, Spec, summary

SPEC = Spec(capacity_kwh=10.0, efficiency=1.0, reserve_pct=10.0, max_kw=5.0, topup_kw=5.0, export_kw=5.0)


def s(ts, *, pv=0.0, load=1.0, grid=1.0, batt=0.0, soc=50.0, buy=10.0, sell=5.0, action="self-use"):
    return Sample(ts, pv, load, grid, batt, soc, buy, sell, action)


def run(cmp, n, **kw):
    for i in range(n):
        cmp.feed(s(1000.0 + i * 60, **kw), "2026-12-01", hearth_ran=True)


def test_plan_that_discharges_beats_a_battery_that_sat_idle():
    c = Compare(SPEC)
    run(c, 31, load=1.0, grid=1.0, batt=0.0, action="self-use")   # real: grid fed the house, plan: battery does
    c.close_day("2026-12-01", hearth_ran=True, cheapest_next_c=None)
    d = c.days[0]
    assert d["metered_c"] > d["modelled_c"] and d["saving_c"] > 0 and d["by"] == "hearth"


def test_stock_credit_stops_the_model_winning_by_spending_stored_energy():
    c = Compare(SPEC)
    run(c, 31, load=1.0, grid=1.0, batt=0.0, action="self-use")
    # the model used energy the real battery still holds: credit is zero or negative-free, saving shrinks vs no credit
    c2 = Compare(SPEC)
    run(c2, 31, load=1.0, grid=1.0, batt=0.0, action="self-use")
    c.close_day("2026-12-01", hearth_ran=True, cheapest_next_c=None)
    c2.close_day("2026-12-01", hearth_ran=True, cheapest_next_c=10.0)
    assert c2.days[0]["saving_c"] <= c.days[0]["saving_c"]


def test_gap_drops_the_partial_window():
    c = Compare(SPEC)
    for i in range(3):
        c.feed(s(1000.0 + i * 60), "2026-12-01", hearth_ran=False)
    c.feed(s(1000.0 + 2 * 60 + MAX_GAP_S + 5), "2026-12-01", hearth_ran=False)
    assert c.windows == 0 and c.dropped == 1


def test_missing_reading_and_clock_reversal_drop_the_window():
    c = Compare(SPEC)
    for i in range(3):
        c.feed(s(1000.0 + i * 60), "2026-12-01", hearth_ran=False)
    c.feed(None, "2026-12-01", hearth_ran=False)
    assert c.dropped == 1
    for t in (2000.0, 2060.0, 2120.0):
        c.feed(s(t), "2026-12-01", hearth_ran=False)
    c.feed(s(1500.0), "2026-12-01", hearth_ran=False)
    assert c.dropped == 2


def test_midnight_closes_the_day_and_restarts_the_model():
    c = Compare(SPEC)
    run(c, 31)
    c.feed(s(99999.0), "2026-12-02", hearth_ran=False)
    assert len(c.days) == 1 and c.model_kwh == 5.0


def test_topup_and_export_follow_the_plan_without_leaving_the_battery_limits():
    c = Compare(SPEC)
    run(c, 120, load=0.0, grid=0.0, action="export")
    assert c.model_kwh >= SPEC.reserve_pct / 100 * SPEC.capacity_kwh - 1e-6
    c2 = Compare(SPEC)
    run(c2, 240, load=0.0, grid=0.0, action="top-up")
    assert c2.model_kwh <= SPEC.capacity_kwh + 1e-6


def test_summary_splits_days_by_who_ran_the_battery():
    days = [{"saving_c": 10.0, "by": "hearth"}, {"saving_c": 20.0, "by": "hearth"}, {"saving_c": -4.0, "by": "other"}]
    out = summary(days)
    assert out["hearth_saving_c_per_day"] == 15.0 and out["other_saving_c_per_day"] == -4.0 and out["days"] == 3
    assert summary([])["saving_c_per_day"] is None
