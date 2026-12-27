from custom_components.hearth.speech import notify_title


def test_topic_emoji():
    assert notify_title("Hearth energy alert") == "⚡ Hearth energy alert"
    assert notify_title("Hearth house health") == "🩺 Hearth house health"
    assert notify_title("Hearth EV") == "🚗 Hearth EV"
    assert notify_title("Hearth routine") == "🗓️ Hearth routine"
    assert notify_title("Bin day") == "🗑️ Bin day"


def test_fallback_emoji_and_no_false_ev_match():
    assert notify_title("Hearth") == "🏠 Hearth"
    assert notify_title("Hearth every day") == "🏠 Hearth every day"
