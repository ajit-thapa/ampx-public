from custom_components.hearth.dashboard import DASH_FIELDS, flatten, unflatten


def test_every_dashboard_setting_has_one_dotted_key():
    keys = [f.key for f in DASH_FIELDS]
    assert len(keys) == len(set(keys))
    assert all("." in k for k in keys)
    assert "alerts.soc_low" in keys and "car.fuel_price" in keys


def test_flatten_reads_the_stored_tile_settings():
    ui = {"alerts": {"soc_low": 25}, "hoenx": {"title": "HoEnX"}}
    flat = flatten(ui)
    assert flat["alerts.soc_low"] == 25 and flat["hoenx.title"] == "HoEnX"
    assert "car.fuel_price" not in flat


def test_unflatten_merges_and_clears():
    ui = {"alerts": {"soc_low": 25, "push": 1}, "price": {"bill_cost": "sensor.x"}}
    out = unflatten({"alerts.soc_low": 30, "alerts.push": None, "car.fuel_price": 1.9}, ui)
    assert out["alerts"] == {"soc_low": 30}
    assert out["car"] == {"fuel_price": 1.9}
    assert out["price"] == {"bill_cost": "sensor.x"}  # untouched tiles stay


def test_empty_tile_is_dropped():
    assert unflatten({"hoenx.title": None}, {"hoenx": {"title": "x"}}) == {}
