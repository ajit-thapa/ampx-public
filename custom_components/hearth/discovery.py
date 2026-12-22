"""Find the entities Hearth needs in this home, so setup only asks about what it can't find.

Pure Python: it gets a plain list of entity facts (id, name, domain, device class, unit) and
returns suggested values for option keys and dashboard fields. Every value is only a
suggestion that the setup pages show prefilled; nothing is saved until the owner submits.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from .const import (
    CONF_AI_TASK,
    CONF_DOORBELL,
    CONF_DOORBELL_CAMERA,
    CONF_EV_AMPS_ENTITY,
    CONF_EV_ENERGY,
    CONF_EV_PLUG,
    CONF_EV_PLUG_SWITCH,
    CONF_EV_SOC,
    CONF_EV_START,
    CONF_EXPORT_LIMIT,
    CONF_GRID_STATUS,
    CONF_HOLIDAYS,
    CONF_MODE,
    CONF_MOTION,
    CONF_NOTIFY,
    CONF_PRICE_BUY,
    CONF_PRICE_SELL,
    CONF_PV_NOW,
    CONF_PV_TODAY,
    CONF_PV_TOMORROW,
    CONF_SOC,
    CONF_SPEAKERS,
    CONF_ST_BATT,
    CONF_ST_DAY_CHARGE,
    CONF_ST_DAY_DISCHARGE,
    CONF_ST_DAY_EXPORT,
    CONF_ST_DAY_IMPORT,
    CONF_ST_DAY_LOAD,
    CONF_ST_DAY_PV,
    CONF_ST_EV,
    CONF_ST_GRID,
    CONF_ST_LOAD,
    CONF_ST_PV,
    CONF_STORM_WARNING,
    CONF_TARIFF_TYPE,
    CONF_TTS_ENGINE,
    CONF_WEATHER,
)


@dataclass(frozen=True)
class Ent:
    entity_id: str
    name: str = ""
    device_class: str = ""
    unit: str = ""

    @property
    def domain(self) -> str:
        return self.entity_id.split(".", 1)[0]

    @property
    def text(self) -> str:
        return f"{self.entity_id} {self.name}".lower()


@dataclass(frozen=True)
class Rule:
    domains: tuple[str, ...]
    match: str = ""                     # regex on "entity_id friendly name"; empty matches all
    avoid: str = ""                     # regex that rules an entity out
    classes: tuple[str, ...] = ()       # device classes accepted (empty: any)
    units: tuple[str, ...] = ()         # units accepted (empty: any)
    prefer: str = ""                    # regex that wins a tie
    many: int = 0                       # >0: a list of up to this many


POWER = ("W", "kW")
ENERGY = ("kWh", "Wh", "MWh")


def w(*words: str) -> str:
    """Whole words in an entity id or name (underscores, dots and spaces split words)."""
    return "(?<![a-z0-9])(" + "|".join(words) + ")(?![a-z0-9])"


TODAY = w("today", "daily", "day", "d")
NOT_FORECAST = r"forecast|estimat|predict|tomorrow|yesterday|lifetime|month|year|week|" + w("total")
HOME_BATT = (w("ess", "soc", "powerwall") + r"|home.?batt|house.?batt|state.?of.?charge|batt(ery)?.?(soc|level|percent|charge)")
CAR = (w("car", "ev", "vehicle", "tesla", "byd", "seal", "atto", "dolphin", "ioniq", "leaf", "mg4", "polestar", "kia",
         "bmw", "audi", "volvo", "cupra", "zeekr", "bz4x", "model.?[3ysx]"))
NOT_HOME_BATT = (w("phone", "iphone", "ipad", "pixel", "galaxy", "watch", "tablet", "laptop", "macbook", "remote", "button",
                   "door", "window", "motion", "contact", "leak", "smoke", "thermostat", "lock", "keypad", "tag", "airtag",
                   "headphones?", "earbuds?", "buds", "mouse", "keyboard", "vacuum", "roborock") + "|" + CAR)
INVERTERS = (w("sungrow", "neovolt", "bytewatt", "byte_watt", "alpha.?ess", "goodwe", "growatt", "solis", "fronius", "huawei",
               "sma", "victron", "enphase", "solaredge", "deye", "sofar", "fox.?ess", "sigen", "powerwall", "saj", "redback",
               "selectronic", "inverter"))

RULES: dict[str, Rule] = {
    # Voice and rules
    CONF_SPEAKERS: Rule(("assist_satellite",), many=6),
    CONF_TTS_ENGINE: Rule(("tts",), prefer=r"cloud|google|piper"),
    CONF_NOTIFY: Rule(("notify",), match=r"mobile_app|phone", prefer=r"mobile_app"),
    CONF_MOTION: Rule(("binary_sensor",), classes=("motion", "occupancy", "presence"), many=20),
    # Briefings
    CONF_WEATHER: Rule(("weather",), prefer=r"forecast_home|home"),
    # House and cameras
    CONF_AI_TASK: Rule(("ai_task",)),
    CONF_DOORBELL: Rule(("binary_sensor", "event"), match=r"doorbell|door_bell|visitor|" + w("ding", "ring"), many=3),
    CONF_DOORBELL_CAMERA: Rule(("camera",), match=r"door|front|bell|entr|porch", prefer=r"doorbell"),
    # Energy Studio sources
    CONF_ST_PV: Rule(("sensor",), match=r"pv|solar|photovolt", avoid=NOT_FORECAST + r"|voltage|current|temp|string_?\d|mppt",
                     units=POWER, prefer=r"total|power$|pv_power|solar_power"),
    CONF_ST_GRID: Rule(("sensor",), match=r"grid|" + w("meter") + r"|net.?power", avoid=r"voltage|current|frequency|forecast|limit|export_limit",
                       units=POWER, prefer=r"grid_power|net"),
    CONF_ST_BATT: Rule(("sensor",), match=r"batt|" + w("ess"), avoid=NOT_HOME_BATT + r"|voltage|current|temp|soc|capacity|level",
                       units=POWER, prefer=INVERTERS),
    CONF_ST_EV: Rule(("sensor",), match=r"charger|wallbox|wall_connector|evse|ocpp|" + w("ev") + r".?charg", avoid=r"voltage|current|temp|limit|max",
                     units=POWER, prefer=r"power"),
    CONF_ST_LOAD: Rule(("sensor",), match=r"load|consum|house|home.?power|usage", avoid=r"forecast|ups|cpu|server|average",
                       units=POWER, prefer=r"house|home"),
    CONF_ST_DAY_PV: Rule(("sensor",), match=r"(pv|solar).*(gener|produc|yield|energy)|(gener|produc|yield)", avoid=NOT_FORECAST,
                         classes=("energy",), units=ENERGY, prefer=TODAY),
    CONF_ST_DAY_LOAD: Rule(("sensor",), match=r"consum|load|house|home|usage", avoid=NOT_FORECAST + r"|batt|grid|export|import",
                           classes=("energy",), units=ENERGY, prefer=TODAY),
    CONF_ST_DAY_EXPORT: Rule(("sensor",), match=r"export|feed.?in|to.?grid", avoid=NOT_FORECAST + r"|rate|price|tariff|cost|limit",
                             classes=("energy",), units=ENERGY, prefer=TODAY),
    CONF_ST_DAY_IMPORT: Rule(("sensor",), match=r"import|from.?grid|grid.?consum|purchas", avoid=NOT_FORECAST + r"|rate|price|tariff|cost",
                             classes=("energy",), units=ENERGY, prefer=TODAY),
    CONF_ST_DAY_CHARGE: Rule(("sensor",), match=r"batt.*charg(?!.*dis)", avoid=NOT_FORECAST + r"|dis",
                             classes=("energy",), units=ENERGY, prefer=TODAY),
    CONF_ST_DAY_DISCHARGE: Rule(("sensor",), match=r"batt.*discharg", avoid=NOT_FORECAST, classes=("energy",), units=ENERGY, prefer=TODAY),
    CONF_EV_ENERGY: Rule(("sensor",), match=r"(charger|wall.?connector|evse|wallbox|ocpp).*energy", avoid=r"session|today|daily",
                         classes=("energy",), units=ENERGY),
    CONF_PV_NOW: Rule(("sensor",), match=r"solcast.*power_now|forecast.*power.*now|power_production_now", units=POWER),
    # Energy and EV
    CONF_SOC: Rule(("sensor",), match=HOME_BATT, avoid=NOT_HOME_BATT, classes=("battery",), units=("%",), prefer=INVERTERS),
    CONF_MODE: Rule(("select",), match=r"(work|ems|battery|operat|storage|inverter).*mode|mode.*(work|ems|batt)", avoid=CAR + r"|charger|fan|hvac"),
    CONF_PV_TODAY: Rule(("sensor",), match=r"solcast.*forecast_today|energy_production_today|forecast.*today", avoid=r"remaining|tomorrow",
                        units=ENERGY, prefer=r"solcast"),
    CONF_PV_TOMORROW: Rule(("sensor",), match=r"solcast.*forecast_tomorrow|energy_production_tomorrow|forecast.*tomorrow",
                           units=ENERGY, prefer=r"solcast"),
    CONF_EV_SOC: Rule(("sensor",), match=CAR, avoid=w("phone", "watch", "key", "tyres?", "tires?", "12v", "aux"), classes=("battery",), units=("%",)),
    CONF_EV_PLUG: Rule(("binary_sensor",), match=r"plug|connected|cable|charging_cable", avoid=r"phone|laptop|watch",
                       prefer=CAR + r"|charger|wall"),
    CONF_EV_START: Rule(("switch", "button"), match=r"charg(e|ing|er)", avoid=r"phone|laptop|batt|inverter|grid|force|discharg|plug|socket|outlet|" + w("ess"),
                        prefer=r"start|switch|charging$"),
    CONF_EV_AMPS_ENTITY: Rule(("number", "input_number"), match=r"charg.*(current|amps|amp\b|_a$)|(current|amps).*charg",
                              avoid=r"batt|inverter|discharg|" + w("ess")),
    CONF_EV_PLUG_SWITCH: Rule(("switch",), match=w("ev", "car", "charger", "garage") + r".*(plug|socket|outlet)|(plug|socket|outlet).*" + w("ev", "car", "charger")),
    CONF_HOLIDAYS: Rule(("calendar",), match=r"holiday"),
    # Tariff (live price retailers)
    # Amber names its sensors general_price and feed_in_price; Localvolts import_cost_flex_up and
    # export_price_flex_up (flex down is the price for using less, not the live rate).
    CONF_PRICE_BUY: Rule(("sensor",), match=r"general_price|import_price|import_cost_flex|buy_price|current_price|electricity_price",
                         avoid=r"forecast|feed|export|sell|descriptor|spike|flex_down", prefer=r"general_price|flex_up"),
    CONF_PRICE_SELL: Rule(("sensor",), match=r"feed_in_price|export_price|sell_price|feed.?in.?tariff",
                          avoid=r"forecast|descriptor|spike|flex_down", prefer=r"feed_in_price|flex_up"),
    # Live price rules
    CONF_EXPORT_LIMIT: Rule(("number",), match=r"export.*(limit|power)|feed.?in.*limit|grid.*export", avoid=CAR + r"|charger"),
    # Grid and storm guard
    CONF_GRID_STATUS: Rule(("binary_sensor", "sensor"), match=r"grid.?(status|state|connect|available|online|present)|on.?grid|off.?grid",
                           avoid=CAR + r"|charger|power$|energy|export|import|price|tariff"),
    CONF_STORM_WARNING: Rule(("binary_sensor",), match=r"storm|severe.?weather|thunder|lightning|weather.?warning"),
}

# Dashboard (Hearth) fields, stored in brain.ui as "tile.key".
DASH_RULES: dict[str, Rule] = {
    "car.odometer": Rule(("sensor",), match=r"odometer|mileage|" + w("odo")),
    "car.range": Rule(("sensor",), match=r"range|endurance", avoid=r"wifi|signal|orange", classes=("distance",)),
    "internet.download": Rule(("sensor",), match=r"download|speedtest", avoid=r"upload|ping", prefer=r"speedtest"),
    "internet.ping": Rule(("sensor",), match=r"latency|" + w("ping"), avoid=r"download|upload"),
    "internet.online": Rule(("binary_sensor",), match=r"internet|online|" + w("wan"), avoid=INVERTERS + "|" + CAR + r"|charger|phone",
                            classes=("connectivity",)),
}


def _ok(e: Ent, r: Rule) -> bool:
    if e.domain not in r.domains:
        return False
    if r.classes and e.device_class not in r.classes:
        return False
    if r.units and e.unit not in r.units:
        return False
    if r.match and not re.search(r.match, e.text):
        return False
    return not (r.avoid and re.search(r.avoid, e.text))


def _rank(e: Ent, r: Rule) -> tuple:
    return (0 if r.prefer and re.search(r.prefer, e.text) else 1, len(e.entity_id), e.entity_id)


def pick(ents: list[Ent], r: Rule) -> Any:
    found = sorted((e for e in ents if _ok(e, r)), key=lambda e: _rank(e, r))
    if r.many:
        return [e.entity_id for e in found[: r.many]]
    return found[0].entity_id if found else None


def discover(ents: list[Ent]) -> dict[str, Any]:
    """Suggested values for every option key and dashboard field it can find."""
    out: dict[str, Any] = {}
    taken: set[str] = set()
    for key, rule in RULES.items():
        value = pick([e for e in ents if e.entity_id not in taken or rule.many], rule)
        if value:
            out[key] = value
            if isinstance(value, str):
                taken.add(value)
    if out.get(CONF_PRICE_BUY):
        out[CONF_TARIFF_TYPE] = "dynamic"
    for key, rule in DASH_RULES.items():
        value = pick(ents, rule)
        if value:
            out[key] = value
    return out


def from_hass(hass) -> list[Ent]:
    """Entity facts from Home Assistant's state machine."""
    out = []
    for st in hass.states.async_all():
        a = st.attributes
        out.append(Ent(st.entity_id, str(a.get("friendly_name") or ""), str(a.get("device_class") or ""),
                       str(a.get("unit_of_measurement") or "")))
    return out
