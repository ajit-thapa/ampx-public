"""Hearth's database in Appwrite: columns, row ids, marks, and the pass that sends them."""

from unittest.mock import AsyncMock, patch

from homeassistant.core import HomeAssistant

from custom_components.hearth import appwrite, appwrite_db

from .test_care_feature import _setup


def test_columns_follow_sqlite_and_nothing_is_required():
    cols = appwrite_db.columns_of("reading", [("res", "TEXT"), ("ts", "INTEGER"), ("pv", "REAL")])
    assert cols == [{"key": "res", "type": "string", "required": False, "size": 255},
                    {"key": "ts", "type": "integer", "required": False}, {"key": "pv", "type": "float", "required": False}]
    assert appwrite_db.column("data", "TEXT")["size"] == 100_000
    assert [c["key"] for c in appwrite_db.columns_of("entity_day", [])][:3] == ["entity", "day", "ts"]


def test_row_ids_are_stable_and_valid():
    a = appwrite_db.prepare("reading", {"res": "hour", "ts": 1000, "pv": float("nan")})
    b = appwrite_db.prepare("reading", {"res": "hour", "ts": 1000, "pv": 2.0})
    c = appwrite_db.prepare("reading", {"res": "5min", "ts": 1000, "pv": 2.0})
    assert a["$id"] == b["$id"] != c["$id"]
    assert len(a["$id"]) == 32 and a["pv"] is None


def test_the_mark_keeps_a_slack_unless_a_page_was_full():
    rows = [{"ts": 100_000}]
    assert appwrite_db.next_mark("reading", rows, 0) == 100_000 - 6 * 3600
    full = [{"ts": n} for n in range(appwrite_db.PAGE)]
    assert appwrite_db.next_mark("reading", full, 0) == appwrite_db.PAGE - 1
    assert appwrite_db.next_mark("reading", [], 77) == 77


async def test_a_pass_makes_the_tables_then_sends_what_is_new(hass: HomeAssistant):
    brain = await _setup(hass)
    log = brain.appwrite_log
    sent: dict[str, int] = {}

    async def upsert(self, table, rows):
        sent[table] = sent.get(table, 0) + len(rows)

    made: list[str] = []

    async def ensure_table(self, table, columns):
        made.append(table)
        return False

    with patch.object(appwrite.Client, "ensure_database", AsyncMock()), patch.object(appwrite.Client, "ensure_table", ensure_table), \
            patch.object(appwrite.Client, "upsert", upsert), patch.object(brain.appwrite, "configured", return_value=True), \
            patch.object(appwrite, "endpoint", return_value="http://x/v1"):
        await brain.database.sync(everything=True)
        assert await log.sync()
        again = dict(sent)
        assert await log.sync()
    assert set(made) == set(appwrite_db.TABLES)
    assert sent.get("reading", 0) > 0 and sent.get("setting", 0) > 0
    assert sent["setting"] == again["setting"]                       # an unchanged small table is not sent twice
    assert log.status()["tables"] == len(appwrite_db.TABLES) and log.error == ""


async def test_a_refused_key_is_shown_and_tried_again(hass: HomeAssistant):
    brain = await _setup(hass)
    brain.database._ready = True
    boom = AsyncMock(side_effect=appwrite.Fault("scope", "The API key works but lacks a permission. Give it databases.write in Appwrite."))
    with patch.object(appwrite.Client, "ensure_database", boom), patch.object(brain.appwrite, "configured", return_value=True), \
            patch.object(appwrite, "endpoint", return_value="http://x/v1"):
        assert not await brain.appwrite_log.sync()
    assert "databases.write" in brain.appwrite_log.error


def test_sensor_hours_sum_up_to_days(tmp_path):
    from custom_components.hearth.database import Database

    db = Database(tmp_path / "h.db", tmp_path / "c.db")
    db.prepare("t")
    db.write_entities([("sensor.a", 86400 * 10 + 3600, 2.0, 1.0, 3.0, 0.5), ("sensor.a", 86400 * 10 + 7200, 4.0, 2.0, 6.0, 0.5)])
    db.write_entities([("sensor.a", 86400 * 10 + 7200, 4.0, 2.0, 6.0, 0.5)])   # a repeat replaces
    sql = appwrite_db.LONG["entity_day"][1]
    [day] = db.pull(sql, (86400 * 10 + 5000, 100))                              # the mark may sit mid-day: the whole day still comes
    assert day["hours"] == 2 and day["mean"] == 3.0 and day["low"] == 1.0 and day["high"] == 6.0 and day["change"] == 1.0
    assert db.columns("entity_hour")[0] == ("entity", "TEXT")


async def test_a_server_that_names_decimals_float_is_tried_again(hass: HomeAssistant):
    client = appwrite.Client(hass, {"appwrite_url": "http://x", "appwrite_project": "p", "appwrite_api_key": "k"})
    seen = []

    async def do(method, path, **kw):
        if method == "GET":
            gone = appwrite.Fault("address", "x")
            gone.status = 404
            raise gone
        kind = kw["body_json"]["columns"][0]["type"]
        seen.append(kind)
        if kind == "double":
            bad = appwrite.Fault("address", "x")
            bad.status, bad.detail = 400, "Invalid type for attribute 'a': double"
            raise bad
        return {}

    with patch.object(client, "_do", do):
        assert await client.ensure_table("t", [{"key": "a", "type": "float", "required": False}])
    assert seen == ["double", "float"]
