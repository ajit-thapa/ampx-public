"""Readiness feature: replay the stored history against the battery strategies each night and
report whether Hearth has the data (and the margin over the rules) to take over the battery."""

from __future__ import annotations

from typing import Any

from homeassistant.helpers.event import async_track_time_change

from . import backtest, optimizer, optimizer_lp, readiness
from . import tariff as tariff_mod
from .feature import Feature


class Readiness(Feature):
    name = "readiness"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.backtest: dict[str, Any] | None = None
        self.solver: dict[str, Any] | None = None  # HiGHS install check, see optimizer_lp.probe
        self.hindsight: list[dict[str, Any]] = []  # nightly: what a perfect forecast would have saved

    def load(self, data) -> None:
        self.backtest = (data or {}).get("backtest")
        self.hindsight = list((data or {}).get("hindsight", []))[-60:]

    def dump(self) -> dict[str, Any]:
        return {"backtest": self.backtest, "hindsight": self.hindsight[-60:]}

    async def start(self) -> None:
        self._unsubs.append(async_track_time_change(self.hass, self._nightly, hour=3, minute=30, second=0))
        self.hass.async_create_background_task(self._check_solver(), "hearth solver check")

    async def _check_solver(self) -> None:
        self.solver = await optimizer_lp.probe(self.hass)

    async def _nightly(self, _now=None) -> None:
        energy = self.brain.energy
        tar = tariff_mod.FixedTOU(energy.plan(), energy.is_holiday)
        # replaying every stored day takes a few seconds: keep it off the event loop
        await self.hass.async_add_executor_job(self.run_backtest, tar, energy.spec(), optimizer.backtest_strategy())
        await self.hass.async_add_executor_job(self.run_hindsight, tar, energy.spec())
        self.brain.save()

    def run_hindsight(self, tar, spec) -> dict[str, Any] | None:
        """Re-plan the newest finished day with perfect knowledge (see backtest.hindsight)."""
        shape = self.brain.consumption.hour_shape
        days = [d for d in self.build_days() if d.get("kwh") is not None and d.get("pv") is not None and d.get("pv_fc") is not None]
        if not days or not any(shape):
            return None
        avg = sum(d["kwh"] for d in days) / len(days)
        out = backtest.hindsight(days[-1], shape, avg, tar, spec)
        if out and out["d"] not in {h["d"] for h in self.hindsight}:
            self.hindsight = (self.hindsight + [out])[-60:]
        return out

    def hindsight_summary(self) -> dict[str, Any]:
        rows = self.hindsight[-30:]
        gaps = [r["gap_c"] for r in rows]
        return {"days": len(rows), "last": rows[-1] if rows else None,
                "avg_gap_c_per_day": round(sum(gaps) / len(gaps), 1) if gaps else None}

    def build_days(self) -> list[dict[str, Any]]:
        """Days with both a recorded house load and a solar forecast/actual pair."""
        solar = self.brain.solar.days
        out = []
        for d, c in sorted(self.brain.consumption.days.items()):
            s = solar.get(d) or {}
            out.append({"d": d, "kwh": c.get("kwh"), "pv": s.get("actual"), "pv_fc": s.get("forecast")})
        return out

    def run_backtest(self, tariff, spec, mpc=None) -> dict[str, Any]:
        shape = self.brain.consumption.hour_shape
        self.backtest = backtest.run(self.build_days(), shape, tariff, spec, mpc=mpc) if any(shape) else None
        return self.backtest or {}

    def status(self) -> dict[str, Any]:
        cons = self.brain.consumption
        model = cons.model()
        bt = self.backtest or {}
        res = readiness.evaluate(
            days_telemetry=len(cons.days),
            load_mape_7d=round(model.mape, 3) if model else None,
            backtest_weeks=bt.get("backtest_weeks", 0),
            mpc_beats_rules_pct=bt.get("mpc_beats_rules_pct"),
            soc_min_violations=bt.get("soc_min_violations"),
        )
        return {**res, "state": readiness.state(res), "solver": self.solver, "backtest": self.backtest,
                "hindsight": self.hindsight_summary()}
