# Hearth Web App — Deployment Guide

Deploys as a single Railway service. FastAPI serves both the REST API and the built React SPA from `dist/`.

```
[Amber / AEMO / Localvolts]
          │
   [FastAPI Backend]  ← 15 s poll + automation engine
          │
   [Supabase Cloud]   ← Auth, PostgreSQL, Realtime
          │
   [React Frontend]   ← Live updates via Supabase Realtime
          │
   [Sungrow Modbus]  [Neovolt REST / Modbus]
```

---

## 1. Supabase

1. Create a project at [supabase.com](https://supabase.com)
2. Open the SQL Editor and run the migration:
   ```
   supabase/migrations/20240424000000_initial_schema.sql
   ```
3. Enable Realtime on these tables — **Database → Replication → Source**:
   - `system_state`
   - `alerts`
   - `price_history`

---

## 2. Railway

1. Connect this repo at [railway.app](https://railway.app) and set the service **Root Directory** to `cloud`
2. Set environment variables:

```bash
# ── Build-time (baked into React bundle — redeploy after changing) ───────
VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...

# ── Runtime — backend only ───────────────────────────────────────────────
SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
SUPABASE_SERVICE_KEY=eyJ...          # never expose this to the frontend

# ── Energy retailer ──────────────────────────────────────────────────────
RETAILER=aemo                        # aemo | amber | localvolts
AEMO_REGION=NSW1                     # NSW1 | VIC1 | QLD1 | SA1 | TAS1
AMBER_API_KEY=                       # required for Amber
LOCALVOLTS_KEY=                      # required for Localvolts
LOCALVOLTS_NMI=
LOCALVOLTS_PARTNER_ID=

# ── Hardware (can also be set in-app under Settings) ─────────────────────
NEOVOLT_HOST=192.168.1.100           # Neovolt battery — leave blank if not present
NEOVOLT_PORT=8080
SUNGROW_HOST=192.168.1.101           # Sungrow inverter — leave blank if not present
SUNGROW_PORT=502

# ── Optional ─────────────────────────────────────────────────────────────
POLL_INTERVAL=15                     # seconds between device polls (default 15)

# ── Hosting, access and billing (see LAUNCH_CHECKLIST.md) ───────────────
APP_URL=https://your-app.up.railway.app
DEVICE_USER_IDS=                     # your own user id if this server should reach your devices
STRIPE_SECRET_KEY=                   # empty = billing off, everyone gets Pro
STRIPE_WEBHOOK_SECRET=
STRIPE_PRICE_PRO_MONTHLY=
STRIPE_PRICE_PRO_YEARLY=
VITE_PRO_PRICE_MONTHLY=              # build time, shown on the plan page
VITE_PRO_PRICE_YEARLY=
```

Run every file in `cloud/supabase/migrations/` in order (later ones add billing and Home Assistant links).

3. Railway reads `cloud/railway.toml` and builds `cloud/Dockerfile` automatically.

### Verify

```bash
curl https://your-app.up.railway.app/api/health
# {"status":"ok","supabase":"configured","billing":false,...}
```

### First login

1. Open your Railway URL
2. Click **Sign up** to create an account
3. Complete the one-time setup wizard (retailer, device hosts, solar location)

---

## 3. Mac Mini Local Backend

Railway cannot reach devices on your home LAN (Sungrow, Neovolt). Run the backend locally on a Mac Mini instead.

```bash
cd cloud
# Install backend as a launchd service (auto-starts on boot)
bash mac-setup.sh

# Expose it over HTTPS via Cloudflare Tunnel
bash mac-tunnel.sh
```

Paste the tunnel URL into **Settings → Backend URL** in the web app.

Later, the Hearth Home Assistant integration, which already reads these devices, is meant to send its readings up instead; see [../README.md](../README.md).

---

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| White screen on load | Check `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` are set; redeploy |
| "Backend offline" in app | Check Railway logs; verify `SUPABASE_URL` + `SUPABASE_SERVICE_KEY` |
| No price data | Check `RETAILER` + `AEMO_REGION`; Amber needs `AMBER_API_KEY` |
| Battery / inverter not reading | Railway can't reach home LAN — use Mac Mini backend |
| Auth redirect loops | Supabase → Authentication → URL Configuration → set Site URL and Redirect URLs to your Railway URL |
| Python 3.14 pip error | `PYO3_USE_ABI3_FORWARD_COMPATIBILITY=1 pip install -r requirements.txt` |
