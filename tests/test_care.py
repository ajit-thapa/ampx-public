"""Battery care: chemistry profiles, stress integration and the care score. Pure Python."""

import pytest

from custom_components.hearth import care

H = 3600.0
STEP = 300.0  # the feature samples every five minutes
T0 = 1_700_000_000.0


def run(chem_id, samples, cap=50.0, day="2026-01-01"):
    """Integrate consecutive samples into one day aggregate."""
    chem = care.profile(chem_id)
    day_acc = care.new_day(day)
    for prev, cur in zip(samples, samples[1:], strict=False):
        care.integrate(day_acc, prev, cur, chem, cap)
    return day_acc


def hours(soc, kw=0.0, temp=None, n=1, start=T0):
    """Five-minute samples at a constant state covering n hours."""
    return [care.Sample(start + i * STEP, soc, kw, temp) for i in range(int(n * H / STEP) + 1)]


# ---- profiles -----------------------------------------------------------------------------


def test_builtin_profiles_cover_the_common_chemistries():
    assert {"lfp", "nmc", "nca", "lto", "lead_acid"} <= set(care.PROFILES)


def test_profile_lookup_is_case_insensitive_and_unknown_is_none():
    assert care.profile("LFP") is care.PROFILES["lfp"]
    assert care.profile("unobtainium") is None
    assert care.profile("") is None
    assert care.profile(None) is None


def test_only_lfp_and_lead_acid_ask_for_periodic_full_charges():
    asks = {k for k, c in care.PROFILES.items() if c.full_every_days}
    assert asks == {"lfp", "lead_acid"}


def test_lfp_is_gentler_on_high_soc_than_nmc():
    assert care.PROFILES["lfp"].w_high < care.PROFILES["nmc"].w_high


# ---- heat model ---------------------------------------------------------------------------


def test_arrhenius_is_one_at_reference_and_grows_with_heat():
    assert care.arrhenius(25.0, 50.0) == pytest.approx(1.0)
    assert care.arrhenius(35.0, 50.0) == pytest.approx(1.9, abs=0.2)
    assert care.arrhenius(15.0, 50.0) < 1.0


def test_arrhenius_is_clamped():
    assert care.arrhenius(200.0, 50.0) <= 20.0
    assert care.arrhenius(-100.0, 50.0) >= 0.05


# ---- integration --------------------------------------------------------------------------


def test_hours_in_high_soc_band_are_counted():
    d = run("nmc", hours(95.0, n=3))
    assert d["h"] == pytest.approx(3.0)
    assert d["high_h"] == pytest.approx(3.0)
    assert d["low_h"] == 0.0


def test_hours_in_low_soc_band_are_counted():
    d = run("lfp", hours(4.0, n=2))
    assert d["low_h"] == pytest.approx(2.0)


def test_gaps_are_capped_so_a_sensor_outage_adds_no_stress():
    gap = [care.Sample(T0, 95.0, 0.0, None), care.Sample(T0 + 10 * H, 95.0, 0.0, None)]
    d = run("nmc", gap)
    assert d["h"] == pytest.approx(care.MAX_GAP_S / H)


def test_unknown_soc_adds_no_hours():
    d = run("nmc", [care.Sample(T0, None, 0.0, None), care.Sample(T0 + H, None, 0.0, None)])
    assert d["h"] == 0.0


def test_throughput_splits_into_energy_in_and_out():
    chg = run("lfp", hours(50.0, kw=5.0, n=2), cap=50.0)
    dis = run("lfp", hours(50.0, kw=-4.0, n=1), cap=50.0)
    assert chg["in_kwh"] == pytest.approx(10.0)
    assert chg["out_kwh"] == 0.0
    assert dis["out_kwh"] == pytest.approx(4.0)


def test_fast_charge_is_hours_above_the_profile_c_rate():
    # 50 kWh pack, 40 kW charge = 0.8 C; LFP flags fast charging above 0.5 C
    d = run("lfp", hours(50.0, kw=40.0, n=1), cap=50.0)
    assert d["fast_h"] == pytest.approx(1.0)
    slow = run("lfp", hours(50.0, kw=5.0, n=1), cap=50.0)
    assert slow["fast_h"] == 0.0


def test_temperature_hours_and_peak_tracked():
    d = run("lfp", hours(50.0, temp=43.0, n=2))
    assert d["t_h"] == pytest.approx(2.0)
    assert d["hot_h"] == pytest.approx(2.0)  # LFP warns above 40 C
    assert d["t_max"] == 43.0


def test_no_temperature_means_no_heat_hours():
    d = run("lfp", hours(50.0, n=2))
    assert d["t_h"] == 0.0 and d["hot_h"] == 0.0


def test_charging_in_the_cold_is_counted():
    d = run("lfp", hours(50.0, kw=3.0, temp=-2.0, n=1))
    assert d["cold_chg_h"] == pytest.approx(1.0)
    idle = run("lfp", hours(50.0, kw=0.0, temp=-2.0, n=1))
    assert idle["cold_chg_h"] == 0.0


def test_full_charge_is_flagged_when_soc_reaches_the_profile_level():
    assert run("lfp", hours(100.0, n=1))["full"] == 1
    assert run("lfp", hours(80.0, n=1))["full"] == 0


# ---- assessment ---------------------------------------------------------------------------


def days_of(chem_id, n, **kw):
    out = []
    for i in range(n):
        d = run(chem_id, hours(kw.get("soc", 50.0), kw=kw.get("kw", 0.0), temp=kw.get("temp"), n=24),
                cap=kw.get("cap", 50.0), day=f"2026-01-{i + 1:02d}")
        out.append(d)
    return out


NOW = T0 + 14 * 86400


def test_too_little_data_is_still_learning():
    res = care.assess(care.profile("lfp"), [], 50.0, NOW, None)
    assert res["state"] == "learning" and res["score"] is None


def test_calm_mid_soc_pack_scores_high():
    res = care.assess(care.profile("lfp"), days_of("lfp", 7, soc=55.0, temp=22.0), 50.0, NOW, NOW - 86400)
    assert res["state"] == "ok"
    assert res["score"] >= 90 and res["grade"] == "good"
    assert not [a for a in res["advice"] if a["level"] != "info"]


def test_nmc_parked_full_scores_worse_than_lfp_parked_full():
    nmc = care.assess(care.profile("nmc"), days_of("nmc", 7, soc=100.0, temp=22.0), 50.0, NOW, NOW - 86400)
    lfp = care.assess(care.profile("lfp"), days_of("lfp", 7, soc=100.0, temp=22.0), 50.0, NOW, NOW - 86400)
    assert nmc["score"] < lfp["score"]
    assert any(a["code"] == "dwell_high" for a in nmc["advice"])


def test_heat_costs_points_and_advises():
    cool = care.assess(care.profile("lfp"), days_of("lfp", 7, soc=55.0, temp=22.0), 50.0, NOW, NOW - 86400)
    hot = care.assess(care.profile("lfp"), days_of("lfp", 7, soc=55.0, temp=46.0), 50.0, NOW, NOW - 86400)
    assert hot["score"] < cool["score"]
    assert any(a["code"] == "hot" for a in hot["advice"])
    assert hot["aging_x"] > 2.0


def test_cold_charging_is_an_alert():
    res = care.assess(care.profile("lfp"), days_of("lfp", 7, soc=55.0, kw=3.0, temp=-3.0), 50.0, NOW, NOW - 86400)
    cold = [a for a in res["advice"] if a["code"] == "cold_charge"]
    assert cold and cold[0]["level"] == "alert"


def test_missing_temperature_is_said_not_assumed():
    res = care.assess(care.profile("lfp"), days_of("lfp", 7, soc=55.0), 50.0, NOW, NOW - 86400)
    assert "temperature" in res["unscored"]
    assert any(a["code"] == "no_temp" for a in res["advice"])


def test_lfp_full_charge_is_due_after_the_profile_interval():
    prof = care.profile("lfp")
    late = care.assess(prof, days_of("lfp", 7, soc=55.0, temp=22.0), 50.0, NOW, NOW - (prof.full_every_days + 5) * 86400)
    assert any(a["code"] == "full_due" for a in late["advice"])
    assert late["days_since_full"] == pytest.approx(prof.full_every_days + 5, abs=0.1)
    fresh = care.assess(prof, days_of("lfp", 7, soc=55.0, temp=22.0), 50.0, NOW, NOW - 2 * 86400)
    assert not any(a["code"] == "full_due" for a in fresh["advice"])


def test_nmc_never_asks_for_a_full_charge():
    res = care.assess(care.profile("nmc"), days_of("nmc", 7, soc=55.0, temp=22.0), 50.0, NOW, None)
    assert not any(a["code"] == "full_due" for a in res["advice"])
    assert res["days_since_full"] is None or res["days_since_full"] >= 0


def test_cycle_life_projection_uses_equivalent_full_cycles():
    # 50 kWh in and 50 kWh out per day on a 50 kWh pack = 1 equivalent full cycle a day
    days = days_of("lfp", 7, soc=55.0, kw=0.0, temp=22.0)
    for d in days:
        d["in_kwh"], d["out_kwh"] = 50.0, 50.0
    res = care.assess(care.profile("lfp"), days, 50.0, NOW, NOW - 86400)
    assert res["efc_per_day"] == pytest.approx(1.0, abs=0.05)
    assert res["cycle_years"] == pytest.approx(care.profile("lfp").cycle_life / 365.0, rel=0.05)


def test_score_stays_in_range_under_every_stress_at_once():
    days = days_of("nmc", 7, soc=100.0, kw=60.0, temp=-5.0, cap=50.0)
    res = care.assess(care.profile("nmc"), days, 50.0, NOW, None)
    assert 0 <= res["score"] <= 100
    assert res["grade"] == "poor"


def test_every_advice_item_has_the_fields_the_panel_needs():
    res = care.assess(care.profile("lfp"), days_of("lfp", 7, soc=100.0, temp=46.0), 50.0, NOW, NOW - 40 * 86400)
    for a in res["advice"]:
        assert set(a) >= {"code", "level", "text", "params"}
        assert a["level"] in {"info", "warn", "alert"}


def test_assess_uses_only_the_recent_window():
    old_bad = days_of("lfp", 30, soc=55.0, temp=50.0)
    for i, d in enumerate(old_bad):
        d["d"] = f"2026-01-{i + 1:02d}"
    recent_good = days_of("lfp", 14, soc=55.0, temp=22.0)
    for i, d in enumerate(recent_good):
        d["d"] = f"2026-02-{i + 1:02d}"
    res = care.assess(care.profile("lfp"), old_bad + recent_good, 50.0, NOW, NOW - 86400)
    assert res["score"] >= 90


# ---- history backfill -----------------------------------------------------------------------


def hourly_rows(soc, batt, n, start=T0):
    # history row: [hour, pv, load, grid, batt, soc, import_c, feed_in_c]
    return [[start + i * H, None, None, None, batt, soc, None, None] for i in range(n)]


def test_tally_hourly_counts_hours_and_throughput_from_history():
    days = care.tally_hourly(hourly_rows(95.0, 5.0, 25), care.profile("nmc"), 50.0, lambda ts: "d1")
    assert len(days) == 1
    assert days[0]["h"] == pytest.approx(24.0, abs=0.1)
    assert days[0]["high_h"] == pytest.approx(24.0, abs=0.1)
    assert days[0]["in_kwh"] == pytest.approx(120.0, abs=1.0)


def test_tally_hourly_skips_missing_hours():
    rows = hourly_rows(50.0, 0.0, 3) + hourly_rows(50.0, 0.0, 3, start=T0 + 10 * H)
    days = care.tally_hourly(rows, care.profile("lfp"), 50.0, lambda ts: "d1")
    assert days[0]["h"] == pytest.approx(4.0, abs=0.1)  # two intervals in each run, none across the gap


def test_tally_hourly_splits_days_by_the_callers_day_of():
    rows = hourly_rows(50.0, 0.0, 30)
    days = care.tally_hourly(rows, care.profile("lfp"), 50.0, lambda ts: "a" if ts < T0 + 12 * H else "b")
    assert [d["d"] for d in days] == ["a", "b"]


def test_tally_hourly_ignores_rows_without_soc():
    rows = [[T0 + i * H, None, None, None, 1.0, None, None, None] for i in range(5)]
    days = care.tally_hourly(rows, care.profile("lfp"), 50.0, lambda ts: "d1")
    assert days == [] or days[0]["h"] == 0.0
