# Hearth requirements

What Hearth is built to do, and where each piece lives.

Status key: **built** (in the code with tests) · **owner** (needs an action only the person running it can take).

## 1. Purpose

Native Home Assistant custom integration, domain `hearth`, panel served at
`/hearth_static/hearth-app.js` (the Home panel, with one menu). One brain for a home with solar, a home battery and an EV on a
time-of-use plan: minimise the bill, protect the hardware, and explain every decision.

## 2. The home it runs

| Hardware | Entities |
|---|---|
| Inverter and PV | studio PV, grid, battery power (sign flip per source) |
| Home battery with local control | SOC, dispatch mode, power, duration, charge/discharge target SOC, stop button |
| EV charger (read-only is fine) | charger power, EV draw |
| EV or plug-in hybrid | battery level, plug, power, voltage, current, pure/total range, fuel |
| Time-of-use plan, holiday calendar | tariff rates and windows, a holiday calendar entity |
| Solar forecast (one or two providers) | PV forecast today/tomorrow |

Nothing is hard-wired: entities, rates, windows, names and photos are all options. New installs start
blank.

## 3. Hard rules — built

- House never buys grid power outside the cheap window. Exports stop at the house's share; an off-peak
  EV charges from the grid while the battery covers only the house. (`ladder.py`: `house_rule`, `ev_grid`.)
- The EV never charges from the grid in peak, even below its minimum SOC (the car has fuel). (`sealion7.py`.)
- Evening export only above the floor (30% default), raised for overnight need by `autopilot_rules.py`;
  a forced export also stops at the reserve. (`ladder.py`: `reserve`, `export_cap`.)
- No keys or tokens in the code or the frontend. The AI provider key is entered by the owner in HA. **owner**

## 4. Tariff — built

Rates and windows are options (`tariff.Plan`), for example a cheap midday window and an evening peak on
business days (holidays excluded), off-peak otherwise; with a higher evening feed-in. `export_pays` is true only
while feed-in is at the plan's best, so nothing is exported at a low feed-in unless the owner starts it.

## 5. Decision ladder — built

`ladder.evaluate` returns the first matching rule with an action and a reason. Order:

1. **stale** — battery level missing, or grid and battery readings stuck, for 10 min: hand the battery back
   to the inverter. Only for a dispatch Hearth started, or any dispatch while Hearth runs the battery.
2. **peak_guard** — peak rate: never charge the battery from the grid; pause an EV the battery can't carry.
3. **ev_grid** — EV on the off-peak grid, nothing to spare: battery covers only the house.
4. **reserve** / **house_rule** / **export_cap** — floors on a forced discharge: the reserve, the house's
   share until the cheap window, and no export while feed-in is low.
5. **manual / plan / autopilot / storm / hold_soc** — a running dispatch, named by who started it.
6. **self_consumption** — nothing above applies.

At a tariff window edge, timers and Autopilot get two minutes to stop their own dispatch before the
peak-charge guard or the export cap steps in. Every verdict carries a rule name and reason and is logged
to the journal (`journal.py`) when it changes; `sensor.hearth_decision` exposes the latest.

## 6. Write safety — built

From the EnergyWizard review. In `safety.py`, applied in `energy.py`:

- **Freeze watch**: a reading missing or stuck for 10 min is not trusted (rule 1 above).
- **Command gate**: 200 W deadband and a 5 min dwell on automatic power changes. A change that keeps the
  house off the grid, or a new situation, skips the dwell.
- **No-export cap**: a discharge covers the house's need, not full power.
- **Observe mode**: the single write gate `_set` sends nothing. Default on for new installs; the schema 3
  upgrade turns it off for existing installs so they keep controlling the battery.

## 7. EV charging — built

Standalone pure module (`sealion7.py`, named after the first car it ran on) plus HA feature (`sealion7_feature.py`), every 60 s. Order:
unplugged, no reading, at target, peak pause, below minimum, cheap window, wait. Cheap and peak windows
follow the tariff (and its peak days) unless set for the car. Observe by default; control mode presses
start/stop with a 5 min cooldown, and nothing while Hermes is the engine or Hearth is in observe mode.
Warns when the car's own schedule is on; alerts on slow charging after 5 min.

EV charging modes: **tariff** (the order above), **solar only** (charge amps follow spare solar; stop
below the charger's minimum after 3 min), **prefer solar** (spare solar, never below the minimum outside
peak), **ready by** (charge in the cheapest hours before the ready hour). Solar modes set amps only on the
charge-current route, at most once a minute.

## 7a. Grid and storm guard — built

Pure module (`powerguard.py`) plus HA feature (`powerguard_feature.py`), every 30 s and on grid status
changes. Shadow by default (shows and logs); auto acts. Off in face mode.
- **Grid outage**: grid status off, a problem sensor on, voltage under 100 V or a down word, held 20 s.
  Alerts even in shadow. In auto with pause on: stops exports, Hearth charges and the EV, and blocks new
  exports until the grid is back. Unknown status is never an outage.
- **Storm hold**: stormy weather, a storm warning sensor, or the hourly forecast in the next 6 h. Fills the
  battery to the storm target (100% default), outside peak. Ends 60 min after the last stormy reading.
- **Import limit**: a cap on grid import (kW, 0 = off). Over the cap for 30 s, the EV gives way first (to
  its minimum, then stops), then the battery top-up. Kept 10 min.
- **Hold battery**: the owner's button or `hearth.hold_battery` keeps the battery at its level for a time;
  works in shadow too. Ends on an outage or when the time is up.

## 8. Engine — built

`decision_engine` option: `hearth` (the ladder) or `hermes` (external agent; Hearth only watches the house
rule and shows Hermes's decisions). Shown and switchable in the panel.

## 9. UI — built

Panel `hearth-app.js` shows only the Home panel (`hearth-home.js`, Hearth), so there is one menu. Its Energy page has one row of views: Today (its own), then Live, Plan, History, Analysis, Battery, Car and Charger (Energy Studio inside it, themed by Hearth, with no tabs of its own).
Energy Studio `hearth-studio.js`: Now (live flow), Energy (today, tariff, bill, history), Devices (Battery, EV,
EV, Charger, All), House, Assistant. Battery view adds the Observe-only toggle and the Decision
journal. Every control saves through `hearth/set_options`, validated in `websocket.CONTROL_OPTIONS`.

## 10. Notifications — built / owner

Push, daily summary, peak-import watch, battery-temperature alert are built. The AI advisor and briefing
need an AI provider configured in HA. **owner**

## 11. Engineering rules — built

Pure logic modules (`safety.py`, `ladder.py`, `sealion7.py`, `tariff.py`) have no HA imports and are unit
tested. Features follow load/start/stop/dump. Panel writes are validated at the websocket boundary. Branch
per change; merge to `main` only on the owner's say.
