# Hearth — Local Development

Run the frontend and backend locally against your Supabase project.

---

## Prerequisites

- Node.js 18+
- Python 3.10–3.13 (3.14 works with the `PYO3_USE_ABI3_FORWARD_COMPATIBILITY=1` flag)
- A Supabase project with the schema applied (see [DEPLOYMENT.md](DEPLOYMENT.md))

---

## Frontend

```bash
npm install

# Create local env file
cp .env.example .env.local
```

Edit `.env.local`:

```bash
VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

```bash
npm run dev        # http://localhost:5173
```

Vite proxies `/api → localhost:8001` — no CORS config needed.

---

## Backend

```bash
cd backend

# Create a virtual environment
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Create local env file
cp .env.example .env
```

Edit `.env`:

```bash
SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
SUPABASE_SERVICE_KEY=eyJ...

RETAILER=aemo
AEMO_REGION=NSW1

# Optional — point to local devices if on the same LAN
NEOVOLT_HOST=192.168.1.100
SUNGROW_HOST=192.168.1.101
```

```bash
uvicorn main:app --host 0.0.0.0 --port 8001 --reload
```

---

## Mock devices (no hardware)

If you don't have a Sungrow or Neovolt on your LAN, run the device simulator:

```bash
cd backend
python3 mock_devices.py
```

This starts a mock Neovolt REST server on port 8080 that returns realistic device readings. Set `NEOVOLT_HOST=127.0.0.1` in your `.env`.

---

## Useful commands

```bash
# Type-check frontend
npm run tsc

# Build frontend (outputs to dist/)
npm run build

# Run backend with verbose logging
LOG_LEVEL=debug uvicorn main:app --port 8001 --reload

# Check backend health
curl http://localhost:8001/api/health

# Trigger a manual poll
curl -X POST http://localhost:8001/api/refresh
```
