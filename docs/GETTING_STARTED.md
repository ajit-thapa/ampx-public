# Getting started with Hearth

This guide takes a new install from nothing to a battery plan you trust. Plan on one evening to set it up and one day of watching before you let Hearth act.

## What you need

- Home Assistant 2025.10 or newer, with [HACS](https://hacs.xyz).
- Entities for your battery: its level (%) and, to let Hearth control it, a dispatch mode select, a power number, a duration number, charge and discharge targets, and a stop button. Many local battery and inverter integrations expose these.
- Optional: solar power and forecast (for example Solcast or Forecast.Solar), a grid power sensor, an EV integration, a charger integration, live prices (for example Amber), speakers and the Home Assistant phone app.

## 1. Install

1. HACS > **Custom repositories** > add `https://github.com/ajit-thapa/hearth-public` as an **Integration**.
2. Install **Hearth** and restart Home Assistant.
3. **Settings > Devices & services > Add integration > Hearth**.

## 2. Let setup find your entities

Setup reads your entities and shows what it found for each role: battery, solar, grid, EV, charger, daily energy counters, prices, speakers, notifications, motion sensors, weather and more. It skips phones, door sensors and other look-alikes.

- **Start with these** saves them and opens Hearth.
- **Check each page** steps through every settings page with the found entities filled in. Use this if your names are unusual. Every page can be skipped.

Anything you skip can be set later under **Settings > Devices & services > Hearth > Configure**.

## 3. Set your tariff

Open **Tariff type and retailer** and pick one:

- **Time of use**: enter your cheap, off-peak and peak rates, the hours for each window, which days peak applies, and the high-season months.
- **Flat**: one import rate and one feed-in rate.
- **Live price**: pick your live import and feed-in price sensors (Amber, Localvolts, or a wholesale spot sensor in $/MWh). Hearth uses time of use for any hour without a price. For Localvolts, setup picks the flex up sensors.

The plan, the money figures and the Compare plans page all depend on these numbers, so check them against a recent bill.

## 4. Watch a day in observe only

New installs start in **observe only**. Hearth runs its decision ladder on every poll, logs each decision with its reason, and sends nothing.

Open **Hearth > Home > Battery** and read the **Decision journal**. Each line says what Hearth would have done and why: a top-up in the cheap window, an export in the feed-in window, a hold because the reserve was reached, and so on. If a decision looks wrong, fix the setting behind it before you go on.

## 5. Let Hearth act, one part at a time

Turn these on in this order, and give each a day:

1. **Observe only: off** (Battery page). Manual buttons and timers now send to the battery.
2. **Autopilot: advise**. Hearth plans and tells you what it would do.
3. **Autopilot: auto**. Hearth tops up and exports on its own, inside the reserve, the house rule and the power caps.
4. **Follow the 48-hour plan** (Autopilot page), if the plan has looked right for a few days.
5. **Live price rules: on** and **Grid, storm and solar EV: on**, if you use them. Both start in shadow mode, which only logs.

Turn off any automation of your own that tops up or exports first. If both run, they fight over the battery.

## 6. EV charging

On **Battery and EV**, pick how Hearth starts and stops charging: a switch, start and stop buttons, a charge-current number, the plug, or a timer for cars that can't be stopped remotely. Under **Automation**, on **Grid, storm and solar EV**, pick a mode:

- **Cheapest tariff**: charge in the cheap window, never from the grid in peak.
- **Solar only**: the charge current follows spare solar. Needs a charge-current number.
- **Prefer solar**: spare solar first, at least the charger's minimum outside peak.
- **Ready by**: charge in the cheapest hours before the ready time you set.

The EV feature has its own observe switch on the EV page.

## 7. Voice, briefings and the house

These need no battery at all: household memory, reminders, morning and evening briefings, safety alerts, night watch, doorbell snapshots and learned routines. Set your speakers and notification service under **Assistant**, on **Voice and rules**, and turn on what you want on **Briefings and reports** and **House, cameras and learning**.

To let a voice assistant use Hearth's tools, turn on **Hearth** under *Control Home Assistant* in that assistant's settings.

## When something looks wrong

See [FAQ.md](FAQ.md). The quickest check is the gear icon in the Hearth panel: **Setup check** lists what is still missing.
