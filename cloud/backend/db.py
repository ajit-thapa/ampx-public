"""Thin async data layer over Appwrite TablesDB (REST), used by main.py.

The calls keep the shape the backend had with Supabase's REST API, so the rest of the code reads the
same: filters are given PostgREST style ("eq.x", "gte.x", "lt.x", "in.(a,b)"), plus "select", "order"
("col.asc" / "col.desc") and "limit". They are turned into Appwrite queries here.

Rows come back as plain dicts: Appwrite's $id, $createdAt and $updatedAt appear as id, created_at
and updated_at, and JSON columns are decoded.
"""
import json
import logging
import os
from typing import List, Optional
from urllib.parse import parse_qsl

import httpx

try:
    from backend.appwrite_schema import DATABASE_ID, SYSTEM_COLUMNS, TABLES, col_type
except ImportError:
    from appwrite_schema import DATABASE_ID, SYSTEM_COLUMNS, TABLES, col_type

log = logging.getLogger("ampx")

ENDPOINT = os.getenv("APPWRITE_ENDPOINT", "").rstrip("/")     # e.g. https://appwrite.example.com/v1
PROJECT = os.getenv("APPWRITE_PROJECT_ID", "")
API_KEY = os.getenv("APPWRITE_API_KEY", "")
DB = os.getenv("APPWRITE_DATABASE_ID", DATABASE_ID)
PAGE = 1000          # rows per request when listing
MAX_ROWS = 20000     # safety cap for one listing

_http: Optional[httpx.AsyncClient] = None


def configured() -> bool:
    return bool(ENDPOINT and PROJECT and API_KEY)


def client() -> httpx.AsyncClient:
    global _http
    if _http is None or _http.is_closed:
        _http = httpx.AsyncClient(timeout=8, follow_redirects=True)
    return _http


def server_headers() -> dict:
    return {"X-Appwrite-Project": PROJECT, "X-Appwrite-Key": API_KEY, "Content-Type": "application/json"}


def _rows_url(table: str, row_id: str = "") -> str:
    url = f"{ENDPOINT}/tablesdb/{DB}/tables/{table}/rows"
    return f"{url}/{row_id}" if row_id else url


# ─── VALUES ───────────────────────────────────────────────────
def _coerce(table: str, column: str, raw: str):
    t = col_type(table, column)
    if t == "bool":
        return raw.lower() == "true"
    if t == "int":
        return int(raw)
    if t == "float":
        return float(raw)
    return raw


def _encode(table: str, data: dict) -> dict:
    """App row → Appwrite data: drop system columns, store JSON columns as text."""
    out = {}
    cols = TABLES[table]["columns"]
    for k, v in data.items():
        if k in SYSTEM_COLUMNS or k not in cols:
            continue
        if cols[k][0] == "json" and v is not None and not isinstance(v, str):
            v = json.dumps(v)
        out[k] = v
    return out


def decode_row(table: str, row: dict) -> dict:
    out = {k: v for k, v in row.items() if not k.startswith("$")}
    out["id"] = row.get("$id")
    out["created_at"] = row.get("$createdAt")
    out["updated_at"] = row.get("$updatedAt")
    for k, (t, _) in TABLES[table]["columns"].items():
        if t == "json" and isinstance(out.get(k), str):
            try:
                out[k] = json.loads(out[k])
            except ValueError:
                pass
    return out


def _owned(table: str, row: dict) -> bool:
    """Rows users create themselves are trusted only when their permissions name the user in user_id."""
    if TABLES[table]["writer"] != "client":
        return True
    uid = row.get("user_id")
    return bool(uid) and f'read("user:{uid}")' in (row.get("$permissions") or [])


def owner_permissions(table: str, uid: str) -> List[str]:
    return [f'{p}("user:{uid}")' for p in TABLES[table].get("owner", [])]


def row_id_for(table: str, data: dict) -> Optional[str]:
    key = TABLES[table].get("key")
    if key == "user":
        return data["user_id"]
    if key == "user_date":
        return f"{data['user_id']}_{str(data['date']).replace('-', '')}"
    return None


# ─── QUERIES ──────────────────────────────────────────────────
def _col(column: str) -> str:
    return SYSTEM_COLUMNS.get(column, column)


def _queries(table: str, params: dict) -> List[dict]:
    """PostgREST-style params → Appwrite query objects."""
    qs: List[dict] = []
    for k, v in (params or {}).items():
        if k in ("select",):
            continue
        if k == "order":
            col, _, way = v.partition(".")
            qs.append({"method": "orderDesc" if way == "desc" else "orderAsc", "attribute": _col(col)})
            continue
        if k == "limit":
            continue
        op, _, val = str(v).partition(".")
        attr = _col(k)
        if op == "in":
            items = [x for x in val.strip("()").split(",") if x]
            qs.append({"method": "equal", "attribute": attr, "values": [_coerce(table, k, x) for x in items]})
        elif op in ("eq", "neq", "gt", "gte", "lt", "lte"):
            method = {"eq": "equal", "neq": "notEqual", "gt": "greaterThan", "gte": "greaterThanEqual",
                      "lt": "lessThan", "lte": "lessThanEqual"}[op]
            qs.append({"method": method, "attribute": attr, "values": [_coerce(table, k, val)]})
        elif op == "is" and val == "null":
            qs.append({"method": "isNull", "attribute": attr})
        else:
            raise ValueError(f"unsupported filter {k}={v}")
    return qs


def _flat(queries: List[dict]) -> List[tuple]:
    return [(f"queries[{i}]", json.dumps(q)) for i, q in enumerate(queries)]


def _filter_params(filters: str) -> dict:
    return dict(parse_qsl(filters, keep_blank_values=True))


def _select(row: dict, select: Optional[str]) -> dict:
    if not select or select == "*":
        return row
    cols = [c.strip() for c in select.split(",") if c.strip()]
    return {c: row.get(c) for c in cols}


# ─── OPERATIONS ───────────────────────────────────────────────
async def get(table: str, params: dict = None) -> list:
    """List rows. Returns [] on any error, as the old REST helper did."""
    params = params or {}
    try:
        base = _queries(table, params)
    except ValueError as e:
        log.error(f"db.get {table}: {e}"); return []
    want = int(params["limit"]) if "limit" in params else MAX_ROWS
    out: list = []
    cursor = None
    try:
        while len(out) < want:
            q = base + [{"method": "limit", "values": [min(PAGE, want - len(out))]}]
            if cursor:
                q.append({"method": "cursorAfter", "values": [cursor]})
            r = await client().get(_rows_url(table), headers=server_headers(), params=_flat(q))
            if r.status_code != 200:
                log.error(f"db.get {table}: {r.status_code} {r.text[:200]}"); return out
            rows = r.json().get("rows", [])
            out += [_select(decode_row(table, x), params.get("select")) for x in rows if _owned(table, x)]
            if len(rows) < min(PAGE, want):
                break
            cursor = rows[-1]["$id"]
    except Exception as e:
        log.error(f"db.get {table}: {e}")
    return out[:want]


async def get_row(table: str, row_id: str) -> Optional[dict]:
    try:
        r = await client().get(_rows_url(table, row_id), headers=server_headers())
        return decode_row(table, r.json()) if r.status_code == 200 else None
    except Exception as e:
        log.error(f"db.get_row {table}: {e}"); return None


async def insert(table: str, data: dict, row_id: str = "unique()") -> Optional[dict]:
    """Create a row. Returns the row, or None (also when the id already exists: see status)."""
    row, _ = await insert_status(table, data, row_id)
    return row


async def insert_status(table: str, data: dict, row_id: str = "unique()"):
    uid = data.get("user_id")
    body = {"rowId": row_id, "data": _encode(table, data),
            "permissions": owner_permissions(table, uid) if uid else []}
    try:
        r = await client().post(_rows_url(table), headers=server_headers(), json=body)
    except Exception as e:
        log.error(f"db.insert {table}: {e}"); return None, 0
    if r.status_code not in (200, 201):
        if r.status_code != 409:
            log.error(f"db.insert {table}: {r.status_code} {r.text[:200]}")
        return None, r.status_code
    return decode_row(table, r.json()), r.status_code


async def update(table: str, row_id: str, data: dict) -> bool:
    try:
        r = await client().patch(_rows_url(table, row_id), headers=server_headers(), json={"data": _encode(table, data)})
        if r.status_code != 200 and r.status_code != 404:
            log.error(f"db.update {table}: {r.status_code} {r.text[:200]}")
        return r.status_code == 200
    except Exception as e:
        log.error(f"db.update {table}: {e}"); return False


async def upsert(table: str, data: dict, on_conflict: str = "") -> bool:
    """Update the row with this table's fixed id, or create it. Only the given columns change."""
    row_id = row_id_for(table, data)
    if not row_id:
        raise ValueError(f"{table} has no fixed row id")
    if await update(table, row_id, data):
        return True
    _, status = await insert_status(table, data, row_id)
    if status == 409:                       # created by someone else just now
        return await update(table, row_id, data)
    return status in (200, 201)


async def patch(table: str, filters: str, data: dict) -> bool:
    """Update every row matching PostgREST-style filters ("user_id=eq.x&type=eq.battery")."""
    params = _filter_params(filters)
    if list(params) == ["id"] and params["id"].startswith("eq."):
        return await update(table, params["id"][3:], data)
    try:
        q = _queries(table, params)
        r = await client().patch(_rows_url(table), headers=server_headers(),
                                 json={"data": _encode(table, data), "queries": [json.dumps(x) for x in q]})
        if r.status_code != 200:
            log.error(f"db.patch {table}: {r.status_code} {r.text[:200]}")
        return r.status_code == 200
    except Exception as e:
        log.error(f"db.patch {table}: {e}"); return False


async def delete(table: str, filters: str) -> bool:
    """Delete every row matching PostgREST-style filters."""
    params = _filter_params(filters)
    if not params:
        raise ValueError("refusing to delete without a filter")
    try:
        if list(params) == ["id"] and params["id"].startswith("eq."):
            r = await client().delete(_rows_url(table, params["id"][3:]), headers=server_headers())
            return r.status_code in (200, 204, 404)
        q = _queries(table, params)
        r = await client().request("DELETE", _rows_url(table), headers=server_headers(),
                                   json={"queries": [json.dumps(x) for x in q]})
        if r.status_code not in (200, 204):
            log.error(f"db.delete {table}: {r.status_code} {r.text[:200]}")
        return r.status_code in (200, 204)
    except Exception as e:
        log.error(f"db.delete {table}: {e}"); return False


# ─── USERS ────────────────────────────────────────────────────
async def user_from_jwt(jwt: str) -> Optional[dict]:
    """The Appwrite account behind a JWT the web app made with account.createJWT()."""
    r = await client().get(f"{ENDPOINT}/account",
                           headers={"X-Appwrite-Project": PROJECT, "X-Appwrite-JWT": jwt})
    if r.status_code != 200:
        return None
    a = r.json()
    return {"id": a.get("$id"), "email": a.get("email"), "name": a.get("name")}


async def delete_user(uid: str) -> bool:
    r = await client().delete(f"{ENDPOINT}/users/{uid}", headers=server_headers())
    return r.status_code in (200, 204, 404)


_ready_users: set = set()


async def ensure_user_rows(user: dict) -> None:
    """Profiles and settings are created by the backend (users can only update their own)."""
    uid = user["id"]
    if uid in _ready_users:
        return
    if not await get_row("profiles", uid):
        await insert_status("profiles", {"user_id": uid, "email": user.get("email") or "",
                                         "full_name": (user.get("name") or "")[:200]}, uid)
    if not await get_row("settings", uid):
        await insert_status("settings", {"user_id": uid}, uid)
    _ready_users.add(uid)
