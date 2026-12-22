"""Async client for any OpenAI-compatible gateway (OmniRoute, LiteLLM, Ollama, vLLM, LM Studio).

Only plain HTTP and the shared aiohttp session: no openai SDK, so nothing to install and
nothing that assumes OpenAI's own quirks.
"""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from typing import Any
from urllib.parse import urlsplit, urlunsplit

import aiohttp

LOGGER = logging.getLogger(__name__)


class GatewayError(Exception):
    """The gateway answered with an error."""

    def __init__(self, message: str, status: int | None = None) -> None:
        super().__init__(message)
        self.status = status


class GatewayAuthError(GatewayError):
    """The gateway refused the API key."""


class GatewayConnectionError(GatewayError):
    """The gateway could not be reached."""


def normalize_base_url(url: str) -> str:
    """Trim what people paste: whitespace, trailing slashes, a full endpoint path."""
    url = url.strip().rstrip("/")
    for suffix in ("/chat/completions", "/completions", "/models"):
        if url.endswith(suffix):
            url = url[: -len(suffix)].rstrip("/")
    return url


OPENROUTER_AUTO = "openrouter/auto"
OPENROUTER_FREE = "openrouter/free"  # routes only to models that cost nothing


def is_openrouter(base_url: str) -> bool:
    """True for OpenRouter's hosted API (its own auto router and cheap /key probe apply)."""
    return urlsplit(base_url if "//" in base_url else f"//{base_url}").netloc.lower().endswith("openrouter.ai")


def ping_path(base_url: str) -> str:
    """Cheapest endpoint that proves the gateway answers: OpenRouter lists ~400 models, so ask about the key instead."""
    return "/key" if is_openrouter(base_url) else "/models"


def default_model(models: list[str], base_url: str) -> str:
    """A sensible model id for this gateway: its own auto router when it has one, else the first listed."""
    if is_openrouter(base_url):
        # free first: this house only wants OpenRouter's free models
        for pick in (OPENROUTER_FREE, OPENROUTER_AUTO):
            if pick in models or not models:
                return pick
        free = [m for m in models if m.endswith(":free")]
        if free:
            return free[0]
    if "auto" in models:
        return "auto"
    return models[0] if models else "auto"


def _error_text(body: str) -> str:
    try:
        data = json.loads(body)
    except ValueError:
        return body[:300]
    if isinstance(data, list) and data:  # Google wraps its error in a list
        data = data[0]
    err = data.get("error", data) if isinstance(data, dict) else data
    if isinstance(err, dict):
        return str(err.get("message") or err)[:300]
    return str(err)[:300]


class GatewayClient:
    """Talks to ``{base_url}/models`` and ``{base_url}/chat/completions``."""

    def __init__(
        self,
        session: aiohttp.ClientSession,
        base_url: str,
        api_key: str | None = None,
        timeout: float = 60,
    ) -> None:
        self._session = session
        self.base_url = normalize_base_url(base_url)
        self._api_key = api_key or None
        self._timeout = aiohttp.ClientTimeout(total=timeout)

    @property
    def _headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "HomeAssistant-Hearth (OpenAI-compatible client)", "X-Title": "Home Assistant", "HTTP-Referer": "https://www.home-assistant.io/"}
        if self._api_key:
            headers["Authorization"] = f"Bearer {self._api_key}"
        return headers

    async def _request(self, method: str, path: str, payload: dict[str, Any] | None = None, base: str | None = None) -> aiohttp.ClientResponse:
        url = f"{base or self.base_url}{path}"
        try:
            resp = await self._session.request(method, url, json=payload, headers=self._headers, timeout=self._timeout)
        except TimeoutError as err:
            raise GatewayConnectionError(f"Timed out talking to {url}") from err
        except aiohttp.ClientError as err:
            raise GatewayConnectionError(f"Cannot reach {url}: {err}") from err
        if resp.status in (401, 403):
            body = await resp.text()
            if "html" in (resp.content_type or "") or body.lstrip()[:1] == "<":
                # A web page, not the API: a reverse proxy, login wall or bot check (Cloudflare, Vercel) in the way.
                snippet = " ".join(body.split())[:80]
                raise GatewayError(f"{resp.status} web page from {url}, not the API: a proxy, login or bot check is in the way ({snippet!r})", resp.status)
            raise GatewayAuthError(f"Gateway refused the API key: {_error_text(body)}", resp.status)
        if resp.status >= 400:
            body = await resp.text()
            raise GatewayError(f"Gateway error {resp.status}: {_error_text(body)}", resp.status)
        return resp

    async def async_discover(self) -> list[str]:
        """List models, finding the API root if the ``/v1`` was left off.

        Adopts the working base URL on success, so callers should save ``self.base_url``.
        """
        candidates = [self.base_url]
        if not self.base_url.endswith("/v1"):
            candidates.append(f"{self.base_url}/v1")
        # A dashboard or other page URL pasted (e.g. OmniRoute's http://host:20128/dashboard): the API is at the root.
        parts = urlsplit(self.base_url)
        root = urlunsplit((parts.scheme, parts.netloc, "/v1", "", ""))
        if parts.netloc and root not in candidates:
            candidates.append(root)
        tried: list[str] = []
        conn: GatewayConnectionError | None = None
        for base in candidates:
            try:
                models = await self._list_models(base)
            except GatewayAuthError:
                raise
            except GatewayConnectionError as err:
                conn = err
                break  # same host for every candidate: no point trying the others
            except GatewayError as err:
                tried.append(str(err))
                continue
            self.base_url = base
            return models
        if conn is not None and not tried:
            raise conn
        raise GatewayError("; ".join(tried) or str(conn))

    async def async_ping(self) -> None:
        """Cheap liveness check for the health alert; raises a GatewayError when the gateway is unreachable."""
        await self._request("GET", ping_path(self.base_url))

    async def async_list_models(self) -> list[str]:
        """Model ids the gateway offers, sorted."""
        return await self._list_models(self.base_url)

    async def _list_models(self, base: str) -> list[str]:
        try:
            resp = await self._request("GET", "/models", base=base)
        except GatewayError as err:
            if isinstance(err, (GatewayAuthError, GatewayConnectionError)):
                raise
            raise GatewayError(f"GET {base}/models → {err}", err.status) from err
        body = await resp.text()
        try:
            data = json.loads(body)
        except ValueError as err:
            snippet = " ".join(body.split())[:80]
            raise GatewayError(f"GET {base}/models → {resp.status} {resp.content_type or 'no content type'}, not JSON: {snippet!r}") from err
        # OpenAI shape {"data": [{"id": ...}]}; tolerate a bare list and Ollama-style {"models": [...]}
        rows = data.get("data", data.get("models")) if isinstance(data, dict) else data
        if not isinstance(rows, list):
            raise GatewayError(f"GET {base}/models → JSON without a model list (keys: {', '.join(data)[:80] if isinstance(data, dict) else type(data).__name__})")
        ids = {str(r.get("id") or r.get("name") or r.get("model")) if isinstance(r, dict) else str(r) for r in rows}
        return sorted(i for i in ids if i and i != "None")

    def _payload(self, payload: dict[str, Any]) -> dict[str, Any]:
        """OmniRoute's `auto` router means nothing elsewhere: on OpenRouter use its own."""
        model = str(payload.get("model") or "")
        if is_openrouter(self.base_url) and (not model or model.split("/")[0] == "auto"):
            return {**payload, "model": OPENROUTER_AUTO}
        return payload

    async def async_chat(self, payload: dict[str, Any]) -> dict[str, Any]:
        """One non-streaming chat completion."""
        resp = await self._request("POST", "/chat/completions", {**self._payload(payload), "stream": False})
        try:
            data = await resp.json(content_type=None)
        except ValueError as err:
            raise GatewayError("Chat completion was not JSON") from err
        if not isinstance(data, dict) or not data.get("choices"):
            raise GatewayError(f"Chat completion has no choices: {str(data)[:200]}")
        return data

    async def async_stream_chat(self, payload: dict[str, Any]) -> AsyncIterator[dict[str, Any]]:
        """Stream a chat completion, yielding each server-sent chunk as a dict."""
        resp = await self._request("POST", "/chat/completions", {**self._payload(payload), "stream": True})
        if "json" in (resp.content_type or "") and "event-stream" not in (resp.content_type or ""):
            # Gateway ignored stream=true and answered in one piece: hand it on as one chunk.
            data = await resp.json(content_type=None)
            for choice in data.get("choices", []):
                choice.setdefault("delta", choice.get("message") or {})
            yield data
            return
        try:
            async for chunk in self._sse(resp):
                yield chunk
        except (aiohttp.ClientError, TimeoutError) as err:
            raise GatewayConnectionError(f"The stream broke off: {err or type(err).__name__}") from err

    async def _sse(self, resp: aiohttp.ClientResponse) -> AsyncIterator[dict[str, Any]]:
        buffer = b""
        async for raw in resp.content:
            buffer += raw
            while b"\n" in buffer:
                line, buffer = buffer.split(b"\n", 1)
                text = line.decode("utf-8", "replace").strip()
                if not text.startswith("data:"):
                    continue  # comments, event names, keep-alives
                body = text[5:].strip()
                if body == "[DONE]":
                    return
                try:
                    chunk = json.loads(body)
                except ValueError:
                    LOGGER.debug("Skipping unparsable stream line: %s", body[:120])
                    continue
                if isinstance(chunk, dict) and "error" in chunk:
                    raise GatewayError(f"Gateway stream error: {_error_text(body)}")
                yield chunk
