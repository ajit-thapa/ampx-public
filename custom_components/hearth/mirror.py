"""What Hearth holds in memory, laid out as rows for `database`. Reads the brain, changes nothing."""

from __future__ import annotations

from copy import deepcopy
from dataclasses import asdict
from datetime import datetime
from typing import Any
from urllib.parse import urlparse

from homeassistant.util import dt as dt_util

from . import repair
from . import tariff as tariff_mod
from .const import (
    CONF_BATT_MAX_KW,
    CONF_BATT_PACK_NAMES,
    CONF_BATT_PACK_SOC,
    CONF_BATT_PACKS,
    CONF_BATTERY_KWH,
    CONF_CARE_CAR_CHEM,
    CONF_CARE_CAR_TEMP,
    CONF_CARE_HOME_CHEM,
    CONF_CARE_HOME_TEMP,
    CONF_EV_CHARGER_KW,
    CONF_EV_ENERGY,
    CONF_EV_KWH,
    CONF_EV_PLUG,
    CONF_EV_SOC,
    CONF_EV_TARGET,
    CONF_MODE,
    CONF_NAME_BATTERY,
    CONF_NAME_CHARGER,
    CONF_NAME_EV,
    CONF_PLAN_NAME,
    CONF_PRICE_BUY,
    CONF_PRICE_RULES,
    CONF_PRICE_SELL,
    CONF_PV_NOW,
    CONF_PV_TODAY,
    CONF_PV_TOMORROW,
    CONF_RESERVE,
    CONF_SOC,
    CONF_ST_BATT,
    CONF_ST_BATT_INVERT,
    CONF_ST_DAY_CHARGE,
    CONF_ST_DAY_DISCHARGE,
    CONF_ST_DAY_EXPORT,
    CONF_ST_DAY_IMPORT,
    CONF_ST_DAY_LOAD,
    CONF_ST_DAY_PV,
    CONF_ST_EV,
    CONF_ST_GRID,
    CONF_ST_GRID_INVERT,
    CONF_ST_LOAD,
    CONF_ST_PV,
    CONF_TARIFF_TYPE,
)

DAY_ASSETS = {"home": "battery", "car": "car"}
# features whose saved state is neither a rule, an event nor a reading
LEARNED = {"autopilot", "charge_outlook", "consumption", "evidence", "heating", "learning", "powerguard", "price_rules", "readiness", "repair",
           "sealion7", "solar", "visitors"}
SECRET_WORDS = ("key", "token", "password", "secret")
# option -> (asset, role): the one list of which sensor does which job
SOURCES = {
    CONF_ST_PV: ("solar", "power"), CONF_ST_DAY_PV: ("solar", "energy_today"), CONF_PV_NOW: ("solar", "forecast_now"),
    CONF_PV_TODAY: ("solar", "forecast_today"), CONF_PV_TOMORROW: ("solar", "forecast_tomorrow"),
    CONF_ST_GRID: ("grid", "power"), CONF_ST_DAY_IMPORT: ("grid", "import_today"), CONF_ST_DAY_EXPORT: ("grid", "export_today"),
    CONF_PRICE_BUY: ("grid", "import_price"), CONF_PRICE_SELL: ("grid", "export_price"),
    CONF_ST_LOAD: ("house", "power"), CONF_ST_DAY_LOAD: ("house", "energy_today"),
    CONF_ST_BATT: ("battery", "power"), CONF_SOC: ("battery", "soc"), CONF_MODE: ("battery", "mode"),
    CONF_ST_DAY_CHARGE: ("battery", "charged_today"), CONF_ST_DAY_DISCHARGE: ("battery", "discharged_today"),
    CONF_CARE_HOME_TEMP: ("battery", "temperature"),
    CONF_ST_EV: ("charger", "power"), CONF_EV_ENERGY: ("charger", "energy"),
    CONF_EV_SOC: ("car", "soc"), CONF_EV_PLUG: ("car", "plug"), CONF_EV_TARGET: ("car", "target"), CONF_CARE_CAR_TEMP: ("car", "temperature"),
}


def no_secrets(options: dict[str, Any]) -> dict[str, Any]:
    """The settings without keys, tokens, passwords, or an address that carries a login."""
    def login(value: Any) -> bool:
        if not isinstance(value, str) or "://" not in value:
            return False
        try:
            return "@" in urlparse(value).netloc
        except ValueError:
            return True
    return {k: v for k, v in options.items() if not any(w in k.lower() for w in SECRET_WORDS) and not login(v)}


def band(direction: str, rank: int, rate: float, window: tuple[int, int] = (0, 24), days: str = "all", months: tuple[int, ...] = ()) -> dict[str, Any]:
    return {"direction": direction, "rank": rank, "start_hour": int(window[0]), "end_hour": int(window[1]), "days": days,
            "months": ",".join(str(m) for m in sorted(months)), "rate_c": float(rate)}


def plan_bands(p: tariff_mod.Plan) -> list[dict[str, Any]]:
    """The plan as price bands; the lowest rank that covers a time wins, exactly as `tariff.import_rate` decides."""
    if p.kind == "flat":
        return [band("import", 1, p.flat_rate), band("export", 1, p.flat_fit)]
    days = {"business": "business", "weekdays": "weekday", "everyday": "all"}.get(p.peak_days, "business")
    out = [("import", p.shoulder, p.shoulder_window, "all", ()), ("import", p.high_season_peak, p.peak_window, days, p.high_months),
           ("import", p.low_season_peak, p.peak_window, days, ()), ("import", p.off_peak, (0, 24), "all", ()),
           ("export", p.fit_evening, p.fit_evening_window, "all", ()), ("export", p.fit_morning, p.fit_morning_window, "all", ()),
           ("export", p.fit_off_peak, (0, 24), "all", ())]
    if not p.high_months:
        out.pop(1)      # no high season at all; a band without months would mean every month
    return [band(d, n, rate, w, dd, m) for n, (d, rate, w, dd, m) in enumerate(out, 1) if w[0] != w[1]]


def tariffs(brain) -> list[dict[str, Any]]:
    o, out = brain.opts, []
    if not repair.example_rates(o):  # example rates are nobody's tariff: no row, so no made-up cost later
        p = brain.energy.plan()
        kind = str(o.get(CONF_TARIFF_TYPE) or "tou")
        demand = {"high": p.demand_rate_high, "low": p.demand_rate_low} if p.demand_rate_high or p.demand_rate_low else {}
        out.append({"own": True, "ref": "own", "name": str(o.get(CONF_PLAN_NAME) or "My plan"), "kind": kind, "supply_c": p.supply_charge,
                    "bands": plan_bands(p), "extra": {"demand": demand} if demand else {}})
    for c in brain.plans:
        bands = []
        for direction, key, default in (("import", "import", "import_default"), ("export", "fit", "fit_default")):
            rows = [band(direction, n, b["rate"], (b["from"], b["to"]), b.get("days", "all")) for n, b in enumerate(c.get(key) or [], 1)]
            bands += [*rows, band(direction, len(rows) + 1, c[default])]
        out.append({"own": False, "ref": f"compare:{c['id']}", "name": c["name"], "kind": "tou", "supply_c": float(c["supply"]), "bands": bands, "extra": {}})
    return out


def assets(brain) -> list[dict[str, Any]]:
    o = brain.opts

    def num(key: str) -> float | None:
        try:
            return float(o.get(key)) or None
        except (TypeError, ValueError):
            return None

    def row(id_: str, kind: str, name: str, parent: str | None = None, **more: Any) -> dict[str, Any]:
        return {"id": id_, "kind": kind, "name": name, "parent_id": parent, "capacity_kwh": None, "max_kw": None, "chemistry": None,
                "target_pct": None, "reserve_pct": None, **more}

    chem = o.get(CONF_CARE_HOME_CHEM) or None
    out = [row("house", "house", "House"), row("solar", "solar", "Solar"), row("grid", "grid", "Grid"),
           row("battery", "battery", o.get(CONF_NAME_BATTERY) or "Home battery", capacity_kwh=num(CONF_BATTERY_KWH), max_kw=num(CONF_BATT_MAX_KW),
               chemistry=chem, target_pct=100.0, reserve_pct=num(CONF_RESERVE)),
           row("car", "car", o.get(CONF_NAME_EV) or "EV", capacity_kwh=num(CONF_EV_KWH), chemistry=o.get(CONF_CARE_CAR_CHEM) or None,
               target_pct=brain.ev_target()),
           row("charger", "charger", o.get(CONF_NAME_CHARGER) or "EV charger", max_kw=num(CONF_EV_CHARGER_KW))]
    packs, names = _packs(o)
    return out + [row(f"pack{n}", "pack", name, "battery", capacity_kwh=kwh, chemistry=chem) for n, (kwh, name) in enumerate(zip(packs, names, strict=True), 1)]


def _packs(o: dict[str, Any]) -> tuple[list[float], list[str]]:
    sizes = [float(k) for k in o.get(CONF_BATT_PACKS) or [] if float(k) > 0]
    if len(sizes) < 2:
        return [], []
    names = ["Host", "Follower"] if len(sizes) == 2 else [f"Pack {n}" for n in range(1, len(sizes) + 1)]
    for n, own in enumerate((o.get(CONF_BATT_PACK_NAMES) or [])[:len(names)]):
        names[n] = own or names[n]
    return sizes, names


def sources(brain) -> list[dict[str, Any]]:
    """Priority 1 is the saved choice, priority 2 the stand-in that has proven to read the same."""
    o, out = {**brain.opts, **{k: v["was"] for k, v in brain.repair.standing.items()}}, []
    flips = {CONF_ST_GRID: CONF_ST_GRID_INVERT, CONF_ST_BATT: CONF_ST_BATT_INVERT}
    for key, (asset, role) in SOURCES.items():
        eid = o.get(key)
        if not eid or not isinstance(eid, str) or "placeholder" in eid:
            continue
        invert = int(key in flips and brain.flipped(flips[key]))
        out.append({"asset_id": asset, "role": role, "priority": 1, "entity_id": eid, "invert": invert})
        tally = brain.repair.tallies.get(f"{key}|{eid}") or {}
        if other := repair.stand_in(tally, set(tally)):
            out.append({"asset_id": asset, "role": role, "priority": 2, "entity_id": other, "invert": invert})
    sizes, _names = _packs(o)
    socs = o.get(CONF_BATT_PACK_SOC) or []
    if sizes and len(socs) == len(sizes):
        out += [{"asset_id": f"pack{n}", "role": "soc", "priority": 1, "entity_id": e, "invert": 0} for n, e in enumerate(socs, 1) if e]
    return out


def rules(brain) -> list[tuple[str, str, str, bool, Any]]:
    out = [(kind, name, name, bool(r.get("enabled", True)), r) for kind, items in (
        ("routine", brain.routines.items), ("motion_light", brain.motion_lights.rules), ("heating", brain.heating.rules)) for name, r in items.items()]
    out += [("watch", str(w["id"]), str(w.get("entity_id") or ""), True, w) for w in brain.watches]
    out += [("reminder", str(r["id"]), str(r.get("message") or "")[:60], True, r) for r in brain.reminders]
    return out + [("price", str(n), str(r.get("name") or f"Rule {n}"), bool(r.get("enabled", True)), r)
                  for n, r in enumerate(brain.opts.get(CONF_PRICE_RULES) or [], 1) if isinstance(r, dict)]


def reading(brain, now: datetime) -> tuple:
    """This moment as a five-minute reading. A sensor that is down leaves a gap, never a zero."""
    v = brain.history.measure(now)
    st = brain.hass.states.get(brain.opts.get(CONF_ST_EV) or "")
    car = brain.live_flows().get("ev") if st is not None and st.state not in ("unknown", "unavailable") else None
    priced = not repair.example_rates(brain.opts)
    return ("5min", int(now.timestamp()) // 300 * 300, v["pv"], v["load"], v["grid"], v["batt"], car, v["soc"],
            v["import_c"] if priced else None, v["feed_in_c"] if priced else None, int(bool(brain.repair.standing)))


def hour_row(r: list[Any]) -> tuple:
    return ("hour", int(r[0]), r[1], r[2], r[3], r[4], None, r[5], r[6], r[7], 0)


def light(brain, now: datetime) -> dict[str, Any]:
    """What moves all the time: this reading, the newest plan, decisions, events and alerts."""
    return {
        "now": now.isoformat(timespec="seconds"),
        "readings": [reading(brain, now)],
        "plan": dict(brain.energy.plan_result) if (brain.energy.plan_result or {}).get("made") else None,
        "decisions": [{**{k: i.get(k) for k in ("time", "rule", "action", "reason", "soc", "mode")}, "carried_out": int(not i.get("observe"))}
                      for i in reversed(brain.journal.items)],
        "events": [{k: i[k] for k in ("time", "kind", "text")} for i in reversed(brain.timeline.items)],
        "alerts": [{"id": a["id"], "level": a["level"], "title": a["title"]} for a in brain.alerts],
    }


def full(brain, now: datetime, known: dict[int, tuple]) -> dict[str, Any]:
    """Everything the database should hold now. ``known`` = the hourly rows already written, so only new or changed ones go."""
    entry = brain.entry
    settings = {f"option.{k}": v for k, v in no_secrets({**entry.data, **entry.options}).items()}
    # The wall screen's PIN stays at home: it is a child lock, and copies have no use for it.
    settings.update({f"tile.{k}": {n: x for n, x in v.items() if n != "pin"} if isinstance(v, dict) else v for k, v in brain.ui.items()})
    out = light(brain, now)
    out["readings"] += [row for t, r in sorted(brain.history.rows.items()) if known.get(t) != (row := hour_row(r))]
    return {
        **out,
        "home": (brain.hass.config.location_name or "Home", str(dt_util.get_default_time_zone())),
        "assets": assets(brain), "sources": sources(brain), "tariffs": tariffs(brain), "keep_own": repair.example_rates(brain.opts),
        "asset_days": [(DAY_ASSETS[k], dict(d)) for k, p in brain.care.packs.items() for d in p["days"]],
        "rules": rules(brain), "settings": settings, "memories": [asdict(m) for m in brain.book.items],
        "learned": {"signs": brain.signs.dump(), "export_day": dict(brain.energy.earned), "demand": dict(brain.energy.demand),
                    **{f.name: deepcopy(f.dump()) for f in brain.features if f.name in LEARNED}},
    }


def expected(brain) -> dict[str, Any]:
    """The JSON side's own counts and sums, to check the database against."""
    rows = brain.history.rows
    return {"first_hour": min(rows, default=0), "hours": len(rows), "pv": sum(r[1] or 0 for r in rows.values()),
            "load": sum(r[2] or 0 for r in rows.values()), "memory": len(brain.book.items), "rule": len(rules(brain))}
