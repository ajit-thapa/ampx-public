"""hearth.db: written beside the JSON files, safe to lose, and never a source of made-up prices."""

import json
import sqlite3
from datetime import datetime, timedelta
from unittest.mock import patch

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.hearth import mirror, tariff
from custom_components.hearth.const import DEFAULTS
from custom_components.hearth.database import Database, rate_at

from .home import HOME
from .test_care_feature import _setup

RATES = {k: DEFAULTS[k] for k in DEFAULTS if k.startswith(("rate_", "fit_")) and not k.endswith(("start", "end"))}


def _rows(path, sql, *args):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    try:
        return [dict(r) for r in db.execute(sql, args)]
    finally:
        db.close()


def _tariff(rate, name="AGL"):
    return {"own": True, "ref": "own", "name": name, "kind": "tou", "supply_c": 110.0, "extra": {},
            "bands": [mirror.band("import", 1, rate, (10, 14)), mirror.band("import", 2, 30.0), mirror.band("export", 1, 5.0)]}


@pytest.fixture
def db(tmp_path):
    d = Database(tmp_path / "x.db", tmp_path / "c" / "x.db")
    assert d.prepare("s") == "created"
    d.write({"now": "2026-12-01T10:00:00+11:00", "home": ("Home", "Australia/Sydney")})
    return d


@pytest.mark.parametrize("plan", [
    tariff.Plan(), tariff.Plan(kind="flat"), tariff.Plan(peak_days="everyday"), tariff.Plan(peak_days="weekdays", high_months=()),
    tariff.Plan(shoulder_window=(22, 6), fit_evening_window=(21, 2)), tariff.Plan(shoulder_window=(0, 0), high_months=tuple(range(1, 13)))])
def test_bands_give_the_same_price_as_the_tariff_for_every_hour_of_a_year(plan):
    bands, t = mirror.plan_bands(plan), datetime(2026, 1, 1)
    while t.year == 2026:
        for holiday in (False, True):
            assert rate_at(bands, "import", t, holiday) == tariff.import_rate(t, plan, holiday), (t, holiday)
        assert rate_at(bands, "export", t) == tariff.feed_in_rate(t, plan), t
        t += timedelta(hours=1)


def test_no_band_means_no_price():
    assert rate_at([], "import", datetime(2026, 1, 1)) is None


def test_a_new_rate_starts_today_and_leaves_the_past_alone(db):
    db.write({"now": "2026-12-01T10:00:00+11:00", "tariffs": [_tariff(11.11)]})
    db.write({"now": "2026-12-01T11:00:00+11:00", "tariffs": [_tariff(12.0)]})   # same day: a correction
    db.write({"now": "2026-12-09T10:00:00+11:00", "tariffs": [_tariff(12.0)]})   # nothing changed
    db.write({"now": "2026-12-10T10:00:00+11:00", "tariffs": [_tariff(13.0)]})
    rows = _rows(db.path, "SELECT valid_from, valid_to, rate_c FROM tariff JOIN tariff_band ON tariff_id = id WHERE direction = 'import' AND rank = 1 ORDER BY id")
    assert rows == [{"valid_from": "2026-12-01", "valid_to": "2026-12-10", "rate_c": 12.0}, {"valid_from": "2026-12-10", "valid_to": None, "rate_c": 13.0}]
    db.write({"now": "2026-12-11T10:00:00+11:00", "tariffs": [], "keep_own": True})  # rates lost, only examples left
    assert _rows(db.path, "SELECT COUNT(*) n FROM tariff WHERE valid_to IS NULL")[0]["n"] == 1
    db.write({"now": "2026-12-12T10:00:00+11:00", "tariffs": []})
    assert _rows(db.path, "SELECT COUNT(*) n FROM tariff WHERE valid_to IS NULL")[0]["n"] == 0


def test_a_batch_lands_whole_or_not_at_all(db):
    with pytest.raises(sqlite3.Error):
        db.write({"now": "2026-12-01T10:00:00+11:00", "settings": {"a": 1},
                  "memories": [{"id": "1", "text": None, "category": "fact", "created": "", "source": None, "hits": 0}]})
    assert _rows(db.path, "SELECT * FROM setting") == []


def test_a_setting_that_vanishes_keeps_its_old_value(db):
    db.write({"now": "2026-12-01T10:00:00+11:00", "settings": {"option.rate": 11.11}})
    db.write({"now": "2026-12-02T10:00:00+11:00", "settings": {}})
    db.write({"now": "2026-12-03T10:00:00+11:00", "settings": {}})
    assert _rows(db.path, "SELECT * FROM setting") == [
        {"key": "option.rate", "value": "null", "old_value": "11.11", "changed_at": "2026-12-02T10:00:00+11:00"}]


def test_an_alert_opens_once_and_closes(db):
    a = {"id": "soc_ev", "level": "warn", "title": "Car low"}
    for minute, alerts in ((0, [a]), (5, [a]), (10, []), (15, [a])):
        db.write({"now": f"2026-12-01T10:{minute:02d}:00+11:00", "alerts": alerts})
    assert [r["closed_at"] and r["closed_at"][14:16] for r in _rows(db.path, "SELECT closed_at FROM event ORDER BY at")] == ["10", None]


def test_a_damaged_file_is_kept_and_last_nights_copy_comes_back(db):
    db.write({"now": "2026-12-01T10:00:00+11:00", "settings": {"a": 1}})
    db.nightly(1_796_000_000, "2026-12-01")
    db.path.write_bytes(b"not a database" * 500)
    assert db.prepare("t1") == "restored"
    assert _rows(db.path, "SELECT key FROM setting") == [{"key": "a"}]
    assert db.path.with_name("x.db.damaged-t1").exists()
    db.copy.write_bytes(b"also broken" * 500)
    db.path.write_bytes(b"not a database" * 500)
    assert db.prepare("t2") == "rebuilt" and _rows(db.path, "SELECT * FROM setting") == []


def test_nightly_drops_only_old_fine_readings_and_plans(db):
    now = 1_800_000_000
    row = lambda res, ts: (res, ts, 1.0, 1.0, 0, 0, 0, 50, 11, 5, 0)
    db.write({"now": "2026-12-01T10:00:00+11:00", "readings": [row("5min", now - 731 * 86400), row("5min", now), row("hour", now - 3000 * 86400)]})
    for made in ("2025-01-01T00:00:00+11:00", "2027-01-14T00:00:00+11:00"):
        db.write({"now": made, "plan": {"made": made, "rows": [{"t": "2027-01-14T01:00", "action": "self-use", "grid": 0.1, "soc": 50}]}})
    db.nightly(now, "2027-01-15")
    assert len(_rows(db.path, "SELECT * FROM reading")) == 2 and len(_rows(db.path, "SELECT * FROM plan")) == 1
    assert len(_rows(db.path, "SELECT * FROM plan_slot")) == 1 and db.copy.exists() and not list(db.copy.parent.glob("*.part"))


def test_a_newer_database_is_never_touched(db):
    con = sqlite3.connect(db.path)
    con.execute("PRAGMA user_version = 99")
    con.close()
    with pytest.raises(RuntimeError):
        db.prepare("s")
    assert db.path.exists() and not list(db.path.parent.glob("*damaged*"))


async def test_hearth_writes_both_and_they_agree(hass: HomeAssistant):
    brain = await _setup(hass, battery_packs=[30, 20], gateway_api_key="very-secret", influx_url="http://u:very-secret@10.0.0.2:8086")
    hour = int(dt_util.utcnow().timestamp()) // 3600 * 3600
    brain.history.rows = {hour - n * 3600: [hour - n * 3600, 1.0, 0.5, 0.0, 0.2, 60.0, 11.11, 3.0] for n in range(1, 50)}
    brain.remember("Bins go out Tuesday", "fact")
    brain.routines.save({"name": "r1", "steps": [{"say": "hi"}]})
    brain.journal.add("plan", "top up", "cheap window", soc=50.0)
    assert await brain.database.sync(everything=True)
    st = brain.database.status()
    assert st["off"] == [] and st["readings"] == 50 and st["error"] == ""
    path = brain.database.db.path
    assert {r["id"]: r["parent_id"] for r in _rows(path, "SELECT id, parent_id FROM asset")}["pack2"] == "battery"
    assert _rows(path, "SELECT entity_id FROM source WHERE asset_id = 'battery' AND role = 'soc' AND priority = 1") == [{"entity_id": HOME["battery_soc"]}]
    assert _rows(path, "SELECT rule, carried_out FROM decision")[0] == {"rule": "plan", "carried_out": 1}
    assert b"very-secret" not in path.read_bytes()
    brain.forget(brain.book.items[0].id)
    brain.history.rows[hour - 3600][1] = 2.0
    assert await brain.database.sync(everything=True) and brain.database.status()["off"] == []
    assert _rows(path, "SELECT * FROM memory") == []


async def test_example_rates_never_become_a_tariff_or_a_price(hass: HomeAssistant):
    brain = await _setup(hass, **RATES)
    assert await brain.database.sync(everything=True)
    path = brain.database.db.path
    assert _rows(path, "SELECT * FROM tariff WHERE own = 1") == []
    assert _rows(path, "SELECT import_c FROM reading WHERE res = '5min'") == [{"import_c": None}]


async def test_a_dead_sensor_is_a_gap_not_a_zero(hass: HomeAssistant):
    brain = await _setup(hass)
    hass.states.async_set(HOME["studio_grid"], "unavailable")
    hass.states.async_set(HOME["studio_ev"], "unavailable")
    row = mirror.reading(brain, dt_util.now())
    assert row[4] is None and row[6] is None


async def test_a_full_disk_never_stops_hearth_and_is_reported(hass: HomeAssistant):
    brain = await _setup(hass)
    with patch.object(Database, "write", side_effect=sqlite3.OperationalError("database or disk is full")):
        for _ in range(3):
            assert not await brain.database.sync()
        await brain.repair.scan()
    assert "disk is full" in brain.database.status()["error"]
    assert any(i["id"] == "database" for i in brain.repair.items.values())
    assert await brain.database.sync() and brain.database.status()["error"] == ""


async def test_backups_leave_keys_out_and_old_ones_are_cleaned(hass: HomeAssistant, tmp_path):
    hass.config.config_dir = str(tmp_path)
    folder = tmp_path / "hearth_backups"
    folder.mkdir()
    mine = {**RATES, "rate_shoulder": 11.11, "supply_charge": 166.6}
    (folder / "hearth-1.json").write_text(json.dumps({"created": "2026-12-14T03:00:00", "data": {"a": 1}, "options": {**mine, "gateway_api_key": "very-secret"}}))
    (folder / "hearth-2.json").write_text(json.dumps({"created": "2026-12-21T03:00:00", "data": {}, "options": RATES}))
    (folder / "other.json").write_text("[1, 2")
    brain = await _setup(hass, **RATES, gateway_api_key="very-secret")
    await brain.backup.clean_old()
    await brain.backup.create()
    assert not [p for p in folder.glob("*.json") if "very-secret" in p.read_text()]
    assert json.loads((folder / "hearth-1.json").read_text())["data"] == {"a": 1}
    assert (folder / "other.json").read_text() == "[1, 2"
    await brain.repair.scan()
    item = brain.repair.items["rates"]
    assert item["rates"]["rate_shoulder"] == 11.11 and item["rates"]["supply_charge"] == 166.6
    assert "the backup of 2026-12-14" in item["text"] and "typed in" not in item["text"]


def test_plan_scores_land_in_one_transaction(db):
    for made in ("2026-12-01T10:00", "2026-12-01T11:00"):
        db.write({"now": made, "plan": {"made": made, "rows": []}})
    ids = [r["id"] for r in db.pull("SELECT id FROM plan ORDER BY id")]
    with sqlite3.connect(db.path) as c:
        c.execute(f"CREATE TRIGGER stop BEFORE UPDATE ON plan WHEN new.id = {ids[1]} BEGIN SELECT RAISE(ABORT, 'no'); END")
    with pytest.raises(sqlite3.DatabaseError):
        db.score_plans([(90.0, ids[0]), (80.0, ids[1])])
    assert [r["score"] for r in db.pull("SELECT score FROM plan ORDER BY id")] == [None, None]
