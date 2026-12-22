"""Battery calibration from real runs. Pure logic."""

from custom_components.hearth.calibration import RunTracker, estimate, keep

NOW = 1_800_000_000.0


def one_run(kw, points, per100, day, t0):
    tr = RunTracker()
    t, soc = t0, 20.0 if kw > 0 else 90.0
    rate = abs(kw) / per100 * 100.0 / 3600.0
    sign = 1 if kw > 0 else -1
    moved = 0.0
    while moved < points:
        tr.feed(t, soc, kw, day)
        t += 60
        soc += sign * rate * 60
        moved += rate * 60
    return tr.feed(t, soc, 0.0, day)


def test_run_measures_kwh_per_100_points():
    r = one_run(5.0, 50, 52.0, "2026-12-01", NOW)
    assert r and r["dir"] == 1
    assert abs(r["per100"] - 52.0) < 2.0


def test_short_run_is_dropped():
    assert one_run(5.0, 10, 52.0, "2026-12-01", NOW) is None


def test_gap_or_missing_reading_drops_the_run():
    tr = RunTracker()
    for i in range(10):
        tr.feed(NOW + i * 60, 20 + i * 3, 5.0)
    tr.feed(NOW + 11 * 60, None, 5.0)
    assert tr.feed(NOW + 12 * 60, 60, 0.0) is None


def _runs(n, chg=52.0, dis=47.0):
    out = []
    for i in range(n):
        day = f"2026-12-{i + 1:02d}"
        for kw, per in ((5.0 + i * 0.5, chg), (-4.0 - i * 0.6, dis)):
            r = one_run(kw, 55 + (i % 3) * 8, per, day, NOW - (n - i) * 86400)
            out = keep(out, r)
    return out


def test_few_runs_is_low_confidence_and_not_applied():
    est = estimate(_runs(3), NOW, 50.0)
    assert est["confidence"] == "low" and not est["apply"]


def test_good_evidence_is_high_confidence():
    est = estimate(_runs(9), NOW, 50.0)
    assert est["confidence"] == "high" and est["apply"]
    assert 88 <= est["efficiency_pct"] <= 93        # 47 / 52
    assert 48.5 <= est["capacity_kwh"] <= 50.5      # sqrt(52 x 47)


def test_silly_efficiency_is_never_applied():
    est = estimate(_runs(9, chg=52.0, dis=20.0), NOW, 50.0)
    assert not est["apply"] and est["confidence"] == "medium"


def test_old_runs_do_not_count():
    est = estimate(_runs(9), NOW + 200 * 86400, 50.0)
    assert est["confidence"] == "none"
