"""Provider presets fill in the API root, and an AI agent already installed in Home Assistant is linked automatically."""

from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er

from custom_components.hearth import ai_providers

from .test_gateway import _setup


def test_presets_name_their_root_and_where_to_get_a_key():
    assert ai_providers.preset_url("openrouter") == "https://openrouter.ai/api/v1"
    assert ai_providers.preset_url("custom") == "" and ai_providers.preset_url(None) == ""
    assert "https://openrouter.ai/keys" in ai_providers.key_help("openrouter")
    assert "no key" in ai_providers.key_help("ollama")
    assert "API key" in ai_providers.key_help("custom")


def test_a_saved_url_shows_its_provider():
    assert ai_providers.provider_for("https://api.groq.com/openai/v1") == "groq"
    assert ai_providers.provider_for("openrouter.ai/api/v1") == "openrouter"
    assert ai_providers.provider_for("http://omni.local:20128/v1") == "custom"
    assert ai_providers.provider_for("http://localhost:11434/v1") == "custom", "a local server is the person's own"
    assert ai_providers.provider_for(None) == "custom"


def test_picking_a_provider_fills_the_url_but_a_typed_url_stays():
    filled = ai_providers.fill_provider({}, {"gateway_provider": "groq", "gateway_api_key": "k"})
    assert filled["gateway_url"] == "https://api.groq.com/openai/v1"
    kept = ai_providers.fill_provider({"gateway_provider": "groq", "gateway_url": "https://proxy.me/v1"}, {"gateway_provider": "groq", "gateway_url": "https://proxy.me/v1"})
    assert kept["gateway_url"] == "https://proxy.me/v1", "same provider, own URL: left alone"
    switched = ai_providers.fill_provider({"gateway_provider": "groq", "gateway_url": "https://api.groq.com/openai/v1"}, {"gateway_provider": "openai", "gateway_url": "https://api.groq.com/openai/v1"})
    assert switched["gateway_url"] == "https://api.openai.com/v1", "changed provider: new root"
    typed = ai_providers.fill_provider({}, {"gateway_provider": "custom", "gateway_url": "https://api.mistral.ai/v1"})
    assert typed["gateway_provider"] == "mistral", "a URL that matches a preset is shown as that provider"


async def test_options_page_with_a_provider_uses_its_root(hass, aioclient_mock):
    aioclient_mock.get("https://api.groq.com/openai/v1/models", json={"data": [{"id": "llama-3.3-70b"}]})
    entry, _ = await _setup(hass)
    flow = await hass.config_entries.options.async_init(entry.entry_id)
    flow = await hass.config_entries.options.async_configure(flow["flow_id"], {"next_step_id": "assistant"})
    flow = await hass.config_entries.options.async_configure(flow["flow_id"], {"next_step_id": "gateway"})
    assert "https://" not in str(flow["description_placeholders"]["key_help"]) or "key" in flow["description_placeholders"]["key_help"]
    ok = await hass.config_entries.options.async_configure(flow["flow_id"], {"gateway_provider": "groq", "gateway_api_key": "gsk-test"})
    assert ok["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options["gateway_url"] == "https://api.groq.com/openai/v1"
    assert entry.options["gateway_provider"] == "groq" and entry.options["gateway_api_key"] == "gsk-test"
    assert entry.options["gateway_model"] == "llama-3.3-70b"


async def test_an_installed_agent_is_linked_when_none_is_chosen(hass):
    reg = er.async_get(hass)
    reg.async_get_or_create("conversation", "openai_conversation", "oa1", suggested_object_id="chatgpt")
    reg.async_get_or_create("conversation", "homeassistant", "ha1", suggested_object_id="home_assistant")
    reg.async_get_or_create("ai_task", "google_generative_ai_conversation", "g1", suggested_object_id="gemini_task")
    _, brain = await _setup(hass)
    assert brain.agent_id() == "conversation.chatgpt", "Home Assistant's own default is not an AI to link"
    assert brain.task_id() == "ai_task.gemini_task"
    brain.opts["conversation_agent"] = "conversation.mine"
    assert brain.agent_id() == "conversation.mine", "a chosen agent always wins"


async def test_nothing_installed_nothing_linked(hass):
    _, brain = await _setup(hass)
    assert brain.agent_id() is None and brain.task_id() is None
