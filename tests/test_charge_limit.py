from types import SimpleNamespace

from custom_components.hearth.charge_outlook_feature import ChargeOutlook


def _outlook(opts, peak, face, controls=False):
    db = SimpleNamespace(pull=lambda sql, args=(): [{"m": peak}])
    brain = SimpleNamespace(opts=opts, database=SimpleNamespace(_ready=True, db=db), face=lambda: face,
                            autopilot=SimpleNamespace(controls=controls))
    out = ChargeOutlook.__new__(ChargeOutlook)
    out.brain, out._peak_day, out._peak = brain, None, 0.0
    return out


def test_limit_follows_fastest_charge_seen():
    out = _outlook({"battery_max_kw": 5.0, "topup_kw": 5.0}, 9.3, True)
    assert out.limit() == 9.3
    assert out.charge_kw() == 9.3


def test_limit_keeps_setting_when_readings_are_lower():
    out = _outlook({"battery_max_kw": 5.0, "topup_kw": 4.0}, 3.0, False, controls=True)
    assert out.limit() == 5.0
    assert out.charge_kw() == 4.0


def test_battery_left_to_itself_charges_at_its_own_speed():
    opts = {"battery_max_kw": 5.0, "topup_kw": 5.0}
    assert _outlook(opts, 9.3, False).charge_kw() == 9.3
    assert _outlook(opts, 9.3, False, controls=True).charge_kw() == 5.0, "Autopilot commands the top-up setting"


def test_speed_is_read_again_once_the_database_is_open():
    out = _outlook({"battery_max_kw": 5.0, "topup_kw": 5.0}, 9.3, False)
    out.brain.database._ready = False
    assert out.limit() == 5.0
    out.brain.database._ready = True
    assert out.limit() == 9.3
