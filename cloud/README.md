# AmpX Cloud

Web dashboard and backend for AmpX, brought over from Voltiq and renamed. It is separate from the Home Assistant integration in `custom_components/ampx` and is not installed by HACS.

- `src/`, `index.html`, `vite.config.ts`: React web app (Vite, Supabase auth, live updates).
- `backend/`: FastAPI service. Polls prices and devices, runs automations, writes to Supabase, and serves the built web app.
- `supabase/`: database schema (`migrations/`) for a new Supabase project.
- `Dockerfile`, `railway.toml`: one Railway service, root directory `cloud`.
- `mac-setup.sh`, `mac-tunnel.sh`: run the backend on a home Mac with a Cloudflare Tunnel, when the cloud can't reach your devices.

Setup: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Local development: [docs/LOCAL_DEV.md](docs/LOCAL_DEV.md). Settings: [.env.example](.env.example).

## How it is meant to connect to the Home Assistant integration

Today the backend reads Amber, Localvolts, AEMO, Sungrow and Neovolt itself, as Voltiq did. The plan is to make the AmpX integration the source instead:

1. Home Assistant stays the only thing that talks to devices. The integration already has the readings, the plan and the prices.
2. An opt-in "cloud sync" in the integration pushes a small snapshot (power flows, battery level, prices, plan, alerts) to the backend over HTTPS, with a per-home token. Nothing in Home Assistant is opened to the internet.
3. The backend writes the snapshot to Supabase; the web app shows it, scoped to the signed-in user by row-level security.
4. Commands from the web app (mode changes, automations) go back the same way: the integration fetches them on its next sync and applies them under its own observe-only and safety rules.

Until then, keep using the backend's own pollers or the Mac Mini backend.

## Plans and billing

AmpX Cloud has a Free and a Pro plan, billed through Stripe. The backend enforces the limits; the web app only shows them.

| | Free | Pro |
|---|---|---|
| Live prices, dashboard, in-app alerts | yes | yes |
| Price history kept | 7 days | 12 months |
| Push, webhook and email alerts | no | yes |
| Advisor tips every few minutes | no | yes |
| Automation rules run (self-hosted devices) | 1 | all |

- Checkout and the billing portal are Stripe-hosted pages; card details never touch this app.
- `POST /api/billing/webhook` verifies Stripe's signature, records each event id once, ignores events older than the last one applied, and writes the `subscriptions` table (service role only; users can read their own row).
- With no `STRIPE_SECRET_KEY`, billing is off and every account gets Pro, which is what a self-hoster wants.
- Before taking money, work through [docs/LAUNCH_CHECKLIST.md](docs/LAUNCH_CHECKLIST.md).

## Security notes

- Every `/api` route except `/api/health` and the Stripe webhook needs the user's Supabase access token, and only returns that user's data.
- Device polling, `/api/control` and `/api/test-device` only work for users listed in `DEVICE_USER_IDS`. In a shared deployment, letting any user point the server at a host would let them reach the server's own network.
- User webhooks must be public `https` URLs (private and local addresses are refused).
- CORS is limited to `APP_URL` / `ALLOWED_ORIGINS`.

- `SUPABASE_SERVICE_KEY` is for the backend only. The web app gets the publishable key.
- Backend-written tables (`system_state`, `price_history`, `earnings`, `alerts`) can only be written by the service role. Users read and manage their own rows.
- Retailer and device API keys are stored in the `settings` table, protected by row-level security but not encrypted beyond what Supabase provides.
