# Hearth — logic & backend reference

How the "brain" works: the poll loop, the module map, the feature pattern, the decision/AI chains. Companion to `docs/UI.md` (frontend) and `CLAUDE.md` (architecture).

Backend is the Python integration under `custom_components/hearth/`. Pure-logic modules are unit-tested (`tests/`, TDD, no HA imports).

---

## 1. Data flow

```
APScheduler (every POLL_INTERVAL ~15s)
   → runtime.poll_all()
       → fetch prices / tariff period        (tariff.py)
       → read device state from hass          (energy.py, sealion7.py …)
       → run each feature.start()/snapshot()  (runtime.features)
       → evaluate decisions                   (autopilot.py, planner.py)
       → build the consolidated snapshot      (energy.py + feature snapshots)
   → written to the Hearth sensors / served over WS (hearth/overview)
   → frontend (hearth-home, hearth-flow-card) renders it
```

Everything the panel shows comes from one `hearth/overview` snapshot plus live `hass` state. Control flows the other way via `hearth/action` / `hearth/set_options` WebSocket commands (`websocket.py`).

---

## 2. The brain (`runtime.py`)

Holds the shared state and the `features` registry. Each **feature** is a class with the same shape:

```
name            unique key
load(data)      restore persisted state
dump() -> data  state to persist
start(...)      run once per poll (compute, act)
snapshot()      dict merged into the overview
```

Register a new feature in `runtime.features` and in `__init__`. Current features include Solar, the EV feature (`sealion7_feature.py`), and the other domain modules below.

---

## 3. Module map

**Energy & money**
- `tariff.py` — plan periods (peak/shoulder/off-peak, FiT), current rate, windows, seasons
- `energy.py` — the energy snapshot: PV (corrected), battery, grid, load, budget, runtime; summary string
- `planner.py` — 48h half-hourly plan rows (self-use / export / top-up), cost vs baseline, savings
- `optimizer_lp.py` — exact HiGHS schedule, shadow only (not used for dispatch); `probe()` installs and checks the solver
- `optimizer.py` — built-in optimiser (option `mpc_enabled`, off by default). Dynamic programming over stored energy finds the cheapest charge and discharge path for the tariff, load and solar forecast, then turns it into the same top-up / floor / start plan the rules use, so the autopilot dispatches it through the same guards. It is checked against the rules plans on the same forecast and never picks a dearer one. Pure Python, no solver to install. If it raises, the rules plan is used.
- `autopilot.py` + `autopilot_rules.py` — decisions (export/top-up windows); respects observe-only and whether Hearth (vs the inverter) is the engine
- `solar.py` (pure) + `solar_feature.py` — self-tuning solar forecast: median(actual/forecast) scale factor, blend of Solcast + Helios, accuracy (MAPE); seeded from recorder history via `hearth/solar_seed`

**Car (SL7)**
- `car.py` — EV stats: efficiency (kWh/100km), cost/100km, cumulative vs petrol, drain
- `ev_plan.py` (pure) — `cheapest_window(...)`: pick the cheapest whole hours before a ready-by deadline
- `sealion7.py` / `sealion7_feature.py` — EV charge state, target/min SoC, ready-by plan, solar modes

**AI**
- `gateway.py`, `gateway_entity.py`, `gateway_llm.py`, `llm_api.py` — the AI gateway (OpenRouter free models; HTTP-Referer; cheap `/key` health probe)
- `conversation.py` — the Hearth conversation agent (tools: assist + hearth)
- `advisor.py` — tips; `orb.py` — ambient "vibe" + bins waste note. Fallback chain: **gateway → conversation agent → rules**
- `ai_task.py` — background AI tasks

**Home**
- `household.py` — bins schedule, appliances, whole-home power **spike** naming (`appliances.py`, pure)
- `appliances.py` (pure) — `guess_spike(delta_kw)`: name a step-up in home power from typical draw bands
- `heating.py`, `motion_lights.py`, `security.py`, `visitors.py` — domain features
- `learning.py` — routine + chain detection, suggestion queue (pattern memory)
- `alerts.py` — low SoC, off-window import/feed-in, bill-over-budget
- `briefing.py` — morning/evening briefings; `speech.py` — spoken summaries

**Platform / plumbing**
- `__init__.py` — setup, `FRONTEND_VERSION`; `const.py` — config keys + defaults; `config_flow.py` — options flow (categories)
- `sensor.py` — the Hearth entities; `services.py` — HA services; `websocket.py` — `hearth/*` commands
- `feature.py` — base class; `gate.py` — rate/permission gates; `ladder.py` — decision ladder keys
- `journal.py` + `timeline.py` — decision/event logs; `memory.py` — persisted store; `backup.py` — JSON backups; `migrate.py` — schema migrations
- `analysis.py` (pure) — shared numeric helpers
- `dashboard.py` — Hearth tile settings (flatten/unflatten) exposed as integration options
- `safety.py` — safety checks

---

## 4. Decision & control model

- **observe_only**: when true, decisions are logged as advice; no device writes.
- **engine**: when the inverter runs the battery (`decision_engine = inverter`, `face()` true), Hearth advises only. When Hearth is the engine and observe is off, it acts.
- `hearth/action` supports advice actions (`autopilot_export` → log) and real actions (`manual_export` → enact, blocked under an external engine). The panel's plan **Approve** button picks the right one from `control.face` / `control.observe`.

Irreversible/control paths always respect these flags — they never flip a safety setting on their own.

---

## 5. Backend routes / WS

HTTP (`main`/integration): `/api/health`, `/api/refresh`, `/api/control`, `/api/test-device`, `/api/advisor`.
WebSocket (`websocket.py`): `hearth/overview` (full snapshot), `hearth/action`, `hearth/set_options`, `hearth/ui_set`, `hearth/solar_seed`, and the control options.

---

## 6. Tests

Pure modules are TDD'd in `tests/` (e.g. `test_appliances.py`, `test_ev_plan.py`, `test_household.py`, solar scale tests). Run `python -m pytest -q`. Keep new logic in a pure module with HA-free tests, then wire it into a feature.

## Readiness and backtest (P1)

- `backtest.py` replays each stored day (house kWh from the nightly record, actual and forecast solar from `solar.days`) over 48 h from a fixed 50% charge. Strategies: self-use, rules (today's planner deciding from forecast, scored on the actuals), oracle (hindsight best of the plans searched), and the built-in optimiser (`optimizer.backtest_strategy`), deciding from forecast and scored on the actuals. Figures compare strategies; they are not a bill.
- `readiness.py` is the gate: 90 days of telemetry, load error ≤ 15%, 8 backtest weeks, MPC beating rules by ≥ 10%, zero SoC-floor breaches. A missing number is a blocker. States: `not_ready`, `ready`, `soaking`, `promoted` (the last two arrive with P2.5).
- `Readiness` feature re-runs the backtest nightly at 03:30; `sensor.hearth_mpc_readiness` and `hearth/readiness` expose the result. Nothing here controls the battery.

## Tariffs and EV control (0.55.0)

- `tariff.Plan.kind` is `tou` or `flat`. A flat plan has one import and one feed-in rate, and every hour is the cheap period, so no hour is penalised.
- `tariff.Dynamic` reads live price intervals (`parse_prices`, Amber `forecasts` or a `forecast`/`prices` list). A slot at or under `price_cheap` is the cheap period, at or over `price_peak` is peak. Hours with no price use the time-of-use plan. Its `plan.fit_evening_window` moves to the best feed-in window (`best_window`), so the rules planner exports when it pays most.
- `EnergyManager.tariff_now()` returns the dynamic tariff when the type is `dynamic` and prices are live, otherwise the fixed plan. Readiness replays and `house_needs` still use the fixed plan.
- `ev_control.pick_method` chooses how to start and stop charging: switch, buttons, current, plug or timer. `calls()` builds the service calls. `Session` is a charge timer: it stops at the end time or at the target %, and the automatic EV plan waits while it runs. Observe mode blocks writes; timer-only mode only notifies.
- WS `hearth/ev_timer` (start, stop, status) drives the clock card on the car page.

## Live price rules (0.57.0)

- `price_rules.py` (pure): `decide(Now, rules, Settings, active)` returns one battery decision (first match, the owner's rules before the built-ins `spike`, `negative`, `curtail`) and every matching load decision. `should_end` holds a rule's dispatch one price interval (300 s). `replay` scores rules against self-consumption on past slots; `to_slots` builds the slots from price history, the hour-of-day load shape and daily solar.
- `price_rules_feature.py`: listens to the live price sensors (debounced 5 s) and runs every minute. Modes: off, shadow (log only), auto. Dispatch goes through `energy.start_export` / `start_topup` / `stop` with source `price_rule`; curtail sets the export-limit number to 0 and restores the saved value.
- Ladder: `price_rule` is a dispatch source. Reserve, the house rule and peak grid charging still stop it; the low-feed-in export cap does not, because the rule exports on the live price.
- WS: `hearth/price_rules` (state), `hearth/price_rules_save` (admin; cleans and stores the rules), `hearth/price_rules_replay` (recorded prices from the recorder, 1–60 days).
- Options: `price_rules_mode`, `price_spike_c`, `price_negative_charge`, `price_curtail_negative`, `price_charge_to`, `export_limit_entity`, `price_rules`.

## Grid and storm guard, EV modes (0.59.0)

- `powerguard.py` (pure): `grid_down(state, unit, device_class)` (None when unknown), `storm(weather, warning)`, `spare_kw`, `ev_amps(mode, spare, Charger)`, `import_cap(limit, grid, ...)` returns a `Trim` (EV first, then the battery top-up), `Hysteresis` holds a condition before it counts.
- `powerguard_feature.py`: runs every 30 s and on grid status changes. Modes off, shadow, auto (off in face mode). Outage (held 20 s) alerts always; in auto with `outage_pause` it stops exports, Hearth charges and the EV. Storm hold tops up with source `storm`; the owner's hold uses source `hold_soc` at 1 kW to the current level. `blocks(source, export)` is asked by `energy.start_topup` / `start_export`: exports wait during an outage, other sources wait during a storm or hold dispatch, manual always goes.
- EV (`sealion7_feature.py`): `ev_mode` tariff, solar, prefer_solar, ready_by. Solar modes set amps through the current route once a minute, after spare solar holds 3 min. Ready by charges in the hours `ev_plan.cheapest_window` picks. An outage or an import cap of 0 turns a start into a hold.
- WS: `hearth/guard` (state), `hearth/guard_set` (admin: hold, minutes, mode, ev_mode). Service `hearth.hold_battery`.
- Options: `guard_mode`, `grid_status`, `outage_pause`, `storm_hold`, `storm_target`, `storm_warning`, `import_limit_kw`, `ev_mode`, `ev_volts`, `ev_phases`, `ev_min_amps`, `ev_max_amps`.
