from datetime import datetime

from custom_components.hearth.orb import context, fallback, parse

NOW = datetime(2026, 12, 3, 20, 15)
SNAP = {"period": "off_peak", "import_rate": 32.12, "feed_in_rate": 28.0, "battery_soc": 62, "ev_soc": 24,
        "pv_today": 58, "pv_tomorrow": 41, "battery_runtime": {"hours": 9.5}, "next_period": "off_peak",
        "shoulder_window": "10:00 to 14:00", "summary": "Off peak 32.12c"}
ALERTS = [{"id": "soc_ev", "level": "warn", "title": "SL7 at 24%", "text": "", "advice": "Next cheap window 10:00"}]


def test_context_is_compact_and_has_key_facts():
    c = context(SNAP, {"pv": 0, "grid": 0.4, "batt": -1.2, "load": 1.6}, ALERTS, NOW,
                vibe={"score": 72, "label": "Happy", "parts": ["Batteries 55", "Solar 90"]}, names={"battery": "NeoESS", "ev": "SL7"})
    assert "20:15" in c and "NeoESS 62%" in c and "SL7 24%" in c and "SL7 at 24%" in c and "Happy 72" in c
    assert len(c) < 1500


def test_parse_json_in_fences():
    r = parse('```json\n{"mood":"tired","headline":"Charge SL7 tomorrow","insight":"Cheap at 10.","actions":[{"label":"Plug in at 10:00","why":"11c"}]}\n```')
    assert r["mood"] == "tired" and r["headline"] == "Charge SL7 tomorrow" and r["actions"][0]["label"] == "Plug in at 10:00"


def test_parse_bad_mood_and_garbage():
    assert parse('{"mood":"ecstatic","headline":"x"}')["mood"] == "calm"
    assert parse("not json at all") is None


def test_fallback_uses_alerts_first():
    f = fallback(SNAP, ALERTS, {"score": 40, "label": "A bit tired"}, NOW)
    assert f["headline"] == "SL7 at 24%" and f["mood"] == "tired" and f["source"] == "rules"
    calm = fallback(SNAP, [], {"score": 90, "label": "Thriving"}, NOW)
    assert calm["mood"] == "thriving" and calm["actions"]
