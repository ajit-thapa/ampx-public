"""Evidence: what the battery really does, and what the plan would have cost. Watch-only.

Each minute it reads the meters and feeds two pure helpers:
  calibration.RunTracker  long steady charge and discharge runs -> real capacity and efficiency
  compare.Compare         metered cost vs the same minutes run by a virtual battery on the plan
Nothing here writes to the battery. Only a high-confidence calibration changes planning values
(see ``applied``); everything else is shown as evidence.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any

from homeassistant.helpers.event import async_track_time_interval
from homeassistant.util import dt as dt_util

from . import calibration, compare
from .const import CONF_SOC, CONF_ST_BATT, CONF_ST_BATT_INVERT, CONF_ST_GRID, CONF_ST_GRID_INVERT, CONF_ST_LOAD, CONF_ST_PV
from .feature import Feature

_LOGGER = logging.getLogger(__name__)


class Evidence(Feature):
    name = "evidence"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.tracker = calibration.RunTracker()
        self.runs: list[dict[str, Any]] = []
        self.cmp = compare.Compare()
        self._est: dict[str, Any] | None = None

    # ---- persistence -----------------------------------------------------
    def load(self, data) -> None:
        data = data or {}
        self.runs = list(data.get("runs", []))[-calibration.KEEP_RUNS:]
        self.cmp.load(data.get("compare"))

    def dump(self) -> dict[str, Any]:
        return {"runs": self.runs[-calibration.KEEP_RUNS:], "compare": self.cmp.dump()}

    async def start(self) -> None:
        self._unsubs.append(async_track_time_interval(self.hass, self._tick, timedelta(minutes=1)))

    # ---- reading ---------------------------------------------------------
    def _read(self) -> dict[str, float] | None:
        b = self.brain
        o = b.opts
        soc = b.energy._num(CONF_SOC)
        grid, batt, pv = b._raw_kw(CONF_ST_GRID), b._raw_kw(CONF_ST_BATT), b._raw_kw(CONF_ST_PV)
        if None in (soc, grid, batt, pv):
            return None
        grid = -grid if b.flipped(CONF_ST_GRID_INVERT) else grid  # type: ignore[operator]
        batt = -batt if b.flipped(CONF_ST_BATT_INVERT) else batt  # type: ignore[operator]
        pv = max(pv, 0.0)  # type: ignore[type-var]
        load = b._raw_kw(CONF_ST_LOAD) if o.get(CONF_ST_LOAD) else None
        if load is None:
            load = max(pv + grid - batt, 0.0)  # type: ignore[operator]
        return {"soc": soc, "grid": grid, "batt": batt, "pv": pv, "load": load}  # type: ignore[dict-item]

    def _slot(self, now: datetime) -> tuple[str, float | None]:
        """The plan's decision for this half hour, and the cheapest buy price over the next day."""
        res = self.brain.energy.plan_result or {}
        rows = res.get("rows") or []
        action, stamp = "self-use", now.replace(tzinfo=None).isoformat(timespec="minutes")
        for r in rows:
            if r["t"] <= stamp:
                action = r.get("action", "self-use")
            else:
                break
        rates = [r["rate"] for r in rows[:48] if r.get("rate") is not None]
        return action, (min(rates) if rates else None)

    async def _tick(self, _now: datetime | None = None) -> None:
        try:
            self._step(dt_util.now())
        except Exception as err:  # evidence is optional: never disturb the brain
            _LOGGER.debug("Evidence step failed: %s", err)

    def _step(self, now: datetime) -> None:
        r = self._read()
        day = now.date().isoformat()
        run = self.tracker.feed(now.timestamp(), r["soc"] if r else None, r["batt"] if r else None, day)
        if run:
            self.runs = calibration.keep(self.runs, run)
            self._est = None
            self.brain.save()
        b = self.brain
        ran = b.control_mode() == "auto" and not b.observe() and not b.face()
        action, cheapest = self._slot(now)
        sample = None
        if r:
            try:
                tar = b.energy.tariff_now(now)
                buy, sell = float(tar.import_rate(now)), float(tar.feed_in_rate(now))
                sample = compare.Sample(now.timestamp(), r["pv"], r["load"], r["grid"], r["batt"], r["soc"], buy, sell, action)
            except Exception:
                sample = None
        self.cmp.spec = self._cmp_spec()
        before = len(self.cmp.days)
        self.cmp.feed(sample, day, hearth_ran=ran, cheapest_next_c=cheapest)
        if len(self.cmp.days) != before:
            self.brain.save()

    def _cmp_spec(self) -> compare.Spec:
        s = self.brain.energy.spec()
        return compare.Spec(s.capacity_kwh, s.efficiency, s.reserve_pct, s.max_kw, s.topup_kw, s.export_kw, s.cycle_cost_c)

    # ---- results ---------------------------------------------------------
    def estimate(self) -> dict[str, Any]:
        if self._est is None:
            configured = float(self.brain.opts.get("battery_kwh") or 0) or 1.0
            self._est = calibration.estimate(self.runs, dt_util.now().timestamp(), configured)
        return self._est

    def applied(self) -> tuple[float, float] | None:
        """(capacity kWh, round-trip efficiency 0-1) to plan with, only at high confidence."""
        est = self.estimate()
        if est.get("apply") and est["capacity_kwh"] and est["efficiency_pct"]:
            return float(est["capacity_kwh"]), float(est["efficiency_pct"]) / 100.0
        return None

    def status(self) -> dict[str, Any]:
        return {"calibration": {**self.estimate(), "configured_kwh": self.brain.opts.get("battery_kwh"),
                                "configured_eff_pct": self.brain.opts.get("battery_efficiency")},
                "compare": compare.summary(self.cmp.days), "recent_days": self.cmp.days[-14:],
                "forecast": self.brain.solar.score(), "hindsight": self.brain.readiness.hindsight_summary()}
