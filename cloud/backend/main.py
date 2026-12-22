#!/usr/bin/env python3
"""
Hearth Backend v2 — Production Energy Management Server
Reads prices, reads devices, writes everything to Supabase,
runs automation rules, sends notifications.
Run: uvicorn main:app --host 0.0.0.0 --port 8001
"""

import os, json, asyncio, logging, time as _time, smtplib, ssl, ipaddress, socket
from datetime import datetime, date, timedelta, timezone
from email.mime.text import MIMEText
from typing import Optional, Dict, List
from urllib.parse import urlparse
from contextlib import asynccontextmanager

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from dotenv import load_dotenv

try:  # Docker runs backend.main; the Mac scripts run main from inside backend/
    from backend import billing
except ImportError:
    import billing

load_dotenv()
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("hearth.cloud")

# ─── CONFIG ───────────────────────────────────────────────────
SUPABASE_URL  = os.getenv("SUPABASE_URL", "")
SUPABASE_KEY  = os.getenv("SUPABASE_SERVICE_KEY", "")
POLL_INTERVAL    = int(os.getenv("POLL_INTERVAL", "15"))
ADVISOR_INTERVAL = int(os.getenv("ADVISOR_INTERVAL", "300"))  # seconds; 300=5min 600=10min 900=15min
# Fallback device config (overridden per-user from settings table)
SUNGROW_HOST  = os.getenv("SUNGROW_HOST", "")
SUNGROW_PORT  = int(os.getenv("SUNGROW_PORT", "502"))
SUNGROW_SLAVE = int(os.getenv("SUNGROW_SLAVE", "1"))
NEOVOLT_HOST  = os.getenv("NEOVOLT_HOST", "")
NEOVOLT_PORT  = int(os.getenv("NEOVOLT_PORT", "8080"))
NEOVOLT_KEY   = os.getenv("NEOVOLT_API_KEY", "")
NEOVOLT_SLAVE = int(os.getenv("NEOVOLT_SLAVE", "85"))      # Modbus slave ID (Bytewatt default: 85)
NEOVOLT_PROTO = os.getenv("NEOVOLT_PROTOCOL", "rest")      # "rest" | "modbus"
NTFY_TOPIC    = os.getenv("NTFY_TOPIC", "")
WEBHOOK_URL   = os.getenv("WEBHOOK_URL", "")
SMTP_HOST     = os.getenv("SMTP_HOST", "")
SMTP_PORT     = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER     = os.getenv("SMTP_USER", "")
SMTP_PASS     = os.getenv("SMTP_PASS", "")
SMTP_TO       = os.getenv("SMTP_TO", "")
MQTT_HOST     = os.getenv("MQTT_HOST", "")
MQTT_PORT     = int(os.getenv("MQTT_PORT", "1883"))
MQTT_USER     = os.getenv("MQTT_USER", "")
MQTT_PASS     = os.getenv("MQTT_PASS", "")
SUNGROW_MQTT_TOPIC = os.getenv("SUNGROW_MQTT_TOPIC", "")  # e.g. "modbusTCP2MQTT"
AMBER_BASE    = "https://api.amber.com.au/v1"

# ─── HOSTING, ACCESS AND BILLING ──────────────────────────────
APP_URL = os.getenv("APP_URL", "").rstrip("/")   # public URL of the web app, e.g. https://app.example.com
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", APP_URL).split(",") if o.strip()]
# Users whose devices this server may poll and control. Device hosts are private addresses, so in a
# shared deployment letting any user point the server at a host would let them reach the server's
# own network. Self-hosters put their own Supabase user id here; leave it empty for a public service.
DEVICE_USER_IDS = {u.strip() for u in os.getenv("DEVICE_USER_IDS", "").split(",") if u.strip()}
STRIPE_SECRET_KEY     = os.getenv("STRIPE_SECRET_KEY", "")
STRIPE_WEBHOOK_SECRET = os.getenv("STRIPE_WEBHOOK_SECRET", "")
STRIPE_PRICES = {"month": os.getenv("STRIPE_PRICE_PRO_MONTHLY", ""), "year": os.getenv("STRIPE_PRICE_PRO_YEARLY", "")}
STRIPE_AUTOMATIC_TAX  = os.getenv("STRIPE_AUTOMATIC_TAX", "false").lower() == "true"
STRIPE_TRIAL_DAYS     = int(os.getenv("STRIPE_TRIAL_DAYS", "0"))
RATE_LIMIT_PER_MIN    = int(os.getenv("RATE_LIMIT_PER_MIN", "120"))   # per client address, all /api routes
SYNC_FRESH_SECONDS    = 900   # a home that synced this recently is the source of device data
BILLING_ENABLED = bool(STRIPE_SECRET_KEY)   # without a Stripe key (self-hosted) everyone gets Pro
PRO_PRICE_IDS   = {p for p in STRIPE_PRICES.values() if p}
STRIPE_API      = "https://api.stripe.com/v1"

# ─── SUPABASE HTTP CLIENT ─────────────────────────────────────
_http: Optional[httpx.AsyncClient] = None

def _sb_hdrs(extra: dict = {}) -> dict:
    return {"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}",
            "Content-Type": "application/json", **extra}

def _http_client() -> httpx.AsyncClient:
    global _http
    if _http is None or _http.is_closed:
        _http = httpx.AsyncClient(timeout=8, follow_redirects=True)
    return _http

async def sb_get(table: str, params: dict = None) -> list:
    try:
        r = await _http_client().get(f"{SUPABASE_URL}/rest/v1/{table}",
                                     headers=_sb_hdrs(), params=params or {})
        return r.json() if r.status_code == 200 else []
    except Exception as e:
        log.error(f"sb_get {table}: {e}"); return []

async def sb_upsert(table: str, data: dict, on_conflict: str) -> bool:
    try:
        r = await _http_client().post(
            f"{SUPABASE_URL}/rest/v1/{table}?on_conflict={on_conflict}",
            headers=_sb_hdrs({"Prefer": "resolution=merge-duplicates,return=minimal"}),
            json=data)
        return r.status_code in (200, 201, 204)
    except Exception as e:
        log.error(f"sb_upsert {table}: {e}"); return False

async def sb_insert(table: str, data: dict) -> bool:
    try:
        r = await _http_client().post(
            f"{SUPABASE_URL}/rest/v1/{table}",
            headers=_sb_hdrs({"Prefer": "return=minimal"}),
            json=data)
        return r.status_code in (200, 201)
    except Exception as e:
        log.error(f"sb_insert {table}: {e}"); return False

async def sb_patch(table: str, filter_eq: str, data: dict) -> bool:
    try:
        r = await _http_client().patch(
            f"{SUPABASE_URL}/rest/v1/{table}?{filter_eq}",
            headers=_sb_hdrs({"Prefer": "return=minimal"}),
            json=data)
        return r.status_code in (200, 204)
    except Exception as e:
        log.error(f"sb_patch {table}: {e}"); return False

async def sb_delete(table: str, filters: str) -> bool:
    try:
        r = await _http_client().delete(f"{SUPABASE_URL}/rest/v1/{table}?{filters}",
                                        headers=_sb_hdrs({"Prefer": "return=minimal"}))
        return r.status_code in (200, 204)
    except Exception as e:
        log.error(f"sb_delete {table}: {e}"); return False

# ─── AUTH ─────────────────────────────────────────────────────
# Every /api route except health and the Stripe webhook needs the user's Supabase access token
# (Authorization: Bearer <token>). Supabase checks the token; we cache the answer for a minute.
_token_cache: Dict[str, tuple] = {}

async def _user_from_token(token: str) -> Optional[dict]:
    hit = _token_cache.get(token)
    if hit and hit[1] > _time.time():
        return hit[0]
    try:
        r = await _http_client().get(f"{SUPABASE_URL}/auth/v1/user",
                                     headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {token}"})
    except Exception as e:
        log.error(f"auth check: {e}"); return None
    if r.status_code != 200:
        return None
    user = r.json()
    if len(_token_cache) > 5000:
        _token_cache.clear()
    _token_cache[token] = (user, _time.time() + 60)
    return user

async def current_user(authorization: str = Header(default="")) -> dict:
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Sign in required")
    user = await _user_from_token(token.strip())
    if not user or not user.get("id"):
        raise HTTPException(401, "Sign in required")
    return user

def require_device_access(uid: str) -> None:
    if uid not in DEVICE_USER_IDS:
        raise HTTPException(403, "Device control is only available on a self-hosted Hearth Cloud for its owner")

# ─── PLANS ────────────────────────────────────────────────────
async def plan_map() -> Dict[str, str]:
    """user_id → "free" | "pro" for everyone with a subscriptions row."""
    if not BILLING_ENABLED:
        return {}
    rows = await sb_get("subscriptions", {"select": "user_id,plan,status"})
    return {r["user_id"]: billing.plan_of(r) for r in rows}

async def plan_for(uid: str) -> str:
    if not BILLING_ENABLED:
        return "pro"
    rows = await sb_get("subscriptions", {"user_id": f"eq.{uid}", "select": "plan,status"})
    return billing.plan_of(rows[0] if rows else None)

def _plan(plans: Dict[str, str], uid: str) -> str:
    return "pro" if not BILLING_ENABLED else plans.get(uid, "free")

# ─── OUTBOUND URL SAFETY ──────────────────────────────────────
def safe_webhook_url(url: str) -> bool:
    """Only https URLs whose host resolves to public addresses, so a user's webhook can't reach our network."""
    try:
        u = urlparse(url)
        if u.scheme != "https" or not u.hostname:
            return False
        addrs = {ai[4][0] for ai in socket.getaddrinfo(u.hostname, u.port or 443)}
        return bool(addrs) and all(ipaddress.ip_address(a.split("%")[0]).is_global for a in addrs)
    except Exception:
        return False

# ─── STATE ────────────────────────────────────────────────────
user_states: Dict[str, dict] = {}
ws_clients:  List[WebSocket] = []

def gs(uid: str) -> dict:
    if uid not in user_states:
        user_states[uid] = {
            "mode": "self_consumption", "earn": 0.0, "cost": 0.0,
            "solar_kwh": 0.0, "exp_kwh": 0.0, "imp_kwh": 0.0,
            "last_spike_alert": 0.0,   # unix timestamp of last spike alert insert
        }
    return user_states[uid]

# ─── PRICE HELPERS ────────────────────────────────────────────
def pdesc(p: float) -> str:
    if p<0: return "negative"
    if p<5: return "extremely_low"
    if p<15: return "very_low"
    if p<25: return "low"
    if p<40: return "neutral"
    if p<100: return "high"
    if p<300: return "very_high"
    return "spike"

async def fetch_prices(s: dict) -> dict:
    retailer = s.get("retailer", "aemo")
    try:
        if retailer == "amber" and s.get("amber_api_key"):
            hdrs = {"Authorization": f"Bearer {s['amber_api_key']}", "Accept": "application/json"}
            async with httpx.AsyncClient(timeout=10) as c:
                sid = s.get("amber_site_id", "auto")
                if sid == "auto":
                    r = await c.get(f"{AMBER_BASE}/sites", headers=hdrs)
                    sites = r.json(); sid = sites[0]["id"] if sites else None
                if not sid: raise ValueError("No site")
                r = await c.get(f"{AMBER_BASE}/sites/{sid}/prices/current", headers=hdrs, params={"next":6,"previous":2,"resolution":5})
                data = r.json()
                cur = next((d for d in data if d.get("type")=="CurrentInterval" and d.get("channelType")=="general"), None)
                fi  = next((d for d in data if d.get("type")=="CurrentInterval" and d.get("channelType")=="feedIn"), None)
                if not cur: raise ValueError("No current interval")
                return {"import_price":cur.get("perKwh",0),"feedin_price":fi.get("perKwh",0) if fi else 0,"descriptor":cur.get("descriptor","neutral"),"spike":cur.get("spikeStatus","none")=="spike","renewables":cur.get("renewables",0),"source":"amber"}
        elif retailer == "localvolts" and s.get("localvolts_key"):
            hdrs = {"Authorization": f"Bearer {s['localvolts_key']}:{s.get('localvolts_partner_id','')}"}
            async with httpx.AsyncClient(timeout=10) as c:
                r = await c.get(f"https://api.localvolts.com/v1/customer/interval?NMI={s.get('localvolts_nmi','')}", headers=hdrs)
                d = r.json()[0]; ip=float(d.get("costsFlexUp",0))*100; fip=float(d.get("earningsFlexUp",0))*100
                return {"import_price":round(ip,2),"feedin_price":round(fip,2),"descriptor":pdesc(ip),"spike":ip>300,"renewables":0,"source":"localvolts"}
    except Exception as e:
        log.warning(f"Price fetch ({retailer}): {e}")
    # AEMO fallback — try visualisations API with browser headers, then OpenNEM
    region = s.get("aemo_region", "NSW1")
    hdrs = {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
        "Accept": "application/json, text/plain, */*",
        "Referer": "https://visualisations.aemo.com.au/",
    }
    try:
        async with httpx.AsyncClient(timeout=10, follow_redirects=True, headers=hdrs) as c:
            r = await c.get("https://visualisations.aemo.com.au/aemo/apps/api/report/5MIN")
            if r.status_code == 200 and r.text.strip():
                row = next((d for d in r.json().get("5MIN", []) if d.get("REGIONID") == region), None)
                if row:
                    spot = float(row.get("RRP", 0)) / 10
                    ip = round(spot + 10, 2); fip = round(spot * .92, 2)
                    return {"import_price": ip, "feedin_price": fip, "descriptor": pdesc(ip), "spike": ip > 300, "renewables": 45, "source": "aemo"}
    except Exception as e:
        log.warning(f"AEMO primary: {e}")
    # OpenNEM fallback — aggregates AEMO data, more robust
    try:
        nem_region = region.rstrip("1")  # NSW1 → NSW
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.get(f"https://api.opennem.org.au/stats/price/NEM/{nem_region}/")
            d = r.json()
            series = d.get("data", [{}])[0].get("history", {})
            price_list = series.get("data", [])
            rrp = next((v for v in reversed(price_list) if v is not None), None)
            if rrp is None: raise ValueError("no price data")
            spot = float(rrp); ip = round(spot / 10 + 10, 2); fip = round(spot / 10 * .92, 2)
            return {"import_price": ip, "feedin_price": fip, "descriptor": pdesc(ip), "spike": ip > 300, "renewables": 45, "source": "aemo_opennem"}
    except Exception as e:
        log.error(f"AEMO fallback (OpenNEM): {e}"); return {}

# ─── SUNGROW MODBUS ───────────────────────────────────────────
REGS = {"pv_power":(5016,2,1),"load_power":(13008,2,1),"export_power":(13009,2,1),"battery_power":(13021,1,1),"battery_soc":(13022,1,.1)}

def sg_read(host:str, port:int=502, slave:int=1) -> dict:
    if not host: return {"status":"not_configured"}
    try:
        from pymodbus.client import ModbusTcpClient
        c = ModbusTcpClient(host, port=port, timeout=3)
        if not c.connect(): return {"status":"offline"}
        d = {"status":"online"}
        for n,(reg,cnt,scale) in REGS.items():
            r = c.read_holding_registers(reg,cnt,slave=slave)
            if not r.isError():
                raw=(r.registers[0]<<16|r.registers[1]) if cnt==2 else r.registers[0]
                if cnt==1 and raw>32767: raw-=65536
                d[n]=round(raw*scale,2)
            _time.sleep(0.005)
        c.close(); return d
    except ImportError: return {"status":"pymodbus_not_installed"}
    except Exception as e: return {"status":"offline","error":str(e)}

def sg_cmd(host:str, port:int, slave:int, cmd:str, val:int=0) -> bool:
    if not host: return False
    try:
        from pymodbus.client import ModbusTcpClient
        modes = {"self_consumption":0,"feed_in":1,"forced_charge":2,"forced_discharge":3}
        c = ModbusTcpClient(host,port=port,timeout=3)
        if not c.connect(): return False
        if cmd in modes:
            r = c.write_register(13049, modes[cmd], slave=slave)
        elif cmd == "export_limit":
            c.write_register(13051, val, slave=slave)
            c.write_register(13052, 1 if val < 13000 else 0, slave=slave); r = None
        else: return False
        c.close(); return r is None or not r.isError()
    except Exception: return False

# ─── SUNGROW via ModbusTCP2MQTT ───────────────────────────────
# Alternative to direct Modbus TCP. Install the ModbusTCP2MQTT addon in Home
# Assistant (https://github.com/MatterVN/HassioAddon), set SUNGROW_MQTT_TOPIC
# to match the addon's "topic" config (default: modbusTCP2MQTT), and point
# MQTT_HOST at your broker. Hearth subscribes and caches register values here.
# Supports all Sungrow SG*/SH* models; no pymodbus required; Coolify-friendly.

_sg_mqtt: dict = {}   # register_name → float, updated by background subscriber

def _start_sungrow_mqtt_sub() -> None:
    """Launch background MQTT subscriber for ModbusTCP2MQTT register stream."""
    if not MQTT_HOST or not SUNGROW_MQTT_TOPIC:
        return
    try:
        import paho.mqtt.client as mqtt

        def _on_connect(client, _ud, _flags, rc):
            if rc == 0:
                client.subscribe(f"{SUNGROW_MQTT_TOPIC}/#")
                log.info(f"[mqtt-sg] subscribed to {SUNGROW_MQTT_TOPIC}/#")
            else:
                log.warning(f"[mqtt-sg] broker connect failed rc={rc}")

        def _on_message(client, _ud, msg):
            register = msg.topic.split("/")[-1]
            try:
                _sg_mqtt[register] = float(msg.payload.decode())
            except (ValueError, UnicodeDecodeError):
                pass

        c = mqtt.Client()
        if MQTT_USER:
            c.username_pw_set(MQTT_USER, MQTT_PASS)
        c.on_connect = _on_connect
        c.on_message = _on_message
        c.connect_async(MQTT_HOST, MQTT_PORT, keepalive=60)
        c.loop_start()   # non-blocking background thread
    except ImportError:
        log.warning("[mqtt-sg] paho-mqtt not installed — pip install paho-mqtt")
    except Exception as e:
        log.warning(f"[mqtt-sg] failed to start: {e}")

def sg_read_mqtt() -> dict:
    """Build sg_read()-compatible dict from the ModbusTCP2MQTT MQTT cache.

    Register mapping (ModbusTCP2MQTT → Hearth):
      total_active_power   → pv_power   (W, PV generation)
      load_power_hybrid    → load_power (W, hybrid SH* models)
      load_power           → load_power (W, string SG* fallback)
      meter_power          → export_power signed (+ve=import, -ve=export) — SG* models
      import_from_grid /
      export_to_grid       → export_power computed — SH* hybrid models
    """
    if not _sg_mqtt:
        return {"status": "unknown"}

    pv_w   = _sg_mqtt.get("total_active_power", 0)
    load_w = _sg_mqtt.get("load_power_hybrid") or _sg_mqtt.get("load_power", 0)

    # Grid sign convention: positive = importing, negative = exporting
    # meter_power (SG* string): +ve=consuming, -ve=exporting  ← matches directly
    # export_to_grid / import_from_grid (SH* hybrid): both positive, compute net
    if "meter_power" in _sg_mqtt:
        grid_w = _sg_mqtt["meter_power"]
    else:
        grid_w = _sg_mqtt.get("import_from_grid", 0) - _sg_mqtt.get("export_to_grid", 0)

    return {
        "status":       "online",
        "pv_power":     pv_w,
        "load_power":   load_w,
        "export_power": grid_w,   # used as grid_kw in poll_user — negative = exporting
        "battery_power": 0,       # battery managed by Neovolt; ignored here
        "battery_soc":   0,
        "temperature":  _sg_mqtt.get("internal_temperature", 0),
        "daily_kwh":    _sg_mqtt.get("daily_power_yields", 0),
    }

# ─── NEOVOLT / BYTEWATT ───────────────────────────────────────
# Two protocols supported (set NEOVOLT_PROTOCOL env var):
#   "rest"   — proprietary HTTP API on port 8080 (original path)
#   "modbus" — Modbus TCP on port 502, slave 85 (same as HA integration)
#              Works with direct Ethernet OR EW11A WiFi RS485 adapter.
#
# Modbus register addresses derived from Bytewatt Modbus RTU Protocol V1.12.
# Verify against official doc if readings look wrong for your firmware version.

# Modbus register map (Function Code 03 — Read Holding Registers, slave 85)
_NV_REGS = {
    # Battery
    "batt_voltage":  (0x0100, 1, 0.1),   # V  ×0.1
    "batt_current":  (0x0101, 1, 0.1),   # A  ×0.1  signed
    "batt_soc":      (0x0102, 1, 1.0),   # %
    "batt_soh":      (0x0103, 1, 1.0),   # %
    "batt_temp":     (0x0104, 1, 0.1),   # °C ×0.1  signed
    "batt_temp_max": (0x0105, 1, 0.1),   # °C
    "batt_power":    (0x0107, 1, 1.0),   # W  signed (+charge / −discharge)
    # AC / Grid
    "grid_power":    (0x020A, 1, 1.0),   # W  signed (+import / −export)
    "load_power":    (0x020D, 1, 1.0),   # W  home load
    # PV (sum across strings)
    "pv_power":      (0x0304, 1, 1.0),   # W  PV1 power  (add 0x0306 for PV2)
    "pv2_power":     (0x0306, 1, 1.0),   # W  PV2 power
    # Daily energy (kWh ×0.1)
    "daily_pv_kwh":  (0x0020, 1, 0.1),
    "total_cycles":  (0x00A0, 1, 1.0),
}

def nv_read_modbus(host: str, port: int = 502, slave: int = 85) -> dict:
    """Read Neovolt battery state via direct Modbus TCP (Bytewatt protocol)."""
    if not host: return {"status": "not_configured"}
    try:
        from pymodbus.client import ModbusTcpClient
        c = ModbusTcpClient(host, port=port, timeout=4)
        if not c.connect(): return {"status": "offline"}
        d: dict = {"status": "online"}
        for name, (reg, cnt, scale) in _NV_REGS.items():
            r = c.read_holding_registers(reg, cnt, slave=slave)
            if not r.isError():
                raw = r.registers[0]
                if raw > 32767: raw -= 65536   # signed 16-bit
                d[name] = round(raw * scale, 2)
            _time.sleep(0.003)
        c.close()
        # Normalise to the same keys nv_read_rest() returns
        pv = d.get("pv_power", 0) + d.get("pv2_power", 0)
        return {
            "status":      "online",
            "soc":         d.get("batt_soc", 0),
            "soh":         d.get("batt_soh", 0),
            "power":       d.get("batt_power", 0),
            "solar_power": pv,
            "load_power":  d.get("load_power", 0),
            "grid_power":  d.get("grid_power", 0),
            "temp":        d.get("batt_temp", 0),
            "temp_max":    d.get("batt_temp_max", 0),
            "voltage":     d.get("batt_voltage", 0),
            "cycles":      int(d.get("total_cycles", 0)),
            "daily_kwh":   d.get("daily_pv_kwh", 0),
        }
    except ImportError: return {"status": "pymodbus_not_installed"}
    except Exception as e: return {"status": "offline", "error": str(e)}

async def nv_read(host: str, port: int = 8080, key: str = "",
                  slave: int = 85, protocol: str = "rest") -> dict:
    """Read Neovolt state. Routes to Modbus TCP or REST API based on protocol."""
    if not host: return {"status": "not_configured"}
    if protocol == "modbus":
        return await asyncio.to_thread(nv_read_modbus, host, port, slave)
    # REST path
    hdrs = {"Authorization": f"Bearer {key}"} if key else {}
    try:
        async with httpx.AsyncClient(timeout=5, headers=hdrs) as c:
            r = await c.get(f"http://{host}:{port}/api/v1/status"); r.raise_for_status()
            d = r.json()
            return {
                "status":      "online",
                "soc":         d.get("soc", 0),
                "soh":         d.get("batterySOH", d.get("soh", 0)),
                "power":       d.get("batteryPower", 0),
                "solar_power": d.get("pvPower", 0),
                "load_power":  d.get("loadPower", 0),
                "grid_power":  d.get("gridPower", 0),
                "temp":        d.get("batteryTemp", 0),
                "temp_max":    d.get("batteryTempMax", 0),
                "voltage":     d.get("batteryVoltage", 0),
                "cycles":      d.get("cycleCount", 0),
                "daily_kwh":   d.get("dailyKwh", 0),
            }
    except httpx.ConnectError: return {"status": "offline"}
    except Exception as e: return {"status": "offline", "error": str(e)}

# Dispatch mode mapping — HA integration modes → REST API modes
_NV_MODE = {
    "normal":           "self",
    "self_consumption": "self",
    "stop":             "self",       # stop force = return to normal
    "force_charge":     "charge",
    "forced_charge":    "charge",
    "force_discharge":  "discharge",
    "forced_discharge": "discharge",
    "feed_in":          "discharge",
    "dynamic_export":   "discharge",  # approximated; true dynamic export requires loop
    "no_charge":        "standby",
    "hold":             "standby",
}

async def nv_cmd(host: str, port: int, key: str, mode: str,
                 power: int = 0, target_soc: int = 100, cutoff_soc: int = 10) -> bool:
    """Send dispatch command to Neovolt REST API.

    Args:
        mode:       One of the _NV_MODE keys (or raw REST mode string)
        power:      Charge/discharge power in watts (0 = inverter default)
        target_soc: Stop charging when battery reaches this SOC % (for force_charge)
        cutoff_soc: Stop discharging when battery reaches this SOC % (for force_discharge)
    """
    if not host: return False
    m = _NV_MODE.get(mode, "self")
    hdrs = {"Content-Type": "application/json"}
    if key: hdrs["Authorization"] = f"Bearer {key}"
    payload: dict = {"mode": m}
    if power > 0:        payload["power"]      = power
    if m == "charge"   and target_soc != 100:  payload["target_soc"]  = target_soc
    if m == "discharge" and cutoff_soc != 10:  payload["cutoff_soc"]  = cutoff_soc
    try:
        async with httpx.AsyncClient(timeout=5, headers=hdrs) as c:
            r = await c.post(f"http://{host}:{port}/api/v1/control", json=payload)
            return r.status_code in (200, 204)
    except Exception: return False

# ─── NOTIFICATIONS ────────────────────────────────────────────
async def notify(s: dict, msg: str) -> None:
    ntfy = s.get("ntfy_topic", NTFY_TOPIC)
    wb   = s.get("webhook_url", WEBHOOK_URL)
    to   = s.get("notify_email", SMTP_TO)
    if ntfy:
        try:
            async with httpx.AsyncClient() as hc:
                await hc.post(f"https://ntfy.sh/{ntfy}", content=msg,
                              headers={"Title":"Hearth","Tags":"zap","Priority":"high"})
        except Exception: pass
    if wb and (s.get("user_id") in DEVICE_USER_IDS or await asyncio.to_thread(safe_webhook_url, wb)):
        try:
            async with httpx.AsyncClient() as hc: await hc.post(wb, json={"message": msg})
        except Exception: pass
    elif wb:
        log.warning(f"[{str(s.get('user_id',''))[:8]}] webhook skipped: must be a public https URL")
    if to and SMTP_HOST:
        try:
            m = MIMEText(msg); m["Subject"] = "Hearth Alert"; m["From"] = SMTP_USER; m["To"] = to
            ctx = ssl.create_default_context()
            with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as srv:
                srv.starttls(context=ctx); srv.login(SMTP_USER, SMTP_PASS); srv.sendmail(SMTP_USER, to, m.as_string())
        except Exception as e: log.warning(f"Email failed: {e}")

def mqtt_publish(topic: str, payload: str) -> None:
    if not MQTT_HOST: return
    try:
        import paho.mqtt.publish as publish
        publish.single(topic, payload, hostname=MQTT_HOST, port=MQTT_PORT)
    except Exception as e: log.warning(f"MQTT publish failed: {e}")

# ─── SAFETY ───────────────────────────────────────────────────
def can_discharge(soc: float, s: dict) -> bool:
    return soc > float(s.get("min_soc", 10))

def can_charge(soc: float, s: dict) -> bool:
    return soc < float(s.get("max_soc", 100))

# ─── AUTOMATION ENGINE ────────────────────────────────────────
def _time_match(trigger_type: str, val_str: str) -> bool:
    try:
        hh, mm = map(int, str(val_str).split(":"))
        now = datetime.now()
        t_min = hh * 60 + mm; now_min = now.hour * 60 + now.minute
        return now_min >= t_min if trigger_type == "time_after" else now_min < t_min
    except Exception: return False

async def run_autos(uid: str, s: dict, prices: dict, nv: dict, sg: dict, plan: str = "pro") -> None:
    if not prices: return
    if uid not in DEVICE_USER_IDS: return   # rules act on devices this server can reach
    ip   = float(prices.get("import_price", 0))
    fip  = float(prices.get("feedin_price", 0))
    soc  = float(nv.get("soc", 50))
    spike= prices.get("spike", False)
    solar= float(nv.get("solar_power", sg.get("pv_power", 0)) or 0) / 1000
    load = float(nv.get("load_power",  sg.get("load_power",0)) or 0) / 1000
    grid = float(sg.get("export_power", nv.get("grid_power", 0)) or 0) / 1000
    ren  = float(prices.get("renewables", 0))

    autos = await sb_get("automations", {"user_id": f"eq.{uid}", "enabled": "eq.true",
                                          "order": "sort_order.asc",
                                          "select": "id,name,trigger_type,trigger_value,action_command"})
    autos = billing.runnable_automations(autos, plan)
    nh=s.get("neovolt_host",NEOVOLT_HOST); np=int(s.get("neovolt_port",NEOVOLT_PORT)); nk=s.get("neovolt_api_key",NEOVOLT_KEY)
    sh=s.get("sungrow_host",SUNGROW_HOST); sp=int(s.get("sungrow_port",SUNGROW_PORT)); ss=int(s.get("sungrow_slave",SUNGROW_SLAVE))

    for a in autos:
        t = a.get("trigger_type", ""); tv = a.get("trigger_value") or "0"
        v = float(tv) if tv.replace(".","").replace("-","").isdigit() else 0

        fire = (
            (t == "spike"            and spike)                        or
            (t == "negative_import"  and ip < 0)                      or
            (t == "negative_feedin"  and fip < 0)                     or
            (t == "import_above"     and ip > v)                      or
            (t == "import_below"     and ip < v)                      or
            (t == "feedin_above"     and fip > v)                     or
            (t == "feedin_below"     and fip < v)                     or
            (t == "soc_above"        and soc > v)                     or
            (t == "soc_below"        and soc < v)                     or
            (t == "solar_above"      and solar > v)                   or
            (t == "solar_below"      and solar < v)                   or
            (t == "renewables_above" and ren > v)                     or
            (t == "grid_import"      and grid > v)                    or
            (t == "grid_export"      and grid < -v)                   or
            (t == "load_above"       and load > v)                    or
            (t in ("time_after","time_before") and _time_match(t, tv))
        )
        if not fire: continue

        cmd = a.get("action_command", "")
        log.info(f"[{uid[:8]}] Rule '{a['name']}' → {cmd}")

        # Safety checks before battery commands
        if cmd in ("Force Discharge","Feed-in Priority","Max Export") and not can_discharge(soc, s):
            log.info(f"[{uid[:8]}] Discharge blocked — SoC {soc:.0f}% ≤ min {s.get('min_soc',10)}%"); continue
        if cmd == "Force Charge" and not can_charge(soc, s):
            log.info(f"[{uid[:8]}] Charge blocked — SoC {soc:.0f}% ≥ max {s.get('max_soc',100)}%"); continue

        max_power = int(s.get("max_discharge_rate", 10000))

        if cmd in ("Force Discharge","Feed-in Priority","Max Export"):
            await nv_cmd(nh,np,nk,"forced_discharge",max_power)
            await asyncio.to_thread(sg_cmd,sh,sp,ss,"feed_in")
            gs(uid)["mode"]="feed_in"
        elif cmd == "Force Charge":
            await nv_cmd(nh,np,nk,"forced_charge",max_power)
            await asyncio.to_thread(sg_cmd,sh,sp,ss,"forced_charge")
            gs(uid)["mode"]="forced_charge"
        elif cmd == "Zero Export":
            await asyncio.to_thread(sg_cmd,sh,sp,ss,"export_limit",0)
        elif cmd == "Hold SoC":
            await nv_cmd(nh,np,nk,"hold"); gs(uid)["mode"]="hold"
        elif cmd in ("Self Consume","Normal Mode"):
            await nv_cmd(nh,np,nk,"self_consumption"); gs(uid)["mode"]="self_consumption"
        elif cmd == "Turn On":
            mqtt_publish(s.get("mqtt_topic","hearth-cloud/device/cmd"), "ON")
        elif cmd == "Turn Off":
            mqtt_publish(s.get("mqtt_topic","hearth-cloud/device/cmd"), "OFF")

        await sb_patch("automations", f"id=eq.{a['id']}", {"last_fired": datetime.now().isoformat()})
        msg = f"Rule fired: {a['name']} → {cmd} (import={ip:.1f}c, FiT={fip:.1f}c, SoC={soc:.0f}%)"
        await sb_insert("alerts", {"user_id":uid,"level":"automation","message":msg,"rule_name":a["name"]})
        if billing.limits(plan)["notifications"]: await notify(s, msg)
        break  # first match wins

# ─── MAIN POLL ────────────────────────────────────────────────
async def poll_user(s: dict, plan: str = "pro", synced: bool = False) -> None:
    uid = s["user_id"]; st = gs(uid)
    prices = await fetch_prices(s)
    if synced:
        # Home Assistant sends device data and totals; only keep prices fresh here.
        if prices:
            await sb_upsert("system_state", {"user_id": uid, **_price_fields(prices),
                                             "updated_at": datetime.now().isoformat()}, "user_id")
            await sb_insert("price_history", {"user_id": uid, **_price_fields(prices), "recorded_at": datetime.now().isoformat()})
        return
    if uid not in DEVICE_USER_IDS:
        # Shared deployment: prices only. Device data will arrive from the Home Assistant integration.
        sg = {"status": "not_connected"}; nv = {"status": "not_connected"}
    # Prefer ModbusTCP2MQTT (MQTT) when configured and data is flowing;
    # fall back to direct Modbus TCP otherwise.
    elif SUNGROW_MQTT_TOPIC and _sg_mqtt:
        sg = sg_read_mqtt()
    else:
        sg = await asyncio.to_thread(sg_read, s.get("sungrow_host",SUNGROW_HOST), int(s.get("sungrow_port",SUNGROW_PORT)), int(s.get("sungrow_slave",SUNGROW_SLAVE)))
    if uid in DEVICE_USER_IDS:
        nv = await nv_read(
            s.get("neovolt_host", NEOVOLT_HOST),
            int(s.get("neovolt_port", NEOVOLT_PORT)),
            s.get("neovolt_api_key", NEOVOLT_KEY),
            slave=int(s.get("neovolt_slave", NEOVOLT_SLAVE)),
            protocol=s.get("neovolt_protocol", NEOVOLT_PROTO),
        )
    # Staleness tracking: increment failure counter, reset on success
    nv_ok = nv.get("status") == "online"
    st.setdefault("nv_fail", 0)
    st["nv_fail"] = 0 if nv_ok else st["nv_fail"] + 1
    nv_stale = st["nv_fail"] >= 3   # mark stale after 3 consecutive failures

    soc    = float(nv.get("soc",0)) if nv.get("status")=="online" else 0
    solar  = float(nv.get("solar_power", sg.get("pv_power",0)) or 0)/1000
    load   = float(nv.get("load_power",  sg.get("load_power",0)) or 0)/1000
    grid_kw= float(sg.get("export_power", nv.get("grid_power",0)) or 0)/1000
    batt_kw= float(sg.get("battery_power",nv.get("power",0))      or 0)/1000
    ip  = float(prices.get("import_price",0)) if prices else 0
    fip = float(prices.get("feedin_price",0)) if prices else 0
    poll_h = POLL_INTERVAL/3600

    # Accumulate earnings (P0-6: includes battery degradation cost)
    deg = float(s.get("battery_degradation_cost", 0))  # $/kWh user-set
    if fip>0 and grid_kw<-0.1: st["earn"]+=abs(grid_kw)*fip/100*poll_h; st["exp_kwh"]+=abs(grid_kw)*poll_h
    if grid_kw>0.1:             st["cost"]+=grid_kw*ip/100*poll_h;      st["imp_kwh"]+=grid_kw*poll_h
    if deg>0 and batt_kw<-0.1: st["cost"]+=abs(batt_kw)*deg*poll_h     # cycle wear cost
    st["solar_kwh"]+=solar*poll_h

    # Write system state → triggers Realtime → frontend updates
    nv_status = "stale" if nv_stale else nv.get("status", "unknown")
    await sb_upsert("system_state", {
        "user_id":uid,
        "import_price":  prices.get("import_price",0)  if prices else 0,
        "feedin_price":  prices.get("feedin_price",0)  if prices else 0,
        "renewables":    prices.get("renewables",0)    if prices else 0,
        "descriptor":    prices.get("descriptor","neutral") if prices else "neutral",
        "spike":         prices.get("spike",False)     if prices else False,
        "soc":           soc,
        "mode":          st["mode"],
        "solar_kw":      round(solar, 2),
        "grid_kw":       round(grid_kw, 2),
        "load_kw":       round(load, 2),
        "battery_kw":    round(batt_kw, 2),
        "source":        prices.get("source","unknown") if prices else "unknown",
        "sungrow_status": sg.get("status","unknown"),
        "neovolt_status": nv_status,
        # Extended battery data (available when neovolt online)
        "battery_soh":   nv.get("soh", 0),
        "battery_temp":  nv.get("temp", 0),
        "battery_voltage": nv.get("voltage", 0),
        "updated_at":    datetime.now().isoformat(),
    }, "user_id")

    # Write price history (for Forecast tab charts)
    if prices:
        await sb_insert("price_history",{"user_id":uid,"import_price":prices.get("import_price",0),"feedin_price":prices.get("feedin_price",0),"renewables":prices.get("renewables",0),"descriptor":prices.get("descriptor","neutral"),"spike":prices.get("spike",False),"source":prices.get("source","unknown"),"recorded_at":datetime.now().isoformat()})

    # Write earnings (today's running total)
    await sb_upsert("earnings",{"user_id":uid,"date":date.today().isoformat(),"earned_dollars":round(st["earn"],4),"cost_dollars":round(st["cost"],4),"solar_kwh":round(st["solar_kwh"],4),"exported_kwh":round(st["exp_kwh"],4),"imported_kwh":round(st["imp_kwh"],4),"updated_at":datetime.now().isoformat()},"user_id,date")

    # Update device last_seen status
    await sb_patch("devices",f"user_id=eq.{uid}&type=eq.inverter",{"status":sg.get("status","unknown"),"last_seen":datetime.now().isoformat()})
    await sb_patch("devices",f"user_id=eq.{uid}&type=eq.battery", {"status":nv.get("status","unknown"),"last_seen":datetime.now().isoformat()})

    # Spike alert — at most once every 10 minutes per user
    if prices and prices.get("spike") and ip > 300:
        now_ts = _time.time()
        if now_ts - st.get("last_spike_alert", 0) > 600:
            await sb_insert("alerts", {"user_id": uid, "level": "spike",
                                       "message": f"⚡ Price spike: {ip:.0f}c/kWh — battery discharging"})
            st["last_spike_alert"] = now_ts

    await run_autos(uid, s, prices, nv, sg, plan)
    # [P2-3] influx_publish hook point — add InfluxDB writer here
    log.info(f"[{uid[:8]}] import={ip:.1f}c fit={fip:.1f}c soc={soc:.0f}% sg={sg.get('status')} nv={nv.get('status')}")

_SETTINGS_SELECT = (
        "user_id,retailer,amber_api_key,amber_site_id,"
        "localvolts_key,localvolts_nmi,localvolts_partner_id,"
        "aemo_region,"
        "sungrow_host,sungrow_port,sungrow_slave,"
        "neovolt_host,neovolt_port,neovolt_api_key,neovolt_protocol,neovolt_slave,"
        "ntfy_topic,webhook_url,notify_email,notify_spike,notify_negative,notify_soc_low,"
        "min_soc,max_soc,reserve_soc,battery_degradation_cost,max_discharge_rate,"
        "poll_interval"
    )

def _price_fields(prices: dict) -> dict:
    return {"import_price": prices.get("import_price", 0), "feedin_price": prices.get("feedin_price", 0),
            "renewables": prices.get("renewables", 0), "descriptor": prices.get("descriptor", "neutral"),
            "spike": prices.get("spike", False), "source": prices.get("source", "unknown")}

async def synced_users() -> set:
    since = (datetime.now(timezone.utc) - timedelta(seconds=SYNC_FRESH_SECONDS)).isoformat()
    rows = await sb_get("homes", {"select": "user_id", "last_seen_at": f"gte.{since}"})
    return {r["user_id"] for r in rows}

async def poll_all(only_uid: Optional[str] = None) -> None:
    if not SUPABASE_URL or not SUPABASE_KEY:
        log.warning("Supabase not configured"); return
    params = {"select": _SETTINGS_SELECT}
    if only_uid: params["user_id"] = f"eq.{only_uid}"
    users = await sb_get("settings", params)
    if not users: log.info("No users configured"); return
    plans = await plan_map()
    synced = await synced_users()
    results = await asyncio.gather(*[poll_user(u, _plan(plans, u["user_id"]), u["user_id"] in synced) for u in users],
                                   return_exceptions=True)
    for i,r in enumerate(results):
        if isinstance(r,Exception): log.error(f"Poll error [{users[i]['user_id'][:8]}]: {r}")
    if ws_clients:
        pl = json.dumps({"type":"poll_complete","ts":datetime.now().isoformat()})
        for ws in list(ws_clients):
            try: await ws.send_text(pl)
            except Exception: ws_clients.remove(ws)

async def prune_history() -> None:
    """Daily: delete price history older than each plan keeps."""
    if not SUPABASE_URL or not SUPABASE_KEY:
        return
    plans = await plan_map()
    users = await sb_get("settings", {"select": "user_id"})
    by_days: Dict[int, List[str]] = {}
    for u in users:
        by_days.setdefault(billing.limits(_plan(plans, u["user_id"]))["history_days"], []).append(u["user_id"])
    for days, uids in by_days.items():
        cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
        for i in range(0, len(uids), 100):
            ids = ",".join(uids[i:i + 100])
            await sb_delete("price_history", f"user_id=in.({ids})&recorded_at=lt.{cutoff}")

# ─── APP ──────────────────────────────────────────────────────
scheduler = AsyncIOScheduler()

@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info(f"Hearth Backend v2 — poll every {POLL_INTERVAL}s, advisor every {ADVISOR_INTERVAL}s")
    if not SUPABASE_URL: log.warning("⚠  SUPABASE_URL not set")
    if not SUPABASE_KEY: log.warning("⚠  SUPABASE_SERVICE_KEY not set")
    if SUNGROW_MQTT_TOPIC: _start_sungrow_mqtt_sub()
    scheduler.add_job(poll_all,         "interval", seconds=POLL_INTERVAL,    id="poll",    max_instances=1)
    scheduler.add_job(advisor_cron_job, "interval", seconds=ADVISOR_INTERVAL, id="advisor", max_instances=1)
    scheduler.add_job(prune_history,    "interval", hours=24,                 id="prune",   max_instances=1)
    if not BILLING_ENABLED: log.info("Billing off (no STRIPE_SECRET_KEY): every user gets Pro")
    if not ALLOWED_ORIGINS: log.warning("⚠  APP_URL / ALLOWED_ORIGINS not set: browsers on other origins are refused")
    global _http
    _http = httpx.AsyncClient(timeout=8, follow_redirects=True)
    scheduler.start(); await poll_all(); await advisor_cron_job()
    yield
    scheduler.shutdown()
    await _http.aclose()

app = FastAPI(title="Hearth API v2",version="2.0.0",lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,          # the web app is served from the same origin; list others here
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)

_hits: Dict[str, List[float]] = {}

@app.middleware("http")
async def guard(request: Request, call_next):
    """Per-address rate limit on /api, and standard security headers on every response."""
    path = request.url.path
    if path.startswith("/api/") and path not in ("/api/health", "/api/billing/webhook"):
        ip = (request.headers.get("x-forwarded-for", "").split(",")[0].strip()
              or (request.client.host if request.client else "?"))
        now = _time.time()
        recent = [t for t in _hits.get(ip, []) if now - t < 60]
        if len(recent) >= RATE_LIMIT_PER_MIN:
            return JSONResponse({"detail": "Too many requests"}, status_code=429, headers={"Retry-After": "30"})
        recent.append(now); _hits[ip] = recent
        if len(_hits) > 20000: _hits.clear()
    resp = await call_next(request)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("X-Frame-Options", "DENY")
    resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    resp.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    if request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https":
        resp.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    if path.startswith("/api/"):
        resp.headers.setdefault("Cache-Control", "no-store")
    return resp

@app.get("/api/health")
async def health():
    return {"status":"ok","supabase":"configured" if SUPABASE_URL else "missing","billing":BILLING_ENABLED,"ts":datetime.now().isoformat()}

@app.get("/api/state")
async def get_state(user: dict = Depends(current_user)):
    """Return the signed-in user's latest system state."""
    rows = await sb_get("system_state", {"user_id": f"eq.{user['id']}", "limit": "1"})
    if not rows:
        raise HTTPException(503, "No state data yet")
    state = dict(rows[0])
    uid = state.get("user_id", "")
    # Merge in-memory running totals (more up-to-date than Supabase earnings row)
    if uid in user_states:
        mem = user_states[uid]
        state["earned_today"]    = round(mem.get("earn", 0), 4)
        state["cost_today"]      = round(mem.get("cost", 0), 4)
        state["solar_kwh_today"] = round(mem.get("solar_kwh", 0), 3)
        state["exported_kwh"]    = round(mem.get("exp_kwh", 0), 3)
        state["imported_kwh"]    = round(mem.get("imp_kwh", 0), 3)
    return state

_last_refresh: Dict[str, float] = {}

@app.post("/api/refresh")
async def refresh(user: dict = Depends(current_user)):
    uid = user["id"]
    if _time.time() - _last_refresh.get(uid, 0) < 10:
        raise HTTPException(429, "Refreshed a moment ago")
    _last_refresh[uid] = _time.time()
    await poll_all(only_uid=uid); return {"ok":True}

class CtrlReq(BaseModel):
    device:     str
    command:    str
    power:      Optional[int] = 0
    value:      Optional[int] = 0
    target_soc: Optional[int] = 100   # force charge — stop at this SOC %
    cutoff_soc: Optional[int] = 10    # force discharge — stop at this SOC %

@app.post("/api/control")
async def ctrl(req:CtrlReq, user: dict = Depends(current_user)):
    require_device_access(user["id"])
    if req.device=="neovolt":
        ok=await nv_cmd(NEOVOLT_HOST,NEOVOLT_PORT,NEOVOLT_KEY,req.command,req.power,req.target_soc,req.cutoff_soc)
    elif req.device=="sungrow":
        cmd = "export_limit" if req.command in ("zero_export","export_limit") else req.command
        ok=await asyncio.to_thread(sg_cmd,SUNGROW_HOST,SUNGROW_PORT,SUNGROW_SLAVE,cmd,req.value)
    else: raise HTTPException(400,"Unknown device")
    return {"ok":ok,"device":req.device,"command":req.command}

# ─── DEVICE CONNECTION TEST ───────────────────────────────────
class TestDeviceReq(BaseModel):
    host:        str
    port:        int = 502
    protocol:    str = ""
    api_key:     str = ""
    device_type: str = "battery"   # "battery" | "inverter"
    slave:       int = 1

@app.post("/api/test-device")
async def test_device(req: TestDeviceReq, user: dict = Depends(current_user)):
    """Test connectivity and return live readings for a device."""
    require_device_access(user["id"])
    if not req.host:
        return {"status": "not_configured"}
    if req.device_type == "battery":
        if "modbus" in req.protocol.lower():
            data = await asyncio.to_thread(nv_read_modbus, req.host, req.port, req.slave)
        else:
            data = await nv_read(req.host, req.port, req.api_key, slave=req.slave)
    elif req.device_type == "inverter":
        data = await asyncio.to_thread(sg_read, req.host, req.port, req.slave)
    else:
        data = {"status": "unknown_type"}
    return data

# ─── RULE-BASED ADVISOR ───────────────────────────────────────
def generate_advice(price: float, feedin: float, soc: float,
                    solar_kw: float, grid_kw: float, renewables: float) -> list[str]:
    """Return up to 5 actionable recommendations based purely on live system data."""
    recs: list[str] = []

    # ── Battery charge / discharge ──
    if price < 0:
        if soc < 90:
            recs.append(f"Import price is NEGATIVE ({price:.1f}¢) — charge battery now. You are being paid to consume power.")
        else:
            recs.append(f"Import price is NEGATIVE ({price:.1f}¢) — battery is full. Run high-load appliances (EV charger, hot water boost, pool pump).")
    elif price < 5:
        if soc < 80:
            recs.append(f"Import price is very low ({price:.1f}¢) — good time to top up battery from the grid before prices rise.")
    elif price >= 300:
        if soc > 20:
            recs.append(f"PRICE SPIKE ({price:.1f}¢) — discharge battery immediately. Every kWh avoided saves {price/100:.2f} dollars.")
        recs.append(f"PRICE SPIKE — defer all non-essential loads (dishwasher, dryer, oven) until prices drop.")
    elif price >= 100:
        if soc > 20:
            recs.append(f"Very high price ({price:.1f}¢) — discharge battery to cover home load and avoid grid import.")
    elif price >= 40:
        if soc > 20:
            recs.append(f"High price ({price:.1f}¢) — use stored battery energy rather than importing from the grid.")

    # ── Feed-in tariff ──
    if feedin < 0:
        recs.append(f"Feed-in price is negative ({feedin:.1f}¢) — stop exporting. Charge battery or increase home load consumption.")
    elif feedin > 20 and solar_kw > 0.5:
        recs.append(f"Feed-in rate is {feedin:.1f}¢ with {solar_kw:.1f} kW solar — maximise grid export now for best earnings.")

    # ── Solar surplus ──
    if solar_kw > 2 and soc < 85 and feedin <= 10:
        recs.append(f"{solar_kw:.1f} kW solar available and battery at {soc:.0f}% — let battery absorb the surplus before it spills to grid at low rates.")

    # ── SoC management ──
    if soc < 15:
        recs.append(f"Battery critically low ({soc:.0f}%) — avoid further discharge to protect battery health and maintain backup reserve.")
    elif soc > 90 and price < 15 and solar_kw < 1:
        recs.append(f"Battery nearly full ({soc:.0f}%) with cheap grid power — run discretionary loads now to free up capacity for tomorrow's solar.")

    # ── Renewables ──
    if renewables >= 80:
        recs.append(f"Grid is {renewables:.0f}% renewable right now — ideal time to charge battery with clean energy.")
    elif renewables < 30 and soc > 40:
        recs.append(f"Grid is only {renewables:.0f}% renewable — prefer stored solar from battery over grid import to reduce emissions.")

    # ── Grid import warning ──
    if grid_kw > 3 and price >= 25:
        recs.append(f"Importing {grid_kw:.1f} kW at {price:.1f}¢ — check whether battery or solar can cover this load.")

    # ── Fallback ──
    if not recs:
        recs.append(f"System is balanced — import {price:.1f}¢, feed-in {feedin:.1f}¢, SoC {soc:.0f}%, solar {solar_kw:.1f} kW. No immediate action needed.")

    return recs[:5]

async def advisor_cron_job(only_uid: Optional[str] = None) -> None:
    """Scheduled: generate rule-based tips for Pro users and store in system_state."""
    if not SUPABASE_URL or not SUPABASE_KEY:
        return
    # Fetch live state for all users
    params = {"select": "user_id,import_price,feedin_price,soc,solar_kw,grid_kw,renewables"}
    if only_uid: params["user_id"] = f"eq.{only_uid}"
    rows = await sb_get("system_state", params)
    if not rows:
        log.debug("[advisor] no system_state rows yet — skipping"); return

    # Fetch per-user notification prefs
    sett_rows = await sb_get("settings", {"select": "user_id,ntfy_topic,webhook_url,notify_email,notify_spike,notify_negative,notify_soc_low"})
    sett_map: dict = {r["user_id"]: r for r in (sett_rows or [])}
    plans = await plan_map()

    now = datetime.now().isoformat()
    for row in rows:
        uid  = row["user_id"]
        if not billing.limits(_plan(plans, uid))["advisor"]: continue
        ip   = float(row.get("import_price", 0))
        fip  = float(row.get("feedin_price", 0))
        soc  = float(row.get("soc", 0))
        sol  = float(row.get("solar_kw", 0))
        grid = float(row.get("grid_kw", 0))
        ren  = float(row.get("renewables", 0))

        tips = generate_advice(ip, fip, soc, sol, grid, ren)

        # Persist tips back into system_state (Realtime delivers to frontend)
        await sb_patch("system_state", f"user_id=eq.{uid}", {
            "advisor_tips": tips,
            "advisor_updated_at": now,
        })

        # High-priority notifications
        s = sett_map.get(uid, {})
        if s.get("notify_spike", True) and ip >= 300:
            await notify(s, f"⚡ Price spike {ip:.0f}¢ — advisor: discharge battery immediately")
        elif s.get("notify_negative", True) and fip < 0:
            await notify(s, f"⚠️ Feed-in negative ({fip:.1f}¢) — advisor: stop exporting")
        elif s.get("notify_soc_low", True) and soc < 15:
            await notify(s, f"🔋 Battery critically low ({soc:.0f}%) — advisor alert")

        log.info(f"[advisor] uid={uid[:8]} tips={len(tips)} ip={ip:.1f}¢ soc={soc:.0f}%")

@app.get("/api/advisor")
async def advisor(price: float = 0, feedin: float = 0, soc: float = 0,
                  solar_kw: float = 0, grid_kw: float = 0, renewables: float = 0,
                  user: dict = Depends(current_user)):
    """On-demand: instant tips from query params (no DB write)."""
    tips = generate_advice(price, feedin, soc, solar_kw, grid_kw, renewables)
    return {"tips": tips}

@app.post("/api/advisor/run")
async def advisor_run(user: dict = Depends(current_user)):
    """Run the advisor now for the signed-in user (Pro)."""
    if not billing.limits(await plan_for(user["id"]))["advisor"]:
        raise HTTPException(402, "The advisor is part of Hearth Pro")
    await advisor_cron_job(only_uid=user["id"])
    return {"ok": True}

# ─── BILLING (Stripe) ─────────────────────────────────────────
async def stripe_post(path: str, data: dict) -> dict:
    r = await _http_client().post(f"{STRIPE_API}/{path}", data=data,
                                  headers={"Authorization": f"Bearer {STRIPE_SECRET_KEY}"})
    body = r.json()
    if r.status_code >= 400:
        log.error(f"stripe {path}: {r.status_code} {body.get('error', {}).get('message')}")
        raise HTTPException(502, "Payment provider error")
    return body

async def _subscription(uid: str) -> Optional[dict]:
    rows = await sb_get("subscriptions", {"user_id": f"eq.{uid}", "select": "*"})
    return rows[0] if rows else None

def _require_billing() -> None:
    if not BILLING_ENABLED or not APP_URL:
        raise HTTPException(503, "Billing is not set up on this server")

@app.get("/api/billing/status")
async def billing_status(user: dict = Depends(current_user)):
    sub = await _subscription(user["id"]) if BILLING_ENABLED else None
    plan = billing.plan_of(sub, BILLING_ENABLED)
    return {
        "enabled": BILLING_ENABLED,
        "plan": plan,
        "limits": billing.limits(plan),
        "status": (sub or {}).get("status"),
        "current_period_end": (sub or {}).get("current_period_end"),
        "cancel_at_period_end": bool((sub or {}).get("cancel_at_period_end")),
        "has_customer": bool((sub or {}).get("stripe_customer_id")),
        "intervals": [k for k, v in STRIPE_PRICES.items() if v],
        "device_access": user["id"] in DEVICE_USER_IDS,
        "trial_days": billing.trial_days(sub, STRIPE_TRIAL_DAYS) if BILLING_ENABLED else 0,
    }

class CheckoutReq(BaseModel):
    interval: str = "month"   # "month" | "year"

@app.post("/api/billing/checkout")
async def billing_checkout(req: CheckoutReq, user: dict = Depends(current_user)):
    _require_billing()
    price = STRIPE_PRICES.get(req.interval)
    if not price:
        raise HTTPException(400, "That billing period isn't offered")
    uid = user["id"]
    sub = await _subscription(uid)
    if billing.plan_of(sub) == "pro":
        raise HTTPException(409, "You're already on Pro")
    customer = (sub or {}).get("stripe_customer_id")
    if not customer:
        c = await stripe_post("customers", {"email": user.get("email") or "", "metadata[user_id]": uid})
        customer = c["id"]
        await sb_upsert("subscriptions", {"user_id": uid, "stripe_customer_id": customer,
                                          "updated_at": datetime.now(timezone.utc).isoformat()}, "user_id")
    data = {
        "mode": "subscription",
        "customer": customer,
        "client_reference_id": uid,
        "line_items[0][price]": price,
        "line_items[0][quantity]": "1",
        "subscription_data[metadata][user_id]": uid,
        "allow_promotion_codes": "true",
        "success_url": f"{APP_URL}/?billing=success",
        "cancel_url": f"{APP_URL}/?billing=cancelled",
    }
    if STRIPE_AUTOMATIC_TAX:
        data |= {"automatic_tax[enabled]": "true", "customer_update[address]": "auto"}
    trial = billing.trial_days(sub, STRIPE_TRIAL_DAYS)
    if trial:
        data["subscription_data[trial_period_days]"] = str(trial)
    session = await stripe_post("checkout/sessions", data)
    return {"url": session["url"]}

@app.post("/api/billing/portal")
async def billing_portal(user: dict = Depends(current_user)):
    _require_billing()
    sub = await _subscription(user["id"])
    if not (sub or {}).get("stripe_customer_id"):
        raise HTTPException(404, "No billing account yet")
    session = await stripe_post("billing_portal/sessions",
                                {"customer": sub["stripe_customer_id"], "return_url": f"{APP_URL}/"})
    return {"url": session["url"]}

@app.post("/api/billing/webhook", include_in_schema=False)
async def billing_webhook(request: Request):
    payload = await request.body()
    try:
        billing.verify_stripe_signature(payload, request.headers.get("stripe-signature", ""), STRIPE_WEBHOOK_SECRET)
    except billing.SignatureError as e:
        log.warning(f"stripe webhook rejected: {e}")
        raise HTTPException(400, "Bad signature")
    event = json.loads(payload)
    # Stripe retries; record each event id once and skip repeats.
    r = await _http_client().post(f"{SUPABASE_URL}/rest/v1/billing_events",
                                  headers=_sb_hdrs({"Prefer": "return=minimal"}),
                                  json={"id": event.get("id"), "type": event.get("type")})
    if r.status_code == 409:
        return {"ok": True, "duplicate": True}
    if r.status_code not in (200, 201):
        raise HTTPException(500, "Could not record event")   # Stripe will retry

    link = billing.checkout_link(event)
    if link:
        await sb_upsert("subscriptions", link | {"updated_at": datetime.now(timezone.utc).isoformat()}, "user_id")
        return {"ok": True}

    row = billing.subscription_row(event, PRO_PRICE_IDS)
    if row:
        stored = None
        if row["user_id"]:
            stored = await _subscription(row["user_id"])
        elif row["stripe_customer_id"]:
            found = await sb_get("subscriptions", {"stripe_customer_id": f"eq.{row['stripe_customer_id']}", "select": "*"})
            stored = found[0] if found else None
            row["user_id"] = stored["user_id"] if stored else None
        if not row["user_id"]:
            log.warning(f"stripe event {event.get('id')}: no Hearth user for customer")
            return {"ok": True}
        if billing.is_newer(row, stored):
            await sb_upsert("subscriptions", row | {"updated_at": datetime.now(timezone.utc).isoformat()}, "user_id")
    return {"ok": True}

@app.websocket("/ws")
async def ws_ep(ws:WebSocket):
    await ws.accept(); ws_clients.append(ws)
    try:
        while True:
            msg=await ws.receive_text()
            if json.loads(msg).get("type")=="ping": await ws.send_text(json.dumps({"type":"pong"}))
    except WebSocketDisconnect: pass
    finally:
        if ws in ws_clients: ws_clients.remove(ws)

# ─── HOME ASSISTANT LINK ──────────────────────────────────────
# Each Home Assistant install gets its own token (shown once, stored hashed). The Hearth integration
# posts a snapshot to /api/sync with it; nothing in Home Assistant is opened to the internet.
class HomeReq(BaseModel):
    name: str = "Home"

@app.get("/api/homes")
async def list_homes(user: dict = Depends(current_user)):
    return await sb_get("homes", {"user_id": f"eq.{user['id']}", "order": "created_at.asc",
                                  "select": "id,name,token_prefix,created_at,last_seen_at,integration_version"})

@app.post("/api/homes")
async def create_home(req: HomeReq, user: dict = Depends(current_user)):
    uid = user["id"]
    have = await sb_get("homes", {"user_id": f"eq.{uid}", "select": "id"})
    cap = billing.limits(await plan_for(uid))["homes"]
    if len(have) >= cap:
        raise HTTPException(402, f"Your plan links up to {cap} home{'s' if cap != 1 else ''}")
    token = billing.new_home_token()
    r = await _http_client().post(f"{SUPABASE_URL}/rest/v1/homes", headers=_sb_hdrs({"Prefer": "return=representation"}),
                                  json={"user_id": uid, "name": req.name.strip()[:60] or "Home",
                                        "token_hash": billing.hash_token(token), "token_prefix": token[:12]})
    if r.status_code not in (200, 201):
        raise HTTPException(500, "Could not create the link")
    home = r.json()[0]
    return {"id": home["id"], "name": home["name"], "token": token}   # the only time the token is shown

@app.delete("/api/homes/{home_id}")
async def delete_home(home_id: str, user: dict = Depends(current_user)):
    try:
        import uuid; uuid.UUID(home_id)
    except ValueError:
        raise HTTPException(400, "Bad id")
    await sb_delete("homes", f"id=eq.{home_id}&user_id=eq.{user['id']}")
    return {"ok": True}

class SyncReq(BaseModel):
    """A snapshot from the Hearth Home Assistant integration. Powers in kW, prices in c/kWh, energy in kWh."""
    integration_version: Optional[str] = None
    soc:          Optional[float] = None
    solar_kw:     Optional[float] = None
    load_kw:      Optional[float] = None
    grid_kw:      Optional[float] = None   # + importing, - exporting
    battery_kw:   Optional[float] = None   # + charging, - discharging
    import_price: Optional[float] = None
    feedin_price: Optional[float] = None
    mode:         Optional[str] = None
    battery_soh:  Optional[float] = None
    battery_temp: Optional[float] = None
    earned_today: Optional[float] = None   # dollars
    cost_today:   Optional[float] = None
    solar_kwh_today: Optional[float] = None
    exported_kwh_today: Optional[float] = None
    imported_kwh_today: Optional[float] = None

_last_sync: Dict[str, float] = {}

def _clamp(v: Optional[float], lo: float, hi: float) -> Optional[float]:
    return None if v is None else max(lo, min(hi, float(v)))

@app.post("/api/sync")
async def sync(req: SyncReq, authorization: str = Header(default="")):
    token = authorization.partition(" ")[2].strip()
    if not billing.looks_like_home_token(token):
        raise HTTPException(401, "Link token required")
    rows = await sb_get("homes", {"token_hash": f"eq.{billing.hash_token(token)}", "select": "id,user_id"})
    if not rows:
        raise HTTPException(401, "This link was removed. Create a new one in Hearth Cloud.")
    home, uid = rows[0]["id"], rows[0]["user_id"]
    plan = await plan_for(uid)
    ok, wait = billing.sync_allowed(_last_sync.get(home), plan, _time.time())
    if not ok:
        return JSONResponse({"ok": False, "next_sync_seconds": wait, "plan": plan}, status_code=429)
    _last_sync[home] = _time.time()
    now = datetime.now().isoformat()
    state = {
        "soc": _clamp(req.soc, 0, 100), "solar_kw": _clamp(req.solar_kw, 0, 1000), "load_kw": _clamp(req.load_kw, 0, 1000),
        "grid_kw": _clamp(req.grid_kw, -1000, 1000), "battery_kw": _clamp(req.battery_kw, -1000, 1000),
        "import_price": _clamp(req.import_price, -2000, 2000), "feedin_price": _clamp(req.feedin_price, -2000, 2000),
        "mode": (req.mode or "")[:40] or None, "battery_soh": _clamp(req.battery_soh, 0, 100),
        "battery_temp": _clamp(req.battery_temp, -40, 100),
    }
    state = {k: v for k, v in state.items() if v is not None}
    if req.import_price is not None:
        state["source"] = "home_assistant"
    await sb_upsert("system_state", {"user_id": uid, **state, "sungrow_status": "online", "neovolt_status": "online",
                                     "updated_at": now}, "user_id")
    totals = {"earned_dollars": _clamp(req.earned_today, 0, 10000), "cost_dollars": _clamp(req.cost_today, 0, 10000),
              "solar_kwh": _clamp(req.solar_kwh_today, 0, 10000), "exported_kwh": _clamp(req.exported_kwh_today, 0, 10000),
              "imported_kwh": _clamp(req.imported_kwh_today, 0, 10000)}
    totals = {k: v for k, v in totals.items() if v is not None}
    if totals:
        await sb_upsert("earnings", {"user_id": uid, "date": date.today().isoformat(), **totals, "updated_at": now}, "user_id,date")
    await sb_patch("homes", f"id=eq.{home}", {"last_seen_at": datetime.now(timezone.utc).isoformat(),
                                              "integration_version": (req.integration_version or "")[:20] or None})
    return {"ok": True, "next_sync_seconds": wait, "plan": plan}

# ─── ACCOUNT ──────────────────────────────────────────────────
_EXPORT_TABLES = ["profiles", "settings", "devices", "automations", "system_state", "earnings", "alerts", "subscriptions"]

@app.get("/api/account/export")
async def account_export(user: dict = Depends(current_user)):
    """Everything stored about the signed-in user, as JSON (price history: last 30 days)."""
    uid = user["id"]
    out: dict = {"exported_at": datetime.now(timezone.utc).isoformat(), "email": user.get("email")}
    for t in _EXPORT_TABLES:
        out[t] = await sb_get(t, {("id" if t == "profiles" else "user_id"): f"eq.{uid}", "select": "*"})
    since = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
    out["price_history"] = await sb_get("price_history", {"user_id": f"eq.{uid}", "recorded_at": f"gte.{since}", "select": "*"})
    out["homes"] = await list_homes(user)
    return JSONResponse(out, headers={"Content-Disposition": 'attachment; filename="hearth-cloud-export.json"'})

class DeleteReq(BaseModel):
    confirm: str

@app.post("/api/account/delete")
async def account_delete(req: DeleteReq, user: dict = Depends(current_user)):
    """Cancel any subscription now and delete the account and all its data."""
    if req.confirm != "DELETE":
        raise HTTPException(400, 'Type DELETE to confirm')
    uid = user["id"]
    sub = await _subscription(uid) if BILLING_ENABLED else None
    if sub and sub.get("stripe_subscription_id") and sub.get("status") not in ("canceled", "incomplete_expired"):
        r = await _http_client().delete(f"{STRIPE_API}/subscriptions/{sub['stripe_subscription_id']}",
                                        headers={"Authorization": f"Bearer {STRIPE_SECRET_KEY}"})
        if r.status_code >= 400 and r.status_code != 404:
            raise HTTPException(502, "Could not cancel your subscription; nothing was deleted")
    r = await _http_client().delete(f"{SUPABASE_URL}/auth/v1/admin/users/{uid}",
                                    headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"})
    if r.status_code not in (200, 204):
        raise HTTPException(500, "Could not delete the account")
    user_states.pop(uid, None)
    log.info(f"[{uid[:8]}] account deleted")
    return {"ok": True}   # every table cascades from auth.users

# ─── STATIC FILE SERVING (React SPA) ─────────────────────────
# Serves the Vite-built frontend from dist/ at the repo root.
# All non-API routes return index.html so React Router works.
_DIST = os.path.join(os.path.dirname(__file__), "..", "dist")

if os.path.exists(_DIST):
    app.mount("/assets", StaticFiles(directory=os.path.join(_DIST, "assets")), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str):
        root = os.path.realpath(_DIST)
        file = os.path.realpath(os.path.join(root, full_path))
        if file.startswith(root + os.sep) and os.path.isfile(file):
            return FileResponse(file)
        return FileResponse(os.path.join(_DIST, "index.html"))

if __name__=="__main__":
    import uvicorn
    uvicorn.run("main:app",host="0.0.0.0",port=8001,reload=True)
