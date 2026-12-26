"""Meters that dip, restarts in the middle of a charge, and days whose grid power was never recorded."""

from datetime import datetime, timedelta
from unittest.mock import AsyncMock, patch

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.hearth import repair
from custom_components.hearth.const import DEFAULTS

from .test_care_feature import _setup


def _start(day):
    return datetime(2026, 12, day, tzinfo=dt_util.get_default_time_zone())


async def test_a_small_dip_in_the_daily_counter_is_not_a_reset(hass: HomeAssistant):
    brain = await _setup(hass)
    rows = []
    for day in range(10, 15):
        total = 0.0
        for h in range(24):
            total += 0.5
            if h == 21:
                total -= 0.8                       # the meter corrects itself, as it does most evenings
            rows.append({"start": _start(day) + timedelta(hours=h), "state": round(total, 2)})
    brain.energy.profile_from_stats(rows, [])
    assert brain.energy.profile[21] == 0.0 and max(brain.energy.profile) <= 0.6
    assert 10 < brain.energy.house_kwh_day < 13


async def test_a_real_reset_away_from_midnight_still_counts(hass: HomeAssistant):
    brain = await _setup(hass)
    rows = [{"start": _start(10) + timedelta(hours=n), "state": 1.0 + (n % 24 - 1) % 24} for n in range(24 * 5)]  # resets at 01:00
    brain.energy.profile_from_stats(rows, [])
    assert brain.energy.profile[1] == 1.0


async def test_the_counted_grid_charge_is_saved_at_once(hass: HomeAssistant):
    brain = await _setup(hass)
    f, now = brain.charge_outlook, dt_util.now().replace(hour=11, minute=0)
    f.day = {"d": now.date().isoformat(), "pred": {"ready": now.replace(hour=17).isoformat(), "kwh": 10}}
    f._sampled = now - timedelta(minutes=5)
    live = {"batt": 9.0, "grid": 5.0, "pv": 4.5, "load": 0.5, "ev": 0.0}
    with patch.object(brain.energy, "_num", return_value=50.0), patch.object(brain, "live_flows", return_value=live), patch.object(brain, "save") as save:
        f.review(now)
    assert f.day["grid"] == round(5 * 5 / 60, 3) and save.called


async def test_days_without_grid_power_are_mended_from_the_counters(hass: HomeAssistant):
    hist = (await _setup(hass)).history
    t = lambda d, h: int((_start(d) + timedelta(hours=h)).timestamp()) // 3600 * 3600
    hist.rows = {t(d, h): [t(d, h), 1.0, 0.5, -0.002 if d == 10 else 2.0, 0.1, 50.0, None, None] for d in (10, 11) for h in range(24)}
    change = lambda v: [{"start": t(d, h), "change": v} for d in (10, 11) for h in range(24)]
    stats = {"i": change(1.5), "e": change(0.25), "c": change(2.0), "x": change(3500.0)}
    assert hist.mend_grid(stats, {"grid": ("i", "e"), "batt": ("c", "x")}) == 1
    assert hist.rows[t(10, 5)][3] == 1.25 and hist.rows[t(11, 5)][3] == 2.0   # the good day is untouched
    assert hist.rows[t(10, 5)][4] == 0.1                                      # an absurd counter jump is not used
    assert hist.mend_grid(stats, {"grid": ("i", "e"), "batt": ("c", "x")}) == 0


async def test_prices_left_at_the_example_are_named(hass: HomeAssistant):
    rates = {k: DEFAULTS[k] for k in (*repair.IMPORT_KEYS, *repair.FEED_KEYS, "supply_charge")}
    mine = {**rates, "rate_shoulder": 11.11, "rate_off_peak": 32.12, "rate_low_peak": 40.0}
    brain = await _setup(hass, **mine)
    with patch.object(brain.repair, "_old_rates", AsyncMock(return_value={"rate_high_peak": 41.9, "rate_shoulder": 11.11})):
        await brain.repair.scan()
    item = next(i for i in brain.repair.status()["items"] if i["kind"] == "rates")
    assert "peak (summer) 45c" in item["text"] and "daily supply 110c" in item["text"]
    await brain.repair.apply(item["id"])
    await hass.async_block_till_done()
    assert brain.entry.options["rate_high_peak"] == 41.9 and brain.entry.options["rate_shoulder"] == 11.11
    assert repair.left_examples({**mine, "rate_high_peak": 41.9, "supply_charge": 166.6}) == []
