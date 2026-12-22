from custom_components.hearth.appliances import guess_spike

# delta is the step change in whole-home power, in kW


def test_small_change_is_noise():
    assert guess_spike(0.3) is None
    assert guess_spike(-2.0) is None  # a drop is not a turn-on


def test_kettle_sized_spike():
    g = guess_spike(2.2)
    assert g is not None
    assert g["kw"] == 2.2
    assert "kettle" in g["name"].lower()


def test_ev_sized_spike():
    g = guess_spike(7.2)
    assert "EV" in g["name"] or "car" in g["name"].lower()


def test_overlap_lists_a_couple_of_options():
    # ~2 kW matches several appliances; name should offer the likeliest, not a single guess
    g = guess_spike(2.0)
    assert " or " in g["name"]
    assert len(g["matches"]) >= 2


def test_very_big_load_is_generic():
    g = guess_spike(11.0)
    assert g is not None
    assert g["matches"] == []  # nothing in the table that big -> generic
    assert "big" in g["name"].lower()


def test_summary_mentions_power():
    g = guess_spike(2.2)
    assert "2.2" in g["summary"] and "kW" in g["summary"]
