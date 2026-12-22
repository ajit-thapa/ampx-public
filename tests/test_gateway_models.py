from custom_components.hearth.gateway import default_model, is_openrouter, ping_path


def test_openrouter_detected_from_base_url():
    assert is_openrouter("https://openrouter.ai/api/v1")
    assert not is_openrouter("https://gateway.example.com/v1")


def test_openrouter_prefers_the_free_router():
    models = ["anthropic/claude-sonnet-4.5", "openrouter/auto", "openrouter/free", "z-ai/glm-4.6"]
    assert default_model(models, "https://openrouter.ai/api/v1") == "openrouter/free"


def test_openrouter_without_the_free_router_takes_a_free_model():
    assert default_model(["anthropic/claude-sonnet-4.5", "nvidia/nemotron:free"], "https://openrouter.ai/api/v1") == "nvidia/nemotron:free"


def test_omniroute_keeps_auto():
    assert default_model(["auto", "gpt-4o"], "https://or.example.com/v1") == "auto"


def test_other_gateway_falls_back_to_a_listed_model():
    assert default_model(["llama3.1", "qwen2.5"], "http://nas:11434/v1") == "llama3.1"
    assert default_model([], "http://nas:11434/v1") == "auto"


def test_ping_uses_the_cheap_endpoint_on_openrouter():
    assert ping_path("https://openrouter.ai/api/v1") == "/key"
    assert ping_path("https://gateway.example.com/v1") == "/models"
