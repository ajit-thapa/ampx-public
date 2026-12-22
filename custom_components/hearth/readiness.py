"""Engine readiness gate: is there enough data, and is MPC good enough, to hand it the battery?
Pure Python, no Home Assistant imports. Missing numbers count as blockers."""

from __future__ import annotations

from typing import Any


def evaluate(*, days_telemetry: int | None, load_mape_7d: float | None, backtest_weeks: int | None,
             mpc_beats_rules_pct: float | None, soc_min_violations: int | None,
             need_days: int = 90, need_mape: float = 0.15, need_weeks: int = 8,
             need_delta: float = 0.10, need_violations: int = 0) -> dict[str, Any]:
    blockers = []
    if days_telemetry is None or days_telemetry < need_days:
        blockers.append("days_telemetry")
    if load_mape_7d is None or load_mape_7d > need_mape:
        blockers.append("load_mape_7d")
    if not backtest_weeks or backtest_weeks < need_weeks:
        blockers.append("backtest_weeks")
    if mpc_beats_rules_pct is None or mpc_beats_rules_pct < need_delta:
        blockers.append("mpc_beats_rules_pct")
    if soc_min_violations is None or soc_min_violations > need_violations:
        blockers.append("soc_min_violations")
    return {
        "ready": not blockers, "blockers": blockers,
        "days_telemetry": days_telemetry, "need_days": need_days,
        "load_mape_7d": load_mape_7d, "need_mape": need_mape,
        "backtest_weeks": backtest_weeks, "need_weeks": need_weeks,
        "mpc_beats_rules_pct": mpc_beats_rules_pct, "need_delta": need_delta,
        "soc_min_violations": soc_min_violations, "need_violations": need_violations,
    }


def state(result: dict[str, Any], *, soaking: bool = False, promoted: bool = False) -> str:
    """not_ready | ready | soaking | promoted. Soaking and promoted only follow a ready gate."""
    if not result["ready"]:
        return "not_ready"
    return "promoted" if promoted else "soaking" if soaking else "ready"
