"""Grid and storm guard, and solar EV charging: the pure decisions."""

from custom_components.hearth import powerguard as pg

ONE = pg.Charger(volts=230, phases=1, min_a=6, max_a=32)


def test_spare_counts_export_ev_and_a_full_battery():
    assert pg.spare_kw(grid_kw=-3.0, ev_kw=0.0) == 3.0
    assert pg.spare_kw(grid_kw=-1.0, ev_kw=2.0) == 3.0          # EV already draws 2 kW of it
    assert pg.spare_kw(grid_kw=0.0, ev_kw=0.0, batt_kw=2.0, soc=90) == 0.0   # battery still filling: it keeps it
    assert pg.spare_kw(grid_kw=0.0, ev_kw=0.0, batt_kw=2.0, soc=97) == 2.0   # nearly full: EV may have it


def test_solar_mode_follows_spare_and_stops_below_minimum():
    assert pg.ev_amps(pg.SOLAR, 3.0, ONE) == 13          # 3 kW / 230 V = 13.04 A
    assert pg.ev_amps(pg.SOLAR, 1.0, ONE) == 0           # 4.3 A is under the 6 A minimum: stop
    assert pg.ev_amps(pg.SOLAR, 20.0, ONE) == 32         # capped at the charger's maximum
    assert pg.ev_amps(pg.SOLAR, -2.0, ONE) == 0


def test_prefer_solar_keeps_the_minimum_except_in_peak():
    assert pg.ev_amps(pg.PREFER_SOLAR, 0.5, ONE) == 6
    assert pg.ev_amps(pg.PREFER_SOLAR, 0.5, ONE, peak=True) == 0
    assert pg.ev_amps(pg.PREFER_SOLAR, 4.0, ONE) == 17


def test_three_phase_amps():
    three = pg.Charger(volts=230, phases=3, min_a=6, max_a=16)
    assert pg.ev_amps(pg.SOLAR, 6.9, three) == 10


def test_import_cap_trims_ev_first_then_battery():
    assert pg.import_cap(0, 12.0, ev_kw=7.0, ev_amps_now=30, charger=ONE, topup_kw=None) is None   # off
    assert pg.import_cap(10, 9.0, ev_kw=7.0, ev_amps_now=30, charger=ONE, topup_kw=None) is None   # under
    t = pg.import_cap(10, 11.0, ev_kw=6.9, ev_amps_now=30, charger=ONE, topup_kw=None)
    assert t.ev_amps == 25 and t.batt_kw is None and round(t.over_kw, 1) == 1.0
    t = pg.import_cap(10, 18.0, ev_kw=6.9, ev_amps_now=30, charger=ONE, topup_kw=5.0)
    assert t.ev_amps == 0 and t.batt_kw == 3.9               # EV stops (6.9 kW), battery gives the rest
    t = pg.import_cap(10, 13.0, ev_kw=0.0, ev_amps_now=None, charger=ONE, topup_kw=2.5)
    assert t.ev_amps is None and t.batt_kw == 0.0             # 2.5 - 3 < 0.5: the top-up stops
    t = pg.import_cap(10, 13.0, ev_kw=0.0, ev_amps_now=None, charger=ONE, topup_kw=None)
    assert t.ev_amps is None and t.batt_kw is None and "nothing Hearth runs" in t.reason


def test_storm_from_weather_or_warning():
    assert pg.storm("lightning-rainy")
    assert pg.storm("hail")
    assert not pg.storm("rainy")
    assert pg.storm("sunny", warning="on")
    assert not pg.storm(None, warning="off")


def test_grid_down_reads_many_kinds_of_status():
    assert pg.grid_down("on", device_class="power") is False
    assert pg.grid_down("off", device_class="power") is True
    assert pg.grid_down("on", device_class="problem") is True
    assert pg.grid_down("Off-Grid") is True
    assert pg.grid_down("On Grid") is False
    assert pg.grid_down("Backup") is True
    assert pg.grid_down("Normal") is False
    assert pg.grid_down("3.2", unit="V") is True
    assert pg.grid_down("241", unit="V") is False
    assert pg.grid_down("unavailable") is None
    assert pg.grid_down("Self Use") is None                   # unknown words never read as an outage


def test_hysteresis_needs_the_signal_to_hold():
    h = pg.Hysteresis(300)
    assert not h.held("low", True, 0)
    assert not h.held("low", True, 200)
    assert h.held("low", True, 300)
    assert not h.held("low", False, 310)                      # one gap resets it
    assert not h.held("low", True, 320)
