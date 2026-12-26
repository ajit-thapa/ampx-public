"""What goes into Hearth's database in Appwrite: the tables, their columns, row ids, and which rows are due.

Pure and blocking-free, so it can be tested without a server. The tables are Hearth's own hearth.db tables, column for
column (read from SQLite, so the two cannot drift apart), plus `entity_day`: the day's mean, low, high and change of every
Home Assistant sensor, summed up from the hourly rows. Small tables go whole when they change; the long ones (readings,
decisions, events, plans, sensor days) go by a mark, oldest first, and the last few days again each time."""

from __future__ import annotations

import hashlib
import json
from typing import Any

DAY = 86400
PAGE = 2000                   # rows of one table in one pass
BIG_TEXT = {"data", "inputs", "value", "old_value", "extra", "text", "reason", "summary"}
KEYS = {  # primary key columns, for the row id
    "home": ("id",), "asset": ("id",), "source": ("asset_id", "role", "priority"), "tariff": ("id",),
    "tariff_band": ("tariff_id", "direction", "rank"), "reading": ("res", "ts"), "asset_day": ("asset_id", "day"),
    "plan": ("id",), "decision": ("id",), "event": ("id",), "rule": ("kind", "ref"), "setting": ("key",),
    "memory": ("id",), "learned": ("name",), "entity_day": ("entity", "day"),
}
SMALL = ("home", "asset", "source", "tariff", "tariff_band", "rule", "setting", "memory", "learned")
# table -> (mark column, SQL for rows at or after the mark). The mark is moved on by what was sent, minus the slack.
LONG = {
    "reading": ("ts", "SELECT * FROM reading WHERE ts >= ? ORDER BY ts LIMIT ?", 6 * 3600),
    "decision": ("id", "SELECT * FROM decision WHERE id >= ? ORDER BY id LIMIT ?", 50),
    "event": ("id", "SELECT * FROM event WHERE id >= ? ORDER BY id LIMIT ?", 50),
    "plan": ("id", "SELECT * FROM plan WHERE id >= ? ORDER BY id LIMIT ?", 5),
    "asset_day": ("n", "SELECT CAST(strftime('%s', day) AS INTEGER) AS n, * FROM asset_day WHERE n >= ? ORDER BY n LIMIT ?", 3 * DAY),
    "entity_day": ("ts", "SELECT entity, date(ts, 'unixepoch') AS day, MIN(ts) AS ts, AVG(mean) AS mean, MIN(low) AS low, MAX(high) AS high, "
                         "SUM(change) AS change, COUNT(*) AS hours FROM entity_hour WHERE ts >= (? / 86400) * 86400 GROUP BY entity, day ORDER BY ts LIMIT ?", 2 * DAY),
}
EXTRA = {"entity_day": [("entity", "TEXT"), ("day", "TEXT"), ("ts", "INTEGER"), ("mean", "REAL"), ("low", "REAL"), ("high", "REAL"),
                        ("change", "REAL"), ("hours", "INTEGER")]}
TABLES = (*SMALL, *LONG)


def column(name: str, declared: str) -> dict[str, Any]:
    """An Appwrite column for a SQLite one. Nothing is required, so a gap in the data never refuses a row."""
    kind = "integer" if "INT" in declared.upper() else "float" if "REAL" in declared.upper() else "string"
    out: dict[str, Any] = {"key": name, "type": kind, "required": False}
    if kind == "string":
        out["size"] = 100_000 if name in BIG_TEXT else 255
    return out


def columns_of(table: str, sqlite_columns: list[tuple[str, str]]) -> list[dict[str, Any]]:
    cols = EXTRA.get(table) or sqlite_columns
    return [column(n, t) for n, t in cols if not n.startswith("$")]


def row_id(table: str, row: dict[str, Any]) -> str:
    """The same row always gets the same id (so a repeat replaces it), and the id is always one Appwrite accepts."""
    raw = json.dumps([row.get(k) for k in KEYS[table]], default=str)
    return hashlib.sha1(f"{table}|{raw}".encode()).hexdigest()[:32]


def prepare(table: str, row: dict[str, Any]) -> dict[str, Any]:
    out = {k: v for k, v in row.items() if k != "n"}
    for k, v in out.items():
        if isinstance(v, float) and (v != v or v in (float("inf"), float("-inf"))):
            out[k] = None
    out["$id"] = row_id(table, row)
    return out


def next_mark(table: str, rows: list[dict[str, Any]], mark: int) -> int:
    """Where to start next time: the last row sent, less the slack, never behind where it was."""
    if not rows:
        return mark
    col, _, slack = LONG[table]
    top = int(max(r[col] for r in rows))
    return max(mark, top - slack) if len(rows) < PAGE else max(mark, top)  # a full page means more is waiting: go on from here
