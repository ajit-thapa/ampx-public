"""Plans, limits and Stripe webhook handling for AmpX Cloud.

Pure functions only (standard library), so they can be tested without
FastAPI, Appwrite or Stripe installed. main.py does the network calls.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
import time
from datetime import UTC, datetime

# ─── PLANS ────────────────────────────────────────────────────
# What each plan can do. The backend enforces these; the web app only shows them.
PLANS: dict[str, dict] = {
    "free": {
        "label": "Free",
        "automations": 1,  # how many enabled rules the backend will run
        "notifications": False,  # push, webhook and email alerts
        "advisor": False,  # scheduled advisor tips
        "history_days": 7,  # price history kept
        "homes": 1,  # linked Home Assistant installs
        "sync_seconds": 300,  # shortest gap between syncs from Home Assistant
    },
    "pro": {
        "label": "Pro",
        "automations": None,  # no limit
        "notifications": True,
        "advisor": True,
        "history_days": 365,
        "homes": 5,
        "sync_seconds": 30,
    },
}

# Stripe subscription statuses that still give Pro. past_due keeps access while Stripe retries the card.
PRO_STATUSES = {"active", "trialing", "past_due"}


def plan_of(sub: dict | None, billing_enabled: bool = True) -> str:
    """Return "pro" or "free" for a subscriptions row. With billing off (self-hosted), everyone gets Pro."""
    if not billing_enabled:
        return "pro"
    if not sub:
        return "free"
    return "pro" if sub.get("plan") == "pro" and sub.get("status") in PRO_STATUSES else "free"


def limits(plan: str) -> dict:
    return PLANS.get(plan, PLANS["free"])


def runnable_automations(autos: list[dict], plan: str) -> list[dict]:
    """The enabled rules the backend may run, in sort order, capped by the plan."""
    cap = limits(plan)["automations"]
    return autos if cap is None else autos[:cap]


# ─── STRIPE WEBHOOK SIGNATURES ────────────────────────────────
class SignatureError(ValueError):
    pass


def verify_stripe_signature(payload: bytes, header: str, secret: str, tolerance: int = 300, now: float | None = None) -> None:
    """Check a Stripe-Signature header (t=...,v1=...). Raises SignatureError if it is wrong or too old."""
    if not secret:
        raise SignatureError("webhook secret not set")
    parts: dict[str, list[str]] = {}
    for item in (header or "").split(","):
        k, _, v = item.strip().partition("=")
        if k and v:
            parts.setdefault(k, []).append(v)
    try:
        ts = int(parts["t"][0])
    except (KeyError, ValueError) as e:
        raise SignatureError("no timestamp") from e
    if abs((now if now is not None else time.time()) - ts) > tolerance:
        raise SignatureError("timestamp outside tolerance")
    expected = hmac.new(secret.encode(), f"{ts}.".encode() + payload, hashlib.sha256).hexdigest()
    if not any(hmac.compare_digest(expected, sig) for sig in parts.get("v1", [])):
        raise SignatureError("signature mismatch")


# ─── STRIPE EVENTS → subscriptions ROW ────────────────────────
SUBSCRIPTION_EVENTS = {
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
    "customer.subscription.paused",
    "customer.subscription.resumed",
}


def _ts(v) -> str | None:
    return datetime.fromtimestamp(int(v), UTC).isoformat() if v else None


def subscription_row(event: dict, pro_price_ids: set[str]) -> dict | None:
    """Turn a Stripe subscription event into a subscriptions row, or None if it isn't one.

    user_id comes from the subscription's metadata, which checkout sets. If it is missing,
    main.py looks the user up by stripe_customer_id.
    """
    if event.get("type") not in SUBSCRIPTION_EVENTS:
        return None
    sub = (event.get("data") or {}).get("object") or {}
    items = ((sub.get("items") or {}).get("data")) or [{}]
    first = items[0] or {}
    price_id = (first.get("price") or {}).get("id")
    status = sub.get("status") or "none"
    if event["type"] == "customer.subscription.deleted":
        status = "canceled"
    on_pro_price = price_id in pro_price_ids
    return {
        "user_id": (sub.get("metadata") or {}).get("user_id") or None,
        "stripe_customer_id": sub.get("customer"),
        "stripe_subscription_id": sub.get("id"),
        "status": status,
        "price_id": price_id,
        "plan": "pro" if on_pro_price and status in PRO_STATUSES else "free",
        # Newer Stripe API versions put the period on the item, older ones on the subscription.
        "current_period_end": _ts(first.get("current_period_end") or sub.get("current_period_end")),
        "cancel_at_period_end": bool(sub.get("cancel_at_period_end")),
        "last_event_at": int(event.get("created") or 0),
    }


def checkout_link(event: dict) -> dict | None:
    """From checkout.session.completed, the user ↔ customer link (status comes from the subscription events)."""
    if event.get("type") != "checkout.session.completed":
        return None
    s = (event.get("data") or {}).get("object") or {}
    uid = s.get("client_reference_id")
    if not uid or s.get("mode") != "subscription":
        return None
    return {"user_id": uid, "stripe_customer_id": s.get("customer"), "stripe_subscription_id": s.get("subscription")}


def is_newer(row: dict, stored: dict | None) -> bool:
    """Stripe can deliver events out of order; ignore one older than what we already applied."""
    return not stored or int(row.get("last_event_at") or 0) >= int(stored.get("last_event_at") or 0)


def trial_days(sub: dict | None, configured: int) -> int:
    """Offer the trial only to someone who has never had a subscription."""
    return configured if configured > 0 and not (sub or {}).get("stripe_subscription_id") else 0


# ─── HOME ASSISTANT LINK TOKENS ───────────────────────────────
TOKEN_PREFIX = "ampx_"


def new_home_token() -> str:
    """A random token for one Home Assistant install. Only its hash is stored."""
    return TOKEN_PREFIX + secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def looks_like_home_token(token: str) -> bool:
    return token.startswith(TOKEN_PREFIX) and 30 <= len(token) <= 100


def sync_allowed(last_sync: float | None, plan: str, now: float) -> tuple[bool, int]:
    """Whether a sync may be applied now, and how long the integration should wait before the next one."""
    gap = limits(plan)["sync_seconds"]
    if last_sync is None or now - last_sync >= gap * 0.9:  # a little slack for clock jitter
        return True, gap
    return False, int(gap - (now - last_sync)) + 1


def event_row_id(event_id: str) -> str:
    """A database row id for a Stripe event id: always short and safe, the same for the same event."""
    return "evt" + hashlib.sha256(event_id.encode()).hexdigest()[:32]
