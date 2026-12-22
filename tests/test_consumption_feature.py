from types import SimpleNamespace

from custom_components.hearth.consumption_feature import Consumption


def _feat():
    return Consumption(SimpleNamespace(hass=None))


def _rows(n):
    temp, load = [], []
    for i in range(n):
        d = f"2026-11-{i + 1:02d}"
        t = 5.0 + i  # temperature climbs 5..
        temp.append({"t": f"{d}T12:00", "v": t})
        kwh_day = 14 + max(0, 15 - t) * 1.4 + max(0, t - 22) * 1.2
        load += [{"t": f"{d}T{h:02d}:00", "v": kwh_day / 24} for h in range(24)]
    return temp, load


def test_seed_merges_days_and_builds_report():
    f = _feat()
    temp, load = _rows(28)
    assert f.seed(temp, load, slot_h=1.0) == 28
    r = f.report(now_temp=22.0)
    assert r and r["now_pred_kwh_day"] > 0 and r["by_band"]
    assert len(f.hour_shape) == 24 and all(x > 0 for x in f.hour_shape)


def test_report_none_until_enough_days_and_persists():
    f = _feat()
    temp, load = _rows(5)
    f.seed(temp, load, slot_h=1.0)
    assert f.report(now_temp=20.0) is None
    g = _feat()
    g.load(f.dump())
    assert g.days == f.days and g.hour_shape == f.hour_shape


def test_seed_is_idempotent():
    f = _feat()
    temp, load = _rows(20)
    f.seed(temp, load, slot_h=1.0)
    f.seed(temp, load, slot_h=1.0)
    assert len(f.days) == 20


def test_record_day_and_report_with_warm_history():
    f = _feat()
    for i in range(16):
        t = 20.0 + i
        f.record_day(f"2026-12-{i + 1:02d}", kwh=14.0 + max(0, t - 22) * 1.2, temp_c=t)
    assert f.report(now_temp=28.0)["now_pred_kwh_day"] > 14.0
    f.record_day("2026-12-20", kwh=-1.0, temp_c=20.0)   # junk rejected
    f.record_day("2026-12-21", kwh=15.0, temp_c=float("nan"))
    assert "2026-12-20" not in f.days and "2026-12-21" not in f.days


def test_status_reports_progress():
    f = _feat()
    assert f.status() == {"days": 0, "need": 14, "ready": False}
    temp, load = _rows(20)
    f.seed(temp, load, slot_h=1.0)
    assert f.status() == {"days": 20, "need": 14, "ready": True}
