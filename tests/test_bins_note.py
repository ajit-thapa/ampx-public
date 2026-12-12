from datetime import date, datetime

from custom_components.ampx.orb import bins_context, bins_fallback, clean_note

BINS = [{"name": "Red bin", "days": 1, "state": "Tomorrow"}, {"name": "Yellow bin", "days": 1, "state": "Tomorrow"}]


def test_context_names_tonight_s_bins_and_the_topic():
    c = bins_context(BINS, datetime(2026, 12, 5, 17, 0))
    assert "Red bin" in c and "Yellow bin" in c and "tomorrow" in c.lower()
    assert any(t in c for t in ("landfill", "recycling", "waste"))


def test_topic_rotates_by_day():
    a = bins_context(BINS, datetime(2026, 12, 5, 9))
    b = bins_context(BINS, datetime(2026, 12, 6, 9))
    assert a != b


def test_clean_note_trims_quotes_and_length():
    assert clean_note('"Recycling saves energy."') == "Recycling saves energy."
    assert len(clean_note("x" * 600)) <= 320


def test_fallback_is_useful_without_ai():
    f = bins_fallback(BINS, datetime(2026, 12, 5, 17))
    assert 20 < len(f) < 320
    assert bins_fallback(BINS, datetime(2026, 12, 6, 17)) != f
