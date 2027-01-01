"""Will the battery reach 100% today: the projection, the top-up verdict and the three phone messages."""

from datetime import datetime, timedelta

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.hearth import charge_outlook as co

from .home import HOME
from .test_care_feature import _setup

NOON = datetime(2026, 12, 24, 12, 0)
FLAT = [1.0] * 24


def _inputs(**kw):
    base = dict(soc=50.0, cap_kwh=50.0, reserve=10.0, max_kw=10.0, pv_day=60.0, profile=FLAT, sunrise=6.0, sunset=20.0)
    return co.Inputs(**{**base, **kw})


def test_sun_share_runs_from_nothing_to_everything():
    assert co.sun_share(5, 6, 20) == 0 and co.sun_share(21, 6, 20) == 1
    assert co.sun_share(13, 6, 20) == pytest.approx(0.5)


def test_sunny_day_fills_and_dull_day_does_not():
    start = NOON.replace(hour=9)
    good, dull = co.project(_inputs(), start), co.project(_inputs(pv_day=12.0), start)
    assert good["full_at"] and 11 <= good["full_at"].hour <= 17
    assert dull["full_at"] is None and dull["peak"] < 70


def test_charge_limit_and_the_car_slow_it_down():
    start = NOON.replace(hour=9)
    free = co.project(_inputs(), start)["full_at"]
    capped = co.project(_inputs(max_kw=3.0), start)["full_at"]
    car = co.project(_inputs(ev_kw=5.0, ev_kwh=10.0), start)["full_at"]
    assert car > free and (capped is None or capped > free)


def test_pace_follows_the_panels_only_once_there_is_enough_day():
    assert co.pace(0.0, 60, 6.5, 6, 20) == 1.0
    assert co.pace(15.0, 60, 13, 6, 20) == pytest.approx(0.5)
    assert co.pace(None, 60, 13, 6, 20) == 1.0


def _top(**kw):
    base = dict(gap_kwh=20.0, short_kwh=-5.0, spare_kwh=5.0, buy=11.0, sell=28.0, sell_kwh=28.0, window_kwh=20.0, half=0.95)
    gap, short, spare = (kw.pop(k, base.pop(k)) for k in ("gap_kwh", "short_kwh", "spare_kwh"))
    for k in ("gap_kwh", "short_kwh", "spare_kwh"):
        base.pop(k, None)
    return co.topup(gap, short, spare, **{**base, **kw})


def test_topup_only_when_it_pays_or_the_house_needs_it():
    assert _top(gap_kwh=0.5)["do"] is False
    assert _top()["why"] == "export" and _top()["dollars"] > 0
    assert _top(sell=5.0) == {"do": False, "why": "margin", "kwh": 0.0}
    house = _top(sell=5.0, short_kwh=6.0)
    assert house["why"] == "house" and house["kwh"] == 6.0
    assert _top(spare_kwh=40.0)["do"] is False  # the feed-in window is already full
    assert _top(spare_kwh=-30.0)["do"] is False  # none of it could be sold


async def _brain(hass: HomeAssistant, soc="50", forecast="70", made="8", **opts):
    calls = async_mock_service(hass, "notify", "send_message")
    brain = await _setup(hass, autopilot_mode="off", solar_auto_scale=False, **opts)
    hass.states.async_set("notify.mobile_app_phone", "unknown")
    hass.states.async_set(HOME["pv_forecast_today"], forecast, {"unit_of_measurement": "kWh"})
    hass.states.async_set(HOME["studio_day_pv"], made, {"unit_of_measurement": "kWh"})
    hass.states.async_set(HOME["studio_day_load"], "6", {"unit_of_measurement": "kWh"})
    hass.states.async_set(HOME["battery_soc"], soc, {"unit_of_measurement": "%"})
    brain.charge_outlook._sun = lambda now: (6.0, 20.0)
    brain.charge_outlook.day = {}
    brain.energy.profile = FLAT
    calls.clear()
    return brain, calls


def _at(h, m=0):
    return dt_util.now().replace(hour=h, minute=m, second=0, microsecond=0)


async def test_morning_message_goes_once_with_autopilot_off(hass: HomeAssistant):
    brain, calls = await _brain(hass)
    c = brain.charge_outlook
    assert await c.check(_at(9, 0)) is None
    assert await c.check(_at(9, 35)) == "morning"
    assert await c.check(_at(9, 40)) is None
    assert len(calls) == 1 and "should reach 100% around" in calls[0].data["message"]


async def test_dull_morning_recommends_the_cheap_window(hass: HomeAssistant):
    brain, calls = await _brain(hass, soc="30", forecast="15", made="2")
    assert await brain.charge_outlook.check(_at(9, 35)) == "morning"
    text = calls[0].data["message"]
    assert "won't reach 100%" in text and "Charge from the grid 10:15" in text and "to 14:00" in text


async def test_midday_warns_only_when_the_day_falls_behind(hass: HomeAssistant):
    brain, calls = await _brain(hass)
    c = brain.charge_outlook
    await c.check(_at(9, 35))
    hass.states.async_set(HOME["battery_soc"], "85")
    hass.states.async_set(HOME["studio_day_pv"], "30")
    assert await c.check(_at(12, 10)) is None
    hass.states.async_set(HOME["battery_soc"], "45")
    hass.states.async_set(HOME["studio_day_pv"], "10")
    assert await c.check(_at(12, 15)) == "midday"
    assert "Battery is behind" in calls[-1].data["message"] and "under forecast" in calls[-1].data["message"]
    assert await c.check(_at(12, 20)) is None


async def test_full_message_gives_the_safe_export_and_keeps_the_house(hass: HomeAssistant):
    brain, calls = await _brain(hass)
    c = brain.charge_outlook
    await c.check(_at(9, 35))
    hass.states.async_set(HOME["battery_soc"], "100")
    assert await c.check(_at(14, 20)) == "full"
    assert await c.check(_at(14, 25)) is None
    text = calls[-1].data["message"]
    assert "Safe to export tonight" in text and "17 kWh for the house until 10:00" in text
    e = c.outlook(_at(14, 20))["export"]
    assert 0 < e["kwh"] <= 28 and e["floor"] >= 40


async def test_already_full_since_yesterday_is_not_news_and_hiding_stops_it(hass: HomeAssistant):
    brain, calls = await _brain(hass, soc="100")
    assert await brain.charge_outlook.check(_at(11)) is None
    hass.states.async_set(HOME["battery_soc"], "50")
    brain.ui["alerts"] = {"hide": ["Battery full outlook"]}
    assert await brain.charge_outlook.check(_at(9, 35)) is None
    assert not calls


async def test_no_forecast_means_no_message(hass: HomeAssistant):
    brain, calls = await _brain(hass, forecast="unavailable")
    assert await brain.charge_outlook.check(_at(9, 35)) is None and not calls


async def test_state_survives_a_restart(hass: HomeAssistant):
    brain, _ = await _brain(hass)
    c = brain.charge_outlook
    await c.check(_at(9, 35))
    kept = dict(c.dump())
    c.load(kept)
    assert await c.check(_at(9, 45)) is None
    assert c.told("morning", _at(10)) and not c.told("morning", _at(10) + timedelta(days=1))


async def test_autopilot_advice_does_not_repeat_the_morning_message(hass: HomeAssistant):
    brain, calls = await _brain(hass, soc="30", forecast="15", made="2")
    now = dt_util.now()
    brain.charge_outlook.day = {"d": now.date().isoformat(), "morning": True}
    assert (await brain.autopilot.decide("topup", execute=False))["do"] is True
    assert not calls
    brain.charge_outlook.day = {}
    await brain.autopilot.decide("topup", execute=False)
    assert len(calls) == 1


# ---- the grid charge: least energy, latest start, never outside the cheap window ----


def _plan(now=None, kw=5.0, kw_max=10.0, **kw_in):
    now = now or NOON.replace(hour=9, minute=32)
    at = lambda h: NOON.replace(hour=h)
    return co.charge_plan(_inputs(**kw_in), now, at(10), at(14), at(17), kw, kw_max=kw_max)


def test_no_grid_charge_when_the_sun_does_it():
    assert _plan(soc=60.0, pv_day=70.0)["do"] is False


def test_charge_stays_in_the_window_and_leaves_room_for_the_sun():
    for soc in (15.0, 30.0, 45.0, 60.0):
        for pv in (5.0, 15.0, 25.0, 35.0):
            c = _plan(soc=soc, pv_day=pv)
            if c["do"]:
                assert c["start"] >= NOON.replace(hour=10) and c["end"] <= NOON.replace(hour=14)
                assert c["minutes"] <= 240 and c["kw"] <= 10
                assert c["stop"] <= 100
    c = _plan(soc=45.0, pv_day=40.0)
    assert c["stop"] < 97 and c["at_ready"] >= 97


def test_time_needed_shrinks_as_the_battery_fills_and_power_rises_when_late():
    low, high = _plan(soc=35.0, pv_day=30.0), _plan(soc=60.0, pv_day=30.0)
    assert high["minutes"] < low["minutes"] and high["start"] > low["start"]
    late = _plan(now=NOON.replace(hour=13), soc=60.0, pv_day=30.0)
    assert late["start"] == NOON.replace(hour=13) and late["kw"] > high["kw"]


def test_too_little_time_is_said_plainly():
    c = _plan(now=NOON.replace(hour=13, minute=30), soc=20.0, pv_day=10.0)
    assert c["short"] and "Even so it gets to about" in co.plan_text(c)
    assert _plan(now=NOON.replace(hour=14)) is None


async def _flows(brain, **kw):
    live = {"pv": 1.0, "grid": 0.0, "batt": 0.0, "ev": 0.0, "load": 1.0, **kw}
    brain.live_flows = lambda: live


async def test_start_and_stop_messages(hass: HomeAssistant):
    brain, calls = await _brain(hass, soc="55", forecast="25", made="4")
    c = brain.charge_outlook
    await _flows(brain)
    assert await c.check(_at(9, 35)) == "morning"
    hass.states.async_set(HOME["studio_day_pv"], "11")
    seen = [await c.check(_at(h, m)) for h in (10, 11, 12, 13) for m in (0, 15, 30, 45)]
    assert seen.count("start") == 1
    assert any("Start charging the battery now" in x.data["message"] for x in calls)
    await _flows(brain, grid=6.0, batt=5.0)
    hass.states.async_set(HOME["battery_soc"], "98")
    assert await c.check(_at(13, 50)) == "stop"
    assert "Stop the grid charge now" in calls[-1].data["message"]


async def test_autopilot_in_charge_keeps_the_guide_quiet(hass: HomeAssistant):
    brain, _ = await _brain(hass, soc="30", forecast="10", made="1")
    brain.opts["autopilot_mode"] = "auto"
    await _flows(brain)
    c = brain.charge_outlook
    c.day = {"d": dt_util.now().date().isoformat(), "morning": True, "midday": True}
    assert await c.check(_at(11)) is None


async def test_late_warning_after_the_window(hass: HomeAssistant):
    brain, calls = await _brain(hass, soc="60", forecast="20", made="14")
    await _flows(brain)
    c = brain.charge_outlook
    c.day = {"d": dt_util.now().date().isoformat(), "morning": True}
    assert await c.check(_at(14, 5)) is None
    assert await c.check(_at(14, 35)) == "late"
    assert "hold the car" in calls[-1].data["message"] and await c.check(_at(14, 40)) is None


async def test_status_is_plain_data_for_the_panel(hass: HomeAssistant):
    import json

    brain, _ = await _brain(hass)
    st = brain.charge_outlook.status()
    json.dumps(st)
    assert st["text"] and st["ready"][11:16] == "17:00" and hass.states.get("sensor.hearth_charge_plan") is not None


# ---- packs with their own inverter: 30 kWh host, 20 kWh follower, 9.3 kW together ----


def test_share_halves_the_rate_once_the_small_pack_is_full():
    assert co.share(9.3, [30.0, 20.0], 4.65) == pytest.approx([4.65, 4.65])
    assert co.share(9.3, [30.0, 0.0], 4.65) == pytest.approx([4.65, 0.0])
    assert co.share(6.0, [30.0, 1.0], 4.65) == pytest.approx([4.65, 1.0])


def _two(host, follower, **kw):
    return dict(soc=(30 * host + 20 * follower) / 50, max_kw=9.3, packs=((30.0, host), (20.0, follower)), **kw)


def test_follower_fills_first_and_the_host_sets_the_pace():
    one = _plan(soc=20.0, max_kw=9.3, pv_day=30.0, kw_max=9.3)
    two = _plan(kw_max=9.3, **_two(20.0, 20.0, pv_day=30.0))
    host, follower = two["pack_full"]
    assert follower and (host is None or follower < host)
    assert two["at_ready"] <= one["at_ready"]


def test_equal_total_starts_no_later_when_the_host_lags():
    even, lag = _plan(kw_max=9.3, **_two(48.0, 48.0, pv_day=20.0)), _plan(kw_max=9.3, **_two(38.0, 63.0, pv_day=20.0))
    assert lag["start"] <= even["start"] and lag["kw"] >= even["kw"]


def test_with_level_adds_equal_energy_to_each_pack():
    i = co.with_level(_inputs(**_two(50.0, 50.0)), 90.0)
    assert i.packs[1][1] == pytest.approx(100.0) and i.packs[0][1] == pytest.approx(83.33, abs=0.1)


async def test_pack_sensors_are_found_by_name_and_checked(hass: HomeAssistant):
    brain, _ = await _brain(hass, soc="50", battery_packs=[30.0, 20.0], battery_max_kw=9.3)
    c = brain.charge_outlook
    assert [p["measured"] for p in c.packs(50.0, 50.0)] == [False, False]
    pct = {"unit_of_measurement": "%"}
    hass.states.async_set("sensor.neovolt_host_battery_soc", "44", pct)
    hass.states.async_set("sensor.neovolt_follower_battery_soc", "59", pct)
    hass.states.async_set("sensor.neovolt_host_min_soc", "10", pct)
    assert [(p["name"], p["soc"]) for p in c.packs(50.0, 50.0)] == [("Host", 44.0), ("Follower", 59.0)]
    hass.states.async_set("sensor.neovolt_host_battery_soc", "5", pct)
    assert c.packs(50.0, 50.0)[0]["measured"] is False  # disagrees with the battery's own level
    st = c.status()
    assert len(st["packs"]) == 2 and "pack_full" not in (st["charge"] or {})
    assert (await _brain_single(brain)) == []


async def _brain_single(brain):
    brain.opts["battery_packs"] = []
    return brain.charge_outlook.packs(50.0, 50.0)


def test_pack_options_are_validated():
    import voluptuous as vol

    from custom_components.hearth.websocket import CONTROL_OPTIONS
    ok = CONTROL_OPTIONS["battery_packs"]
    assert ok([30, "20"]) == [30.0, 20.0] and ok([]) == []
    with pytest.raises(vol.Invalid):
        ok([-1])
    with pytest.raises(vol.Invalid):
        CONTROL_OPTIONS["battery_pack_soc"](["<img>"])


async def test_battery_shows_the_whole_and_each_named_pack(hass: HomeAssistant):
    brain, _ = await _brain(hass, soc="50", forecast="unavailable", battery_packs=[30.0, 20.0], battery_pack_names=["Garage"],
                            battery_pack_soc=["sensor.a", "sensor.b"], reserve_soc=10)
    hass.states.async_set("sensor.a", "44")
    hass.states.async_set("sensor.b", "59")
    b = brain.charge_outlook.battery()  # needs no solar forecast
    assert (b["soc"], b["left"], b["kwh"]) == (50.0, 25.0, 50.0)
    assert [(p["name"], p["soc"], p["left"], p["measured"]) for p in b["packs"]] == [("Garage", 44.0, 13.2, True), ("Follower", 59.0, 11.8, True)]
    assert b["left"] == pytest.approx(sum(p["left"] for p in b["packs"]), abs=0.2)
    hass.states.async_set(HOME["battery_soc"], "unavailable")
    assert brain.charge_outlook.battery() is None


# ---- plan against what happened ----


def test_expected_follows_how_much_of_the_grid_charge_was_done():
    pred = {"sun": 70.0, "plan": 100.0, "kwh": 10.0, "packs_sun": [65.0, 78.0], "packs_plan": [99.0, 100.0]}
    assert co.expected(pred, 0.0)["soc"] == 70.0
    assert co.expected(pred, 5.0) == {"soc": 85.0, "packs": [82.0, 89.0], "followed": 0.5}
    assert co.expected(pred, 14.0)["soc"] == 100.0
    assert co.expected({**pred, "kwh": 0.0, "plan": 70.0}, 3.0)["followed"] is None


def test_score_needs_enough_days_before_it_judges():
    day = lambda miss: {"expected": 90.0, "actual": 90.0 + miss}
    assert co.score([])["verdict"] == "learning" and co.score([day(1)] * 4)["verdict"] == "learning"
    good = co.score([day(-3), day(3), day(2), day(-2), day(4)])
    assert (good["verdict"], good["good"], good["miss"]) == ("good", 5, 2.8)
    assert co.score([day(-15)] * 6)["verdict"] == "poor" and co.score([day(-8)] * 6)["bias"] == -8.0


async def test_day_is_recorded_even_with_messages_off(hass: HomeAssistant):
    brain, calls = await _brain(hass, soc="40", forecast="25", made="3")
    brain.ui["alerts"] = {"hide": ["Battery full outlook"]}
    c = brain.charge_outlook
    c.past = []
    await _flows(brain)
    c.review(_at(9, 35))
    pred = c.day["pred"]
    assert pred["kwh"] > 0 and pred["plan"] > pred["sun"]
    assert c.report()["waiting"] is True
    await _flows(brain, grid=6.0, batt=5.0)
    for h, m in ((11, 0), (11, 5), (11, 10), (11, 15)):
        c.review(_at(h, m))
    assert c.day["grid"] == pytest.approx(5.0 * (0.25 + 3 / 12), abs=0.05)  # a long gap counts as 15 minutes at most
    hass.states.async_set(HOME["battery_soc"], "88")
    assert c.review(_at(17, 2)) is True
    assert c.review(_at(17, 7)) is False
    row = c.report()["rows"][0]
    assert row["actual"] == 88.0 and pred["sun"] <= row["expected"] <= pred["plan"] and 0 < row["followed"] < 1
    kept = c.dump()
    c.past = []
    c.load(kept)
    assert len(c.past) == 1 and not calls


async def test_missed_moment_is_not_scored(hass: HomeAssistant):
    brain, _ = await _brain(hass)
    c = brain.charge_outlook
    c.past = []
    c.review(_at(9, 35))
    assert c.review(_at(19)) is False and c.past == []
    c.load({"d": "2026-01-01", "morning": True})  # the shape saved before 0.102
    assert c.day["morning"] is True


def test_a_charging_car_is_counted_in_how_full_the_battery_must_be():
    """1 January 2027: 84% at 12:48 with the car on. It said the sun would fill it, while its own forecast ended at 87%."""
    i = _inputs(soc=84.0, cap_kwh=52.0, max_kw=9.3, pv_day=54.0, ev_kw=7.4, ev_kwh=14.0)
    now = NOON.replace(hour=12, minute=45)
    args = (NOON.replace(hour=10), NOON.replace(hour=14), NOON.replace(hour=17), 9.3)
    c = co.charge_plan(i, now, *args)
    assert c["do"], "the sun cannot fill it while the car takes the sun"
    assert c["at_ready"] >= co.NEAR
    alone = co.charge_plan(co.replace(i, ev_kw=0.0, ev_kwh=0.0), now, *args)
    assert not alone["do"], "without the car the sun is enough"


def test_it_never_says_the_sun_will_fill_it_when_the_forecast_falls_short():
    ready = NOON.replace(hour=17)
    assert "fill it by 17:00" in co.no_charge_text({"at_ready": 99.5, "ready": ready})
    assert co.no_charge_text({"at_ready": 87.3, "ready": ready}) == "No grid charge planned. Heading for about 87% by 17:00."


def test_a_small_top_up_is_not_skipped_when_the_battery_would_end_short():
    """1 January 2027, 13:12: 1.4 kWh short was 'too small', so it planned nothing and ended at 95%."""
    now, args = NOON.replace(hour=13, minute=15), (NOON.replace(hour=10), NOON.replace(hour=14), NOON.replace(hour=17), 9.3)
    seen = 0
    for soc in range(70, 99):
        for pv in range(30, 64, 3):
            c = co.charge_plan(_inputs(soc=float(soc), cap_kwh=52.0, max_kw=9.3, pv_day=float(pv), ev_kw=7.4, ev_kwh=14.0), now, *args)
            assert c["do"] or c["at_ready"] >= co.NEAR, (soc, pv, c)
            seen += c["do"] and c["kwh"] < co.MIN_KWH
    assert seen, "some of these needed only a small top-up"
