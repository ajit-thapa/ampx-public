"""Self-review from Hearth's own database: how well did the plans and rules do, and what follows from it.

Pure functions over rows already in hearth.db. They score and explain; they never change a setting, move a battery or a
car, or touch code. What follows from a lesson is shown as text, or handed to the repair list as a tap-to-apply item."""

from __future__ import annotations

from datetime import datetime, tzinfo
from statistics import mean
from typing import Any

FULL_PCT = 98.0
FULL_BY_HOUR = 17          # the battery should be full when export starts
MIN_PLANS = 5
MIN_DECISIONS = 10
SCALE = 2.0                # score points lost for each point of average charge error


def soc_error(slots: list[dict[str, Any]], hours: dict[int, float]) -> dict[str, float] | None:
    """How far one plan's expected charge was from what the hourly readings show. None when nothing can be compared."""
    errs = []
    for s in slots:
        if s.get("soc") is None or not s.get("starts_at"):
            continue
        try:
            ts = int(datetime.fromisoformat(s["starts_at"]).timestamp()) // 3600 * 3600
        except ValueError:
            continue
        if ts in hours and hours[ts] is not None:
            errs.append(float(s["soc"]) - float(hours[ts]))
    if len(errs) < 4:
        return None
    return {"mae": mean(abs(e) for e in errs), "bias": mean(errs), "n": len(errs)}


def plan_score(mae: float) -> float:
    return round(max(0.0, 100.0 - SCALE * mae), 1)


def full_by_evening(hours: dict[int, float], tz: tzinfo, days: int, now: datetime) -> dict[str, Any]:
    """Of the last ``days`` days that have an evening reading, on how many was the battery full by the hour export starts."""
    seen: dict[str, float] = {}
    for ts, soc in hours.items():
        if soc is None:
            continue
        local = datetime.fromtimestamp(ts, tz)
        if local.hour == FULL_BY_HOUR and local.date() < now.astimezone(tz).date():
            seen[local.date().isoformat()] = float(soc)
    recent = dict(sorted(seen.items())[-days:])
    full = sum(1 for v in recent.values() if v >= FULL_PCT)
    return {"days": len(recent), "full": full, "rate": round(100 * full / len(recent)) if recent else None, "low": sorted(recent.values())[:3]}


def rule_outcomes(decisions: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for d in decisions:
        r = out.setdefault(str(d.get("rule")), {"n": 0, "done": 0})
        r["n"] += 1
        r["done"] += 1 if d.get("carried_out") else 0
    for r in out.values():
        r["rate"] = round(100 * r["done"] / r["n"])
    return out


def lessons(errors: list[dict[str, float]], full: dict[str, Any], rules: dict[str, dict[str, Any]], health: list[str]) -> list[dict[str, Any]]:
    """Plain findings, most useful first. Each has an id that stays the same while the finding does."""
    found: list[dict[str, Any]] = []
    if full["rate"] is not None and full["days"] >= 5 and full["rate"] < 70:
        found.append({"id": "full-by-17", "kind": "goal", "text": f"The battery was full by {FULL_BY_HOUR}:00 on {full['full']} of the last "
                      f"{full['days']} days. The cheap 10:00-14:00 window is not filling it; the plan may need to start earlier or take more from the grid."})
    if len(errors) >= MIN_PLANS:
        bias = mean(e["bias"] for e in errors)
        if abs(bias) >= 5:
            side = "higher" if bias > 0 else "lower"
            found.append({"id": "plan-bias", "kind": "forecast", "text": f"Plans expect the battery {abs(round(bias))} points {side} than it ends up "
                          f"({len(errors)} plans). The load or solar forecast is off; the solar correction keeps learning, check the load profile."})
    for name, r in sorted(rules.items()):
        if r["n"] >= MIN_DECISIONS and r["rate"] < 50:
            found.append({"id": f"rule-{name}", "kind": "rule", "text": f"Rule {name} was chosen {r['n']} times but carried out only {r['rate']}% of them."})
    for text in health:
        found.append({"id": "health-" + text[:24], "kind": "health", "text": text})
    return found
