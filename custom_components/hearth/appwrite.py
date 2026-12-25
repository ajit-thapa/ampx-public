"""Appwrite connection: where the server is, and an honest check that Hearth can use it.

Three questions, asked in order so the answer names the real fault: does Appwrite answer at that address, is the
project there, does the API key work. The check only reads (version and the list of databases) and sends nothing
about the home. No SDK: plain HTTP on Home Assistant's own session."""

from __future__ import annotations

import ipaddress
import json
import re
from typing import Any
from urllib.parse import urlsplit

import aiohttp
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.util import dt as dt_util

from .const import CONF_AW_KEY, CONF_AW_PROJECT, CONF_AW_URL, CONF_AW_VERIFY

TIMEOUT = aiohttp.ClientTimeout(total=12)
MAX_BODY = 512_000
LOCAL_NAMES = (".local", ".lan", ".home", ".internal", ".home.arpa")
TAILNET = ipaddress.ip_network("100.64.0.0/10")  # Tailscale and similar: encrypted by the tunnel itself
# result code -> the config form's error
FORM_ERRORS = {"address": "appwrite_address", "project": "appwrite_project", "key": "appwrite_key", "scope": "appwrite_scope"}


class Fault(Exception):
    """One plain reason the connection does not work. ``step`` is the first thing that failed."""

    def __init__(self, step: str, text: str) -> None:
        super().__init__(text)
        self.step, self.text = step, text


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
            return Fault("scope", "The API key works but may not read databases. Give it the databases.read permission in Appwrite.")
        return Fault("key", "Appwrite refused the API key.")
    if status == 429:
        return Fault("address", "Appwrite is limiting requests. Try again in a minute.")
    return Fault("address", f"Appwrite answered with an error ({status}). Check the server's logs.")


async def _get(session: aiohttp.ClientSession, url: str, headers: dict[str, str]) -> tuple[int, dict[str, Any]]:
    try:
        # never follow a redirect: it would hand the API key to whatever address it names
        async with session.get(url, headers=headers, timeout=TIMEOUT, allow_redirects=False) as resp:
            if 300 <= resp.status < 400:
                to = urlsplit(resp.headers.get("Location") or "")
                where = f"{to.scheme}://{to.netloc}" if to.netloc else "another address"
                raise Fault("address", f"The server sends visitors on to {where}. Enter that address here if it is yours.")
            raw = await resp.content.read(MAX_BODY)
            status = resp.status
    except aiohttp.ClientConnectorCertificateError:
        raise Fault("address", "The server's certificate isn't trusted. If it is your own server with its own certificate, "
                               "turn off the certificate check.") from None
    except aiohttp.ClientSSLError:
        raise Fault("address", "A secure connection failed. Check whether the address should start with http or https.") from None
    except TimeoutError:
        raise Fault("address", "No answer in time. Check that Appwrite is running and Home Assistant can reach it.") from None
    except (aiohttp.ClientError, ValueError, OSError):
        raise Fault("address", "Can't reach that address. Check the name, the port and that Appwrite is running.") from None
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
        status, body = await _get(session, f"{base}/health/version", {})  # open to anyone, so no key is sent yet
        if status == 200 and isinstance(body.get("version"), str):
            out["version"] = body["version"][:20]
        elif not (isinstance(body.get("type"), str) and "code" in body):
            raise Fault("address", "Something answered, but it isn't Appwrite. Check the address and port.")
        headers = {"X-Appwrite-Project": project, "X-Appwrite-Key": key}
        for path in ("tablesdb", "databases"):  # 1.8 renamed it; older servers only know the second
            status, body = await _get(session, f"{base}/{path}", headers)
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
