"""AI provider presets for the gateway page, and the AI agents already installed in Home Assistant.

A preset fills in the API root and says where to get a key, so nobody has to know either. Every
preset speaks the OpenAI-style API Hearth's gateway client already uses. Agents installed through
Home Assistant's own integrations (OpenAI, Google, Anthropic, Ollama, ...) are linked automatically
when no agent has been chosen, so a house that already has one needs no setup at all."""

from __future__ import annotations

from typing import Any
from urllib.parse import urlsplit

CUSTOM = "custom"

# id: (label, API root, where to create a key)  An empty key page means the server needs no key.
PROVIDERS: dict[str, tuple[str, str, str]] = {
    "openrouter": ("OpenRouter (free models available)", "https://openrouter.ai/api/v1", "https://openrouter.ai/keys"),
    "openai": ("OpenAI", "https://api.openai.com/v1", "https://platform.openai.com/api-keys"),
    "google": ("Google Gemini", "https://generativelanguage.googleapis.com/v1beta/openai", "https://aistudio.google.com/apikey"),
    "groq": ("Groq", "https://api.groq.com/openai/v1", "https://console.groq.com/keys"),
    "mistral": ("Mistral", "https://api.mistral.ai/v1", "https://console.mistral.ai/api-keys"),
    "deepseek": ("DeepSeek", "https://api.deepseek.com/v1", "https://platform.deepseek.com/api_keys"),
    "nvidia": ("NVIDIA", "https://integrate.api.nvidia.com/v1", "https://build.nvidia.com/settings/api-keys"),
    "ollama": ("Ollama (on your network)", "http://localhost:11434/v1", ""),
    "lmstudio": ("LM Studio (on your network)", "http://localhost:1234/v1", ""),
}
OPTIONS = [CUSTOM, *PROVIDERS]

# Integrations that give Home Assistant a conversation agent or AI task, in the order to prefer them.
AGENT_PLATFORMS = ("openai_conversation", "google_generative_ai_conversation", "anthropic", "ollama", "openrouter",
                   "azure_openai_conversation", "mistral", "groq", "nvidia")
OWN_PLATFORMS = {"homeassistant", "hearth"}


def preset_url(provider: str | None) -> str:
    return PROVIDERS[provider][1] if provider in PROVIDERS else ""


def provider_for(url: str | None) -> str:
    """Which preset a saved URL belongs to, so the page shows it selected."""
    host = urlsplit(url if url and "//" in url else f"//{url or ''}").netloc.lower()
    for pid, (_label, root, _keys) in PROVIDERS.items():
        if host and host == urlsplit(root).netloc.lower() and pid not in ("ollama", "lmstudio"):
            return pid
    return CUSTOM


def key_help(provider: str | None) -> str:
    """One line for the page: where to get the key (or that none is needed)."""
    if provider not in PROVIDERS:
        return "Paste the API key your server gave you. Leave it empty for a server without one."
    label, _root, keys = PROVIDERS[provider]
    if not keys:
        return f"{label} needs no key. Set the address to the machine it runs on."
    return f"Create a key for {label} at {keys} and paste it in the API key box."


def fill_provider(current: dict[str, Any], user_input: dict[str, Any]) -> dict[str, Any]:
    """The submitted page, with the preset's URL filled in when a provider was picked."""
    from .const import CONF_GW_PROVIDER, CONF_GW_URL

    out = dict(user_input)
    pick = out.get(CONF_GW_PROVIDER)
    if pick in PROVIDERS and (not out.get(CONF_GW_URL) or pick != (current.get(CONF_GW_PROVIDER) or provider_for(current.get(CONF_GW_URL)))):
        out[CONF_GW_URL] = preset_url(pick)
    elif pick in (None, CUSTOM) and out.get(CONF_GW_URL):
        out[CONF_GW_PROVIDER] = provider_for(out[CONF_GW_URL])
    return out


def _found(hass, domain: str, own: set[str]) -> list[str]:
    from homeassistant.helpers import entity_registry as er

    reg = er.async_get(hass)
    rank = {p: i for i, p in enumerate(AGENT_PLATFORMS)}
    hits = [e for e in reg.entities.values()
            if e.domain == domain and not e.disabled_by and e.platform not in OWN_PLATFORMS and e.entity_id not in own]
    return [e.entity_id for e in sorted(hits, key=lambda e: (rank.get(e.platform, len(rank)), e.entity_id))]


def auto_agent(hass, own: set[str] | None = None) -> str | None:
    """A conversation agent installed through Home Assistant, ready to use, or None."""
    return next(iter(_found(hass, "conversation", own or set())), None)


def auto_task(hass, own: set[str] | None = None) -> str | None:
    """An AI task entity installed through Home Assistant, or None."""
    return next(iter(_found(hass, "ai_task", own or set())), None)
