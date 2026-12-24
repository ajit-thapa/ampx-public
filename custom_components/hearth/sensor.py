"""Hearth sensors."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import UnitOfEnergy
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from . import ladder
from .const import DOMAIN, SIGNAL_UPDATE
from .runtime import Hearth

KWH = UnitOfEnergy.KILO_WATT_HOUR


@dataclass(frozen=True, kw_only=True)
class HearthSensorDescription(SensorEntityDescription):
    value: Callable[[Hearth], Any]
    attrs: Callable[[Hearth], dict[str, Any]] | None = None


def _e(key: str) -> Callable[[Hearth], Any]:
    return lambda b: b.snapshot.get(key)


def _storage(key: str) -> dict[str, Any]:
    return dict(
        native_unit_of_measurement=KWH,
        device_class=SensorDeviceClass.ENERGY_STORAGE,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
    )


def _care_attrs(b: Hearth, kind: str) -> dict[str, Any]:
    """Battery care score details: grade, advice, ageing and cycle projections."""
    r = b.care.last.get(kind) or {}
    keys = ("state", "grade", "chem", "days_since_full", "aging_x", "efc_per_day", "cycle_years", "penalties", "unscored")
    return {**{k: r.get(k) for k in keys}, "advice": [a["text"] for a in r.get("advice", [])]}


SENSORS: tuple[HearthSensorDescription, ...] = (
    HearthSensorDescription(
        key="period", translation_key="period", icon="mdi:clock-time-four-outline",
        device_class=SensorDeviceClass.ENUM, options=["peak", "shoulder", "off_peak"],
        value=_e("period"),
        attrs=lambda b: {"business_day": b.snapshot.get("business_day"), "high_season": b.snapshot.get("high_season")},
    ),
    HearthSensorDescription(
        key="import_rate", translation_key="import_rate", icon="mdi:transmission-tower-import",
        native_unit_of_measurement="c/kWh", state_class=SensorStateClass.MEASUREMENT, value=_e("import_rate"),
    ),
    HearthSensorDescription(
        key="feed_in_rate", translation_key="feed_in_rate", icon="mdi:transmission-tower-export",
        native_unit_of_measurement="c/kWh", state_class=SensorStateClass.MEASUREMENT, value=_e("feed_in_rate"),
    ),
    HearthSensorDescription(
        key="next_period", translation_key="next_period", icon="mdi:calendar-arrow-right",
        device_class=SensorDeviceClass.ENUM, options=["peak", "shoulder", "off_peak"], value=_e("next_period"),
    ),
    HearthSensorDescription(
        key="next_change", translation_key="next_change", device_class=SensorDeviceClass.TIMESTAMP,
        value=_e("next_change"),
    ),
    HearthSensorDescription(
        key="export_to_cover", translation_key="export_to_cover", icon="mdi:cash-check",
        native_unit_of_measurement=KWH, suggested_display_precision=2, value=_e("export_to_cover"),
    ),
    HearthSensorDescription(
        key="pv_shortfall", translation_key="pv_shortfall", icon="mdi:weather-sunny-alert",
        native_unit_of_measurement=KWH, suggested_display_precision=1, value=_e("pv_shortfall"),
    ),
    HearthSensorDescription(
        key="solar_day", translation_key="solar_day", icon="mdi:weather-sunny",
        device_class=SensorDeviceClass.ENUM, options=["low", "ok", "unknown"], value=_e("solar_day"),
    ),
    HearthSensorDescription(key="battery_stored", translation_key="battery_stored", value=_e("battery_stored"), **_storage("b")),
    HearthSensorDescription(key="battery_usable", translation_key="battery_usable", value=_e("battery_usable"), **_storage("u")),
    HearthSensorDescription(key="battery_room", translation_key="battery_room", value=_e("battery_room"), **_storage("r")),
    HearthSensorDescription(key="ev_stored", translation_key="ev_stored", value=_e("ev_stored"), **_storage("e")),
    HearthSensorDescription(key="ev_room", translation_key="ev_room", value=_e("ev_room"), **_storage("er")),
    HearthSensorDescription(
        key="storage_summary", translation_key="storage_summary", icon="mdi:battery-charging-wireless",
        value=_e("storage_summary"),
    ),
    HearthSensorDescription(
        key="summary", translation_key="summary", icon="mdi:text-box-outline", value=_e("summary"),
    ),
    HearthSensorDescription(
        key="memories", translation_key="memories", icon="mdi:head-cog-outline",
        state_class=SensorStateClass.MEASUREMENT, value=lambda b: len(b.book.items),
        attrs=lambda b: {"recent": [m.text for m in b.book.recall("", 10)]},
    ),
    HearthSensorDescription(
        key="last_spoken", translation_key="last_spoken", icon="mdi:message-text-outline",
        value=lambda b: (b.speaker.log[0]["text"][:255] if b.speaker.log else None),
        attrs=lambda b: {"log": list(b.speaker.log)[:10]},
    ),
    HearthSensorDescription(
        key="likely_room", translation_key="likely_room", icon="mdi:map-marker-radius",
        value=lambda b: b.speaker.likely_area(),
    ),
    HearthSensorDescription(
        key="health_issues", translation_key="health_issues", icon="mdi:heart-pulse",
        state_class=SensorStateClass.MEASUREMENT, value=lambda b: len(b.health),
        attrs=lambda b: {"issues": b.health},
    ),
    HearthSensorDescription(
        key="suggestions", translation_key="suggestions", icon="mdi:lightbulb-on-outline",
        state_class=SensorStateClass.MEASUREMENT, value=lambda b: len(b.learning.pending),
        attrs=lambda b: {"pending": [{"id": x["id"], "text": x["text"]} for x in b.learning.pending]},
    ),
    HearthSensorDescription(
        key="visitors_today", translation_key="visitors_today", icon="mdi:doorbell-video",
        state_class=SensorStateClass.MEASUREMENT, value=lambda b: b.visitors.today_count(),
        attrs=lambda b: {"recent": b.visitors.log[-5:]},
    ),
    HearthSensorDescription(
        key="parcels_waiting", translation_key="parcels_waiting", icon="mdi:package-variant-closed",
        state_class=SensorStateClass.MEASUREMENT, value=lambda b: b.visitors.parcels_waiting,
    ),
    HearthSensorDescription(
        key="security_issues", translation_key="security_issues", icon="mdi:shield-home-outline",
        state_class=SensorStateClass.MEASUREMENT, value=lambda b: len(b.security.check()["issues"]),
        attrs=lambda b: {"issues": b.security.check()["issues"]},
    ),
    HearthSensorDescription(
        key="autopilot", translation_key="autopilot", icon="mdi:robot-outline",
        value=lambda b: (
            f"{b.autopilot.mode}: " + ("go" if b.autopilot.last["do"] else "hold") + f" {b.autopilot.last['window']}"
            if b.autopilot.last else b.autopilot.mode
        ),
        attrs=lambda b: {"mode": b.autopilot.mode, "active": b.autopilot.active, "decisions": b.autopilot.decisions[-8:]},
    ),
    HearthSensorDescription(
        key="battery_plan", translation_key="battery_plan", icon="mdi:chart-timeline-variant",
        value=lambda b: (b.energy.plan_result or {}).get("summary"),
        attrs=lambda b: {k: v for k, v in (b.energy.plan_result or {}).items() if k != "rows"},
    ),
    HearthSensorDescription(
        key="charge_plan", translation_key="charge_plan", icon="mdi:battery-clock",
        value=lambda b: (b.charge_outlook.status() or {}).get("text"),
        attrs=lambda b: {k: v for k, v in (b.charge_outlook.status() or {}).items() if k not in ("text", "levels")}
        | {f"accuracy_{k}": v for k, v in b.charge_outlook.report().items() if k in ("days", "miss", "bias", "verdict")},
    ),
    HearthSensorDescription(
        key="mpc_readiness", translation_key="mpc_readiness", icon="mdi:gauge-full",
        device_class=SensorDeviceClass.ENUM, options=["not_ready", "ready", "soaking", "promoted"],
        value=lambda b: b.readiness.status()["state"],
        attrs=lambda b: {k: v for k, v in b.readiness.status().items() if k not in ("state", "backtest")},
    ),
    HearthSensorDescription(
        key="care_home", translation_key="care_home", icon="mdi:battery-heart-variant",
        native_unit_of_measurement="points", state_class=SensorStateClass.MEASUREMENT,
        value=lambda b: b.care.score("home"),
        attrs=lambda b: _care_attrs(b, "home"),
    ),
    HearthSensorDescription(
        key="care_car", translation_key="care_car", icon="mdi:car-battery",
        native_unit_of_measurement="points", state_class=SensorStateClass.MEASUREMENT,
        value=lambda b: b.care.score("car"),
        attrs=lambda b: _care_attrs(b, "car"),
    ),
    HearthSensorDescription(
        key="decision", translation_key="decision", icon="mdi:source-branch",
        device_class=SensorDeviceClass.ENUM, options=list(ladder.RULES),
        value=lambda b: (b.journal.last or {}).get("rule"),
        attrs=lambda b: {**{k: (b.journal.last or {}).get(k) for k in ("action", "reason", "time", "observe")},
                         "recent": list(b.journal.items)[:10]},
    ),
    HearthSensorDescription(
        key="last_event", translation_key="last_event", icon="mdi:timeline-clock-outline",
        value=lambda b: (b.timeline.items[0]["text"][:255] if b.timeline.items else None),
        attrs=lambda b: {"timeline": list(b.timeline.items)[:15]},
    ),
)


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    brain: Hearth = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(HearthSensor(brain, entry, d) for d in SENSORS)


class HearthSensor(SensorEntity):
    _attr_has_entity_name = True
    _attr_should_poll = False
    entity_description: HearthSensorDescription

    def __init__(self, brain: Hearth, entry: ConfigEntry, desc: HearthSensorDescription) -> None:
        self.brain = brain
        self.entity_description = desc
        self._attr_unique_id = f"{entry.entry_id}_{desc.key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)}, name=entry.title, manufacturer="Hearth",
        )

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass, f"{SIGNAL_UPDATE}_{self.brain.entry.entry_id}", self._changed
            )
        )

    @callback
    def _changed(self) -> None:
        self.async_write_ha_state()

    @property
    def native_value(self) -> Any:
        value = self.entity_description.value(self.brain)
        if isinstance(value, datetime):
            return value
        return value

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        fn = self.entity_description.attrs
        return fn(self.brain) if fn else None
