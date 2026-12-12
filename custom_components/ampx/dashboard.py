"""Dashboard (Aura) settings as plain fields, so the integration page holds every setting too.

Tile settings live in ``brain.ui`` as {tile: {key: value}}. Here they are flat ``tile.key``
fields grouped by category, which the options flow can show and save; the panel's own
settings hub writes the same store.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class Field:
    key: str           # "tile.setting"
    label: str
    kind: str          # entity | text | number | bool
    domain: str = "sensor"
    unit: str = ""
    category: str = "dashboard"


def _e(key: str, label: str, domain: str = "sensor", category: str = "dashboard") -> Field:
    return Field(key, label, "entity", domain, category=category)


def _n(key: str, label: str, unit: str = "", category: str = "dashboard") -> Field:
    return Field(key, label, "number", unit=unit, category=category)


def _t(key: str, label: str, category: str = "dashboard") -> Field:
    return Field(key, label, "text", category=category)


DASH_FIELDS: tuple[Field, ...] = (
    # Alerts
    _n("alerts.soc_low", "Alert when any battery is below", "%", "alerts"),
    _n("alerts.ev_target", "EV charge target used in advice", "%", "alerts"),
    _n("alerts.import_kw", "Grid import outside the cheap window above", "kW", "alerts"),
    _n("alerts.export_kw", "Feed-in outside the cheap window above", "kW", "alerts"),
    _n("alerts.export_ok_c", "Feed-in is fine at or above", "c/kWh", "alerts"),
    _n("alerts.big_kw", "Big house load above", "kW", "alerts"),
    _n("alerts.push", "Phone push for warnings (1 on, 0 off)", "", "alerts"),
    _n("alerts.offer_ev", "Ask on the phone to schedule EV charging (1/0)", "", "alerts"),
    _n("alerts.live_push", "Live charging notification (1/0)", "", "alerts"),
    # Car tab
    _e("car.odometer", "Car odometer", "sensor", "car"),
    _e("car.soc", "Car battery level", "sensor", "car"),
    _e("car.range", "Car range", "sensor", "car"),
    _e("car.charger_energy", "Home charger energy counter", "sensor", "car"),
    _n("car.l_per_100", "Petrol car to compare", "L/100km", "car"),
    _n("car.fuel_price", "Petrol price", "$/L", "car"),
    _n("car.public_spend", "Public charging spent", "$", "car"),
    _n("car.days", "Period", "days", "car"),
    # Home tiles
    _t("hoenx.title", "Home energy tile title", "tiles"),
    _e("hoenx.ess_soc", "Home battery level", "sensor", "tiles"),
    _e("price.bill_cost", "Bill so far", "sensor", "tiles"),
    _e("price.bill_credit", "Feed-in credit", "sensor", "tiles"),
    _e("price.bill_projection", "Bill projection", "sensor", "tiles"),
    _e("charge.ev_kw", "EV charging power", "sensor", "tiles"),
    _e("charge.ev_session", "EV session energy", "sensor", "tiles"),
    _e("internet.download", "Internet speed", "sensor", "tiles"),
    _e("internet.online", "Internet online", "binary_sensor", "tiles"),
    _e("internet.ping", "Internet ping", "sensor", "tiles"),
)

CATEGORIES = ("alerts", "car", "tiles")


def flatten(ui: dict[str, Any]) -> dict[str, Any]:
    """brain.ui -> {"tile.key": value} for the fields this page shows."""
    out: dict[str, Any] = {}
    for f in DASH_FIELDS:
        tile, key = f.key.split(".", 1)
        value = (ui.get(tile) or {}).get(key)
        if value not in (None, ""):
            out[f.key] = value
    return out


def unflatten(values: dict[str, Any], ui: dict[str, Any]) -> dict[str, Any]:
    """Merge edited flat fields back into brain.ui; a cleared field drops its setting."""
    out = {tile: dict(settings) for tile, settings in ui.items() if isinstance(settings, dict)}
    for flat, value in values.items():
        if "." not in flat:
            continue
        tile, key = flat.split(".", 1)
        settings = out.setdefault(tile, {})
        if value in (None, ""):
            settings.pop(key, None)
        else:
            settings[key] = value
    return {tile: settings for tile, settings in out.items() if settings}


def seed(values: dict[str, Any], ui: dict[str, Any]) -> dict[str, Any]:
    """Fill brain.ui with what the setup wizard found, keeping anything already set."""
    have = flatten(ui)
    fresh = {k: v for k, v in (values or {}).items() if "." in k and v not in (None, "") and k not in have}
    return unflatten(fresh, ui) if fresh else ui
