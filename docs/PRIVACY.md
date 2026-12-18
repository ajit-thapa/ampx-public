# Privacy

AmpX is a Home Assistant integration. It runs on your own Home Assistant and has no cloud service, account or analytics of its own.

## What stays on your Home Assistant

- Settings, household memory, reminders, routines, the decision journal and learned patterns, in Home Assistant's storage (`.storage/ampx_*`).
- Photos you upload, under `<config>/ampx/`.
- Energy history, read from Home Assistant's own recorder.

## What leaves it, and only if you set it up

- **AI gateway**: if you add an OpenAI-compatible server, AmpX sends it the conversation, the tools' results and, for camera looks, the camera snapshot. Where that data goes depends on the server you pick. A local server (Ollama, vLLM, LM Studio) keeps it on your network.
- **Phone notifications**: alerts go through the Home Assistant notify service you pick.
- **Speakers and TTS**: spoken text goes to the TTS engine you pick, which may be a cloud service.
- **InfluxDB**: if you add a server, AmpX writes its hourly energy rows there.
- **AmpX Cloud**: if you paste a link address and token, AmpX sends live solar, house, grid and battery power, battery level, current prices and its version to that web app every 30 seconds to 5 minutes. Nothing else, and nothing is opened to the internet. Clear the token to stop.
- **Your own integrations**: AmpX controls your battery, charger and car only through the Home Assistant entities you pick. Those integrations may talk to their own clouds.

AmpX reads weather, prices and solar forecasts only from entities you already have. It makes no web requests of its own except to the AI gateway, InfluxDB and AmpX Cloud, and only when you set them up.

## Diagnostics

The diagnostics download (Settings > Devices & services > AmpX) leaves out keys, addresses, names, photos, prompts and household memory. It includes your other settings and the last 20 battery decisions. Read it before you share it.

## Removing your data

Delete the AmpX integration, then delete `<config>/ampx/` and any `.storage/ampx_*` files.
