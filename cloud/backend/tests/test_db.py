import asyncio
import json
import sys
from pathlib import Path
from urllib.parse import parse_qsl, urlparse

import httpx
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import db  # noqa: E402
from appwrite_schema import TABLES  # noqa: E402
from billing import event_row_id  # noqa: E402


def test_queries_from_postgrest_params():
    q = db._queries("automations", {"user_id": "eq.u1", "enabled": "eq.true", "order": "sort_order.asc",
                                    "select": "id,name", "limit": "5"})
    assert q == [
        {"method": "equal", "attribute": "user_id", "values": ["u1"]},
        {"method": "equal", "attribute": "enabled", "values": [True]},
        {"method": "orderAsc", "attribute": "sort_order"},
    ]


def test_queries_types_ranges_and_system_columns():
    q = db._queries("price_history", {"user_id": "in.(a,b)", "recorded_at": "lt.2026-01-01T00:00:00"})
    assert q[0] == {"method": "equal", "attribute": "user_id", "values": ["a", "b"]}
    assert q[1]["method"] == "lessThan"
    assert db._queries("homes", {"order": "created_at.desc"}) == [{"method": "orderDesc", "attribute": "$createdAt"}]
    assert db._queries("subscriptions", {"last_event_at": "gte.5"})[0]["values"] == [5]


def test_unknown_filter_is_refused():
    with pytest.raises(ValueError):
        db._queries("alerts", {"message": "like.*x*"})


def test_encode_drops_system_and_unknown_columns_and_stores_json():
    out = db._encode("system_state", {"user_id": "u", "advisor_tips": [{"a": 1}], "updated_at": "x",
                                      "id": "y", "not_a_column": 1})
    assert out == {"user_id": "u", "advisor_tips": json.dumps([{"a": 1}])}


def test_decode_row():
    row = {"$id": "r1", "$createdAt": "c", "$updatedAt": "u", "$permissions": [], "user_id": "u",
           "advisor_tips": "[1, 2]"}
    assert db.decode_row("system_state", row) == {"user_id": "u", "advisor_tips": [1, 2], "id": "r1",
                                                  "created_at": "c", "updated_at": "u"}


def test_only_rows_the_user_made_are_trusted():
    mine = {"user_id": "u1", "$permissions": ['read("user:u1")', 'update("user:u1")']}
    forged = {"user_id": "u1", "$permissions": ['read("user:u2")']}
    assert db._owned("automations", mine)
    assert not db._owned("automations", forged)
    assert db._owned("system_state", forged)          # server rows: only the API key writes them


def test_row_ids():
    assert db.row_id_for("system_state", {"user_id": "u1"}) == "u1"
    assert db.row_id_for("earnings", {"user_id": "u1", "date": "2026-12-18"}) == "u1_20261218"
    assert db.row_id_for("alerts", {"user_id": "u1"}) is None


def test_event_row_id_is_short_and_stable():
    rid = event_row_id("evt_" + "x" * 200)
    assert len(rid) <= 36 and rid == event_row_id("evt_" + "x" * 200) and rid[0].isalpha()


def test_schema_fits_appwrite_limits():
    for table, spec in TABLES.items():
        assert spec["writer"] in ("client", "server")
        assert len(table) <= 36
        for key, (kind, opts) in spec["columns"].items():
            assert kind in ("str", "text", "int", "float", "bool", "datetime", "json"), key
            assert not (opts.get("required") and "default" in opts), key
            if kind == "str":
                assert 0 < opts["size"] <= 16000
        for name, _kind, cols in spec["indexes"]:
            assert all(c in spec["columns"] for c in cols), (table, name)


class FakeAppwrite:
    """Just enough TablesDB to check the call flow."""

    def __init__(self):
        self.rows: dict = {}
        self.calls: list = []

    def handler(self, request: httpx.Request) -> httpx.Response:
        path = urlparse(str(request.url)).path
        self.calls.append((request.method, path))
        assert request.headers["X-Appwrite-Key"] == "k"
        parts = path.split("/")
        table, row_id = parts[5], (parts[7] if len(parts) > 7 else None)
        body = json.loads(request.content) if request.content else {}
        key = (table, row_id)
        if request.method == "PATCH" and row_id:
            if key not in self.rows:
                return httpx.Response(404, json={})
            self.rows[key].update(body["data"])
            return httpx.Response(200, json={"$id": row_id, **self.rows[key]})
        if request.method == "POST":
            key = (table, body["rowId"])
            if key in self.rows:
                return httpx.Response(409, json={})
            self.rows[key] = dict(body["data"], **{"$permissions": body["permissions"]})
            return httpx.Response(201, json={"$id": body["rowId"], **self.rows[key]})
        if request.method == "GET":
            qs = [json.loads(v) for k, v in parse_qsl(urlparse(str(request.url)).query)]
            uid = next(q["values"][0] for q in qs if q.get("attribute") == "user_id")
            rows = [{"$id": k[1], **v} for k, v in self.rows.items() if k[0] == table and v.get("user_id") == uid]
            return httpx.Response(200, json={"total": len(rows), "rows": rows})
        return httpx.Response(500, json={})


@pytest.fixture
def fake(monkeypatch):
    f = FakeAppwrite()
    monkeypatch.setattr(db, "ENDPOINT", "https://aw.test/v1")
    monkeypatch.setattr(db, "PROJECT", "p")
    monkeypatch.setattr(db, "API_KEY", "k")
    monkeypatch.setattr(db, "_http", httpx.AsyncClient(transport=httpx.MockTransport(f.handler)))
    return f


def test_upsert_creates_then_updates_only_given_columns(fake):
    async def run():
        assert await db.upsert("system_state", {"user_id": "u1", "soc": 50, "mode": "x"}, "user_id")
        assert await db.upsert("system_state", {"user_id": "u1", "soc": 60}, "user_id")
    asyncio.run(run())
    row = fake.rows[("system_state", "u1")]
    assert row["soc"] == 60 and row["mode"] == "x"
    assert row["$permissions"] == ['read("user:u1")']


def test_get_skips_forged_client_rows(fake):
    fake.rows[("automations", "a")] = {"user_id": "u1", "name": "mine", "$permissions": ['read("user:u1")']}
    fake.rows[("automations", "b")] = {"user_id": "u1", "name": "forged", "$permissions": ['read("user:u2")']}
    rows = asyncio.run(db.get("automations", {"user_id": "eq.u1"}))
    assert [r["name"] for r in rows] == ["mine"]
