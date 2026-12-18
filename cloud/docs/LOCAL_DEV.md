# AmpX — Local Development

Run the frontend and backend locally against your Appwrite project.

---

## Prerequisites

- Node.js 18+
- Python 3.10–3.13 (3.14 works with the `PYO3_USE_ABI3_FORWARD_COMPATIBILITY=1` flag)
- An Appwrite project with the tables created by `backend/appwrite_setup.py` (see [DEPLOYMENT.md](DEPLOYMENT.md)), and a Web platform for `localhost`

---

## Frontend

```bash
npm install

# Create local env file
cp .env.example .env.local
```

Edit `.env.local`:

```bash
VITE_APPWRITE_ENDPOINT=https://appwrite.example.com/v1
VITE_APPWRITE_PROJECT_ID=your_project_id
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
APPWRITE_ENDPOINT=https://appwrite.example.com/v1
APPWRITE_PROJECT_ID=your_project_id
APPWRITE_API_KEY=...   # server key; keep it out of git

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
