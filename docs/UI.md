# Hearth — UI reference

How the dashboard is put together: the two frontend elements, the design system, every tab, and the shared components. Companion to `CLAUDE.md` (architecture) and `CHANGELOG.md`.

---

## 1. What renders where

Two custom elements, both served by the Hearth Home Assistant integration from `custom_components/hearth/frontend/` and cache-busted by `FRONTEND_VERSION` (`__init__.py`).

| Element | File | Used as |
|---|---|---|
| `hearth-home` | `frontend/hearth-home.js` (~3.8k lines) | The full-screen **Hearth** panel: tabs, rooms, settings hub, orb AI, all views |
| `hearth-flow-card` | `frontend/hearth-flow-card.js` | The **energy flow** card — standalone Lovelace card *and* embedded inside the panel's Energy tab (slotted side gauges) |

Both read live state from `hass`; the panel also pulls a consolidated snapshot via the `hearth/overview` WebSocket command (backend `websocket.py`).

---

## 2. Design system

**Look:** dark/light **neumorphic** (soft inset/raised shadows on a single surface), continuous rounded corners, one accent per context.

**Tokens** (CSS custom properties, light + dark variants):
- Surfaces: `--base`, `--convex`, `--concave`, `--surf`
- Shadows: `--raised-sm`, `--raised-xs`, `--sunken-sm`
- Text: `--ink`, `--muted` (`#59636b` light / `#a8b1b5` dark)
- Accent/signal: `--accent`, `--symbol`; status colours amber `#E9A23B`, red `#E26D5A`, green `#1FA67A`, blue `#5B8DEF`, purple (EV) `#9B6BD6`

**Type:** self-hosted **Inter Tight** (variable, `fonts/inter-tight-*.woff2`), system-ui fallback. Base 15.5px/1.5. Data values use `font-variant-numeric: tabular-nums` and tight tracking. Captions floored at ~11px.

**Icons:** one inline-SVG set (stroked, rounded caps), weight matched to text.

**Accessibility floor:**
- `prefers-reduced-motion` guard disables animations/particles
- Keyboard `:focus-visible` outline on buttons, inputs, selects, links, `summary`, `[role=button]`, `[tabindex]`
- Semantic light/dark via tokens; status never conveyed by colour alone (paired with text/icon)
- `aria-current=page` on the active tab; aria-labels on icon-only controls and gauges

**Units / locale:** units follow Home Assistant's unit system; dates and numbers follow the browser's English locale. All text is English in source; `T()` only fills `{name}` placeholders. F1 tab is off by default (Settings → Menu tabs).

---

## 3. Panel tabs (`hearth-home`)

Top nav is a scrollable pill row; tabs are shown/hidden by `tabVisible()` (a tab appears when its entities are configured). Registry: `pages` / `tabNames`.

| Tab | Key | Contents |
|---|---|---|
| **Home** | `home` | HoEnX summary, live power, price/mode, alerts, **How Hearth decides** (who is in charge, last decision and reason, next move, rule ladder), rooms strip, orb AI, first-run **setup card** (until core sensors set) |
| **Energy** | `energy` | Energy flow card (star layout), solar block, plan card (with **Approve**), **Your house's needs** (directly under the energy flow; use by outdoor temperature with a now-marker, 5/15/25/35 °C scenarios and a data table; shows "N of 14 days collected" until enough history), **Engine readiness** (read-only: telemetry days, load error, backtest weeks, MPC vs rules, SoC floor), bill, and a collapsible **Forecast & history** (folded on phones). Appliance **spike** line ("looks like the kettle just turned on") |
| **Weather** | `weather` | Hero (condition, °C, wind km/h), hourly + daily forecast, wind/compass, humidity |
| **Bins** | `bins` | Collection schedule per bin; Hearth waste note (landfill/recycle tip) in the empty slot |
| **SL7 / Car** | `car` | EV hero: large car image + **broken-circle SoC gauge** (270° arc, colour by level, % centre, real/est range), SoC ladder, ready-by line; KPI tiles (distance, charging spend, saved vs petrol, $/100km) with sparklines; cost/100km bars, efficiency gauge, daily driving chart |
| **Rooms** | `rooms` | Per-room entity tiles; room detail view with banner + chips |
| **Climate** | `climate` | Thermostats / climate entities |
| **Heating** | `heating` | Heating entities |
| **Security** | `security` | Locks, doors, cameras, "everything shut and locked" summary |
| **Sports** | `sports` | Cricket for the teams you follow, European football, A-League, AFL, NRL and Formula 1: live scores, fixtures, results and tables. The full race page (track status, standings, no-spoiler) appears under F1 when the **F1 Sensor** integration is installed. |
| **Settings** | `settings` | The one settings hub (see §5) |

Offline entities grey out in tiles; a stale sensor (no update 6h+) gets a "stale" badge.

---

## 4. Shared components

- **Energy flow card** (`hearth-flow-card`): star layout — home in centre, solar/grid/battery/car nodes around it, animated dots travelling each link in the real direction; side gauges for battery + EV SoC. (The dot-cloud and home-centre redesigns were tried and rolled back; star layout is current.)
- **Settings hub** (`openHub`): one dialog, categories in a left nav. A **red dot** marks a category whose entity is missing/unavailable. **Export / Import** buttons back up all options + tile prefs to JSON and restore them. Reuses the per-field entity pickers with live status.
- **Orb AI**: the ambient "vibe" orb; taps surface AI advice (via the gateway → conversation agent → rules fallback). Writes bins waste notes.
- **Alerts**: snoozable cards (low SoC, off-window import/feed-in, bill-over-budget), collapsible summary on Home.
- **Widget builder**: add/remove tiles on a view from the hub.
- **Stat tiles / KPI cards / sparklines / rings / gauges**: the reusable data-display vocabulary (neumorphic cards, tabular numerals).

---

## 5. Settings model

One hub drives everything. Categories (from `optGroups`), each a set of entity/number/choice fields:

HoEnX · Weather · Solar · today · Price now · Home battery · EV · Charge · Internet · Car · Energy flow · Energy alerts · Plan, bill & history · Bins · Orb vibe · Live power · Today's counters · EV & charger · Solar forecast · Tariff & bill · Control & limits.

Values persist to the integration options (`hearth/set_options`); tile prefs via `hearth/ui_set`. Theme + layout remembered per device. No per-widget gears — settings live only in the hub (top-bar gear).

---

## 6. Deploy / versioning

Frontend ships via HACS from `main`; `FRONTEND_VERSION` (kept in step with `manifest.json`) is the `?v=` cache-bust. A footer on the panel shows the running version and offers tap-to-refresh when a newer build is live. Deploy cycle: bump version → commit/push → HACS `update_information` + download `main` → HA restart → hard-reload the dashboard.

## Trends (0.51.3)

Energy > Analysis > Trends: year picker, monthly spend, energy use, net zero, solar utilisation, effective grid price. Gas and electricity bills come from the sensors listed under Bills in options (`hearth/bills`).
