"""hearth.db: everything Hearth knows, in one SQLite file inside Home Assistant.

Step 1 of the move away from the JSON files: Hearth writes here beside them and still reads from them, so a fault here
can never change what Hearth shows or decides. Pure Python and blocking: `database_feature` calls it from a worker thread.

Each call opens the file, does its work in one transaction and closes it again. That leaves no connection behind when
Hearth reloads, and a complete file on disk for Home Assistant's own backup to copy."""

from __future__ import annotations

import json
import os
import sqlite3
from collections.abc import Iterable
from contextlib import closing
from datetime import date, datetime
from pathlib import Path
from typing import Any

SCHEMA = 2
KEEP_FINE_DAYS = 730   # five-minute readings; hourly ones are kept for good
KEEP_PLAN_DAYS = 90
KEEP_ENTITY_DAYS = 730  # hourly statistics of every Home Assistant sensor
FIELDS = ("pv", "load", "grid", "battery", "car", "soc", "import_c", "export_c")

TABLES = """
CREATE TABLE home (id INTEGER PRIMARY KEY CHECK (id = 1), name TEXT NOT NULL, time_zone TEXT NOT NULL);
CREATE TABLE asset (id TEXT PRIMARY KEY, home_id INTEGER NOT NULL REFERENCES home(id), kind TEXT NOT NULL, name TEXT NOT NULL,
  parent_id TEXT REFERENCES asset(id), capacity_kwh REAL, max_kw REAL, chemistry TEXT, target_pct REAL, reserve_pct REAL);
CREATE TABLE source (asset_id TEXT NOT NULL REFERENCES asset(id), role TEXT NOT NULL, priority INTEGER NOT NULL, entity_id TEXT NOT NULL,
  invert INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (asset_id, role, priority)) WITHOUT ROWID;
CREATE TABLE tariff (id INTEGER PRIMARY KEY, home_id INTEGER NOT NULL REFERENCES home(id), own INTEGER NOT NULL, ref TEXT NOT NULL,
  name TEXT NOT NULL, kind TEXT NOT NULL, supply_c REAL NOT NULL, valid_from TEXT NOT NULL, valid_to TEXT, extra TEXT NOT NULL DEFAULT '{}');
CREATE UNIQUE INDEX tariff_open ON tariff (ref) WHERE valid_to IS NULL;
CREATE TABLE tariff_band (tariff_id INTEGER NOT NULL REFERENCES tariff(id) ON DELETE CASCADE, direction TEXT NOT NULL, rank INTEGER NOT NULL,
  start_hour INTEGER NOT NULL, end_hour INTEGER NOT NULL, days TEXT NOT NULL, months TEXT NOT NULL, rate_c REAL NOT NULL,
  PRIMARY KEY (tariff_id, direction, rank)) WITHOUT ROWID;
CREATE TABLE reading (res TEXT NOT NULL, ts INTEGER NOT NULL, pv REAL, load REAL, grid REAL, battery REAL, car REAL, soc REAL,
  import_c REAL, export_c REAL, stand_in INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (res, ts)) WITHOUT ROWID;
CREATE TABLE asset_day (asset_id TEXT NOT NULL REFERENCES asset(id), day TEXT NOT NULL, kwh_in REAL, kwh_out REAL, full INTEGER, hot_h REAL,
  data TEXT NOT NULL, PRIMARY KEY (asset_id, day)) WITHOUT ROWID;
CREATE TABLE plan (id INTEGER PRIMARY KEY, tariff_id INTEGER REFERENCES tariff(id), made_at TEXT NOT NULL UNIQUE, summary TEXT NOT NULL,
  cost REAL, saving REAL, inputs TEXT NOT NULL, actual_cost REAL, score REAL);
CREATE TABLE plan_slot (plan_id INTEGER NOT NULL REFERENCES plan(id) ON DELETE CASCADE, starts_at TEXT NOT NULL, action TEXT, grid_kwh REAL,
  soc REAL, PRIMARY KEY (plan_id, starts_at)) WITHOUT ROWID;
CREATE TABLE decision (id INTEGER PRIMARY KEY, plan_id INTEGER REFERENCES plan(id) ON DELETE SET NULL, asset_id TEXT NOT NULL REFERENCES asset(id),
  at TEXT NOT NULL, rule TEXT NOT NULL, action TEXT NOT NULL, reason TEXT NOT NULL, carried_out INTEGER NOT NULL, soc REAL, mode TEXT,
  UNIQUE (at, rule, action));
CREATE TABLE event (id INTEGER PRIMARY KEY, at TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', level TEXT NOT NULL DEFAULT 'info',
  text TEXT NOT NULL, closed_at TEXT, UNIQUE (at, kind, ref, text));
CREATE TABLE rule (kind TEXT NOT NULL, ref TEXT NOT NULL, name TEXT NOT NULL, enabled INTEGER NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (kind, ref)) WITHOUT ROWID;
CREATE TABLE setting (key TEXT PRIMARY KEY, value TEXT NOT NULL, old_value TEXT, changed_at TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE memory (id TEXT PRIMARY KEY, text TEXT NOT NULL, category TEXT NOT NULL, created TEXT, source TEXT, hits INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE learned (name TEXT PRIMARY KEY, data TEXT NOT NULL) WITHOUT ROWID;
"""
ENTITY = """
CREATE TABLE entity_hour (entity TEXT NOT NULL, ts INTEGER NOT NULL, mean REAL, low REAL, high REAL, change REAL, PRIMARY KEY (entity, ts)) WITHOUT ROWID;
"""
COUNTED = ("entity_hour", "asset", "source", "tariff", "reading", "asset_day", "plan", "decision", "event", "rule", "setting", "memory", "learned")


def _json(value: Any) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), default=str)


def in_hours(hour: int, start: int, end: int) -> bool:
    return start <= hour < end if start < end else hour >= start or hour < end


def rate_at(bands: Iterable[dict[str, Any]], direction: str, when: datetime, holiday: bool = False) -> float | None:
    """The price in force: the lowest-ranked band that covers the time. None when nothing does, never a guess."""
    weekday = when.weekday() < 5
    for b in sorted((b for b in bands if b["direction"] == direction), key=lambda b: b["rank"]):
        days = {"all": True, "weekday": weekday, "weekend": not weekday, "business": weekday and not holiday}[b["days"]]
        months = [int(m) for m in b["months"].split(",") if m]
        if days and (not months or when.month in months) and in_hours(when.hour, b["start_hour"], b["end_hour"]):
            return b["rate_c"]
    return None


class Database:
    def __init__(self, path: str | Path, copy: str | Path) -> None:
        self.path, self.copy = Path(path), Path(copy)

    def _connect(self) -> sqlite3.Connection:
        db = sqlite3.connect(self.path, timeout=10, isolation_level=None)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        db.execute("PRAGMA synchronous = FULL")
        return db

    # ---- opening ------------------------------------------------------------------
    def prepare(self, stamp: str) -> str:
        """Make sure there is a sound file with the right tables. Returns what had to be done: "", "created", "restored" or "rebuilt"."""
        done = "" if self.path.exists() else "created"
        try:
            self._migrate()
            with closing(self._connect()) as db:
                if db.execute("PRAGMA quick_check(1)").fetchone()[0] == "ok":
                    return done
        except sqlite3.OperationalError:
            raise            # locked, disk full, no permission: the file itself may be fine, so leave it alone
        except sqlite3.DatabaseError:
            pass
        for suffix in ("-journal", "-wal", "-shm"):
            Path(f"{self.path}{suffix}").unlink(missing_ok=True)
        self.path.replace(self.path.with_name(f"{self.path.name}.damaged-{stamp}"))  # kept, never deleted
        if self.copy.exists():
            try:
                with closing(sqlite3.connect(f"{self.copy.resolve().as_uri()}?mode=ro", uri=True)) as src:
                    sound = src.execute("PRAGMA quick_check(1)").fetchone()[0] == "ok"
                    if sound:
                        with closing(sqlite3.connect(self.path)) as dst:
                            src.backup(dst)
                if sound:
                    self._migrate()
                    return "restored"
            except sqlite3.DatabaseError:
                self.path.unlink(missing_ok=True)
        self._migrate()
        return "rebuilt"

    def _migrate(self) -> None:
        with closing(self._connect()) as db:
            have = db.execute("PRAGMA user_version").fetchone()[0]
            if have > SCHEMA:
                raise RuntimeError(f"hearth.db is version {have}, newer than this Hearth understands ({SCHEMA})")
            if have < 1:
                db.executescript(f"BEGIN;{TABLES}PRAGMA user_version = 1;COMMIT;")
            if have < 2:
                db.executescript(f"BEGIN;{ENTITY}PRAGMA user_version = 2;COMMIT;")

    # ---- writing ------------------------------------------------------------------
    def write(self, batch: dict[str, Any]) -> None:
        """Bring the database in step with ``batch`` (see `mirror`). All of it lands, or none of it."""
        with closing(self._connect()) as db:
            db.execute("BEGIN IMMEDIATE")
            try:
                self._write(db, batch)
                db.execute("COMMIT")
            except BaseException:
                db.execute("ROLLBACK")
                raise

    def _write(self, db: sqlite3.Connection, b: dict[str, Any]) -> None:
        now, today = b["now"], b["now"][:10]
        if home := b.get("home"):
            db.execute("INSERT INTO home VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, time_zone = excluded.time_zone", home)
        for a in b.get("assets", ()):   # parents first; an asset is never deleted, its days and decisions still point to it
            db.execute(
                "INSERT INTO asset VALUES (:id, 1, :kind, :name, :parent_id, :capacity_kwh, :max_kw, :chemistry, :target_pct, :reserve_pct) "
                "ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, name = excluded.name, parent_id = excluded.parent_id, "
                "capacity_kwh = excluded.capacity_kwh, max_kw = excluded.max_kw, chemistry = excluded.chemistry, "
                "target_pct = excluded.target_pct, reserve_pct = excluded.reserve_pct", a)
        if "sources" in b:
            db.execute("DELETE FROM source")
            db.executemany("INSERT INTO source VALUES (:asset_id, :role, :priority, :entity_id, :invert)", b["sources"])
        if "tariffs" in b:
            self._tariffs(db, b["tariffs"], today, b.get("keep_own", False))
        db.executemany(
            f"INSERT INTO reading VALUES ({', '.join('?' * (len(FIELDS) + 3))}) ON CONFLICT (res, ts) DO UPDATE SET "
            + ", ".join(f"{f} = excluded.{f}" for f in (*FIELDS, "stand_in")), b.get("readings", ()))
        db.executemany("INSERT INTO asset_day VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (asset_id, day) DO UPDATE SET kwh_in = excluded.kwh_in, "
                       "kwh_out = excluded.kwh_out, full = excluded.full, hot_h = excluded.hot_h, data = excluded.data WHERE data != excluded.data",
                       [(a, d["d"], d.get("in_kwh"), d.get("out_kwh"), d.get("full"), d.get("hot_h"), _json(d)) for a, d in b.get("asset_days", ())])
        if plan := b.get("plan"):
            self._plan(db, plan)
        for d in b.get("decisions", ()):
            db.execute(
                "INSERT OR IGNORE INTO decision (plan_id, asset_id, at, rule, action, reason, carried_out, soc, mode) VALUES "
                "((SELECT id FROM plan WHERE made_at <= :time ORDER BY made_at DESC LIMIT 1), 'battery', :time, :rule, :action, :reason, "
                ":carried_out, :soc, :mode)", d)
        db.executemany("INSERT OR IGNORE INTO event (at, kind, text) VALUES (:time, :kind, :text)", b.get("events", ()))
        if "alerts" in b:
            still = {a["id"] for a in b["alerts"]}
            opened = {r["ref"] for r in db.execute("SELECT ref FROM event WHERE kind = 'alert' AND closed_at IS NULL")}
            db.executemany("UPDATE event SET closed_at = ? WHERE kind = 'alert' AND ref = ? AND closed_at IS NULL", [(now, r) for r in opened - still])
            db.executemany("INSERT OR IGNORE INTO event (at, kind, ref, level, text) VALUES (?, 'alert', ?, ?, ?)",
                           [(now, a["id"], a["level"], a["title"]) for a in b["alerts"] if a["id"] not in opened])
        if "rules" in b:
            db.execute("DELETE FROM rule")
            db.executemany("INSERT INTO rule VALUES (?, ?, ?, ?, ?)", [(k, r, n, int(on), _json(d)) for k, r, n, on, d in b["rules"]])
        if "settings" in b:
            self._settings(db, b["settings"], now)
        if "memories" in b:
            db.execute("DELETE FROM memory")
            db.executemany("INSERT INTO memory VALUES (:id, :text, :category, :created, :source, :hits)", b["memories"])
        db.executemany("INSERT INTO learned VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET data = excluded.data WHERE data != excluded.data", [(k, _json(v)) for k, v in (b.get("learned") or {}).items()])

    def _tariffs(self, db: sqlite3.Connection, tariffs: list[dict[str, Any]], today: str, keep_own: bool) -> None:
        """A changed tariff closes the old one and opens a new one from today, so past days keep the prices they had."""
        seen = set()
        for t in tariffs:
            seen.add(t["ref"])
            row = db.execute("SELECT * FROM tariff WHERE ref = ? AND valid_to IS NULL", (t["ref"],)).fetchone()
            if row is not None:
                bands = [dict(r) for r in db.execute("SELECT direction, rank, start_hour, end_hour, days, months, rate_c FROM tariff_band "
                                                    "WHERE tariff_id = ? ORDER BY direction, rank", (row["id"],))]
                same = (row["kind"], row["supply_c"], row["extra"]) == (t["kind"], t["supply_c"], _json(t["extra"]))
                if same and bands == sorted(t["bands"], key=lambda x: (x["direction"], x["rank"])):
                    if row["name"] != t["name"]:
                        db.execute("UPDATE tariff SET name = ? WHERE id = ?", (t["name"], row["id"]))
                    continue
                if row["valid_from"] >= today:  # changed again the same day: still being set up, so correct it in place
                    tid = row["id"]
                    db.execute("UPDATE tariff SET name = ?, kind = ?, supply_c = ?, extra = ? WHERE id = ?",
                               (t["name"], t["kind"], t["supply_c"], _json(t["extra"]), tid))
                    db.execute("DELETE FROM tariff_band WHERE tariff_id = ?", (tid,))
                else:
                    db.execute("UPDATE tariff SET valid_to = ? WHERE id = ?", (today, row["id"]))
                    tid = None
            else:
                tid = None
            if tid is None:
                tid = db.execute("INSERT INTO tariff (home_id, own, ref, name, kind, supply_c, valid_from, extra) VALUES (1, ?, ?, ?, ?, ?, ?, ?)",
                                 (int(t["own"]), t["ref"], t["name"], t["kind"], t["supply_c"], today, _json(t["extra"]))).lastrowid
            db.executemany("INSERT INTO tariff_band VALUES (:tid, :direction, :rank, :start_hour, :end_hour, :days, :months, :rate_c)",
                           [{**x, "tid": tid} for x in t["bands"]])
        for row in db.execute("SELECT id, ref, own FROM tariff WHERE valid_to IS NULL").fetchall():
            if row["ref"] not in seen and not (row["own"] and keep_own):
                db.execute("UPDATE tariff SET valid_to = ? WHERE id = ?", (today, row["id"]))

    def _plan(self, db: sqlite3.Connection, plan: dict[str, Any]) -> None:
        cur = db.execute(
            "INSERT OR IGNORE INTO plan (tariff_id, made_at, summary, cost, saving, inputs) VALUES "
            "((SELECT id FROM tariff WHERE own = 1 AND valid_to IS NULL), ?, ?, ?, ?, ?)",
            (plan["made"], str(plan.get("summary") or ""), plan.get("cost"), plan.get("saving"),
             _json({k: v for k, v in plan.items() if k not in ("rows", "made", "summary", "cost", "saving")})))
        if cur.rowcount == 1:
            db.executemany("INSERT OR IGNORE INTO plan_slot VALUES (?, ?, ?, ?, ?)",
                           [(cur.lastrowid, r["t"], r.get("action"), r.get("grid"), r.get("soc")) for r in plan.get("rows") or [] if r.get("t")])

    def _settings(self, db: sqlite3.Connection, settings: dict[str, Any], now: str) -> None:
        have = {r["key"]: r["value"] for r in db.execute("SELECT key, value FROM setting")}
        for key, value in settings.items():
            text = _json(value)
            if key not in have:
                db.execute("INSERT INTO setting VALUES (?, ?, NULL, ?)", (key, text, now))
            elif have[key] != text:
                db.execute("UPDATE setting SET value = ?, old_value = ?, changed_at = ? WHERE key = ?", (text, have[key], now, key))
        # a setting that went away is remembered as null with its old value, so a loss can be seen and undone
        db.executemany("UPDATE setting SET value = 'null', old_value = ?, changed_at = ? WHERE key = ?",
                       [(have[k], now, k) for k in set(have) - set(settings) if have[k] != "null"])

    def adopt(self, other: Path, stamp: str) -> list[list[Any]]:
        """Take over a restored copy. The file with more readings stays; the gaps are filled from the other one.
        Returns every hourly row, in the order the older history file uses."""
        copy = Database(other, other)
        with closing(sqlite3.connect(other)) as db:
            if db.execute("PRAGMA quick_check(1)").fetchone()[0] != "ok" or not db.execute("PRAGMA user_version").fetchone()[0]:
                raise sqlite3.DatabaseError("the copy is damaged")
        copy._migrate()

        def count(path: Path) -> int:
            with closing(sqlite3.connect(path)) as db:
                return db.execute("SELECT COUNT(*) FROM reading").fetchone()[0]

        extra = other
        if count(other) > count(self.path):
            extra = self.path.with_name(f"{self.path.name}.before-restore-{stamp}")  # kept, never deleted
            self.path.replace(extra)
            with closing(sqlite3.connect(other)) as src, closing(sqlite3.connect(self.path)) as dst:
                src.backup(dst)
        with closing(self._connect()) as db:
            db.execute("ATTACH DATABASE ? AS extra", (str(extra),))
            db.execute("INSERT OR IGNORE INTO main.reading SELECT * FROM extra.reading")
            db.execute("DETACH DATABASE extra")
            return [list(r) for r in db.execute("SELECT ts, pv, load, grid, battery, soc, import_c, export_c FROM reading WHERE res = 'hour' ORDER BY ts")]

    def write_entities(self, rows: list[tuple]) -> None:
        """Hourly (entity, ts, mean, low, high, change) rows from Home Assistant's long-term statistics."""
        with closing(self._connect()) as db:
            db.execute("BEGIN IMMEDIATE")
            try:
                db.executemany("INSERT INTO entity_hour VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (entity, ts) DO UPDATE SET mean = excluded.mean, "
                               "low = excluded.low, high = excluded.high, change = excluded.change", rows)
                db.execute("COMMIT")
            except BaseException:
                db.execute("ROLLBACK")
                raise

    def score_plans(self, scores: list[tuple[float, int]]) -> None:
        """Put each plan's score (how close it was to what happened) beside it."""
        with closing(self._connect()) as db:
            db.execute("BEGIN IMMEDIATE")   # one commit: a commit per plan held the file long enough to lock out other writers
            try:
                db.executemany("UPDATE plan SET score = ? WHERE id = ?", scores)
                db.execute("COMMIT")
            except BaseException:
                db.execute("ROLLBACK")
                raise

    def columns(self, table: str) -> list[tuple[str, str]]:
        """(name, declared type) of each column; ``table`` must be one of Hearth's own."""
        with closing(self._connect()) as db:
            return [(r["name"], r["type"]) for r in db.execute(f"PRAGMA table_info({table})")] if table.isidentifier() else []

    def pull(self, sql: str, args: tuple = ()) -> list[dict[str, Any]]:
        """Rows of a read-only query written by Hearth itself."""
        with closing(self._connect()) as db:
            return [dict(r) for r in db.execute(sql, args)]

    # ---- housekeeping ---------------------------------------------------------------
    def nightly(self, now_ts: int, today: str) -> None:
        """Drop what is past its keep date, then make a complete copy beside the other backups."""
        old_plans = date.fromordinal(date.fromisoformat(today).toordinal() - KEEP_PLAN_DAYS).isoformat()
        with closing(self._connect()) as db:
            db.execute("DELETE FROM reading WHERE res = '5min' AND ts < ?", (now_ts - KEEP_FINE_DAYS * 86400,))
            db.execute("DELETE FROM plan WHERE made_at < ?", (old_plans,))
            db.execute("DELETE FROM entity_hour WHERE ts < ?", (now_ts - KEEP_ENTITY_DAYS * 86400,))
            self.copy.parent.mkdir(parents=True, exist_ok=True)
            part = self.copy.with_name(self.copy.name + ".part")
            part.unlink(missing_ok=True)
            with closing(sqlite3.connect(part)) as dst:
                db.backup(dst)
            os.replace(part, self.copy)

    def check(self, want: dict[str, Any]) -> dict[str, Any]:
        """Is the database in step with the JSON files? ``want`` holds the JSON side's own counts and sums."""
        with closing(self._connect()) as db:
            rows = {t: db.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in COUNTED}
            first = want["first_hour"]
            got = db.execute("SELECT COUNT(*), COALESCE(SUM(pv), 0), COALESCE(SUM(load), 0) FROM reading WHERE res = 'hour' AND ts >= ?", (first,)).fetchone()
        off = []
        if got[0] != want["hours"]:
            off.append(f"{got[0]} hourly readings, the JSON file has {want['hours']}")
        elif abs(got[1] - want["pv"]) > 0.01 or abs(got[2] - want["load"]) > 0.01:
            off.append("hourly totals differ from the JSON file")
        for table in ("memory", "rule"):
            if rows[table] != want[table]:
                off.append(f"{rows[table]} rows in {table}, the JSON file has {want[table]}")
        return {"rows": rows, "size": self.path.stat().st_size, "off": off}
