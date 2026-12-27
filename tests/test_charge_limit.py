from types import SimpleNamespace

from custom_components.hearth.charge_outlook_feature import ChargeOutlook


def _outlook(opts, peak, face):
    db = SimpleNamespace(pull=lambda sql, args=(): [{"m": peak}])
    brain = SimpleNamespace(opts=opts, database=SimpleNamespace(_ready=True, db=db), face=lambda: face)
    out = ChargeOutlook.__new__(ChargeOutlook)
    out.brain, out._peak_day, out._peak = brain, None, 0.0
    return out


def test_limit_follows_fastest_charge_seen():
    out = _outlook({"battery_max_kw": 5.0, "topup_kw": 5.0}, 9.3, True)
    assert out.limit() == 9.3
    assert out.charge_kw() == 9.3


def test_limit_keeps_setting_when_readings_are_lower():
    out = _outlook({"battery_max_kw": 5.0, "topup_kw": 4.0}, 3.0, False)
    assert out.limit() == 5.0
    assert out.charge_kw() == 4.0
