# Hearth

A shared brain for Home Assistant, built for homes with solar, a home battery and an EV on a time-of-use electricity plan.

Hearth gives every assistant one household memory and one set of speech rules. It keeps an eye on house health and security. It also plans the battery around your tariff: a 48-hour plan, an optional Autopilot that can use a local AI model, and plain-language tips. Everything shows in a sidebar panel with a live power flow, history, plan comparison and device pages.

Nothing is tied to one brand. You pick your own entities, rates, time windows, names and photos.

## What it does

| Area | Features |
|---|---|
| Energy | Live flow (solar, grid, battery, house, EV) and the current rate with a countdown to the next change. Daily money, where today's energy went, and solar against the forecast. |
| Plan | 48-hour battery plan. It tests a set of possible plans against your tariff, your usual hourly use and the solar forecast, then keeps the cheapest. Off by default: the plan is only shown until you let Autopilot follow it. |
| Autopilot | Modes: off, advise (plan and notify) and auto. Grid top-up in the cheap window and export in the evening feed-in window. It works inside hard limits (reserve, export floor, power caps) and can ask your own conversation agent first. |
| Decision engine | On every poll Hearth runs a decision ladder (stale readings, peak guard, EV on grid, reserve, house share, no-export, then who started a running dispatch) and acts on the first rule that fits. Each decision is logged to the journal with its rule and reason, and shown on the Battery page and in `sensor.hearth_decision`. **Observe only** (on for new installs) decides and logs but sends nothing, so you can watch a day before letting Hearth control the battery. |
| Write safety | Stale readings (battery level missing, or grid and battery stuck 10 min) hand the battery back to the inverter. Automatic power changes use a 200 W deadband and a 5-minute dwell. A forced discharge never exports below the house's need or the reserve, and nothing exports while feed-in is low unless you started it. |
| House rule | On by default. Outside the cheap window the house never buys grid power. Top-ups fill enough to reach the next cheap window, exports stop at what the house still needs (even manual ones), and the planner rejects plans that break the rule. An EV may charge from the off-peak grid; while it does, Hearth runs the battery at house load so the grid feeds only the car. In peak it asks you to pause the EV. |
| EV first | While the EV charges, the battery feeds the car first and exports only enough to cover the daily supply charge. |
| Grid and storm guard | Grid outage alert, with exports, Hearth charging and the EV paused until the grid is back. Storm hold fills the battery when the weather, a warning sensor or the forecast shows a storm. An import limit slows the EV first, then the battery top-up. A Hold battery button keeps the battery at its level. Starts in shadow mode. |
| History | 7/14/30-day energy, money, self-sufficiency, battery cycling, rate-period split, a typical day, and how other retailers' plans would have priced your real usage. |
| Devices | Battery control (manual, timers, advise, Autopilot) and your inverter's own settings, found on its device. EV and charger pages show whatever your car and charger integrations expose. The EV page runs its own charging logic: charge in the cheap window, never from the grid in peak, stop at target, with observe and control modes. EV modes: cheapest tariff, solar only, prefer solar, and ready by a time. |
| Memory and voice | Household facts, reminders and watches, with quiet hours, banned words and repeat suppression. Replies go to the room where someone last spoke. Urgent alerts are pushed to your phone, and the same notification is never pushed twice within 12 hours. |
| House | Safety sensors (smoke, CO, water), offline devices, night watch, a security sweep, doorbell snapshots described by your AI Task entity, parcels, motion lights, heating pre-warm, learned routines and briefings. |
| Assistant | Chat in the panel with any conversation agent. Tools for assistants: remember, recall, remind, energy status, run routine, security check, look at a camera. |

## Install

1. In HACS, open **Custom repositories** and add `https://github.com/ajit-thapa/hearth-public` as an **Integration**.
2. Install **Hearth** and restart Home Assistant.
3. Go to **Settings > Devices & services > Add integration > Hearth**.
4. Setup looks through your entities and shows what it found: battery, solar, grid, EV, charger, prices, speakers and more. Start with that, or step through each settings page with it filled in. Every page can be skipped.
5. Open **Hearth** in the sidebar. It has one menu. Energy has one row of views: Today, Live, Plan, History, Analysis, Battery, Car and Charger.
6. To let a voice assistant use Hearth's tools, turn on **Hearth** under *Control Home Assistant* in that assistant's settings.

New installs start in **observe only**: Hearth decides and logs, and sends nothing to the battery or car until you turn it off. The step-by-step guide is in [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md), and common questions are in [docs/FAQ.md](docs/FAQ.md).

## Setting it up

Everything is optional. Setup finds what it can and asks four pages: Sensors, Battery and EV, Tariff type and Tariff. Each sensor is picked once and every screen, tile and feature uses it. Change any of it later under **Settings > Devices & services > Hearth > Configure**.

| Settings page | What it holds |
|---|---|
| Sensors | Live power for solar, grid, battery, house and charger; battery and car levels, the car plug and the solar forecast. Daily counters and sign flips sit under More settings. |
| Battery and EV | Battery control entities, capacity and reserve, and how Hearth starts and stops car charging. |
| Tariff | Flat, time of use or live price; rates, windows, peak days and seasons. |
| Automation | Autopilot, live price rules (for plans such as Amber), and grid, storm and solar EV. |
| Assistant | Voice and rules, AI gateway, briefings, and house, cameras and learning. |
| Names and photos | Names for the battery, car, charger and plan, photos and extra house and bill sensors. |

The dashboard's own settings (the cog on the Home panel) only change how tiles look. They show the setup's sensors and link back here.

Battery control is limited to one battery: a dispatch mode select with a power number, a duration number, a charge target, a discharge target and a stop button. Many local battery integrations expose these.

Energy actions are off by default, Autopilot starts in advise mode, and live price rules and the grid guard start in shadow mode. If your own automations already top up or export, add them under **Names and photos** so they show under Devices, and turn them off before you let Hearth act, or both will drive the battery.

## Privacy

Hearth runs inside Home Assistant and sends no data anywhere unless you set it up to: the AI gateway you choose, InfluxDB, the optional Hearth Cloud web app, your phone notifications, and your own speakers. Photos and memory stay under `<config>/hearth/` and in Home Assistant's storage. Details are in [docs/PRIVACY.md](docs/PRIVACY.md).

The `cloud/` folder holds Hearth Cloud, an optional web dashboard and backend that you host yourself (Supabase and Railway). It is not part of the integration and HACS does not install it; see [cloud/README.md](cloud/README.md).

## AI gateway (built in)

Hearth can talk directly to any OpenAI-compatible server: [OmniRoute](https://github.com/diegosouzapw/OmniRoute), LiteLLM, Ollama, vLLM, LM Studio, or anything else that exposes `/v1`. You don't need a separate integration.

**Hearth options → AI gateway**

| Gateway | Base URL | API key |
|---|---|---|
| OmniRoute | `http://<host>:20128/v1` | Dashboard → Endpoints |
| LiteLLM | `http://<host>:4000/v1` | master or virtual key |
| Ollama | `http://<host>:11434/v1` | empty |
| vLLM | `http://<host>:8000/v1` | `--api-key`, if set |
| LM Studio | `http://<host>:1234/v1` | empty |

The URL is checked before it is saved, and a missing `/v1` is found for you. Once it is set, Hearth adds:

- **`conversation.hearth_assistant`**: an Assist agent with Home Assistant's own tools plus Hearth's memory, energy and safety tools. It streams replies, and its tool calls work with local servers.
- **`ai_task.hearth_ai_task`**: used for camera looks and structured data. For JSON replies it tries strict `json_schema` first, then JSON mode, then the schema in the prompt.

Hearth's own assistant, chat panel, briefings and camera looks then use these, unless you pick another agent or AI Task entity. The model fields list what `/models` returns. You can also type any id or OmniRoute combo, such as `auto`, `auto/fast` or `provider/model`. Set **AI task model** to a vision model if you use cameras.

## Tariff model

- The cheap (shoulder) window, peak window and both feed-in windows are whole hours you set.
- Peak can apply on weekdays except public holidays, on all weekdays, or every day. Holidays come from a calendar entity (for example one of the Holidays integration's calendars).
- The peak rate switches between high and low season by month.
- Anything outside the cheap and peak windows is off-peak.
- **Compare plans** lets you enter other retailers' offers as hour bands and replays your real hourly usage against them.

## Services

`hearth.say`, `ask`, `remember`, `recall`, `forget`, `remind`, `cancel_reminder`, `watch`, `unwatch`, `briefing`, `hush`, `run_checks`, `energy_action` (`topup`, `export`, `stop`; `force` skips the checks), `save_routine`, `delete_routine`, `run_routine`, `accept_suggestion`, `dismiss_suggestion`, `add_motion_light`, `remove_motion_light`, `add_heating`, `remove_heating`, `security_check`, `look`, `set_spot`, `parcels_collected`, `weekly_report`, `backup`, `restore`, `autopilot_decide`, `hold_battery`.

## Sensors

Tariff period, import and feed-in rate, next period and change, export needed to cover the daily charge, solar shortfall, solar day, battery and EV storage, energy summary, battery plan, Autopilot, memories, last spoken, likely room, house health issues, routine suggestions, visitors, parcels, security issues and last event.

## Upgrading from 0.20 or earlier

Earlier versions shipped with one home's entities as defaults. On the first start of 0.21, those values are copied into your options wherever you hadn't set your own, so nothing changes. From then on, every value lives in your own options.

## Development

```
pip install -r requirements_test.txt
pytest -q
```

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems as [SECURITY.md](SECURITY.md) says.

MIT licensed.

## Upgrading from AmpX

Hearth was called AmpX until 0.86. Update through HACS and restart, then add **Hearth** in Settings > Devices & services: it adopts the old install (settings, stored data, photos, devices; entities become `hearth_*`) and removes the old entry. Afterwards delete the leftover `custom_components/ampx` folder and restart once more. `ampx.*` services and `custom:ampx-*` cards keep working for now; entity ids and event names (`ampx_spoken` is now `hearth_spoken`) changed, so update automations that use them.
