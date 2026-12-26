"""Long history: hourly house power kept for a year or more, whatever the recorder purges.

Home Assistant's recorder keeps raw states for ten days by default. Smart automation (the load model,
the autopilot, seasonal patterns) needs far more, so Hearth keeps its own hourly rows in a store of its own,
fills the past from the recorder's long-term statistics on start, and can mirror every row to InfluxDB.

Row: [hour_epoch, pv, load, grid, batt, soc, import_c, feed_in_c]
kW with grid + as import and battery + as charging, soc in %, prices in cents. None means unknown.
"""

from __future__ import annotations

import logging
from collections import defaultdict
from datetime import datetime, timedelta
from typing import Any

import aiohttp
from homeassistant.core import callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.event import async_track_time_change, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import (
    CONF_HISTORY_DAYS,
    CONF_INFLUX_BUCKET,
    CONF_INFLUX_ORG,
    CONF_INFLUX_TOKEN,
    CONF_INFLUX_URL,
    CONF_SOC,
    CONF_ST_BATT,
    CONF_ST_BATT_INVERT,
    CONF_ST_DAY_CHARGE,
    CONF_ST_DAY_DISCHARGE,
    CONF_ST_DAY_EXPORT,
    CONF_ST_DAY_IMPORT,
    CONF_ST_DAY_LOAD,
    CONF_ST_DAY_PV,
    CONF_ST_GRID,
    CONF_ST_GRID_INVERT,
    CONF_ST_LOAD,
    CONF_ST_PV,
    DOMAIN,
)
from .feature import Feature

_LOGGER = logging.getLogger(__name__)

FIELDS = ("pv", "load", "grid", "batt", "soc", "import_c", "feed_in_c")
DECIMALS = (3, 3, 3, 3, 1, 2, 2)
SAMPLE_EVERY = timedelta(minutes=5)
MIN_DAYS, MAX_DAYS = 30, 1000
INFLUX_BATCH = 5000
MEASUREMENT = "hearth_hourly"


def hour_of(ts: float) -> int:
    return int(ts // 3600 * 3600)


def clamp_days(value: Any) -> int:
    try:
        return max(MIN_DAYS, min(MAX_DAYS, int(float(value))))
    except (TypeError, ValueError):
        return 400


def mean_row(hour: int, sums: dict[str, float], counts: dict[str, int]) -> list[Any]:
    """One finished hour from its running sums; a field never seen stays None."""
    row: list[Any] = [hour]
    for name, nd in zip(FIELDS, DECIMALS, strict=True):
        row.append(round(sums[name] / counts[name], nd) if counts.get(name) else None)
    return row


def to_lines(rows: list[list[Any]]) -> str:
    """Influx line protocol, one line per hour. Unknown fields are left out; an empty row is skipped."""
    out = []
    for row in rows:
        fields = [f"{name}={val}" for name, val in zip(FIELDS, row[1:], strict=False) if val is not None]
        if fields:
            out.append(f"{MEASUREMENT} {','.join(fields)} {int(row[0])}")
    return "\n".join(out)


def fill_load(row: list[Any]) -> None:
    """House load from the flows when no load sensor said: solar plus grid minus battery charging."""
    pv, load, grid, batt = row[1], row[2], row[3], row[4]
    if load is None and None not in (pv, grid, batt):
        row[2] = round(max(pv + grid - batt, 0.0), 3)


def daily(rows: list[list[Any]], tz: Any, days: int) -> list[dict[str, Any]]:
    """Hourly rows rolled up to days (kWh, because one row is one hour of mean kW)."""
    by_day: dict[str, dict[str, Any]] = defaultdict(lambda: {"hours": 0, "soc": [], "price": []})
    for row in rows:
        d = by_day[datetime.fromtimestamp(row[0], tz).strftime("%Y-%m-%d")]
        d["hours"] += 1
        pv, load, grid, batt, soc, imp = row[1], row[2], row[3], row[4], row[5], row[6]
        if pv is not None:
            d["pv"] = d.get("pv", 0.0) + pv
        if load is not None:
            d["load"] = d.get("load", 0.0) + load
        if grid is not None:
            d["import"] = d.get("import", 0.0) + max(grid, 0.0)
            d["export"] = d.get("export", 0.0) + max(-grid, 0.0)
        if batt is not None:
            d["charged"] = d.get("charged", 0.0) + max(batt, 0.0)
            d["discharged"] = d.get("discharged", 0.0) + max(-batt, 0.0)
        if soc is not None:
            d["soc"].append(soc)
        if imp is not None:
            d["price"].append(imp)
    out = []
    for key in sorted(by_day)[-days:]:
        d = by_day[key]
        item: dict[str, Any] = {"d": key, "hours": d["hours"]}
        for name in ("pv", "load", "import", "export", "charged", "discharged"):
            if name in d:
                item[name] = round(d[name], 2)
        if d["soc"]:
            item["soc_min"], item["soc_max"] = round(min(d["soc"]), 1), round(max(d["soc"]), 1)
        if d["price"]:
            item["price_avg"] = round(sum(d["price"]) / len(d["price"]), 2)
        out.append(item)
    return out


class History(Feature):
    name = "history"

    def __init__(self, brain) -> None:
        super().__init__(brain)
        self.store: Store[dict[str, Any]] = Store(self.hass, 1, f"{DOMAIN}.{brain.entry.entry_id}.history")
        self.rows: dict[int, list[Any]] = {}
        self._acc: dict[str, Any] | None = None
        self._backfilled = ""
        self._sent = 0  # newest hour already in InfluxDB
        self.influx_error = ""
        self.influx_pushed = 0

    # ---- settings -------------------------------------------------------
    def keep_days(self) -> int:
        return clamp_days(self.brain.opts.get(CONF_HISTORY_DAYS, 400))

    def influx_on(self) -> bool:
        o = self.brain.opts
        return bool(o.get(CONF_INFLUX_URL) and o.get(CONF_INFLUX_BUCKET))

    # ---- persistence (a store of its own, so the main one stays small) ---
    def _dump(self) -> dict[str, Any]:
        keep = hour_of(dt_util.utcnow().timestamp()) - self.keep_days() * 86400
        rows = [self.rows[t] for t in sorted(self.rows) if t >= keep]
        acc = self._acc
        part = {"h": acc["h"], "s": dict(acc["s"]), "n": dict(acc["n"])} if acc else None
        return {"rows": rows, "sent": self._sent, "bf": self._backfilled, "acc": part}

    @callback
    def _save(self) -> None:
        self.store.async_delay_save(self._dump, 30)

    async def start(self) -> None:
        data = await self.store.async_load() or {}
        self.rows = {int(r[0]): list(r) for r in data.get("rows", []) if isinstance(r, list) and len(r) == len(FIELDS) + 1}
        self._sent = int(data.get("sent") or 0)
        self._backfilled = str(data.get("bf") or "")
        part = data.get("acc")
        if isinstance(part, dict) and part.get("h") == hour_of(dt_util.utcnow().timestamp()):
            # a restart inside an hour carries on with that hour's samples instead of starting it again
            self._acc = {"h": part["h"], "s": defaultdict(float, part.get("s") or {}), "n": defaultdict(int, part.get("n") or {})}
        self._unsubs.append(async_track_time_interval(self.hass, self._sample, SAMPLE_EVERY))
        self._unsubs.append(async_track_time_change(self.hass, self._tick_hour, minute=1, second=30))
        self.hass.async_create_task(self._startup())

    async def _startup(self) -> None:
        await self._sample()
        today = dt_util.now().strftime("%Y-%m-%d")
        if self._backfilled != today:
            await self.backfill()
        self.brain.consumption.refresh_shape()
        await self.push_influx()

    def stop(self) -> None:
        super().stop()
        self.store.async_delay_save(self._dump, 0)

    # ---- live sampling ----------------------------------------------------
    def _price(self, now: datetime) -> tuple[float | None, float | None]:
        try:
            tar = self.brain.energy.tariff_now(now)
            return float(tar.import_rate(now)), float(tar.feed_in_rate(now))
        except Exception:  # a tariff not set up yet: the hour is kept without prices
            return None, None

    def _soc(self) -> float | None:
        st = self.hass.states.get(self.brain.opts.get(CONF_SOC) or "")
        try:
            return float(st.state)  # type: ignore[union-attr]
        except (AttributeError, TypeError, ValueError):
            return None

    async def _sample(self, _now: datetime | None = None) -> None:
        now = dt_util.now()
        hour = hour_of(now.timestamp())
        if self._acc and self._acc["h"] != hour:
            self._flush()
        if not self._acc:
            self._acc = {"h": hour, "s": defaultdict(float), "n": defaultdict(int)}
        for name, v in self.measure(now).items():
            if v is not None:
                self._acc["s"][name] += float(v)
                self._acc["n"][name] += 1

    def measure(self, now: datetime) -> dict[str, float | None]:
        """Power, charge level and prices at this moment; None for a sensor that is down."""
        flows = self.brain.live_flows()
        imp, fit = self._price(now)
        values: dict[str, float | None] = {
            "pv": flows.get("pv"), "load": flows.get("load"), "grid": flows.get("grid"), "batt": flows.get("batt"),
            "soc": self._soc(), "import_c": imp, "feed_in_c": fit,
        }
        # a sensor that is down reads 0 in live_flows; only count a flow when its sensor has a number
        o = self.brain.opts
        for key, opt in (("pv", CONF_ST_PV), ("grid", CONF_ST_GRID), ("batt", CONF_ST_BATT)):
            st = self.hass.states.get(o.get(opt) or "")
            if st is None or st.state in ("unknown", "unavailable"):
                values[key] = None
        # house load as the configured load sensor says it (house_load_excl_ev leaves the car out), the same series the
        # statistics backfill reads; without one, the balance of the flows less the car
        lid = o.get(CONF_ST_LOAD) or ""
        lst = self.hass.states.get(lid) if lid else None
        if lst is not None and lst.state not in ("unknown", "unavailable"):
            try:
                values["load"] = float(lst.state) * self._kw_scale(lid)
            except ValueError:
                values["load"] = None
        elif values["pv"] is None or values["grid"] is None or values["batt"] is None:
            values["load"] = None
        elif values["load"] is not None:
            values["load"] = max(float(values["load"]) - float(flows.get("ev") or 0.0), 0.0)
        return values

    def _flush(self) -> None:
        acc, self._acc = self._acc, None
        if not acc:
            return
        row = mean_row(acc["h"], acc["s"], acc["n"])
        if any(v is not None for v in row[1:]):
            self.rows[acc["h"]] = row
            self._save()

    async def _tick_hour(self, _now: datetime) -> None:
        await self._sample()
        self._prune()
        await self.push_influx()

    def _prune(self) -> None:
        keep = hour_of(dt_util.utcnow().timestamp()) - self.keep_days() * 86400
        for t in [t for t in self.rows if t < keep]:
            del self.rows[t]

    # ---- the past, from the recorder's long-term statistics ---------------
    def _kw_scale(self, entity_id: str) -> float:
        st = self.hass.states.get(entity_id)
        unit = str(st.attributes.get("unit_of_measurement") or "kW").lower() if st else "kw"
        return 0.001 if unit == "w" else 1.0

    async def backfill(self) -> int:
        """Fill hours the store does not hold from long-term statistics. Returns hours added."""
        o = self.brain.opts
        ids = {
            "pv": o.get(CONF_ST_PV), "grid": o.get(CONF_ST_GRID), "batt": o.get(CONF_ST_BATT),
            "load": o.get(CONF_ST_LOAD), "soc": o.get(CONF_SOC),
        }
        counters = {"pv": o.get(CONF_ST_DAY_PV), "load": o.get(CONF_ST_DAY_LOAD)}  # daily kWh: an hour's change is its mean kW
        pairs = {"grid": (o.get(CONF_ST_DAY_IMPORT), o.get(CONF_ST_DAY_EXPORT)), "batt": (o.get(CONF_ST_DAY_CHARGE), o.get(CONF_ST_DAY_DISCHARGE))}
        want = {i for i in [*ids.values(), *counters.values(), *pairs["grid"], *pairs["batt"]] if i}
        if not want:
            return 0
        try:
            from homeassistant.components.recorder import get_instance
            from homeassistant.components.recorder.statistics import statistics_during_period

            start = dt_util.utcnow() - timedelta(days=self.keep_days())
            stats = await get_instance(self.hass).async_add_executor_job(
                statistics_during_period, self.hass, start, None, want, "hour", None, {"mean", "change"}
            )
        except Exception as err:
            _LOGGER.debug("No long-term statistics for the history: %s", err)
            return 0
        before = set(self.rows)
        added = self.merge_stats(stats, ids, counters)
        self.mend_grid(stats, pairs)
        new = [t for t in self.rows if t not in before]
        if new and min(new) <= self._sent:
            self._sent = min(new) - 1  # hours the past filled in below the mark still have to go out; InfluxDB overwrites repeats
        self._backfilled = dt_util.now().strftime("%Y-%m-%d")
        self._save()
        return added

    def merge_stats(self, stats: Any, ids: dict[str, Any], counters: dict[str, Any]) -> int:
        def ts(r: dict) -> int:
            s = r["start"]
            return hour_of(s.timestamp() if isinstance(s, datetime) else float(s))

        series: dict[int, list[Any]] = {}
        flip = {"grid": self.brain.flipped(CONF_ST_GRID_INVERT), "batt": self.brain.flipped(CONF_ST_BATT_INVERT)}
        for idx, name in enumerate(FIELDS[:5], start=1):
            eid = ids.get(name)
            rows = stats.get(str(eid), []) if eid else []
            scale = 1.0 if name == "soc" or not eid else self._kw_scale(str(eid))
            used = False
            for r in rows:
                v = r.get("mean")
                if v is None:
                    continue
                v = float(v) * scale
                if flip.get(name):
                    v = -v
                series.setdefault(ts(r), [None] * (len(FIELDS) + 1))[idx] = round(v, DECIMALS[idx - 1])
                used = True
            cid = counters.get(name)
            if not used and cid:
                for r in stats.get(cid, []):
                    v = r.get("change")
                    if v is not None and 0 <= float(v) < 60:  # kWh in one hour; a counter reset is skipped
                        series.setdefault(ts(r), [None] * (len(FIELDS) + 1))[idx] = round(float(v), 3)
        added = 0
        for t, row in series.items():
            row[0] = t
            fill_load(row)
            have = self.rows.get(t)
            if have is None:
                self.rows[t] = row
                added += 1
            else:  # keep what was sampled live, add what only the statistics know
                for i in range(1, len(row)):
                    if have[i] is None and row[i] is not None:
                        have[i] = row[i]
        return added

    def mend_grid(self, stats: Any, pairs: dict[str, tuple[Any, Any]]) -> int:
        """Hours whose grid power was never recorded: work it out from the daily import and export counters.

        Older days can hold a grid of zero all day although the meter counted kWh. Such a day takes its grid and battery
        power from the counters; a day with real grid readings is left as it is. Returns days mended."""
        def hourly(pair: tuple[Any, Any]) -> dict[int, float]:
            sides = []
            for eid in pair:
                side: dict[int, float] = {}
                for r in stats.get(str(eid), []) if eid else []:
                    s, v = r["start"], r.get("change")
                    if v is not None and float(v) < 60:
                        side[hour_of(s.timestamp() if isinstance(s, datetime) else float(s))] = max(float(v), 0.0)
                sides.append(side)
            return {t: round(sides[0][t] - sides[1][t], 3) for t in sides[0].keys() & sides[1].keys()}

        grid, batt = hourly(pairs["grid"]), hourly(pairs["batt"])
        tz = dt_util.get_default_time_zone()
        days: dict[str, list[int]] = {}
        for t in self.rows:
            days.setdefault(datetime.fromtimestamp(t, tz).strftime("%Y-%m-%d"), []).append(t)
        mended = 0
        for hours in days.values():
            blank = all(abs(self.rows[t][3] or 0.0) < 0.05 for t in hours)
            if not blank or sum(abs(grid.get(t, 0.0)) for t in hours) < 1:
                continue
            for t in hours:
                if t in grid:
                    self.rows[t][3] = grid[t]
                if t in batt:
                    self.rows[t][4] = batt[t]
            mended += 1
        return mended

    # ---- InfluxDB ---------------------------------------------------------
    async def push_influx(self) -> None:
        """Send hours InfluxDB has not seen. v2 when an organisation is set, v1 (database = bucket) otherwise."""
        if not self.influx_on():
            return
        o = self.brain.opts
        base = str(o[CONF_INFLUX_URL]).rstrip("/")
        token, org, bucket = o.get(CONF_INFLUX_TOKEN) or "", o.get(CONF_INFLUX_ORG) or "", o[CONF_INFLUX_BUCKET]
        if org:
            url, params = f"{base}/api/v2/write", {"org": org, "bucket": bucket, "precision": "s"}
        else:
            url, params = f"{base}/write", {"db": bucket, "precision": "s"}
        headers = {"Authorization": f"Token {token}"} if token else {}
        done = hour_of(dt_util.utcnow().timestamp())  # the running hour is still changing: send it once it is over
        pending = [self.rows[t] for t in sorted(self.rows) if self._sent < t < done]
        session = async_get_clientsession(self.hass)
        try:
            for i in range(0, len(pending), INFLUX_BATCH):
                batch = pending[i : i + INFLUX_BATCH]
                body = to_lines(batch)
                if body:
                    async with session.post(url, params=params, headers=headers, data=body, timeout=aiohttp.ClientTimeout(total=30)) as resp:
                        if resp.status >= 300:
                            raise RuntimeError(f"InfluxDB answered {resp.status}: {(await resp.text())[:120]}")
                self._sent = int(batch[-1][0])
                self.influx_pushed += len(batch)
            self.influx_error = ""
        except Exception as err:
            self.influx_error = str(err)[:160]
            _LOGGER.warning("InfluxDB write failed: %s", self.influx_error)
        self._save()

    # ---- read side --------------------------------------------------------
    def status(self) -> dict[str, Any]:
        ts = sorted(self.rows)
        return {
            "hours": len(ts),
            "first": ts[0] if ts else None,
            "last": ts[-1] if ts else None,
            "days": round(len(ts) / 24, 1),
            "keep_days": self.keep_days(),
            "influx": self.influx_on(),
            "influx_error": self.influx_error,
            "influx_sent": self._sent or None,
        }

    def hour_profile(self, days: int = 60) -> list[float]:
        """Mean house load (kW) for each local hour of the day over the latest days; zeros when there is none."""
        tz = dt_util.get_default_time_zone()
        cut = hour_of(dt_util.utcnow().timestamp()) - days * 86400
        sums, counts = [0.0] * 24, [0] * 24
        for t, row in self.rows.items():
            if t >= cut and row[2] is not None:
                h = datetime.fromtimestamp(t, tz).hour
                sums[h] += row[2]
                counts[h] += 1
        return [round(sums[h] / counts[h], 4) if counts[h] else 0.0 for h in range(24)]

    def covers_days(self) -> float:
        return len(self.rows) / 24

    def daily(self, days: int = 90) -> list[dict[str, Any]]:
        rows = [self.rows[t] for t in sorted(self.rows)]
        return daily(rows, dt_util.get_default_time_zone(), max(1, min(int(days), MAX_DAYS)))
