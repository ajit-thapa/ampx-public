"""Long history: hourly rows, statistics backfill, daily roll-up, InfluxDB line protocol."""

from datetime import UTC, datetime

from custom_components.ampx import history_feature as h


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
    assert lines == ["ampx_hourly pv=1.5,grid=-0.2,soc=55.0,import_c=32.1,feed_in_c=3.0 3600"]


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
