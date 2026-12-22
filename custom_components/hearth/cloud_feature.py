"""Hearth Cloud: opt-in push of live readings to a linked Hearth Cloud web app.

Off until both the address and the link token are set (Settings > Assistant > Long history). Home
Assistant stays the only thing that talks to devices: this only sends a small snapshot out over HTTPS,
and opens nothing to the internet. The server answers with how long to wait before the next one
(Free every 5 minutes, Pro every 30 seconds); a removed link (401) stops it until the token changes.
"""

from __future__ import annotations

import ipaddress
import json
import logging
from datetime import datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import aiohttp
from homeassistant.core import callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.event import async_call_later
from homeassistant.util import dt as dt_util

from .const import CONF_CLOUD_TOKEN, CONF_CLOUD_URL, CONF_SOC, CONF_ST_BATT, CONF_ST_GRID, CONF_ST_PV
from .feature import Feature

_LOGGER = logging.getLogger(__name__)

SYNC_PATH = "/api/sync"
MIN_WAIT, DEFAULT_WAIT, MAX_WAIT = 30, 300, 3600
MAX_BACKOFF = 900
TIMEOUT = aiohttp.ClientTimeout(total=20)


def _manifest_version() -> str:
    try:
        return str(json.loads((Path(__file__).parent / "manifest.json").read_text())["version"])
    except (OSError, ValueError, KeyError):
        return ""


VERSION = _manifest_version()  # read once at import, which Home Assistant does off the event loop


def sync_url(raw: Any) -> str | None:
    """The sync endpoint for an address, or None when it is not one Hearth will send to.

    https anywhere; plain http only to this machine or the local network (a self-hosted server)."""
    text = str(raw or "").strip().rstrip("/")
    if not text:
        return None
    parsed = urlparse(text)
    host = (parsed.hostname or "").lower()
    if not host or parsed.scheme not in ("http", "https") or parsed.username or parsed.password:
        return None
    if parsed.scheme == "http" and not is_local(host):
        return None
    path = parsed.path.rstrip("/")
    if path.endswith(SYNC_PATH):
        path = path[: -len(SYNC_PATH)]
    port = f":{parsed.port}" if parsed.port else ""
    return f"{parsed.scheme}://{host}{port}{path}{SYNC_PATH}"


def is_local(host: str) -> bool:
    if host == "localhost" or host.endswith(".local"):
        return True
    try:
        addr = ipaddress.ip_address(host)
    except ValueError:
        return False
    return addr.is_private or addr.is_loopback or addr.is_link_local


def clamp_wait(value: Any) -> int:
    try:
        wait = int(float(value))
    except (TypeError, ValueError):
        return DEFAULT_WAIT
    return max(MIN_WAIT, min(MAX_WAIT, wait))


def backoff(failures: int) -> int:
    """60 s, 120 s, 240 s ... up to 15 minutes after repeated failures."""
    return int(min(MAX_BACKOFF, 60 * 2 ** max(0, failures - 1)))


def snapshot(flows: dict[str, Any], known: dict[str, bool], soc: float | None,
             import_c: float | None, feed_in_c: float | None, version: str) -> dict[str, Any]:
    """The body sent to Hearth Cloud. A flow whose sensor is down is left out, never sent as 0."""
    body: dict[str, Any] = {"integration_version": version}

    def put(key: str, value: Any, digits: int) -> None:
        if value is None:
            return
        try:
            body[key] = round(float(value), digits)
        except (TypeError, ValueError):
            return

    put("solar_kw", flows.get("pv") if known.get("pv", True) else None, 3)
    put("grid_kw", flows.get("grid") if known.get("grid", True) else None, 3)
    put("battery_kw", flows.get("batt") if known.get("batt", True) else None, 3)
    put("load_kw", flows.get("load") if all(known.get(k, True) for k in ("pv", "grid", "batt")) else None, 3)
    put("soc", soc, 1)
    put("import_price", import_c, 2)
    put("feedin_price", feed_in_c, 2)
    return body


class CloudSync(Feature):
    name = "cloud"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self._cancel: Any = None
        self.last_ok: str | None = None
        self.error = ""
        self.plan = ""
        self.wait = DEFAULT_WAIT
        self.failures = 0
        self.stopped_token = ""  # the token the server said is no longer linked

    # ---- settings -------------------------------------------------------
    def url(self) -> str | None:
        return sync_url(self.brain.opts.get(CONF_CLOUD_URL))

    def token(self) -> str:
        return str(self.brain.opts.get(CONF_CLOUD_TOKEN) or "").strip()

    def enabled(self) -> bool:
        return bool(self.url() and self.token())

    # ---- lifecycle --------------------------------------------------------
    async def start(self) -> None:
        if self.brain.opts.get(CONF_CLOUD_URL) and not self.url():
            self.error = "Use an https address (plain http only on your local network)."
        if self.enabled():
            self._schedule(15)  # let the sensors settle after a restart

    def stop(self) -> None:
        if self._cancel:
            self._cancel()
            self._cancel = None
        super().stop()

    @callback
    def _schedule(self, seconds: int) -> None:
        if self._cancel:
            self._cancel()
        self._cancel = async_call_later(self.hass, seconds, self._run)

    async def _run(self, _now: datetime | None = None) -> None:
        self._cancel = None
        wait = await self.push()
        if wait is not None:
            self._schedule(wait)

    # ---- the push ---------------------------------------------------------
    def build(self) -> dict[str, Any]:
        brain, o = self.brain, self.brain.opts
        known: dict[str, bool] = {}
        for key, opt in (("pv", CONF_ST_PV), ("grid", CONF_ST_GRID), ("batt", CONF_ST_BATT)):
            st = self.hass.states.get(o.get(opt) or "")
            known[key] = st is not None and st.state not in ("unknown", "unavailable")
        soc: float | None = None
        st = self.hass.states.get(o.get(CONF_SOC) or "")
        try:
            soc = float(st.state)  # type: ignore[union-attr]
        except (AttributeError, TypeError, ValueError):
            soc = None
        imp: float | None = None
        fit: float | None = None
        now = dt_util.now()
        try:
            tar = brain.energy.tariff_now(now)
            imp, fit = float(tar.import_rate(now)), float(tar.feed_in_rate(now))
        except Exception:  # no tariff yet: sent without prices
            pass
        return snapshot(brain.live_flows(), known, soc, imp, fit, VERSION)

    async def push(self) -> int | None:
        """Send one snapshot. Returns seconds to the next one, or None to stop until settings change."""
        url, token = self.url(), self.token()
        if not url or not token:
            return None
        if token == self.stopped_token:
            return None
        session = async_get_clientsession(self.hass)
        headers = {"Authorization": f"Bearer {token}", "User-Agent": "Hearth-HomeAssistant"}
        data: dict[str, Any] = {}
        try:
            async with session.post(url, json=self.build(), headers=headers, timeout=TIMEOUT) as resp:
                try:
                    data = await resp.json(content_type=None) or {}
                except Exception:
                    data = {}
                if resp.status == 401:
                    self.stopped_token = token
                    self.error = "Hearth Cloud no longer knows this link. Link the home again and paste the new token."
                    _LOGGER.warning("Hearth Cloud: %s", self.error)
                    return None
                if resp.status == 429:
                    self.wait = clamp_wait(data.get("next_sync_seconds"))
                    return self.wait
                if resp.status >= 300:
                    raise RuntimeError(f"Hearth Cloud answered {resp.status}")
        except Exception as err:
            self.failures += 1
            self.error = str(err)[:160] or type(err).__name__
            _LOGGER.debug("Hearth Cloud sync failed: %s", self.error)
            return backoff(self.failures)
        self.failures = 0
        self.error = ""
        self.last_ok = dt_util.utcnow().isoformat()
        self.plan = str(data.get("plan") or "")
        self.wait = clamp_wait(data.get("next_sync_seconds"))
        return self.wait

    # ---- read side --------------------------------------------------------
    def status(self) -> dict[str, Any]:
        return {
            "enabled": self.enabled(),
            "last_ok": self.last_ok,
            "error": self.error,
            "plan": self.plan,
            "every_seconds": self.wait if self.enabled() else None,
        }

