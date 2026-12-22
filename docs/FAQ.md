# Hearth FAQ and troubleshooting

## Hearth isn't doing anything to my battery

Check these in order:

1. **Observe only** is on (Battery page). New installs start this way. It logs decisions and sends nothing.
2. **Autopilot** is off or in advise mode. Advise only tells you.
3. The decision journal names a rule that held it back: `reserve`, `house_rule`, `export_cap`, `peak_guard` or `stale`. The reason beside it says what to change.
4. The dispatch entities are missing or unavailable. **Setup check** (gear icon in the panel) lists them.

## A decision says "stale"

The battery level was missing, or the grid and battery readings didn't change for 10 minutes. Hearth hands the battery back to the inverter until fresh readings come in. Check the integration that provides those sensors.

## The plan or the money figures look wrong

The plan uses your tariff, your usual hourly use and the solar forecast. Check the rates and windows on **Tariff**, then the sign flips under More settings on **Sensors**: if grid import shows as export, flip the grid sign. The plan learns your usual use over the first week.

## My own automations and Hearth both control the battery

Add your automations under **Names and photos > Your energy automations** so they show under Devices, and turn them off before you let Hearth act.

## The EV won't start or stop

Open the EV page and read its decision. Common causes:

- The EV feature is in observe mode (its own switch on the EV page).
- The car's own charge schedule is on. Hearth warns about this; the car's schedule wins.
- The charge method can't reach the car. Pick another method on **Battery and EV**, or use the timer for cars that can't be stopped remotely.
- Solar modes need a charge-current number entity.

## The grid outage alert never fires

Pick a grid status entity on **Grid, storm and solar EV**. It can be a binary sensor (on means grid present, or a problem sensor), a text sensor such as "on-grid" or "off-grid", or a grid voltage sensor. An unknown or unavailable reading never counts as an outage.

## Storm hold fills the battery when there is no storm

Storm hold starts on stormy weather states (lightning, hail, exceptional), a storm warning sensor you pick, or a storm in the next 6 hours of the hourly forecast. It ends 60 minutes after the last stormy reading. Turn it off on **Grid, storm and solar EV**, or leave the guard in shadow mode.

## The AI gateway won't save

Hearth checks the URL before saving and adds a missing `/v1`. Make sure Home Assistant can reach the server (not `localhost` if the server runs on another machine) and the key is right. Ollama and LM Studio need no key.

## Where is my data?

See [PRIVACY.md](PRIVACY.md).

## How do I report a bug?

Open an issue on GitHub with your Home Assistant version, Hearth version, what you expected and what happened. Download the diagnostics from **Settings > Devices & services > Hearth** (keys, names, photos and addresses are left out) and read them before you attach them.
