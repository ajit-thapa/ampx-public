"""Battery energy / SoC / power / degradation helpers. Pure Python, no HA imports."""

from __future__ import annotations


def soc_to_kwh(soc: float, nom: float) -> float:
    return soc / 100.0 * nom


def kwh_to_soc(e: float, nom: float) -> float:
    return (e / nom * 100.0) if nom else 0.0


def apply(e: float, *, p_chg: float, p_dis: float, dt_h: float, eta_chg: float, eta_dis: float) -> float:
    """Stored energy after one step: charge loses (1-eta_chg), discharge draws p/eta_dis from the cells."""
    return e + (eta_chg * p_chg - p_dis / eta_dis) * dt_h


def limits(spec) -> tuple[float, float]:
    """(max charge kW, max discharge kW)."""
    return getattr(spec, "topup_kw", spec.max_kw), getattr(spec, "export_kw", spec.max_kw)


def deg_cost(p_chg: float, p_dis: float, dt_h: float, c_deg: float) -> float:
    """Throughput wear, both legs, in the units of c_deg."""
    return (p_chg + p_dis) * dt_h * c_deg


def kwh_to_target(soc_now: float, soc_target: float, nom: float) -> float:
    return max(0.0, (soc_target - soc_now) / 100.0 * nom)


def eta_min(soc_now: float, soc_target: float, nom: float, p_chg_kw: float, eta_chg: float) -> float | None:
    """Minutes to reach soc_target at p_chg_kw, or None when there is nothing to do."""
    need = kwh_to_target(soc_now, soc_target, nom)
    into_cells = p_chg_kw * eta_chg
    if need <= 0 or into_cells <= 0:
        return None
    return need / into_cells * 60.0
