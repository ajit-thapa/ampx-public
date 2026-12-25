# Privacy

Hearth is a Home Assistant integration. It runs on your own Home Assistant and has no cloud service, account or analytics of its own.

## What stays on your Home Assistant

- Settings, household memory, reminders, routines, the decision journal and learned patterns, in Home Assistant's storage (`.storage/hearth_*`).
- The same information in Hearth's own database, `<config>/hearth.db`, with a nightly copy in `<config>/hearth_backups/`. Keys, tokens and passwords are left out of the database and of Hearth's backup files.
- Photos you upload, under `<config>/hearth/`.
- Energy history, read from Home Assistant's own recorder.

## What leaves it, and only if you set it up

- **AI gateway**: if you add an OpenAI-compatible server, Hearth sends it the conversation, the tools' results and, for camera looks, the camera snapshot. Where that data goes depends on the server you pick. A local server (Ollama, vLLM, LM Studio) keeps it on your network.
- **Phone notifications**: alerts go through the Home Assistant notify service you pick.
- **Speakers and TTS**: spoken text goes to the TTS engine you pick, which may be a cloud service.
- **InfluxDB**: if you add a server, Hearth writes its hourly energy rows there.
- **Appwrite**: if you add a server, Hearth asks it for its version and the list of databases when you save, on first start and when you tap Check connection. If you also turn on the nightly copy, Hearth sends its backup file and `hearth.db` to a private bucket on that server: settings without keys, rules, household memories, energy history, plans and decisions. Appwrite encrypts stored files, but whoever runs the server can read them. The last 14 copies are kept. Turning it off stops new copies; delete the bucket to remove the old ones.
- **Sports**: while the Sports tab is open, Hearth asks ESPN's public score pages for fixtures and tables. It sends your country and time zone for cricket, and never the teams you follow. Team badges load from ESPN in your browser. Hide the tab to stop it.
- **Hearth Cloud**: if you paste a link address and token, Hearth sends live solar, house, grid and battery power, battery level, current prices and its version to that web app every 30 seconds to 5 minutes. Nothing else, and nothing is opened to the internet. Clear the token to stop.
- **Your own integrations**: Hearth controls your battery, charger and car only through the Home Assistant entities you pick. Those integrations may talk to their own clouds.

Hearth reads weather, prices and solar forecasts only from entities you already have. Its only other web requests are to the AI gateway, InfluxDB, Appwrite and Hearth Cloud, when you set them up, and to ESPN for the Sports tab.

## Diagnostics

The diagnostics download (Settings > Devices & services > Hearth) leaves out keys, addresses, names, photos, prompts and household memory. It includes your other settings and the last 20 battery decisions. Read it before you share it.

## Removing your data

Delete the Hearth integration, then delete `<config>/hearth/`, `<config>/hearth.db`, `<config>/hearth_backups/` and any `.storage/hearth*` files.
