#!/usr/bin/env python3
"""
Hearth Device Simulator — D5
Mocks Neovolt battery REST API and a basic Sungrow Modbus TCP server.

Usage:
  python mock_devices.py              # Neovolt mock on :8100
  MOCK_MODBUS=1 python mock_devices.py  # also starts Modbus server on :5020

Point backend at:
  NEOVOLT_HOST=localhost NEOVOLT_PORT=8100
  SUNGROW_HOST=localhost SUNGROW_PORT=5020
"""
import os, asyncio, random, logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

log = logging.getLogger("mock")

# ─── SIMULATED STATE ──────────────────────────────────────────
state = {
    "soc": 65.0,
    "batteryPower": 0.0,       # W  (+ = charging, - = discharging)
    "pvPower": 3200.0,         # W
    "loadPower": 1800.0,       # W
    "gridPower": -1400.0,      # W  (- = exporting)
    "batteryTemp": 28.5,
    "cycleCount": 312,
    "mode": "self",
}

def _drift():
    """Randomise readings slightly each call to simulate live data."""
    state["pvPower"]   = max(0, state["pvPower"]   + random.uniform(-100, 100))
    state["loadPower"] = max(200, state["loadPower"]+ random.uniform(-50, 50))
    if state["mode"] == "discharge":
        state["batteryPower"] = -min(5000, abs(state.get("setPower", 5000)))
        state["soc"] = max(10, state["soc"] - 0.01)
    elif state["mode"] == "charge":
        state["batteryPower"] = min(5000, abs(state.get("setPower", 5000)))
        state["soc"] = min(100, state["soc"] + 0.01)
    else:
        state["batteryPower"] = 0.0
    state["gridPower"] = state["loadPower"] - state["pvPower"] - abs(state["batteryPower"])

# ─── NEOVOLT MOCK API ─────────────────────────────────────────
app = FastAPI(title="Neovolt Mock")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

@app.get("/api/v1/status")
def status():
    _drift()
    return {**state, "status": "online"}

@app.post("/api/v1/control")
async def control(body: dict):
    mode_map = {"self": "self", "discharge": "discharge", "charge": "charge", "standby": "standby"}
    state["mode"] = mode_map.get(body.get("mode", "self"), "self")
    if "power" in body: state["setPower"] = body["power"]
    log.info(f"Mock control: mode={state['mode']} power={state.get('setPower','auto')}")
    return {"ok": True, "mode": state["mode"]}

# ─── SUNGROW MODBUS MOCK ──────────────────────────────────────
MODBUS_PORT = int(os.getenv("MODBUS_MOCK_PORT", "5020"))

def _start_modbus_server():
    try:
        from pymodbus.server import StartTcpServer
        from pymodbus.datastore import ModbusSlaveContext, ModbusServerContext, ModbusSequentialDataBlock

        # Registers match backend/main.py REGS dict
        # pv_power=5016, load_power=13008, export_power=13009, battery_power=13021, battery_soc=13022
        regs = [0] * 14000
        regs[5016] = 0; regs[5017] = 3200        # pv_power (2 regs, 32-bit)
        regs[13008] = 1800                         # load_power
        regs[13009] = 65535 - 1400 + 1            # export_power (-1400 as unsigned 16-bit)
        regs[13021] = 0                            # battery_power
        regs[13022] = 650                          # battery_soc × 0.1 = 65.0%

        block = ModbusSequentialDataBlock(0, regs)
        store = ModbusSlaveContext(hr=block)
        ctx   = ModbusServerContext(slaves=store, single=True)
        log.info(f"Modbus mock server starting on :{MODBUS_PORT}")
        StartTcpServer(context=ctx, address=("0.0.0.0", MODBUS_PORT))
    except ImportError:
        log.warning("pymodbus not installed — Modbus mock unavailable")
    except Exception as e:
        log.error(f"Modbus mock error: {e}")

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    if os.getenv("MOCK_MODBUS"):
        import threading
        threading.Thread(target=_start_modbus_server, daemon=True).start()
    uvicorn.run(app, host="0.0.0.0", port=8100, log_level="info")
