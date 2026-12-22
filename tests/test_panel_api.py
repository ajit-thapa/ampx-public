"""What the panel reads and may change: engine, observe mode, journal, EV charge windows, decision sensor."""

from datetime import datetime

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

from custom_components.hearth import ladder
from custom_components.hearth.const import DEFAULTS, DOMAIN

from .home import HOME


async def _setup(hass: HomeAssistant, **opts):
    async_mock_service(hass, "notify", "send_message")
    for domain, svc in (("number", "set_value"), ("select", "select_option"), ("button", "press")):
        async_mock_service(hass, domain, svc)
    entry = MockConfigEntry(domain=DOMAIN, title="Hearth", data={}, options={**DEFAULTS, **HOME, **opts})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return hass.data[DOMAIN][entry.entry_id]


async def test_overview_carries_engine_observe_and_journal(hass: HomeAssistant, hass_ws_client):
    brain = await _setup(hass, decision_engine="inverter")
    brain.journal.add(ladder.HOUSE_RULE, ladder.STOP_DISCHARGE, "the house needs it")
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "hearth/overview"})
    result = (await ws.receive_json())["result"]
    assert result["control"]["decision_engine"] == "inverter" and result["control"]["observe"] is False
    assert result["journal"][0]["rule"] == ladder.HOUSE_RULE and result["journal"][0]["reason"] == "the house needs it"


async def test_panel_may_switch_observe_mode_and_clear_sealion_windows(hass: HomeAssistant, hass_ws_client):
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "hearth/set_options", "options": {"observe_only": "yes"}})
    assert not (await ws.receive_json())["success"]
    await ws.send_json({"id": 2, "type": "hearth/set_options", "options": {"sl7_window": "ten to two"}})
    assert not (await ws.receive_json())["success"]
    await ws.send_json({"id": 3, "type": "hearth/set_options", "options": {"observe_only": True, "sl7_window": "", "sl7_peak": "14-21"}})
    assert (await ws.receive_json())["success"]
    await hass.async_block_till_done()
    options = hass.config_entries.async_entries(DOMAIN)[0].options
    assert options["observe_only"] is True and options["sl7_window"] == "" and options["sl7_peak"] == "14-21"


async def test_decision_sensor_shows_the_rule_and_reason(hass: HomeAssistant):
    brain = await _setup(hass, autopilot_mode="auto")
    hass.states.async_set(HOME["battery_soc"], "21")
    hass.states.async_set(HOME["dispatch_mode"], ladder.DISCHARGE)
    now = datetime(2026, 11, 10, 18, 0, tzinfo=dt_util.get_default_time_zone())
    assert await brain.energy.house_guard(now) == "export_stopped"
    await hass.async_block_till_done()
    state = hass.states.get("sensor.hearth_decision")
    assert state.state == ladder.RESERVE
    assert state.attributes["action"] == ladder.STOP_DISCHARGE and "reserve" in state.attributes["reason"]


async def test_analysis_day_from_energy_counters_and_raw_history(hass: HomeAssistant, hass_ws_client):
    from datetime import timedelta
    from types import SimpleNamespace
    from unittest.mock import MagicMock, patch

    from custom_components.hearth.websocket import period_range

    assert period_range("week", datetime(2026, 12, 3).date())[0].isoformat() == "2026-11-30"
    await _setup(hass, studio_day_pv="sensor.pv_today", studio_day_import="sensor.imp_today", studio_day_export="sensor.exp_today",
                 studio_day_charge="sensor.chg_today", studio_day_discharge="sensor.dis_today", studio_day_load="sensor.load_today",
                 studio_pv="sensor.pv", studio_grid="sensor.grid", studio_battery="sensor.batt", battery_soc="sensor.soc")
    for e in ("sensor.pv", "sensor.grid", "sensor.batt"):
        hass.states.async_set(e, "0", {"unit_of_measurement": "W"})
    t0 = dt_util.start_of_local_day() - timedelta(days=1) + timedelta(hours=11)
    ch = lambda v: [{"start": t0.timestamp(), "change": v}]  # noqa: E731
    stats = {"sensor.pv_today": ch(5.0), "sensor.imp_today": ch(0.0), "sensor.exp_today": ch(1.0),
             "sensor.chg_today": ch(3.0), "sensor.dis_today": ch(0.0), "sensor.load_today": ch(1.0)}
    hist = {"sensor.pv": [SimpleNamespace(state="5000", last_changed=t0)],
            "sensor.batt": [SimpleNamespace(state="-3000", last_changed=t0)],  # HOME: + discharging
            "sensor.soc": [SimpleNamespace(state="50", last_changed=t0 - timedelta(hours=1)),
                           {"state": "60", "last_changed": t0.isoformat()}]}
    calls = iter([stats, hist])
    inst = MagicMock()

    async def run(fn, *args):
        return next(calls)

    inst.async_add_executor_job = run
    with patch("homeassistant.components.recorder.get_instance", return_value=inst), \
         patch("homeassistant.components.recorder.statistics.statistics_during_period"), \
         patch("homeassistant.components.recorder.history.get_significant_states"):
        ws = await hass_ws_client(hass)
        await ws.send_json({"id": 1, "type": "hearth/analysis", "period": "day", "date": t0.date().isoformat()})
        res = (await ws.receive_json())["result"]
    assert res["total"]["pv"] == 5 and res["total"]["export"] == 1 and res["total"]["charge"] == 3
    assert res["total"]["flows"] == {"pv>load": 1, "pv>battery": 3, "pv>grid": 1}
    assert len(res["series"]) == 288 and len(res["prices"]) == 24
    noon = res["series"][12 * 12]
    assert noon["pv"] == 5 and noon["battery"] == -3 and noon["soc"] == 60


async def test_ui_settings_round_trip(hass: HomeAssistant, hass_ws_client):
    brain = await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "hearth/ui_set", "tile": "neoess", "settings": {"soc": "sensor.x", "hide": ["plan"]}})
    assert (await ws.receive_json())["result"]["ui"]["neoess"]["soc"] == "sensor.x"
    assert brain.ui["neoess"]["hide"] == ["plan"]
    await ws.send_json({"id": 2, "type": "hearth/ui_set", "tile": "Bad Name!", "settings": {}})
    assert not (await ws.receive_json())["success"]
    await ws.send_json({"id": 3, "type": "hearth/ui_set", "tile": "neoess", "settings": None})
    await ws.receive_json()
    await ws.send_json({"id": 4, "type": "hearth/ui_get"})
    assert (await ws.receive_json())["result"]["ui"] == {}


async def test_demand_peak_tracks_30_minute_slots_in_window(hass: HomeAssistant):
    brain = await _setup(hass, demand_rate_high=25.0, demand_rate_low=10.0, studio_day_import="sensor.imp")
    tz = dt_util.get_default_time_zone()
    e = brain.energy
    hass.states.async_set("sensor.imp", "1.0")
    e.track_demand(datetime(2026, 12, 3, 15, 0, tzinfo=tz))          # slot 15:00 opens in the window
    hass.states.async_set("sensor.imp", "2.5")
    assert e.track_demand(datetime(2026, 12, 3, 15, 30, tzinfo=tz))  # 1.5 kWh in 30 min = 3 kW
    assert e.demand["max_kw"] == 3.0
    hass.states.async_set("sensor.imp", "3.0")
    assert not e.track_demand(datetime(2026, 12, 3, 16, 0, tzinfo=tz))  # 1 kW: no new peak
    st = e.demand_status(datetime(2026, 12, 3, 16, 10, tzinfo=tz))
    assert st["max_kw"] == 3.0 and st["window"] == "14:00-20:00" and st["month_cost"] == round(3 * 31 * 0.25, 2)
    hass.states.async_set("sensor.imp", "1.0")
    e.track_demand(datetime(2026, 12, 3, 21, 0, tzinfo=tz))            # outside window
    hass.states.async_set("sensor.imp", "9.0")
    assert not e.track_demand(datetime(2026, 12, 3, 21, 30, tzinfo=tz))
