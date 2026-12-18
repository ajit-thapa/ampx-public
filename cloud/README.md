# AmpX Cloud

Web dashboard and backend for AmpX, brought over from Voltiq and renamed. It is separate from the Home Assistant integration in `custom_components/ampx` and is not installed by HACS.

- `src/`, `index.html`, `vite.config.ts`: React web app (Vite, Appwrite sign-in, live updates).
- `backend/`: FastAPI service. Polls prices and devices, runs automations, writes to Appwrite, and serves the built web app.
- `backend/appwrite_schema.py`: database tables; `backend/appwrite_setup.py` creates them in an Appwrite project.
- `Dockerfile`, `railway.toml`: one Railway service, root directory `cloud`.
- `mac-setup.sh`, `mac-tunnel.sh`: run the backend on a home Mac with a Cloudflare Tunnel, when the cloud can't reach your devices.

Setup: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Local development: [docs/LOCAL_DEV.md](docs/LOCAL_DEV.md). Settings: [.env.example](.env.example).

## Linking Home Assistant

Home Assistant stays the only thing that talks to devices. The AmpX integration pushes a small snapshot to AmpX Cloud over HTTPS; nothing in Home Assistant is opened to the internet.

1. In the web app, Settings → Home Assistant → **Link a home**. The backend creates a token for that home, shows it once and stores only its SHA-256 hash (`homes` table, service role only).
2. In Home Assistant, AmpX → Configure → Cloud sync: paste the URL and token. Sync is off until you do this.
3. The integration posts to `POST /api/sync` with `Authorization: Bearer ampx_…`. The body is the snapshot (all optional): `soc`, `solar_kw`, `load_kw`, `grid_kw` (+ import), `battery_kw` (+ charging), `import_price`, `feedin_price` (c/kWh), `mode`, `battery_soh`, `battery_temp`, `earned_today`, `cost_today` (dollars), `solar_kwh_today`, `exported_kwh_today`, `imported_kwh_today`, `integration_version`. Values are clamped to sane ranges.
4. The reply carries `next_sync_seconds` (Free 300, Pro 30). Syncing faster returns 429 with the same field. A removed link returns 401.
5. While a home has synced in the last 15 minutes, the backend stops writing device fields for that user and only keeps prices fresh.

Commands from the web app back to Home Assistant are not built yet; when they are, the integration will fetch them on its next sync and apply them under its own observe-only and safety rules.

Without a linked home, the backend reads prices itself, and devices only for `DEVICE_USER_IDS` (self-hosted or the Mac Mini backend).

## Plans and billing

AmpX Cloud has a Free and a Pro plan, billed through Stripe. The backend enforces the limits; the web app only shows them.

| | Free | Pro |
|---|---|---|
| Live prices, dashboard, in-app alerts | yes | yes |
| Price history kept | 7 days | 12 months |
| Push, webhook and email alerts | no | yes |
| Advisor tips every few minutes | no | yes |
| Linked Home Assistant installs | 1, sync every 5 min | 5, sync every 30 s |
| Automation rules run (self-hosted devices) | 1 | all |

- Checkout and the billing portal are Stripe-hosted pages; card details never touch this app.
- `POST /api/billing/webhook` verifies Stripe's signature, records each event id once, ignores events older than the last one applied, and writes the `subscriptions` table (service role only; users can read their own row).
- `STRIPE_TRIAL_DAYS` offers a free trial to anyone who has never subscribed.
- With no `STRIPE_SECRET_KEY`, billing is off and every account gets Pro, which is what a self-hoster wants.
- Before taking money, work through [docs/LAUNCH_CHECKLIST.md](docs/LAUNCH_CHECKLIST.md).

## Security notes

- Every `/api` route except `/api/health` and the Stripe webhook needs a short-lived Appwrite JWT for the signed-in user, and only returns that user's data.
- Device polling, `/api/control` and `/api/test-device` only work for users listed in `DEVICE_USER_IDS`. In a shared deployment, letting any user point the server at a host would let them reach the server's own network.
- User webhooks must be public `https` URLs (private and local addresses are refused).
- CORS is limited to `APP_URL` / `ALLOWED_ORIGINS`. Every response carries standard security headers, and `/api` is rate limited per address (`RATE_LIMIT_PER_MIN`, in memory, one instance).
- Users can download all their data and delete their account (Settings → Your data). Deleting cancels the Stripe subscription first, then removes the auth user; every table cascades.

- `APPWRITE_API_KEY` is for the backend only. The web app gets only the endpoint and project id.
- Backend-written tables (`system_state`, `price_history`, `earnings`, `alerts`) can only be written by the service role. Users read and manage their own rows.
- Retailer and device API keys are stored in the `settings` table, readable only by their owner (row permissions) but not encrypted beyond what Appwrite provides.
