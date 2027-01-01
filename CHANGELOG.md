# Hearth — changelog

## 0.120.2

- Fix: a small top-up (under 1.5 kWh) is no longer skipped when the battery would otherwise miss 100% by 17:00.

## 0.120.1

- Fix: the grid top-up plan uses your battery's real charge speed (both inverters together) instead of the 5 kW setting, also right after a restart. Autopilot still commands its own setting.

## 0.120.0

- Fix: with the car charging, Hearth could say the sun would fill the battery by 17:00 while its own forecast fell short. The car is now counted, so it plans the grid top-up it needs inside the cheap window, and the stop message waits for the right level.
- Fix: it only promises a full battery when the forecast reaches one. Otherwise it gives the level it expects.
- Fix: opening Energy > Plan first thing could stop the page loading.
- Fix: Sports said "No match for in the next few days" when no teams were followed.
- Fix: Home Assistant no longer logs an error about the old ampx name at start-up.
- Change: the dog always shows the battery level and what the battery plan needs. Tap it to make it run.
- Change: larger date on phones, a larger tap area on the small arrows, and labels for screen readers on the price rule form.

## 0.119.1

- Fix: the dog no longer sits in a dark purple box. It sits on the page's own background, in light and dark.

## 0.119.0

- Change: the cocker spaniel is now furry and golden, with long curly ears, a white chest and big brown eyes. The neon stays in its card, and its collar keeps the price colour.
- New: it runs as a furry dog too, with its ears and tail flying.

## 0.118.0

- Change: the cocker spaniel is redrawn, with a whole sitting body, long curly ears and a wagging tail.
- New: its eyes follow your finger or pointer, and it gallops on jointed legs with its ears flying.
- Fix: its ears no longer cover its eyes when it is tired or worried.

## 0.117.0

- Change: the Home orb is back as before.
- New: a neon cocker spaniel beside the orb (below it on a phone). Tap it, or let the battery start charging, and it runs and says what the home needs.
- Change: the clock chart moved from Home to Energy > Today.

## 0.116.0

- New: the Home orb is now a cocker spaniel. Its face follows the home (thriving, happy, calm, tired, worried, asleep, alert) and its collar takes the price colour. Tap it as before.

## 0.115.1

- Fix: hearth.db "database is locked" during the nightly self-review.

## 0.115.0

- New: Solar week on Home and Energy: forecast for the next days, the cloudy case, what is still to come today, and which days the sun alone can fill the battery. Reads Solcast by itself; nothing to switch on.

## 0.114.0

- Change: Home and the wall screen are calmer: no decorative rings, glows or idle orb animation, flat chores and chips, bigger tap buttons, line-icon star.

## 0.113.1

- Change: clock colours are calmer. Green = cheap or charging, grey = normal, coral = expensive or selling, gold = sun. No more purple and pink.

## 0.113.0

- New: Chores & stars. Write the chores once in Settings > Chores & stars, with days in brackets if needed, such as "Make bed, Pack bag (Mon-Fri), Dishwasher". They reset each day, stars each Monday.
- New: Tick a chore with an NFC tag or a button: name it in Home Assistant the same as the chore. Nothing to link in Hearth.
- New: Chores show on the home page and the wall screen. Ticking on the wall needs no PIN; undoing is done in the panel.
- New: Running the dishwasher, washer or dryer ticks itself when the machine finishes, and says when there is solar to spare.
- New: Phone message when the weekly star goal is reached, with the reward.
- Fix: The ambient clock no longer touches the picture beside it on small tablets.

## 0.112.0

- New: Wall screen (open Hearth with ?ambient): photos from a Home Assistant media folder take turns with the live flow, a minute each, and rest during the night dim hours.
- New: Wall screen PIN (4 to 8 digits, Settings > Ambient screen). A child lock for the shared screen only; phones and computers just wake.
- New: Ambient screen shows the price now, home battery, next event and bills due today or tomorrow (by name, no amounts). Each can be hidden.
- New: Bills coming up on Energy > Today. Found in any Home Assistant calendar or dated to-do item, with totals for 7 and 30 days.
- New: Phone reminder at 18:45 the evening before a bill is due.
- Fix: The live flow no longer runs off the bottom of the ambient screen on small tablets.

## 0.111.6

- Change: Phone notifications now start with an emoji for their topic: ⚡ energy, 🩺 health, 🤖 autopilot, 🔋 battery, 🚗 EV, 🗓️ routines, 💡 suggestions, 🗑️ bins, 🧺 appliances, 🏠 other.

## 0.111.5

- Change: History, Analysis and Devices pages have more room: wider gaps between cards, more padding inside cards, roomier stat tiles, rows and day strips, and clearer spacing around headings.
- Change: Plan page: the clock now shows the battery the plan expects as a thin violet ring (further out is fuller), with a "Battery" toggle in the legend.
- New: Plan page: chips under the clock for the battery now (level and charging, draining or idle), the level expected by 17:00, today's solar forecast and the next rate change.
- Change: Plan page: removed the "Today's rates" chart, the "Next change" card and the "Rate windows" card. Rates and the next change are in the clock and the chips.

## 0.111.4

- Change: The "Plan · next 24 h" card (clock, skyline, rate strip) moved from Energy > Today to Energy > Plan.
- Change: The plan clock opens on now each time the Plan view is shown.

## 0.111.3

- New: Live battery notification. One quiet phone notification, rebuilt from the sensors (solar, grid, battery, house load): says where the battery charges from, how fast, hours to full, or that it is low and idle or draining. Updates in place when the story changes, clears when the battery is fine.
- Fix: Low-battery alert checks live flows. If the battery is already charging it says where from (solar, grid or both) and how long to target, not "Charge now". Idle battery still gets the charge advice.
- Fix: Device batteries alert says "Charge them soon" (no battery replacement wording).

## 0.111.2

- Fix: The battery power limit now also counts the fastest discharge seen, because the two inverters do the same power both ways. Plans and notifications show 9.3 kW instead of the stored 5 kW.

## 0.111.1

- Fix: Charge plans and notifications no longer cap at 5 kW when the inverter is the brain. The limit follows the fastest battery charge Hearth has seen (9.3 kW combined here), never below the setting.

## 0.111.0

- New: Hearth reviews itself every night from its own database. It scores each plan by how close its expected battery charge was to what happened, checks whether the battery was full by 17:00 on the last 14 days, counts how often each rule was actually carried out, and watches its own faults (database, Appwrite). Findings become plain lessons, told once each; the overview carries them as `improve`.
- Change: it only writes scores and text. It changes no setting, sends no battery or car command and never touches code; the solar correction and battery calibration keep adjusting themselves as before.

## 0.110.1

- Fix: Appwrite tables with decimal columns were refused; Hearth now uses the column type the server accepts.

## 0.110.0

- New: Hearth's whole database now lives in Appwrite too. Once Appwrite is connected, Hearth makes a database called hearth there and keeps its tables (readings, plans, decisions, events, tariffs, settings without keys, rules, memories) in step every five minutes. History goes up by itself over a few hours; nothing to press or type.
- New: hearth.db now logs the hourly statistics of every Home Assistant sensor that has them (up to 400, six months back on the first pass). Appwrite gets them as one row per sensor per day.
- Change: the Appwrite status shows how many tables exist, rows sent and the last fault, such as a key that lacks databases.write.

## 0.109.1

- Fix: Rates now set themselves a few minutes after a start, not twenty.

## 0.109.0

- New: Rates keep themselves right. Hearth reads the peak rate and daily supply charge from your retailer's own sensors and follows them when the bill changes.
- New: A price still at Hearth's example is filled from the newest backup, or from the copy in Appwrite, with no button to press.
- Change: The orb now says when it set rates and where it got them from.

## 0.108.0

- Fix: The battery plan no longer shows a big false house load in the evening when the daily meter corrects itself.
- Fix: Grid charging counted for the plan review survives a restart.
- Fix: Older days whose grid power was never recorded are worked out from the daily import and export meters.
- New: Orb names single prices that are still Hearth's examples, such as the peak rate or the daily supply charge.

## 0.107.0

- New: nightly copy to Appwrite, off until you turn it on. It holds your settings, rules, memories and energy history, and never your keys
- New: copies go into a private bucket Hearth makes itself. The last 14 are kept, and Hearth refuses a bucket that other people can open
- New: Copy now and Restore buttons in Hearth settings > Appwrite. Restore checks the whole copy first and saves a local backup before it changes anything
- New: a missed or failed copy is tried again every hour, and the orb tells you after three days without one

## 0.106.0

- New: connect Hearth to an Appwrite server, under Configure > Assistant > Appwrite. The connection is tried before it is saved
- New: Check connection button in Hearth settings > Appwrite. It says what is wrong: address, certificate, project ID, API key or missing permission
- New: the API key is only entered in Home Assistant, never shown on the panel, and left out of backups, the database and diagnostics. It is never sent over plain http outside your home, or to an address the server redirects to

## 0.105.0

- New: Hearth keeps its data in one database, `hearth.db`, beside the older files. It still reads from the older files, so nothing you see changes yet
- New: readings every five minutes are kept for two years and hourly ones for good
- New: a changed rate starts from today and past days keep the price they had. Example rates are never stored as your tariff
- New: each sensor, battery pack, plan, decision, alert and setting change has its own record
- New: the database is copied every night, and a damaged file is replaced by that copy and kept aside
- New: the orb shows whether the database agrees with the older files
- New: lost rates are looked up in Hearth and AmpX backup files first, daily supply charge included
- Fix: keys and tokens are no longer written to Hearth's backup files, and are removed from the ones already there
- Change: Hearth Cloud is paused; nothing at home uses it

## 0.104.0

- New: the orb looks after its own system. It checks every integration, every link in Hearth, dashboards, automations, scripts and the voice assistant, and every setting, every 15 minutes
- New: a dead solar, grid, battery power or battery level sensor is covered by another sensor that has proven to read the same, and given back when the real one returns
- New: an integration Hearth uses that goes silent is reloaded up to three times with longer waits. Hubs that carry the whole house (MQTT, Zigbee, Z-Wave, Matter and others) are never reloaded
- New: one-tap fixes on the orb for wrong rates, lost settings, broken dashboard links (with undo) and a voice assistant that lost its brain. Broken automations are listed with the entity to use instead
- New: Hearth notices when it is still using its example rates, and offers the old ones it finds in your price history
- New: a daily copy of your settings, without passwords or keys, so a setup is entered once and can be put back
- New: one phone message for new faults and one when a reported fault clears
- Change: the car's charge target, the good internet speed and the import price are each set in one place and used everywhere

## 0.103.0

- Change: Energy > Today opens with alerts, then the energy flow at full width.
- Change: the price, home battery and EV panel beside the flow is gone. Those details are on the Battery and car tabs and in the plan.
- New: the grid in the energy flow shows the price while power moves: the buy or feed-in rate, and what it costs or earns per hour.
- Change: alerts are one card with what to do first. Warnings lead, two are shown, the rest fold, and hidden alerts can be brought back.
- New: the alert card says when a planned grid charge is due.
- Fix: the glow round the orbs was cut off at the edge of the picture.

## 0.102.0

- New: Sports tab in place of F1. Cricket for Nepal and Australia, the Big Bash and world events; Champions League, Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Europa League and A-League; AFL, NRL and Formula 1. Live scores, fixtures, results and league tables.
- New: "For you" page on the Sports tab with what is worth watching and the teams you follow, which you can edit.
- New: Plan against actual card on the Battery tab. Each morning's forecast is compared with the battery when feed-in starts, per pack, with a score.
- New: on phones the menu floats at the bottom. It slides away while you scroll down and never covers the end of a page.
- Change: the full F1 race page now lives under Sports > F1 when the F1 Sensor integration is installed.

## 0.101.0

- Change: more room on every tab except Home: wider gaps and padding, small text raised to about 12px, and buttons at least 40px tall.
- Change: Settings cards and thermostats use one column on phones, with a full-size thermostat dial and buttons.
- Fix: the thermostat + button was cut off on narrow screens.
- Fix: the 10% and 30% range labels overlapped on the car page.
- Fix: Car and Battery had no icon in the Menu tabs list.
- Fix: "Approve plan" and the Energy intro text touched their neighbours.

## 0.100.0

- New: home battery card at the top of the Battery tab: total charge, kWh left, usable energy, reserve, room to full and live power.
- New: each pack (host and follower) has its own named card below it, with its charge, kWh left, usable energy, room to full and when it fills.
- New: name the packs under Battery setup.
- Change: Battery setup and the pack levels moved from the "Full by" card to the home battery card.

## 0.99.0

- New: the charge plan models batteries split into packs with their own inverter (for example 30 kWh host and 20 kWh follower). When the small pack is full, only the other inverter still charges, so the plan starts earlier or charges harder.
- New: the "Full by" card shows each pack's level and when it fills. Host and follower charge sensors are found by name, or can be set.
- New: Battery setup on that card: total charge rate, usual grid charge power, pack sizes and pack sensors.

## 0.98.0

- New: Charge plan. Hearth works out the grid charge needed to be full when the evening feed-in window opens: time needed, latest safe start, charge power, cost, and the level to stop at so the afternoon sun still has room.
- New: phone messages "Start charging now" and "Stop now, the sun does the rest", plus a warning in the afternoon if the battery won't be full in time.
- New: "Full by" card on the Battery tab, and a Charge plan sensor for automations and dashboards.
- Change: the grid charge is only ever planned inside the cheap window. If time is short, the plan raises the charge power up to the battery and grid import limits.

## 0.97.0

- New: Battery full outlook, three phone messages about reaching 100%. Before the cheap window: the expected peak, when it is full, and whether a grid top-up is worth it. Midday: a warning when clouds or high use put the battery behind. At 100%: how much is safe to export tonight after the house's needs.
- New: these messages work with Autopilot off, and only advise. Switch them off under Energy alerts, "Battery full outlook".
- Change: Autopilot's top-up advice is not sent when the morning outlook already covered it.

## 0.96.0

- New: Battery tab with the home battery and car care cards (score, advice, chemistry picker, Explain with AI). It shows once a battery charge sensor is set.
- Change: the care cards moved off the Car page to the Battery tab.

## 0.95.0

- Change: Home below the orb is calmer. Alerts and Hearth's tips are one "Needs a look" card: alerts first, then tips, three shown and the rest folded under "+ more". Alerts can still be hidden for 4 hours.
- Change: device faults (stale readings, offline plugs) no longer stack on Home. They stay in the house-issues chip on the orb.
- Change: "How Hearth decides" is one status line: what Hearth is doing with the battery, when, and the next move. Tap it for the reason, the plan and the full rule list.
- Change: Now keeps Energy, Climate, Lights, Security, Calendar and To-do, in shorter tiles. The weather tile is gone from Home (the orb already shows it; the Weather tab is unchanged). The internet tile shows only when the connection is down, obstructed or losing packets.
- The clock chart and orb are untouched.

## 0.94.0

- Change: Liquid is now the default look (Liquid White in light, Liquid Glass in dark) on every screen that has not picked one, including the Studio.
- Change: a look you already picked on a device (Soft included) is kept. Cards that set `look:` in their config keep it too.
- Fix: Studio no longer ignores a stored Soft look.

## 0.94.0

- New: looks for the whole panel, picked per device in Settings, This screen: Soft (the original), Liquid (Liquid White in light, Liquid Glass in dark), Aurora (glass over a colour mesh) and Flat (Paper in light, Midnight in dark: no blur, sharp contrast, for sunlight and OLED).
- New: Studio and the energy flow card follow the same look. A standalone flow card can also set `look: liquid | aurora | flat`; this device's choice wins.
- Change: Reduced transparency in the device settings turns the blur off.

## 0.93.0

- New: "Explain with AI" on the Battery care card. The AI agent reads the score and findings and says in plain words what to change. Needs any AI agent in Home Assistant (Google Gemini works); Hearth picks one up by itself.
- Change: answers are kept for 6 hours and count against the hourly AI budget. Only numbers go to the AI, never entity ids or addresses.

## 0.92.0

- New: Battery care. Scores how gently the home battery and the car battery are used (0 to 100), with short advice, from the battery's chemistry: LFP, NMC, NCA, LTO or lead-acid. Read-only: it never changes a setting on a device.
- New: Battery care card on the Car page with the score, advice, last full charge, ageing rate and cycle-life estimate, and a chemistry picker.
- New: Two sensors, Home battery care score and Car battery care score, with the advice as attributes.
- New: The daily briefing mentions one battery care tip when something needs fixing, and stays quiet otherwise.
- New: The home battery gets a score straight away from the stored history. Add an optional battery temperature sensor to score heat and cold charging.
- Change: Profile numbers are typical ranges, not your pack's datasheet. Check them against your battery's documentation.

## 0.91.0

- New: the Home orb shows a drawn weather icon above the time and the temperature below it. 15 conditions, sun or moon by day and night, with soft motion (turning rays, falling rain, drifting wind, lightning flash) that stops under reduced motion.

## 0.90.5

- Change: the energy flow card is shorter on phones (canvas 420x520, was 420x660); orbs sit closer together.

## 0.90.4

- Change: new price tier colours that no longer clash with the sun, top-up and export arcs: green cheap, violet mid, rose dear. They apply to the ring ticks, hand, orb clock digits and orb glow.
- Change: ring ticks are longer for dearer half hours and shorter for cheap ones.

## 0.90.3

- Change: ring ticks (hour and minute marks) are coloured by the price tier of their half hour: green cheap, blue mid, amber dear.

## 0.90.2

- Change: the orb clock digits (hour and minute) take the price tier colour, green cheap, blue mid, amber dear, matching the ring hand.

## 0.90.1

- Fix: the orb keeps its clock chart when there is no plan yet (no price source found): dial, hour labels, hand and a "Waiting for prices" line.

## 0.90.0

- Change: the price is shown by the time indicator itself, green when cheap, blue when middling and amber when dear. The inner cost ring and the green middle lane are gone.
- New: daylight on the ring has rays, longer when the sun forecast is stronger, and a line at sunrise and at sunset.

## 0.89.0

- New: Vehicle card on the Car page. Four tyre pressures drawn round the car and coloured against a target you set, advice naming the low tyre, lock, doors, windows and boot status, and how old the car reading is. Information only: it never locks or opens anything.
- Change: the Car page settings gain tyre, lock, door, window, boot, last-update and tyre target fields. They are found automatically; the SL7 is picked up as is.

## 0.88.0

- New: the orb mood follows the price of the moment on the ring. Cheap is green and slow, middling is blue, dear is amber and quicker, with a matching halo. Scrubbing the ring shows the mood for that time.

## 0.87.0

- New: inner cost ring on the Home orb chart. Each half hour is green when cheap, blue when middling and amber when dear; the current slot is thick and moves as you scrub.

## 0.86.2

- Fix: adding Hearth after the old AmpX entry was removed now restores the data AmpX left behind (memory, journal, learning, photos, backups).

## 0.86.1

- Fix: Home orb ring chart now shows on phones (full-width ring with greeting, date and plan readout bent round the orb).

## 0.86.0

- Change: AmpX is now Hearth, everywhere: integration domain `hearth`, panel `/hearth`, cards `custom:hearth-flow-card`, `custom:hearth-home`, `custom:hearth-analysis`, services `hearth.*`, entities `sensor.hearth_*`, websocket commands `hearth/*`, folder `custom_components/hearth`, repository `hearth-public`.
- New: upgrading from AmpX is one step. After updating through HACS and restarting, add the Hearth integration in Settings > Devices & services. It adopts the old entry (settings, stored data, photos, backups, devices, entities renamed `ampx_*` to `hearth_*`) and removes it. Then delete the leftover `custom_components/ampx` folder and restart once more.
- New: `ampx.*` services keep working and forward to `hearth.*` with a log notice. Saved dashboards using `custom:ampx-flow-card`, `custom:ampx-home` or `custom:ampx-analysis` keep working.
- Change: events renamed too (`ampx_spoken` is now `hearth_spoken`); automations that listen for them need the new name.

## 0.85.1

- Change: calmer ring palette. Sun lane is deep gold in light mode and soft yellow in dark (was neon); export is coral so it no longer sits next to the sun gold. Top-up blue and cheap green unchanged.

## 0.85.0

- Change: Home stage is one chart. Greeting and date bend round the top of the orb, rates, action and next change round the bottom, and the time sits in the orb with a NOW label (PLAN while scrubbing).
- New: 00, 06, 12 and 18 hour labels on the Home plan ring, like the Energy 24 h clock.
- Change: orb is smaller and the stage taller so the ring is the focus. On phones the greeting and date stay on the left.
- Change: Home respects safe-area insets on notched screens.
- Change: Home sun lane is neon yellow with a glow (--sun-neon).
- Fix: cloud app had a 0-byte favicon and a 70-byte logo; both now come from icon.svg.
- Fix: cloud Dashboard showed "Invalid Date" with no update time and never flagged stale data; it now says "Stale" after 2 minutes.
- Fix: cloud app used transition: all; now named properties. Added focus-visible rings and reduced-motion support.

## 0.84.2

- Change: reverted 0.84.0 and 0.84.1 (clock in orb, bent ring text, neon sun, NOW label). Home stage is as in 0.83.0.

## 0.83.0

- New: the 48 h plan card names the lowest planned battery level ("Low 16% at Wed 07:00") and marks it on the line.
- New: a thin Sun and House strip under the plan chart, on the same time axis, so a low point reads against its cause. It only shows when the plan has solar. No new card.
- Change: the Evidence card is collapsed by default, with a one-line summary, to keep the plan page calm.

## 0.82.0

- New: Battery calibration. Hearth watches long steady charge and discharge runs and works out the real capacity and round-trip efficiency. It never asks the battery to move. Only a high-confidence result (enough runs, dates and agreement, sensible figures) changes planning values.
- New: Solar forecasts are scored before they are learnt from, per forecast source, with a slow-moving bias and silly readings ignored.
- New: Plan vs metered. Every clean five-minute window is costed twice: what the house really paid, and what a virtual battery following the plan would have paid. Includes a stock credit so the model cannot win by spending stored energy, a wear adjustment, and a split of days Hearth ran against days it did not. Watch-only evidence, not a verified bill saving.
- New: Nightly hindsight. The newest finished day is re-planned with perfect knowledge to show what a better forecast would have saved.
- New: Studio plan page has an Evidence card, and `hearth/evidence` returns the same data.
- Change: A needed meter (battery level, grid or battery power) missing for 5 minutes now hands the battery back to the inverter. Before it waited 10 minutes. A reading stuck on one value still waits 10 minutes.

## 0.81.0

- New: the Home orb now has the plan clock round it: the next 24 hours as ticks, with the battery top-up, export, cheap-rate and sun windows, and a hand that sits on the current time.
- New: next to the orb, a short readout says what Hearth is doing now (rate in and out, the action, cheap or dear) and what comes next. The hand moves every 10 seconds and the ring redraws when the plan changes. The knob pulses while Hearth is topping up or exporting.
- New: drag the ring, or use the arrow keys, to look at any half hour. It returns to now after 12 seconds.
- Change: the old decorative orbit rings fade back behind the clock. The ring hides while an event preview is open.

## 0.80.0

- New: Home's Plan card is now a 24-hour clock, with a Skyline view of the rate curve, a rate strip underneath and a status banner. Drag the clock or the strip, or use the arrow keys, to see any half hour. Play the day sweeps it (steps a slot at a time if you prefer reduced motion), and Now jumps back.
- New: the dial shows the planned battery top-up, export, cheap-rate window and sun forecast, each switchable from the legend.
- Change: the old Plan strip on Home is replaced. Approve plan stays.

## 0.79.0

- New: JSON schemas in contracts/ for the plan, guard and readiness payloads, checked by the tests (the plan schema rejects unannounced keys).
- Change: workflow actions are pinned by commit SHA (Dependabot keeps them current).
- Change: changelog fragments in changelog.d/, merged at release with scripts/merge_changelog.py.
- New: the Energy > Plan page has a price strip on the 48 h card, coloured cheap to dear (green, amber, red), with a price scale in the legend.
- New: a 24-hour price clock: a tick for every half hour coloured by price, the battery top-up and export windows inside the dial, and a hand that follows the scrubber and Play.
- New: a this-week-vs-last-week card: price paid per kWh from the grid, kWh bought, grid cost and savings, with the better direction coloured.
- Fix: the plan card title read "My plan plan and battery schedule".
- New: house health now checks each chosen energy sensor on its own: stuck for hours (grid, battery), solar at 0 W for days, a kWh or % sensor picked as power, an impossible sign or size, a forecast chosen as a meter, and a battery level that is not a percentage.

## 0.78.4

- Fix: the Powerguard outage test used a fixed past date and failed from December 17; it now uses the next Wednesday, so the suite is green again.
- Fix: type hints for the sensor-disagreement helper were one field short; mypy is clean (0 errors in 70 files).
- Fix: stray text in the mypy baseline list in pyproject.toml.
- New: Dependabot weekly updates for GitHub Actions, the cloud backend and the panel tests.

## 0.78.3

- Change: energy flow uses neon colours — yellow solar, cyan home, mint battery, violet car, hot-pink import, green export.

## 0.78.2

- Fix: the HiGHS solver status was hidden inside the folded "What Hearth has learned" block on Energy > Today. It now also shows on the Energy > Plan schedule card, for example "Solver: HiGHS 1.16.1 · 11 ms".

## 0.78.1

- New: Hearth house health now warns when the battery is under a set level in the two hours before peak rates (default 50%, set in the guard settings, 0 turns it off).
- New: house health warns when the car is short of its target, not plugged in and it is 21:00 or later.
- New: house health warns when a connectivity sensor named like Starlink, internet, modem or router goes offline.
- Fix: house health no longer reports a local Neovolt sensor as disagreeing with the NeoESS cloud sensor. Hearth watches the NeoESS online readings only; the local ones are for dispatch.
- All three use the existing house health list, so they show in the panel and the briefing, and push to the phone when house health alerts are on.

## 0.78.0

- New: Energy > Plan has a 48-hour schedule card. One time axis shows the retailer's rate periods (off-peak, shoulder, peak with the average rate), the NeoESS battery's own windows (grid charge, feed-in with its power, discharge allowed), what Hearth plans (top-up, export) and the planned battery level.
- New: the card reads the NeoESS schedule entities by name (charge, discharge and feed-in times, feed-in power, minimum charge, charge cap) and draws the minimum and cap as lines. A window whose switch is off is drawn faint.
- New: Play sweeps a cursor through the 48 hours and reads out the rate, action, battery level and flows for each half hour. The slider moves the cursor by hand.
- Motion: the card draws in once. Only transform, opacity and stroke move. Play stops when the tab is hidden or you leave the page, and with reduced motion it steps a slot at a time instead of sweeping.
- Setup: the InfluxDB mirror is set to the Home Assistant InfluxDB add-on. Enter the add-on login as `user:password` in the Hearth InfluxDB "API token" field.

## 0.77.8

- New: a Solver row in the Engine readiness card (Energy > Plan) showing the HiGHS version and solve time, or "not installed".

## 0.77.7

- New: HiGHS solver check for the planned MPC phase 2. On start Hearth installs `highspy` through Home Assistant's own installer (only if missing), solves a tiny battery problem and reports `solver` (ok, version, milliseconds, or the error) in the MPC readiness sensor attributes. If it cannot install, nothing else changes.
- New: `optimizer_lp.py`, an exact 48-hour battery schedule with HiGHS. It is not used for dispatch. On the test forecasts it solves in about 4 ms and finds plans about 30 cents cheaper than the 1%-step optimiser, with the same limits.

## 0.77.6

- Fixed: the energy flow's text could turn white on a white card (or dark on dark) after switching Dark/Light. The flow now re-reads the panel's colours every second, and inside Hearth it follows Hearth's theme instead of Home Assistant's.

## 0.77.5

- The name Aura domu and Domu is gone from the panel, code, docs and changelog. The panel is Hearth everywhere.
- The Hearth energy flow no longer hooks into the separate Aura domu card; it only runs inside Hearth.
- Dismissed alert reminders are forgotten once, because the saved snooze list moved to a new name.
- Kept on purpose: the MIT licence notice at the top of `hearth-home.js`, which the licence requires.

## 0.77.4

- Fixed: on current Home Assistant versions the assistant was offered no tools at all, so it could not read or control anything. Hearth now reads tool settings the way Home Assistant does. Structured AI tasks are fixed the same way.
- Tool names the AI pads with spaces are recognised.

## 0.77.3

- Fixed: the assistant failed with "missing a thought_signature" on Google Gemini whenever it used a tool. Hearth now sends Gemini's signature back with each tool call.
- Google's error messages are shown as plain text.
- Tools that cannot be offered to the AI are logged as one line instead of one warning each.

## 0.77.2

- Energy, Weather, Bins, Car and the other pages no longer repeat their name as a big title under the tabs. The heading stays for screen readers.

## 0.77.1

- One clean top bar: the repeated "Home" title is gone (the tab already names the page) and the four icons are now one menu button with Dark/Light theme, Ambient screen, Widgets and Settings. Widgets and Settings show for admins only.

## 0.77.0

- Hearth ambient screen (Echo Show style): a big clock and date, live energy flow, weather, bin day and the car's charge. Open it with the moon button in the top bar, open the panel with `#ambient` or `?ambient` in the address for a wall tablet or TV, or let it start after idle time (screens 700 px or wider).
- One shared setting for every screen: Settings > Ambient screen sets the idle time, the night dim hours and brightness, and which parts show. The phone, wall tablet and TV all follow it. Tap anywhere to wake.

## 0.76.1

- The home panel and its AI assistant are now called Hearth (was named after the project it grew from). The MIT credit to the original project stays in the source.

## 0.76.0

- AI assistant setup: pick your AI provider (OpenRouter, OpenAI, Google, Groq, Mistral, DeepSeek, NVIDIA, Ollama, LM Studio or Other) and Hearth fills in the address. The API key box says where to get a key.
- AI auto-link: if you choose no agent and have none in Hearth's own AI settings, Hearth uses an AI conversation or AI task already installed in Home Assistant. Choosing an agent always wins.
- The panel warns when the energy flow tile shows a different sensor than your Hearth setup (for example a saved override), with a "Use my setup" button to reset it.
- "Check my setup" in Home setup: shows what Hearth reads for solar, grid and battery with live kW, and swaps to another fitting sensor in one tap.

## 0.75.0

- Daily summary and night watch now include a car or lock exposed as a "lock" binary sensor (for example the BYD SL7): an unlocked car is named in the security section of the briefing, and at night Hearth alerts when it becomes unlocked.
- Setup self-check: if the battery, grid or solar sensor Hearth reads disagrees with another sensor that looks like the same thing (for example a cloud and a local battery sensor), Hearth raises a house-health item naming both with their kW and where to change it. The car's own battery is never counted as a rival.

## 0.74.2

- Grid and battery particle paths no longer flicker when power hovers around zero: a path turns round only once power clearly passes the other way (0.1 kW).
- Tests for the flow card's power reading: W and kW sensors, inverted battery, and the home figure with and without the car.

## 0.74.1

- 30% more particles everywhere: the flow along every path, the controller rings, and the sparks and core of each orb. Still scaled by live power over capacity.

## 0.74.0

- The five orbs are bigger again (about a fifth larger) with larger numbers and labels. Spacing between them is kept.

## 0.73.2

- No pipe lines at all. Between the orbs you see only particles, and only while power is flowing.

## 0.73.1

- The controller's two rings are now made of tiny twinkling particles instead of solid lines. They still split by share and turn slowly.
- Flow particles lose their tails: each is just a tiny glowing point.

## 0.73.0

- Flow intensity is now live power over each component's capacity: solar 9.8 kW, grid 16 kW, NeoESS 9.2 kW, SL7 7.2 kW (home pipe 16 kW). Change them with the card options `max_pv`, `max_grid`, `max_battery`, `max_ev`, `max_home`.
- Density follows intensity mostly through particle count: none at zero, a few slow specks at the low end, a dense steady stream at 100%. Speed rises gently and size barely changes, so particles stay tiny even at full power. Orb glow and sparks use the same intensity.
- Particles are smaller and smoother (drawn up to 70 frames a second), with a fine glow and short streak. They still turn round when the flow reverses.
- More space between the orbs: a taller layout and slightly smaller orbs.

## 0.72.0

- Energy flow particles are now many tiny glowing points with thin fibre streaks behind them, spread across each pipe like a bundle of light fibres.
- Much slower, calmer flow. Power still sets speed, size, brightness and how tightly packed they are, and they still stop at zero and turn round with the flow.

## 0.71.0

- Lighter, cooler colours: soft gold solar, mint and aqua for export and battery, rose for import, periwinkle car, sky-blue home.
- A living controller sits in the middle of the pipes. Its outer ring splits supply (solar, grid import, battery discharge) by share, its inner ring splits where the power goes (home, car, export, battery charge). Both turn slowly, the core breathes faster as load rises, and the centre shows total throughput. Every pipe now runs into it.
- The five orbs are about a fifth smaller, with smaller type to match.

## 0.70.1

- Orbs no longer have the glowing circle outline; the soft fill and glow carry the shape. The charge ring on the battery and car stays.

## 0.70.0

- Energy flow redesigned as five large glowing orbs: solar top centre, grid left, battery bottom centre, home right, and the car directly above home. Pipes join them at a central bus, and the car hangs off home.
- Each orb has a swirling plasma core, sparks off the rim and a glowing edge that all grow with its power. Solar has turning rays. Battery and car show charge as a ring round the orb. The value sits inside each orb.
- Water-drop particles run along the pipes and carry the real power: bigger, brighter, faster and closer together as kW rises, smaller and sparser as it falls, none at zero. They turn round when the flow does (import to export, charge to discharge).
- Fills the card edge to edge, and switches to a tall layout on phones. Follows the theme. Gauges beside it are off unless `side: true`.
- `style: shell` keeps the particle ring, `style: classic` the old diagram. Set `battery_name: NeoESS` and `ev_name: SL7` on the card for those labels.

## 0.69.1

- The energy flow now follows the theme. It sits on the card's own surface and takes its text colour from it, in light, dark and inside Hearth. Light themes get deeper colours and ordinary blending.
- Less clutter: two filaments per source with fewer, shorter comets, about a third fewer ring particles, no backdrop dots, no bloom in light themes, and no small status lines on the picture (the gauges already say charging or not). Grid shows IMPORT or EXPORT beside its name.
- Bigger numbers on a smaller ring, and the picture is capped at 480 px wide so it no longer sprawls on a wide panel.

## 0.69.0

- New look for the energy flow: a neural shell. The home is a ring of about two thousand glowing particles on a dark panel. Solar, grid, battery and car each feed it through bundles of curved filaments with comets running along them, faster and denser as power rises.
- The side of the ring facing a source lights up in that source's colour and flares when a comet lands. A wave runs round the ring faster as the house uses more.
- Numbers, comets and the ring ease toward each new reading instead of jumping. Battery and car charge show as arcs round their nodes.
- It draws about 40 frames a second, sheds particles on a slow tablet, pauses off screen, and under reduced motion draws one still frame. The charge gauges beside it stay as text.
- Set `style: classic` on the card to get the previous diagram back.

## 0.68.0

- The energy flow is built once and then only its numbers and the battery level move. Before, every update rebuilt the picture and restarted the motion; now it runs smoothly. It rebuilds only when a link switches on, off or turns round, or power moves up or down a band.
- Particles fade in at their source, swell along the way and sink into the target. They are faster in higher power bands.
- Battery: two liquid layers ripple against each other, the level rises and falls smoothly, and bubbles rise while it charges.
- Grid and car ripples run inward when power comes in and outward when it goes out. The sun's rays twinkle.
- The flow pauses when it is off screen or the tab is hidden, which saves a wall tablet's battery and processor.

## 0.67.1

- Fix: the Home tile on the energy flow took the car's charging off a house-load sensor that already leaves the car out (for example `house_load_excl_ev`), so the home showed too low while the car charged. A load sensor with "excl", "without" or "no ev" in its name is now read as the home as it stands.
- The long history stores house load the way the load sensor reports it, so live hours and the backfilled past agree. Without a load sensor, load is the flows' balance less the car.

## 0.67.0

- The energy flow is alive: every node breathes, faster and deeper the more power moves through it, and the home beats like a heart with the load.
- Energy travels as glowing particles with a flowing trail along each link, more and bigger as power rises, in the direction it moves.
- The sun turns a ring of rays, faster when solar is strong. The battery shows its charge as a liquid that ripples faster while charging or giving. Grid and car send out ripples while power moves.
- A repaint carries on from where each motion was, so updates do not make it jump. With reduced motion set, the pulses stop.

## Unreleased

- Hearth Cloud: the sign-up function can no longer be called through the API (Supabase security warning).
- New: Hearth Cloud sync, off by default. Paste a link address and token under Assistant, Long history, and Hearth sends live solar, house, grid and battery power, battery level and prices to the Hearth Cloud web app. Plain http only on your local network; a removed link stops it.
- New `cloud/` folder: the Voltiq web dashboard, backend and Supabase schema, renamed Hearth Cloud. Separate from the integration and not installed by HACS. Backend-written tables can now only be written by the service role.
- Hearth Cloud: Free and Pro plans with Stripe checkout, billing portal and webhook; the backend enforces plan limits.
- Hearth Cloud: link Home Assistant with a per-home token; the integration can push live readings to `/api/sync`.
- Hearth Cloud: free trial, password reset, data export and account deletion, public plan summary on the sign-in page, rate limits and security headers.
- Hearth Cloud: every API route now needs sign-in and returns only your own data; device control is limited to the server's owner; webhooks must be public https URLs.
- Localvolts is a retailer choice, with live prices. Setup finds its flex up import and export price sensors.
- Wholesale prices in $/MWh (AEMO spot) are read as cents per kWh, not 100 times too high.
- Brought over from Voltiq, which this replaces for Home Assistant.

## 0.66.1

- Fix: the InfluxDB mirror no longer sends the hour that is still running. It used to send an early average for it and never the final one. Only finished hours go out.
- Fix: hours the past fills in below the InfluxDB mark are sent too.
- Fix: a restart inside an hour carries on with that hour's samples instead of losing them.
- The house-needs model now takes its hour-of-day shape from the real hourly history once it holds two weeks, and keeps as many daily rows as the history does.

## 0.66.0

- New: long history. Hearth keeps an hourly record of solar, house load, grid, battery, battery level and prices for 400 days (set 30 to 1000 under Assistant, Long history and InfluxDB), in a store of its own, so smart automation is no longer limited to the recorder's ten days.
- On start, the past is filled in from Home Assistant's long-term statistics (grid, battery, load, battery level; solar and load from the daily counters when the power sensor has no statistics).
- Optional InfluxDB mirror: give the address, bucket and token (organisation for InfluxDB 2, none for InfluxDB 1) and every hour is written as measurement `hearth_hourly`. Hours it has not seen are sent first.
- New websocket command `hearth/history` (daily kWh roll-up and status) and service `hearth.history_backfill`.

## 0.65.3

- Fix: the live energy flow showed on every Energy submenu. It now shows on Today only.
- Energy menu cut from eight buttons to five: Today, Plan, History, Analysis, Devices. Battery, Car and Charger sit under Devices.
- Removed the Live view, which repeated the flow already on Today.
- "Forecast and history" on Today is folded by default, as History has its own view.

## 0.65.2

- Fix: Hearth could lock in the wrong grid direction (showing import while exporting) when a house-power sensor leaves out the car's charging. The check now allows for the car.
- A learnt grid or battery direction is now overturned when eight of the last nine readings disagree, instead of staying forever.
- New service `hearth.reset_signs` (optional `side`: battery or grid) forgets what was learnt so it is learnt again.

## 0.65.1

- No more phone alerts for house health (low device batteries, offline lights and switches, available updates). They still show in the house health sensor and the briefing. Turn the alerts back on under Settings, House, "Phone alert for house health".

## 0.65.0

- Less clutter: on Home, "How Hearth decides" is now collapsed to one line (who is in charge and the last decision). Open it for who, last decision and next move; the 10-rule list is one more tap down. Both stay as you left them when the page refreshes.
- Repairs: a power or battery sensor that stops reporting, or an inverter left off its schedule, now appears on Home Assistant's Repairs page and clears itself when fixed. It still shows in house health and still pushes one notification.
- Panel security test: a headless browser test feeds hostile entity names and states through the Home panel and fails if any becomes live markup. It runs in CI.

## 0.64.0

- Code quality: lint is clean and now runs on every push, together with type checking. Unused code and variables removed.
- Releases: pushing a `vX.Y.Z` tag now publishes a GitHub Release with the changelog text, after checking the tag matches the manifest.
- A test fails if the manifest, panel cache version and newest changelog entry disagree, or if the two translation files drift apart.
- The package is marked as typed.

## 0.63.0

- Safer: only a Home Assistant admin can change battery or EV settings, start or stop a charge or export, run or delete routines, create backups, save plans or upload photos from the panel. Household members can still look, dismiss suggestions, add memory notes and hush alerts.
- 49 new tests cover who may do what and how every panel command answers to bad or missing input.
- The test run now fails if coverage drops below 83%.

## 0.62.1

- Energy page has one row of views: Today, Live, Plan, History, Analysis, Battery, Car and Charger. Energy Studio's own second row of tabs is gone.
- Charger shows only when a charger sensor is set up.
- A link inside a view moves the one menu with it.

## 0.62.0

- One menu: the sidebar screen is the Hearth panel only. The Hearth top bar with Home, Energy Studio and Analysis tabs is gone.
- Energy page has four views: Today, Live, Charts and Battery and car. Live, Charts and Battery and car are Energy Studio in the Hearth look; Analysis is under Charts.
- On a phone, a menu button opens the Home Assistant sidebar.
- Setup pages ask about 27 folded settings instead of 91. The rest use good defaults or are worked out; values you set before are kept.
- Battery and grid sign flips are learnt from the sensors, so there is nothing to tick.
- Briefings use AI on their own when an AI is set up.

## 0.61.0

- One setup: each sensor is picked once and every screen, tile and feature uses it. Dashboard tiles no longer keep their own copy of the battery, solar, grid, car or charger sensors, sign flips or price levels.
- Setup is four pages: Sensors, Battery and EV, Tariff type and Tariff. The "found in your home" page now lists what was found and what is missing.
- Settings menu has six items: Sensors, Battery and EV, Tariff, Automation, Assistant, Names and photos. The dashboard pages are gone from it.
- Fine-tuning fields sit in a folded More settings group on each page, so each page opens with the few fields most homes need.
- Home panel settings show a read-only summary of the setup's sensors with one button to change them, then tile looks only.
- Energy page: a one-line setup prompt instead of the five-step list, then alerts, solar, plan and bill. Price rules, grid guard and learning are folded below.
- Fixed: a charger plug switch was picked as the car's start button, an inverter's connection sensor was picked as the internet sensor, and six fields had no label.

## 0.60.3

- Settings menu reordered: your home, Energy Studio sources, Energy and EV, tariff, then autopilot, price rules and grid guard, then voice, AI gateway, briefings and house, then the dashboard pages. The menu has a one-line guide.
- The setup wizard follows the same order, so the engine you pick on Energy and EV decides whether the autopilot pages are asked.

## 0.60.2

- Settings no longer repeat: the conversation agent is asked once (General), AI calls per hour once (House), the plan name once (Tariff type).
- Clearer names: the three "Mode" fields are Autopilot mode, Price rules mode and Grid guard mode; the EV charger sensor and the charger rating no longer share a name.

## 0.60.1

- Fixed: setup wizard Energy page refused to save ("expected float" on the SL7 ready hour).
- Fixed: setup wizard AI gateway page refused to save on a fresh install (the Hearth tool was not registered yet).
- Setup now fills the Home tab Energy flow tile from the Energy Studio sensors, so it is not left "not set".
- New tests: every wizard page accepts its own prefilled values; quick start seeds the flow tile.

## 0.60.0

- First public release.
- New guides: getting started (install, setup, the order to turn things on), FAQ and troubleshooting, and privacy.
- Diagnostics download for bug reports. It leaves out keys, addresses, names, photos, prompts and household memory.
- README updated for the setup wizard, the one Hearth screen and every settings page.
- Contributing guide, security policy, and issue and pull request templates.
- Docs use generic EV names throughout.

## 0.59.0

- EV charging modes: cheapest tariff, solar only, prefer solar, and ready by a time. Solar modes set the charge current from spare solar (needs a charge-current entity).
- Grid import limit: over the limit, Hearth slows the EV first, then the battery top-up.
- Storm hold: fills the battery when the weather, a storm warning sensor or the next 6 hours of forecast show a storm.
- Grid outage: alert on your phone, and in auto it pauses exports, Hearth charging and the EV until the grid is back.
- Hold battery button (and `hearth.hold_battery`): keeps the battery at its level for a time you pick.
- New settings page and Home card: Grid, storm and solar EV. Starts in shadow mode. Setup finds a grid status sensor and a storm warning sensor.
- Ideas from PowerSync, written fresh (no code taken).

## 0.58.0

- One Hearth screen: the Hearth sidebar item now opens Home (the Hearth panel), Energy Studio and Analysis as tabs. Nothing has to be added to a dashboard by hand. The dashboard cards still work.
- First-install setup finds your entities: battery level and power, solar, grid, EV, charger, daily energy counters, solar forecast, live prices, inverter mode, export limit, speakers, phone notifications, motion sensors, weather, doorbell camera, car odometer and internet sensors. It leaves out phones, door sensors and other look-alikes.
- Setup shows what it found, then lets you start with it or check every settings page with it filled in: your home, voice and rules, AI gateway, briefings, house and cameras, autopilot, live price rules, Energy Studio sources, energy and EV, tariff type, tariff rates and the three dashboard pages. Every page can be skipped.
- A live price sensor (Amber and similar) starts you on the live price plan.
- Settings pages under Configure also suggest entities for empty fields.

## 0.57.0

- Live price rules: Hearth checks each new price as it arrives (every 5 minutes on a dynamic plan) and acts within seconds.
- Spike export: when feed-in reaches the spike price (100c by default), the battery exports down to a floor that keeps the house's share for the night.
- Negative prices: charge from the grid when the import price is below zero, and stop solar export when feed-in is below zero (needs the inverter's export limit; the old limit comes back afterwards).
- Your own rules on the Energy page: "if price, feed-in, battery level or hours…, then export, charge, stop solar export, back to normal, or switch a device on or off".
- Test on last 14 days: replays the rules on your recorded prices and shows what they would have saved compared with self-consumption.
- Starts in shadow mode: it shows what it would do and logs it in the decision journal, and acts only once you turn it on. Reserve, the house rule and peak grid charging still stop it.
- New settings page: Live price rules.
- Fixed: the charge timer's Stop button sent the wrong command.

## 0.56.0

- All text is now English in the code. The Polish dictionary and Polish code paths are gone, which makes the home panel about 24 KB smaller.
- Page links use English names (#climate, #weather, #energy, #bins, #settings). Old bookmarks still work.
- F1 tab is off by default. You can turn it on in Settings → Menu tabs.
- The YAML copy in Settings now uses the Hearth card type (custom:hearth-home).
- Bin colours and kinds match English calendar names only.

## 0.55.0

- Setup wizard: a new install walks through battery, solar and tariff. Every page can be skipped, and Hearth still starts in observe mode.
- Three tariff types: time of use, flat rate, and live prices from a price sensor (Amber or any sensor with a forecast list).
- Retailer presets: AGL, GloBird, Amber, Origin, EnergyAustralia, Red Energy, Alinta, or your own. Amber switches to live prices.
- With live prices, cheap and peak follow the price, and the export window moves to the best feed-in hours of the day.
- EV start and stop for any car: a charger switch, start/stop buttons, charge current (0 A to pause), a smart plug on the charger, or a timer-only mode that reminds you when to unplug. Auto picks the first one wired.
- Charge timer on the car page: a clock that counts down, with charge time and target %, a Charge now button and a Stop button.

## 0.54.0

- Built-in optimiser plans the battery over the next 48 hours, with no outside solver. In tests it costs about 3% less than the rules and never more.
- Optimiser switch on the 48-hour plan card, off by default. The card says which planner made the plan.
- If the optimiser fails, Hearth falls back to the rules plan and logs why.
- The nightly replay now scores the optimiser against the rules, so Engine readiness can show how it compares.

## 0.53.0

- Hearth no longer reads outside planners (Hermes, EMHASS). Hearth decides, or the inverter's own schedule decides and Hearth only shows it.
- An install set to Hermes or EMHASS becomes display only on upgrade, so Hearth still writes nothing.
- EV charging is generic: no car model in text or defaults, and a 60 kWh fallback battery size. The unused car-model page is gone.
- Brand names (NeoESS, Neovolt, AGL, GloBird) are gone from labels and notes; your own names show instead.
- Wind and temperature follow Home Assistant's unit system, and English text follows your browser's locale.
- Bin notes use your own bin names instead of Australian lid colours.

## 0.52.0

- Upgrade step no longer carries one home's entities, names, rates, photos or automations; new and old installs keep only their own options
- Tests use a generic sample home (`tests/home.py`) instead of real entity ids
- Docs describe any home; internal planning notes removed
- Repository links point to hearth-public

## 0.51.3

- Hearth panel > Energy > Analysis: new **Trends** tab with a year picker
- Monthly spend (stacked electricity + gas, total line), energy use (grid, solar used at home, gas), net zero (solar vs consumption), solar utilisation (used vs exported) and effective grid price
- Real bills: pick your AGL and GloBird gas sensors under Bills in Hearth options. Without them spend is the estimated grid import cost
- New websocket command `hearth/bills` returns the monthly change of each bill sensor (gas MJ shown as kWh)
- Chart layout inspired by jzhobes/home-energy-dashboard (ISC); drawn as inline SVG, no Chart.js

## 0.51.2

- Energy tab: **Your house's needs** and **engine readiness** moved to sit directly below the energy flow

## 0.51.1

- Home tab: new **How Hearth decides** card
- Shows who is in charge (inverter, external engine, or Hearth; advice-only in observe mode)
- Shows the last decision with its rule, reason and time
- Shows the next planned move and the plan saving
- Shows the 10-rule priority ladder with the rule deciding now marked

## 0.51.0
- New "Engine readiness" card (Energy tab, read-only): telemetry days, load error, backtest weeks, MPC vs rules, SoC floor — what must be green before Hearth can run the battery
- New nightly backtest: replays stored days to compare plain self-use, today's rules and a hindsight best
- New sensor `sensor.hearth_mpc_readiness` and `hearth/readiness` command; no change to battery control

## 0.50.3
- "Your house's needs": cold / cool / warm / hot scenarios (5, 15, 25, 35 °C), a ● marking the band you are in now, days behind each band, vs-last-month in the header, and a "Show data table" fold

## 0.50.2
- "Your house's needs" card shows learning progress ("N of 14 days collected") until there is enough history, instead of staying hidden

## 0.50.1
- House's-needs history now builds itself: each night Hearth records the day's house use against the day's mean outdoor temperature (weather entity)
- Load model works with warm-only (or cold-only) history instead of failing; partial days are ignored when backfilling

## 0.50.0
- New "Your house's needs" card (Energy tab): typical daily use by outdoor temperature, today's expected kWh, cold/hot sensitivity, fit quality
- New `hearth/load_seed` (admin) and `hearth/consumption_report` WebSocket commands
- Plan now carries `source` and `degraded` (rules engine; no change to the plan card or battery control)
- Internal: pure modules `battery`, `load_model`, `consumption_analysis`; analysis unit validators; plan-contract tests

## 0.49.12
- F1 tab wired to the current F1 Sensor integration entity names (race control, session time remaining, driver positions/list) — fixes the tab now that F1 Sensor is installed

## 0.49.11
- Accessibility: visible keyboard focus ring now covers links, disclosure summaries and role=button controls, not just buttons/inputs (Apple HIG)

## 0.49.10
- Numbers use en-AU (dot decimal) — formatter was stuck on pl-PL after the English switch
- SL7: bigger car image; SoC shown as a broken-circle gauge, colour by level (red <20, amber <50, else green), % in the middle, real/est range below

## 0.49.9
- Hearth forced to metric / Australian units: wind always km/h (converts m/s and mph), temperature always °C — race-weather wind no longer shown in m/s

## 0.49.8
- Reverted the power flow to the original star layout (home centre, animated links) — the dot-cloud and the redesign are out

## 0.49.7
- Power flow redesigned: home in the centre, solar/grid/battery/car around it, particles that travel each link in the real direction (import, export, charge, discharge) with speed + count scaled by power
- Clearer node icons (grid shows a plug) and consistent fonts
- Stat row below: self-sufficiency, self-consumption, saved/h, grid cost/h
- Self-sufficiency = (house − grid import) ÷ house; self-consumption = (solar − export) ÷ solar, from today's counters
- Same card drives both the Hearth card and the Hearth panel

## 0.49.5
- First-run setup card: shows until the core power/battery sensors are set, with a checklist and a button into the right settings
- Plan card: Approve button — applies the plan when Hearth drives the battery, otherwise logs it (respects observe mode / an external inverter engine)

## 0.49.4
- Names a sudden jump in home power ("looks like the kettle just turned on") on the Energy tab

## 0.49.3
- Settings hub: red dot on a category whose entity is missing/unavailable, so broken config is obvious
- Settings hub: Export / Import buttons — back up all Hearth + dashboard settings to a JSON file and restore them
- Phone: Energy tab tucks Forecast & history behind a collapsible so it isn't a mile long

## 0.49.2
- Offline devices now grey out in tiles instead of looking live
- "Stale" badge on a sensor that stopped updating (no change for 6h+)

## 0.49.1
- Panel is English-only now; Polish retired (removed the language picker from Settings)

## 0.49.0
- EV ready-by charging: set an hour you want the SL7 charged by (Settings → Car); car hero shows the cheapest charge window to hit it
- Bill budget alert: set a monthly $ budget (Settings → Tariff); alerts when the projected bill goes over
- Version footer on the panel: shows the running Hearth version, taps to refresh when a new build is live (cache-bust)
- Clearer AI advice text when the gateway/agent is down

## 0.48.0
- Solar forecast self-tuning: Hearth learns how far each day's forecast sat from actual production and corrects what it plans with
- Pick the forecast source: Solcast, Helios, or a blend of both (Settings → Solar forecast)
- New "Solar forecast accuracy" card on the Energy tab: forecast vs actual, the correction applied, and average error
- Disabled unused/offline entities (Starlink sleep times, dead Hearth assistant/AI-task); Hearth voice now uses the free OpenRouter agent

## 0.47.1
- Hearth's waste note moved into the empty slot of the bins schedule

## 0.47.0
- Bins tab: a short note from Hearth about waste (landfill, recycling, cutting waste), new topic each day
- Written by the AI when one is set up, otherwise from a built-in rotation; hide it under Settings → Bins

## 0.46.2
- OpenRouter: Hearth never picks a paid model; it defaults to the free router
- Both OpenRouter agents (chat and AI task) set to a free model

## 0.46.1
- AI falls back gateway → conversation agent → rules, so a dead gateway no longer stops Hearth
- Gateway URL and model editable in the settings hub (the API key stays on the integration page)

## 0.46.0
- Hearth type larger (14 → 15.5 px base, bigger small print)
- Per-widget gears removed; settings live in one place
- Integration options gained Hearth categories: energy alerts, car tab, dashboard tiles

## 0.45.1
- One house style across every screen, taken from the weather page: lighter numerals, convex cards
- Gear buttons all 32 px with the symbol colour

## 0.45.0
- One settings hub: every Hearth option and every dashboard tile in one searchable window
- The panel can now wire every entity Hearth reads (was integration-page only)

## 0.44.1
- OpenRouter support: its own auto router, cheap /key health probe, HTTP-Referer header
- Health checks only run while the gateway looks down

## 0.44.0
- Energy tab: plan timeline for the next 24 h, bill vs last month, 7/30-day history charts
- Alerts for big house loads and an offline AI gateway
- Phone: approve EV charging in the cheap window, live charging notification
- Widget builder: hide sections on phones, back up and restore, what's new
- EV power read from the charger when the studio EV is a placeholder

## 0.43.0
- Hearth: the orb reads the home with AI (rules when no AI), with insight and suggested actions
- Tap the orb to ask the home a question
- Pop-up panels fixed in dark mode

## 0.42.1
- Compact, snoozable alerts on Home; gear placement fixed; flow power to one decimal

## 0.42.0
- Widget builder: show, hide, reorder sections and add your own tiles
- Energy flow gained its own entity settings
- Energy alerts: low state of charge, grid import and cheap feed-in outside the window

## 0.41.0
- SL7 tab redesigned: status hero with battery ring and range ladder, sparkline figures,
  driving chart, charge-source ring, efficiency gauge, cumulative cost vs petrol

## 0.40.0
- SL7 year stats: headline numbers, cost per 100 km, monthly records and charts, insights

## 0.39.1
- Energy flow: the EV node used the charger's kWh counter as power; energy units now refused

## 0.39.0
- New SL7 tab: efficiency and running cost vs petrol
- Inter Tight served from Home Assistant instead of Google Fonts
