# Contracts

JSON schemas for the payloads the panel depends on. A change to one of these shapes must change the schema in the same commit, so the panel never meets a key it doesn't know or loses one it needs.

| Schema | Payload | Where it is checked |
| --- | --- | --- |
| `plan.schema.json` | `overview.plan`, the battery plan and its 15-minute rows (strict: no extra keys) | `tests/test_planner_contract.py`, `tests/test_websocket_smoke.py` |
| `guard.schema.json` | `hearth/guard` | `tests/test_websocket_smoke.py` |
| `readiness.schema.json` | `hearth/readiness` | `tests/test_websocket_smoke.py` |

`x-api-version` follows SemVer: a new optional key is MINOR, a changed or removed key is MAJOR.
`tests/contract_guard.py` loads the schemas and validates a payload against one by name.
