"""Long history: hourly rows, statistics backfill, daily roll-up, InfluxDB line protocol."""

from datetime import UTC, datetime

from custom_components.hearth import history_feature as h


def test_mean_row_averages_and_keeps_unknown_as_none():
    sums = {"pv": 6.0, "grid": -3.0, "soc": 150.0}
    counts = {"pv": 3, "grid": 3, "soc": 3}
    row = h.mean_row(3600, sums, counts)
    assert row == [3600, 2.0, None, -1.0, None, 50.0, None, None]


def test_clamp_days():
    assert h.clamp_days(5) == 30
    assert h.clamp_days(5000) == 1000
    assert h.clamp_days("x") == 400
    assert h.clamp_days(400.0) == 400


def test_fill_load_from_flows_only_when_all_known():
    row = [0, 2.0, None, -0.5, 1.0, 50, None, None]  # pv 2, grid -0.5 (export), battery charging 1 -> load 0.5
    h.fill_load(row)
    assert row[2] == 0.5
    row = [0, None, None, 1.0, 1.0, 50, None, None]
    h.fill_load(row)
    assert row[2] is None


def test_influx_lines_skip_unknown_and_empty_rows():
    rows = [[3600, 1.5, None, -0.2, None, 55.0, 32.1, 3.0], [7200, None, None, None, None, None, None, None]]
    lines = h.to_lines(rows).splitlines()
    assert lines == ["hearth_hourly pv=1.5,grid=-0.2,soc=55.0,import_c=32.1,feed_in_c=3.0 3600"]


def test_daily_rolls_up_kwh_and_soc():
    tz = UTC
    t0 = int(datetime(2026, 12, 1, 0, tzinfo=UTC).timestamp())
    rows = [
        [t0, 1.0, 0.5, -0.5, 0.0, 40.0, 30.0, 3.0],
        [t0 + 3600, 2.0, 0.5, 0.5, -1.0, 60.0, 40.0, 3.0],
    ]
    d = h.daily(rows, tz, 10)
    assert len(d) == 1
    day = d[0]
    assert day["d"] == "2026-12-01" and day["hours"] == 2
    assert day["pv"] == 3.0 and day["load"] == 1.0
    assert day["import"] == 0.5 and day["export"] == 0.5
    assert day["charged"] == 0.0 and day["discharged"] == 1.0
    assert (day["soc_min"], day["soc_max"]) == (40.0, 60.0)
    assert day["price_avg"] == 35.0


def test_daily_keeps_only_the_latest_days():
    tz = UTC
    base = int(datetime(2026, 1, 1, tzinfo=UTC).timestamp())
    rows = [[base + i * 86400, 1.0, 1.0, 0.0, 0.0, 50.0, 30.0, 3.0] for i in range(5)]
    assert [x["d"] for x in h.daily(rows, tz, 2)] == ["2026-01-04", "2026-01-05"]


# ---- feature behaviour: running hour, Influx mark, backfill, restart ----------------------------

import asyncio  # noqa: E402
from types import SimpleNamespace  # noqa: E402

from custom_components.hearth.consumption_feature import Consumption  # noqa: E402


def _hist(opts=None):
    brain = SimpleNamespace(hass=None, opts=opts or {}, entry=SimpleNamespace(entry_id="e"))
    hist = h.History.__new__(h.History)
    hist.brain, hist.hass, hist.rows, hist._acc, hist._backfilled, hist._sent = brain, None, {}, None, "", 0
    hist.influx_error, hist.influx_pushed = "", 0
    return hist


def test_dump_keeps_the_running_hour_and_restores_it_in_the_same_hour():
    hist = _hist()
    now_h = h.hour_of(datetime.now(UTC).timestamp())
    hist._acc = {"h": now_h, "s": {"pv": 3.0}, "n": {"pv": 2}}
    dumped = hist._dump()
    assert dumped["acc"] == {"h": now_h, "s": {"pv": 3.0}, "n": {"pv": 2}}


def test_pending_influx_rows_skip_the_running_hour(monkeypatch):
    hist = _hist({"influx_url": "http://x", "influx_bucket": "b"})
    now_h = h.hour_of(datetime.now(UTC).timestamp())
    for t in (now_h - 7200, now_h - 3600, now_h):
        hist.rows[t] = [t, 1.0, 1.0, 0.0, 0.0, 50.0, 30.0, 3.0]
    sent: list[str] = []

    class Resp:
        status = 204

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

    class Session:
        def post(self, url, params, headers, data, timeout):
            sent.append(data)
            return Resp()

    monkeypatch.setattr(h, "async_get_clientsession", lambda hass: Session())
    hist._save = lambda: None
    asyncio.run(hist.push_influx())
    assert len(sent) == 1 and sent[0].count("\n") == 1  # two finished hours, not three
    assert hist._sent == now_h - 3600


def test_hour_profile_means_load_by_local_hour(monkeypatch):
    hist = _hist()
    base = h.hour_of(datetime.now(UTC).timestamp()) - 86400
    midnight = base - base % 86400
    for d in range(2):
        for hr, kw in ((3, 1.0), (3, 3.0)):
            t = midnight + d * 3600 * 24 + hr * 3600 + (0 if kw == 1.0 else 86400 * 2)
            hist.rows[t] = [t, None, kw, None, None, None, None, None]
    prof = hist.hour_profile(days=30)
    assert len(prof) == 24 and max(prof) == 2.0


def test_consumption_takes_its_hour_shape_from_history_after_two_weeks():
    shape = [0.0] * 24
    shape[18] = 2.5
    hist = SimpleNamespace(covers_days=lambda: 20, hour_profile=lambda: shape, keep_days=lambda: 400)
    cons = Consumption(SimpleNamespace(hass=None, history=hist))
    assert cons.refresh_shape() and cons.hour_shape[18] == 2.5
    short = SimpleNamespace(covers_days=lambda: 3, hour_profile=lambda: shape, keep_days=lambda: 400)
    assert not Consumption(SimpleNamespace(hass=None, history=short)).refresh_shape()
    cons.days = {f"2026-01-{i:02d}": {"temp_c": 1.0, "kwh": 1.0} for i in range(1, 29)}
    assert len(cons.dump()["days"]) == 28


def test_load_sensor_read_in_its_own_unit_for_history_samples():
    hist = _hist({"studio_load": "sensor.house_load_excl_ev"})
    st = SimpleNamespace(state="769", attributes={"unit_of_measurement": "W"})
    hist.hass = SimpleNamespace(states=SimpleNamespace(get=lambda eid: st))
    assert hist._kw_scale("sensor.house_load_excl_ev") == 0.001
