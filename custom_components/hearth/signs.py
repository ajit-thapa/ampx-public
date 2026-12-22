"""Learn which way the battery and grid power sensors count, so nobody has to tick a sign flip.

Hearth counts battery power as + charging and grid power as + import. A sensor that counts the other
way is found from how it moves: a battery whose level rises while its power is negative counts
charging as negative, and a grid sensor whose sign would make the house use less than nothing
counts import as negative. A side is decided only after five readings agree with at most one
against. A decided side is changed only if eight of the last nine readings say the opposite, and
`reset` forgets everything so it is learnt again.
"""

from __future__ import annotations

from typing import Any

NEED, AGAINST, KEEP, REVERSE = 5, 1, 9, 8  # votes to decide, most allowed against, votes kept, votes to overturn
MIN_KW = 0.3  # ignore small flows; sensors are noisy near zero
MIN_SOC_STEP = 0.5  # % rise or fall between readings that counts as charging or discharging


class SignLearner:
    def __init__(self, data: dict[str, Any] | None = None) -> None:
        data = data or {}
        self.votes: dict[str, list[bool]] = {k: list(v)[-KEEP:] for k, v in (data.get("votes") or {}).items()}
        self.decided: dict[str, bool] = {k: bool(v) for k, v in (data.get("decided") or {}).items()}
        self._soc: float | None = None

    def dump(self) -> dict[str, Any]:
        return {"votes": self.votes, "decided": self.decided}

    def invert(self, side: str) -> bool | None:
        """True to flip the sensor, False to read it as is, None while still learning."""
        return self.decided.get(side)

    def reset(self, side: str | None = None) -> None:
        """Forget what was learnt for one side, or both."""
        for key in ([side] if side else ["battery", "grid"]):
            self.decided.pop(key, None)
            self.votes.pop(key, None)

    def _vote(self, side: str, flip: bool) -> bool:
        votes = (self.votes.setdefault(side, []) + [flip])[-KEEP:]
        self.votes[side] = votes
        if side in self.decided:  # a decision is overturned only by near-unanimous later evidence
            if votes.count(not self.decided[side]) >= REVERSE:
                self.decided[side] = not self.decided[side]
                self.votes[side] = [self.decided[side]] * NEED
                return True
            return False
        for answer in (True, False):
            if votes.count(answer) >= NEED and votes.count(not answer) <= AGAINST:
                self.decided[side] = answer
                return True
        return False

    def battery(self, soc: float | None, raw_kw: float | None) -> bool:
        """One reading of battery level (%) and raw battery power (kW). True when a side was just decided."""
        if soc is None:
            return False
        last, self._soc = self._soc, soc
        if last is None or raw_kw is None or abs(raw_kw) < MIN_KW or abs(soc - last) < MIN_SOC_STEP:
            if last is not None and abs(soc - last) < MIN_SOC_STEP:
                self._soc = last  # keep the older level until it has moved enough
            return False
        charging = soc > last
        charging_positive = (raw_kw > 0) == charging
        return self._vote("battery", not charging_positive)

    def grid(self, raw_kw: float | None, pv_kw: float, batt_kw: float | None, load_kw: float | None, ev_kw: float = 0.0) -> bool:
        """One reading of raw grid power with solar, battery (+ charging, already the right way) and,
        if known, house power. A house power sensor may leave out the car, so a match with or without
        the car's charging power counts. True when a side was just decided."""
        if raw_kw is None or batt_kw is None or abs(raw_kw) < MIN_KW:
            return False
        as_is, flipped = pv_kw + raw_kw - batt_kw, pv_kw - raw_kw - batt_kw
        if load_kw is not None:
            def gap(est: float) -> float:
                return min(abs(est - load_kw), abs(est - (load_kw + ev_kw)))

            gap_as_is, gap_flipped = gap(as_is), gap(flipped)
            if abs(gap_as_is - gap_flipped) < MIN_KW:
                return False
            return self._vote("grid", gap_flipped < gap_as_is)
        if as_is < -MIN_KW <= flipped:
            return self._vote("grid", True)
        if flipped < -MIN_KW <= as_is:
            return self._vote("grid", False)
        return False
