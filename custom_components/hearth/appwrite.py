"""Appwrite connection: where the server is, and an honest check that Hearth can use it.

Three questions, asked in order so the answer names the real fault: does Appwrite answer at that address, is the
project there, does the API key work. The check only reads (version and the list of databases) and sends nothing
about the home. No SDK: plain HTTP on Home Assistant's own session. `Client` is the same access for the nightly copy."""

from __future__ import annotations

import ipaddress
import json
import re
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import aiohttp
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.util import dt as dt_util

from .const import CONF_AW_KEY, CONF_AW_PROJECT, CONF_AW_URL, CONF_AW_VERIFY

TIMEOUT = aiohttp.ClientTimeout(total=12)
MAX_BODY = 512_000
MAX_COPY = 500_000_000
SLOW = aiohttp.ClientTimeout(total=180)
CHUNK = 5 * 1024 * 1024            # Appwrite takes larger files in pieces of exactly this size
BUCKET = "hearth-backups"
DATABASE = "hearth"
BATCH = 100                        # rows in one request
COPY_ID = re.compile(r"^hearth-\d{8}-\d{6}$")
LOCAL_NAMES = (".local", ".lan", ".home", ".internal", ".home.arpa")
TAILNET = ipaddress.ip_network("100.64.0.0/10")  # Tailscale and similar: encrypted by the tunnel itself
# result code -> the config form's error
FORM_ERRORS = {"address": "appwrite_address", "project": "appwrite_project", "key": "appwrite_key", "scope": "appwrite_scope"}


class Fault(Exception):
    """One plain reason the connection does not work. ``step`` is the first thing that failed."""

    def __init__(self, step: str, text: str, kind: str = "") -> None:
        super().__init__(text)
        self.step, self.text, self.kind = step, text, kind  # kind = Appwrite's own error type
        self.status, self.detail = 0, ""


def at_home(host: str) -> bool:
    """A name or address inside the home network, where plain http is acceptable."""
    if host == "localhost" or host.endswith(LOCAL_NAMES) or ("." not in host and ":" not in host):
        return True
    try:
        addr = ipaddress.ip_address(host)
    except ValueError:
        return False
    return addr.is_private or addr.is_loopback or addr.is_link_local or addr in TAILNET


def endpoint(raw: Any) -> str:
    """The API root for what was typed: scheme and /v1 added, a pasted console link trimmed. Raises Fault."""
    text = str(raw or "").strip()
    if not text:
        raise Fault("address", "Enter the address of your Appwrite server.")
    if "://" not in text:
        bare = urlsplit(f"//{text}").hostname or ""
        text = f"{'http' if at_home(bare) else 'https'}://{text}"
    try:
        url = urlsplit(text)
        host, port = (url.hostname or "").lower(), url.port
    except ValueError:
        raise Fault("address", "That address can't be read. Use something like https://appwrite.example.com/v1.") from None
    if url.scheme not in ("http", "https") or not host:
        raise Fault("address", "That address can't be read. Use something like https://appwrite.example.com/v1.")
    if url.username or url.password:
        raise Fault("address", "Leave the user name and password out of the address.")
    if url.scheme == "http" and not at_home(host):
        raise Fault("address", "Use https for a server outside your home network. Plain http would send the API key unprotected.")
    path = re.sub(r"/(console|v1)(/.*)?$", "", url.path.rstrip("/"))
    shown = f"[{host}]" if ":" in host else host
    return f"{url.scheme}://{shown}{f':{port}' if port else ''}{path}/v1"


def explain(status: int, body: dict[str, Any]) -> Fault:
    """Appwrite's refusal in plain words."""
    kind, message = str(body.get("type") or ""), str(body.get("message") or "")
    if kind == "project_not_found":
        return Fault("project", "Appwrite has no project with that ID. Copy the project ID from the project's settings page.")
    if kind == "project_key_expired":
        return Fault("key", "That API key has expired. Create a new one in Appwrite.")
    if kind.startswith("router_"):
        return Fault("address", "Appwrite answered but doesn't trust that host name. Use the domain it was installed with.")
    if status in (401, 403):
        if "role: guests" in message:  # an unknown key is treated as a visitor without one
            return Fault("key", "Appwrite doesn't know that API key. Check that it belongs to this project and was copied whole.")
        if "missing scope" in message:
            need = re.findall(r"\b[a-zA-Z]+\.(?:read|write)\b", message.split("missing scope", 1)[1])
            return Fault("scope", f"The API key works but lacks a permission. Give it {' or '.join(need[:3]) or 'databases.read'} in Appwrite.")
        return Fault("key", "Appwrite refused the API key.")
    if kind == "storage_invalid_file_size":
        return Fault("storage", "The copy is larger than Appwrite accepts. Raise _APP_STORAGE_LIMIT on the server.")
    if status == 429:
        return Fault("address", "Appwrite is limiting requests. Try again in a minute.")
    return Fault("address", f"Appwrite answered with an error ({status}). Check the server's logs.")


async def _read(resp: aiohttp.ClientResponse, limit: int) -> bytes:
    """The whole answer up to a limit (one read may return only the first piece)."""
    out = bytearray()
    async for part in resp.content.iter_chunked(65536):
        out += part
        if len(out) >= limit:
            break
    return bytes(out)


async def _call(session: aiohttp.ClientSession, method: str, url: str, headers: dict[str, str], *, data: Any = None, body_json: Any = None,
                timeout: aiohttp.ClientTimeout = TIMEOUT, save_to: Path | None = None, hass: HomeAssistant | None = None) -> tuple[int, dict[str, Any]]:
    """One request. With ``save_to`` a good answer is written to that file instead of being read as JSON."""
    try:
        # never follow a redirect: it would hand the API key to whatever address it names
        async with session.request(method, url, headers=headers, data=data, json=body_json, timeout=timeout, allow_redirects=False) as resp:
            if 300 <= resp.status < 400:
                to = urlsplit(resp.headers.get("Location") or "")
                where = f"{to.scheme}://{to.netloc}" if to.netloc else "another address"
                raise Fault("address", f"The server sends visitors on to {where}. Enter that address here if it is yours.")
            status = resp.status
            if save_to is not None and status == 200:
                assert hass is not None
                size = 0
                handle = await hass.async_add_executor_job(save_to.open, "wb")
                try:
                    async for part in resp.content.iter_chunked(1 << 20):
                        size += len(part)
                        if size > MAX_COPY:
                            raise Fault("storage", "That copy is far larger than one of Hearth's. It was not used.")
                        await hass.async_add_executor_job(handle.write, part)
                finally:
                    await hass.async_add_executor_job(handle.close)
                return status, {"size": size}
            raw = await _read(resp, MAX_BODY)
    except aiohttp.ClientConnectorCertificateError:
        raise Fault("address", "The server's certificate isn't trusted. If it is your own server with its own certificate, "
                               "turn off the certificate check.") from None
    except aiohttp.ClientSSLError:
        raise Fault("address", "A secure connection failed. Check whether the address should start with http or https.") from None
    except TimeoutError:
        raise Fault("address", "No answer in time. Check that Appwrite is running and Home Assistant can reach it.") from None
    except (aiohttp.ClientError, ValueError, OSError):
        raise Fault("address", "Can't reach that address. Check the name, the port and that Appwrite is running.") from None
    if status == 204:
        return status, {}
    try:
        body = json.loads(raw)
    except ValueError:
        body = None
    if not isinstance(body, dict):
        raise Fault("address", "Something answered, but it isn't Appwrite. Check the address and port.")
    return status, body


async def check(hass: HomeAssistant, options: dict[str, Any]) -> dict[str, Any]:
    """Try the connection. Returns {ok, step, text, version, databases, at}; never raises and never repeats the key."""
    out: dict[str, Any] = {"ok": False, "step": "", "text": "", "version": "", "databases": [], "at": dt_util.now().isoformat(timespec="seconds")}
    try:
        base = endpoint(options.get(CONF_AW_URL))
        project, key = str(options.get(CONF_AW_PROJECT) or "").strip(), str(options.get(CONF_AW_KEY) or "").strip()
        if not project:
            raise Fault("project", "Enter the project ID.")
        if not key:
            raise Fault("key", "Enter an API key.")
        if not (project + key).isascii() or not (project + key).isprintable() or " " in project + key:
            raise Fault("key", "The project ID or API key has a space or a stray character in it. Copy it again.")
        session = async_get_clientsession(hass, verify_ssl=bool(options.get(CONF_AW_VERIFY, True)))
        status, body = await _call(session, "GET", f"{base}/health/version", {})  # open to anyone, so no key is sent yet
        if status == 200 and isinstance(body.get("version"), str):
            out["version"] = body["version"][:20]
        elif not (isinstance(body.get("type"), str) and "code" in body):
            raise Fault("address", "Something answered, but it isn't Appwrite. Check the address and port.")
        headers = {"X-Appwrite-Project": project, "X-Appwrite-Key": key}
        for path in ("tablesdb", "databases"):  # 1.8 renamed it; older servers only know the second
            status, body = await _call(session, "GET", f"{base}/{path}", headers)
            if not (status == 404 and body.get("type") == "general_route_not_found"):
                break
        if status != 200:
            raise explain(status, body)
        rows = body.get("databases")
        if not isinstance(rows, list):
            raise Fault("address", "Appwrite answered in a way Hearth doesn't understand. Its version may not be supported.")
        names = [str(r.get("name") or r.get("$id") or "")[:60] for r in rows if isinstance(r, dict)]
        count = body["total"] if isinstance(body.get("total"), int) else len(names)
        out.update(ok=True, databases=names[:10], text="Connected" + (f" to Appwrite {out['version']}" if out["version"] else "")
                   + (f". {count} database{'' if count == 1 else 's'} in the project." if count else ". The project has no database yet."))
    except Fault as fault:
        out.update(step=fault.step, text=fault.text)
    return out


class Client:
    """Hearth's private bucket in Appwrite. Every method raises Fault with a plain reason."""

    def __init__(self, hass: HomeAssistant, options: dict[str, Any]) -> None:
        self.hass = hass
        self.base = endpoint(options.get(CONF_AW_URL))
        self.headers = {"X-Appwrite-Project": str(options.get(CONF_AW_PROJECT) or ""), "X-Appwrite-Key": str(options.get(CONF_AW_KEY) or "")}
        self.session = async_get_clientsession(hass, verify_ssl=bool(options.get(CONF_AW_VERIFY, True)))
        self.files = f"/storage/buckets/{BUCKET}/files"

    async def _do(self, method: str, path: str, ok: tuple[int, ...] = (200, 201, 202, 204), headers: dict[str, str] | None = None, **kw: Any) -> dict[str, Any]:
        status, body = await _call(self.session, method, f"{self.base}{path}", {**self.headers, **(headers or {})}, hass=self.hass, **kw)
        if status not in ok:
            fault = explain(status, body)
            fault.kind = str(body.get("type") or "")
            fault.status, fault.detail = status, str(body.get("message") or "")[:200]
            raise fault
        return body

    # ---- Hearth's database: one table for each of Hearth's own, filled by `appwrite_log_feature` ----------------
    async def ensure_database(self) -> None:
        try:
            await self._do("GET", f"/tablesdb/{DATABASE}")
        except Fault as fault:
            if fault.status != 404:
                raise
            await self._do("POST", "/tablesdb", body_json={"databaseId": DATABASE, "name": "Hearth"})

    async def ensure_table(self, table: str, columns: list[dict[str, Any]]) -> bool:
        """Make the table (private to the API key) with its columns. True when it was just made: its columns need a moment."""
        try:
            await self._do("GET", f"/tablesdb/{DATABASE}/tables/{table}")
            return False
        except Fault as fault:
            if fault.status != 404:
                raise
        for kind in ("double", "float"):   # servers have named the decimal column both ways
            body = {"tableId": table, "name": table, "permissions": [], "rowSecurity": False, "enabled": True,
                    "columns": [{**c, "type": kind if c["type"] in ("float", "double") else c["type"]} for c in columns]}
            try:
                await self._do("POST", f"/tablesdb/{DATABASE}/tables", body_json=body)
                return True
            except Fault as fault:
                if fault.status != 400 or "Invalid type" not in fault.detail or kind == "float":
                    raise
        return True

    async def upsert(self, table: str, rows: list[dict[str, Any]]) -> None:
        for start in range(0, len(rows), BATCH):
            await self._do("PUT", f"/tablesdb/{DATABASE}/tables/{table}/rows", body_json={"rows": rows[start:start + BATCH]}, timeout=SLOW)

    async def ensure_bucket(self) -> None:
        """Make the bucket when it is missing, and refuse one that other people could read."""
        try:
            bucket = await self._do("GET", f"/storage/buckets/{BUCKET}")
        except Fault as fault:
            if fault.kind != "storage_bucket_not_found":
                raise
            bucket = await self._do("POST", "/storage/buckets", body_json={
                "bucketId": BUCKET, "name": "Hearth backups", "permissions": [], "fileSecurity": False, "encryption": True})
        if any(re.match(r'(read|write)\("(any|guests|users)', str(p)) for p in bucket.get("$permissions") or []):
            raise Fault("storage", "The Hearth backups bucket is open to other people. Remove its permissions in Appwrite, then try again.")

    async def copies(self) -> list[dict[str, Any]]:
        """Hearth's own finished copies, newest first. Anything else in the bucket is left out."""
        try:
            rows = (await self._do("GET", self.files)).get("files")
        except Fault as fault:
            if fault.kind == "storage_bucket_not_found":
                return []
            raise
        return sorted(({"id": r["$id"], "size": int(r.get("sizeOriginal") or 0)} for r in rows if isinstance(r, dict) and COPY_ID.match(str(r.get("$id")))
                       and r.get("chunksUploaded") == r.get("chunksTotal")), key=lambda r: r["id"], reverse=True) if isinstance(rows, list) else []

    async def upload(self, copy_id: str, path: Path) -> int:
        size = (await self.hass.async_add_executor_job(path.stat)).st_size

        def piece(start: int) -> bytes:
            with path.open("rb") as handle:
                handle.seek(start)
                return handle.read(CHUNK)

        body: dict[str, Any] = {}
        try:
            for start in range(0, size, CHUNK):
                part = await self.hass.async_add_executor_job(piece, start)
                form = aiohttp.FormData()
                form.add_field("fileId", copy_id)
                form.add_field("file", part, filename=f"{copy_id}.zip", content_type="application/zip")
                headers = {"Content-Range": f"bytes {start}-{start + len(part) - 1}/{size}"} if size > CHUNK else {}
                if start:
                    headers["X-Appwrite-ID"] = copy_id
                body = await self._do("POST", self.files, headers=headers, data=form, timeout=SLOW)
            if body.get("sizeOriginal") != size or body.get("chunksUploaded") != body.get("chunksTotal"):
                raise Fault("storage", "Appwrite did not store the whole copy. Hearth will try again.")
        except Fault:
            try:
                await self.delete(copy_id)  # no half copies left behind
            except Fault:
                pass
            raise
        return size

    async def download(self, copy_id: str, path: Path) -> None:
        if not COPY_ID.match(copy_id):
            raise Fault("storage", "That is not one of Hearth's copies.")
        await self._do("GET", f"{self.files}/{copy_id}/download", timeout=SLOW, save_to=path)

    async def delete(self, copy_id: str) -> None:
        await self._do("DELETE", f"{self.files}/{copy_id}")
