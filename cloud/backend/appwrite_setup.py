"""Create (or finish creating) the AmpX Cloud database in an Appwrite project.

Run it once on any computer that can reach your Appwrite, with a server API key that has the
databases/tables/columns/indexes scopes:

    APPWRITE_ENDPOINT=https://appwrite.example.com/v1 \\
    APPWRITE_PROJECT_ID=<project id> \\
    APPWRITE_API_KEY=<api key> \\
    python appwrite_setup.py

It only adds what is missing, so running it again after an update is safe. It never deletes.
"""
import os
import sys
import time

import httpx

from appwrite_schema import DATABASE_ID, TABLES

ENDPOINT = os.environ.get("APPWRITE_ENDPOINT", "").rstrip("/")
PROJECT = os.environ.get("APPWRITE_PROJECT_ID", "")
KEY = os.environ.get("APPWRITE_API_KEY", "")
DB = os.environ.get("APPWRITE_DATABASE_ID", DATABASE_ID)

# Who may create rows in each table (row permissions do the rest).
TABLE_PERMISSIONS = {"client": ['create("users")'], "server": []}


def call(http: httpx.Client, method: str, path: str, body: dict = None) -> httpx.Response:
    return http.request(method, f"{ENDPOINT}{path}", json=body,
                        headers={"X-Appwrite-Project": PROJECT, "X-Appwrite-Key": KEY})


def ensure(http, label: str, get_path: str, create_path: str, body: dict) -> bool:
    """Create unless it exists. Returns True when it was created now."""
    if call(http, "GET", get_path).status_code == 200:
        return False
    r = call(http, "POST", create_path, body)
    if r.status_code not in (200, 201, 202, 409):
        sys.exit(f"Could not create {label}: {r.status_code} {r.text[:300]}")
    print(f"  + {label}")
    return r.status_code != 409


def column_body(key: str, kind: str, opts: dict) -> tuple:
    body = {"key": key, "required": bool(opts.get("required"))}
    if "default" in opts and not opts.get("required"):
        body["default"] = opts["default"]
    if kind == "str":
        return "varchar", body | {"size": opts["size"]}
    if kind in ("text", "json"):
        return "text", body
    if kind == "int":
        return "integer", body
    if kind == "float":
        return "float", body
    if kind == "bool":
        return "boolean", body
    if kind == "datetime":
        return "datetime", body
    raise ValueError(kind)


def wait_columns(http, table: str) -> None:
    """Columns are built in the background; indexes need them ready."""
    for _ in range(60):
        r = call(http, "GET", f"/tablesdb/{DB}/tables/{table}/columns")
        cols = r.json().get("columns", []) if r.status_code == 200 else []
        if cols and all(c.get("status") == "available" for c in cols):
            return
        failed = [c["key"] for c in cols if c.get("status") == "failed"]
        if failed:
            sys.exit(f"Columns failed in {table}: {', '.join(failed)}")
        time.sleep(1)
    sys.exit(f"Columns in {table} are still being built; run this again in a minute.")


def main() -> None:
    if not (ENDPOINT and PROJECT and KEY):
        sys.exit("Set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID and APPWRITE_API_KEY first.")
    with httpx.Client(timeout=20) as http:
        r = call(http, "GET", "/health/version")
        print(f"Appwrite {r.json().get('version', '?') if r.status_code == 200 else '(version unknown)'} at {ENDPOINT}")
        ensure(http, f"database {DB}", f"/tablesdb/{DB}", "/tablesdb", {"databaseId": DB, "name": "AmpX Cloud"})
        for table, spec in TABLES.items():
            print(f"{table}")
            ensure(http, f"table {table}", f"/tablesdb/{DB}/tables/{table}", f"/tablesdb/{DB}/tables",
                   {"tableId": table, "name": table, "rowSecurity": True,
                    "permissions": TABLE_PERMISSIONS[spec["writer"]]})
            for key, (kind, opts) in spec["columns"].items():
                ctype, body = column_body(key, kind, opts)
                ensure(http, f"column {table}.{key}", f"/tablesdb/{DB}/tables/{table}/columns/{key}",
                       f"/tablesdb/{DB}/tables/{table}/columns/{ctype}", body)
            if spec["indexes"]:
                wait_columns(http, table)
            for name, kind, cols in spec["indexes"]:
                ensure(http, f"index {table}.{name}", f"/tablesdb/{DB}/tables/{table}/indexes/{name}",
                       f"/tablesdb/{DB}/tables/{table}/indexes", {"key": name, "type": kind, "columns": cols})
    print("Done. Next: set the same three values (and APPWRITE_DATABASE_ID if you changed it) on the backend.")


if __name__ == "__main__":
    main()
