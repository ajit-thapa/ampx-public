"""AmpX Cloud tables in Appwrite (TablesDB).

One source of truth for the setup script (appwrite_setup.py) and for db.py, which uses the
column types to turn query values and JSON columns into the right shape.

Who may touch what (row security is on for every table):
  * server   - only the backend's API key writes; the owner gets the row permissions listed.
  * client   - a signed-in user may create rows; Appwrite gives the creator read/update/delete.
               The backend only trusts a row whose permissions name the user in its user_id.
Row ids: tables marked key="user" use the user's id as the row id (one row per user);
earnings uses "<user id>_<yyyymmdd>". Everything else gets a random id.
"""

DATABASE_ID = "ampx"

# column: (type, options). Types: str (varchar, needs size), text, int, float, bool, datetime, json.
# json columns are stored as text and decoded on read.
TABLES: dict = {
    "profiles": {
        "writer": "server", "key": "user", "owner": ["read", "update"],
        "columns": {
            "user_id": ("str", {"size": 36, "required": True}),
            "email": ("str", {"size": 320}),
            "full_name": ("str", {"size": 200}),
            "setup_completed": ("bool", {"default": False}),
            "retailer": ("str", {"size": 40, "default": "aemo"}),
        },
        "indexes": [("user_idx", "unique", ["user_id"])],
    },
    "settings": {
        "writer": "server", "key": "user", "owner": ["read", "update"],
        "columns": {
            "user_id": ("str", {"size": 36, "required": True}),
            "retailer": ("str", {"size": 40, "default": "aemo"}),
            "amber_api_key": ("text", {}),
            "amber_site_id": ("str", {"size": 100, "default": "auto"}),
            "localvolts_key": ("text", {}),
            "localvolts_nmi": ("str", {"size": 40}),
            "localvolts_partner_id": ("str", {"size": 100}),
            "aemo_region": ("str", {"size": 10, "default": "NSW1"}),
            "poll_interval": ("int", {"default": 15}),
            "sungrow_host": ("str", {"size": 255}),
            "sungrow_port": ("int", {"default": 502}),
            "sungrow_slave": ("int", {"default": 1}),
            "neovolt_host": ("str", {"size": 255}),
            "neovolt_port": ("int", {"default": 8080}),
            "neovolt_api_key": ("text", {}),
            "neovolt_protocol": ("str", {"size": 20, "default": "rest"}),
            "neovolt_slave": ("int", {"default": 85}),
            "min_soc": ("int", {"default": 10}),
            "max_soc": ("int", {"default": 100}),
            "reserve_soc": ("int", {"default": 5}),
            "charge_below_import": ("float", {"default": 5}),
            "discharge_above_fit": ("float", {"default": 40}),
            "curtail_below_fit": ("float", {"default": 0}),
            "battery_degradation_cost": ("float", {"default": 0}),
            "max_discharge_rate": ("float", {"default": 0}),
            "ntfy_topic": ("str", {"size": 255}),
            "webhook_url": ("text", {}),
            "notify_email": ("str", {"size": 320}),
            "notify_spike": ("bool", {"default": True}),
            "notify_negative": ("bool", {"default": True}),
            "notify_auto_fire": ("bool", {"default": True}),
            "notify_soc_low": ("bool", {"default": True}),
            "backend_url": ("str", {"size": 255}),
            "theme": ("str", {"size": 20, "default": "system"}),
        },
        "indexes": [("user_idx", "unique", ["user_id"])],
    },
    "devices": {
        "writer": "client",
        "columns": {
            "user_id": ("str", {"size": 36, "required": True}),
            "name": ("str", {"size": 120, "required": True}),
            "type": ("str", {"size": 40, "required": True}),
            "protocol": ("str", {"size": 40}),
            "host": ("str", {"size": 255}),
            "port": ("str", {"size": 10}),
            "api_key": ("text", {}),
            "enabled": ("bool", {"default": True}),
            "status": ("str", {"size": 40, "default": "unknown"}),
            "last_seen": ("datetime", {}),
            "meta": ("json", {}),
        },
        "indexes": [("user_idx", "key", ["user_id"])],
    },
    "automations": {
        "writer": "client",
        "columns": {
            "user_id": ("str", {"size": 36, "required": True}),
            "name": ("str", {"size": 120, "required": True}),
            "enabled": ("bool", {"default": True}),
            "trigger_type": ("str", {"size": 40, "required": True}),
            "trigger_value": ("float", {}),
            "action_device_id": ("str", {"size": 36}),
            "action_command": ("str", {"size": 60, "required": True}),
            "last_fired": ("datetime", {}),
            "fire_count": ("int", {"default": 0}),
            "sort_order": ("int", {"default": 0}),
        },
        "indexes": [("user_idx", "key", ["user_id"])],
    },
    "system_state": {
        "writer": "server", "key": "user", "owner": ["read"],
        "columns": {
            "user_id": ("str", {"size": 36, "required": True}),
            "import_price": ("float", {"default": 0}),
            "feedin_price": ("float", {"default": 0}),
            "renewables": ("float", {"default": 0}),
            "descriptor": ("str", {"size": 40, "default": "neutral"}),
            "spike": ("bool", {"default": False}),
            "soc": ("float", {"default": 0}),
            "mode": ("str", {"size": 40, "default": "self_consumption"}),
            "solar_kw": ("float", {"default": 0}),
            "grid_kw": ("float", {"default": 0}),
            "load_kw": ("float", {"default": 0}),
            "battery_kw": ("float", {"default": 0}),
            "source": ("str", {"size": 40, "default": "aemo"}),
            "sungrow_status": ("str", {"size": 40, "default": "unknown"}),
            "neovolt_status": ("str", {"size": 40, "default": "unknown"}),
            "battery_soh": ("float", {"default": 0}),
            "battery_temp": ("float", {"default": 0}),
            "battery_voltage": ("float", {"default": 0}),
            "advisor_tips": ("json", {}),
            "advisor_updated_at": ("datetime", {}),
        },
        "indexes": [("user_idx", "unique", ["user_id"])],
    },
    "price_history": {
        "writer": "server", "owner": ["read"],
        "columns": {
            "user_id": ("str", {"size": 36, "required": True}),
            "import_price": ("float", {"required": True}),
            "feedin_price": ("float", {"required": True}),
            "renewables": ("float", {"default": 0}),
            "descriptor": ("str", {"size": 40, "default": "neutral"}),
            "spike": ("bool", {"default": False}),
            "source": ("str", {"size": 40, "default": "aemo"}),
            "recorded_at": ("datetime", {"required": True}),
        },
        "indexes": [("user_time", "key", ["user_id", "recorded_at"]), ("time_idx", "key", ["recorded_at"])],
    },
    "earnings": {
        "writer": "server", "key": "user_date", "owner": ["read"],
        "columns": {
            "user_id": ("str", {"size": 36, "required": True}),
            "date": ("str", {"size": 10, "required": True}),   # YYYY-MM-DD
            "earned_dollars": ("float", {"default": 0}),
            "cost_dollars": ("float", {"default": 0}),
            "solar_kwh": ("float", {"default": 0}),
            "exported_kwh": ("float", {"default": 0}),
            "imported_kwh": ("float", {"default": 0}),
        },
        "indexes": [("user_date", "unique", ["user_id", "date"])],
    },
    "alerts": {
        "writer": "server", "owner": ["read", "delete"],
        "columns": {
            "user_id": ("str", {"size": 36, "required": True}),
            "level": ("str", {"size": 40, "required": True}),
            "message": ("text", {"required": True}),
            "rule_name": ("str", {"size": 120}),
        },
        "indexes": [("user_idx", "key", ["user_id"])],
    },
    "subscriptions": {
        "writer": "server", "key": "user", "owner": ["read"],
        "columns": {
            "user_id": ("str", {"size": 36, "required": True}),
            "stripe_customer_id": ("str", {"size": 100}),
            "stripe_subscription_id": ("str", {"size": 100}),
            "status": ("str", {"size": 40, "default": "none"}),
            "price_id": ("str", {"size": 100}),
            "plan": ("str", {"size": 10, "default": "free"}),
            "current_period_end": ("datetime", {}),
            "cancel_at_period_end": ("bool", {"default": False}),
            "last_event_at": ("int", {"default": 0, "min": 0, "max": 9_000_000_000_000}),
        },
        "indexes": [("user_idx", "unique", ["user_id"]), ("customer_idx", "key", ["stripe_customer_id"])],
    },
    "billing_events": {
        "writer": "server", "owner": [],
        "columns": {
            "type": ("str", {"size": 100, "required": True}),
        },
        "indexes": [],
    },
    "homes": {
        "writer": "server", "owner": [],
        "columns": {
            "user_id": ("str", {"size": 36, "required": True}),
            "name": ("str", {"size": 60, "default": "Home"}),
            "token_hash": ("str", {"size": 64, "required": True}),
            "token_prefix": ("str", {"size": 20, "required": True}),
            "integration_version": ("str", {"size": 20}),
            "last_seen_at": ("datetime", {}),
        },
        "indexes": [("user_idx", "key", ["user_id"]), ("token_idx", "unique", ["token_hash"]),
                    ("seen_idx", "key", ["last_seen_at"])],
    },
}

# Columns Appwrite keeps itself; the app names them created_at / updated_at.
SYSTEM_COLUMNS = {"created_at": "$createdAt", "updated_at": "$updatedAt", "id": "$id"}


def col_type(table: str, column: str) -> str:
    if column in SYSTEM_COLUMNS:
        return "datetime" if column != "id" else "str"
    spec = TABLES[table]["columns"].get(column)
    return spec[0] if spec else "str"
