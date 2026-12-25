"""The orb's repair rules: pure decisions, no Home Assistant."""

from datetime import datetime, timedelta

from custom_components.hearth import repair, tariff
from custom_components.hearth.const import DEFAULTS

REAL = tariff.Plan(shoulder=11.11, off_peak=32.12, high_season_peak=41.91, low_season_peak=42.416,
                   fit_evening=28.0, fit_morning=3.0, fit_off_peak=3.0)


def _hours(start, days, fn):
    return [(t, fn(t)) for t in (start + timedelta(hours=h) for h in range(24 * days))]


def test_example_rates_are_spotted_and_one_real_rate_clears_it():
    assert repair.example_rates(dict(DEFAULTS))
    assert not repair.example_rates({**DEFAULTS, "rate_shoulder": 11.11})
    assert not repair.example_rates({**DEFAULTS, "tariff_type": "dynamic"})


def test_old_rates_come_back_from_history_and_example_hours_are_ignored():
    start = datetime(2026, 12, 1)
    old_i = _hours(start, 10, lambda t: tariff.import_rate(t, REAL))
    old_f = _hours(start, 10, lambda t: tariff.feed_in_rate(t, REAL))
    # then a longer stretch at the example rates, after the settings were lost
    lost = start + timedelta(days=10)
    old_i += _hours(lost, 20, lambda t: 15.0 if 10 <= t.hour < 14 else 45.0 if 16 <= t.hour < 20 else 30.0)
    old_f += _hours(lost, 20, lambda t: 10.0 if 17 <= t.hour < 21 else 5.0)
    got = repair.recover_rates(old_i, old_f, tariff.Plan())
    assert got == {"rate_shoulder": 11.11, "rate_off_peak": 32.12, "rate_high_peak": 41.91,
                   "fit_evening": 28.0, "fit_morning": 3.0, "fit_other": 3.0}  # no winter hours, so no winter peak guess
    assert "cheap window 11.11c" in repair.rates_text(got)


def test_scattered_prices_are_not_turned_into_a_rate():
    start = datetime(2026, 12, 1)
    assert repair.recover_rates(_hours(start, 5, lambda t: 10 + t.day + t.hour / 7), [], tariff.Plan()) == {}


def test_links_reads_templates_and_skips_service_names():
    tree = {"cards": [{"entity": "sensor.a", "tap_action": {"action": "light.turn_on", "target": {"entity_id": ["light.b"]}}},
                      {"content": "{{ states('sensor.c') }} see sensor.nope"}], "map": {"sensor.d": 1}}
    assert repair.links(tree) == {"sensor.a", "light.b", "sensor.c", "sensor.d"}


def test_swap_changes_whole_ids_only_and_leaves_the_original_alone():
    tree = {"e": ["sensor.a", "sensor.ab"], "t": "{{ states('sensor.a') + states('sensor.ab') }}", "action": "sensor.a"}
    out = repair.swap(tree, {"sensor.a": "sensor.z"})
    assert out == {"e": ["sensor.z", "sensor.ab"], "t": "{{ states('sensor.z') + states('sensor.ab') }}", "action": "sensor.a"}
    assert tree["e"][0] == "sensor.a"


def test_old_names_and_lookalikes():
    known = {"sensor.hearth_import_rate", "sensor.neoess_battery_power", "sensor.pack_1_soc", "sensor.pack_2_soc"}
    assert repair.renamed("sensor.ampx_import_rate", known) == "sensor.hearth_import_rate"
    assert repair.renamed("sensor.ampx_gone", known) is None
    assert repair.lookalike("sensor.neoess_batery_power", known) == "sensor.neoess_battery_power"
    assert repair.lookalike("sensor.pack_3_soc", known) is None  # another number is another thing
    assert repair.lookalike("sensor.kitchen", known) is None


def test_only_a_fully_silent_integration_is_dead_and_reloads_back_off():
    assert repair.dead(["unavailable"] * 3) and not repair.dead(["unavailable", "unavailable", "5"])
    assert not repair.dead(["unavailable"])
    assert repair.reload_due(0, 0, 1000)
    assert not repair.reload_due(1, 1000, 1000 + 29 * 60) and repair.reload_due(1, 1000, 1000 + 30 * 60)
    assert not repair.reload_due(3, 0, 1e9)


def test_a_stand_in_needs_a_record_of_agreeing_with_the_same_sign():
    assert repair.agrees(5.0, 4.8) and repair.agrees(5.0, -5.0) is False and repair.agrees(0.1, 0.0) is None
    good = bad = None
    for _ in range(30):
        good, bad = repair.tally(good, True), repair.tally(bad, False)
    t = {"sensor.good": good, "sensor.bad": bad, "sensor.new": [3, 3]}
    assert repair.stand_in(t, set(t)) == "sensor.good"
    assert repair.stand_in(t, {"sensor.bad", "sensor.new"}) is None


def test_snapshot_never_holds_secrets_and_only_a_group_loss_counts():
    opts = {"gateway_api_key": "x", "influx_token": "y", "notify": "notify.phone", "rate_shoulder": 11.11, "dispatch_mode": "select.m",
            "stop_button": "button.s", "export_kw": 5.0}
    snap = repair.snapshot(opts)
    assert "gateway_api_key" not in snap and "influx_token" not in snap
    assert repair.lost_settings(snap, {**opts, "dispatch_mode": ""}) == {}
    lost = repair.lost_settings(snap, {"export_kw": 5.0, "notify": "notify.phone"})
    assert lost == {"rate_shoulder": 11.11, "dispatch_mode": "select.m", "stop_button": "button.s"}
