import hashlib
import hmac
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from billing import (  # noqa: E402
    SignatureError,
    hash_token,
    looks_like_home_token,
    new_home_token,
    sync_allowed,
    trial_days,
    checkout_link,
    is_newer,
    plan_of,
    runnable_automations,
    subscription_row,
    verify_stripe_signature,
)

SECRET = "whsec_test"
PRO = {"price_pro_month", "price_pro_year"}


def sign(payload: bytes, ts: int, secret: str = SECRET) -> str:
    sig = hmac.new(secret.encode(), f"{ts}.".encode() + payload, hashlib.sha256).hexdigest()
    return f"t={ts},v1={sig}"


def sub_event(kind="customer.subscription.updated", status="active", price="price_pro_month", created=100, uid="u1"):
    return {
        "type": kind,
        "created": created,
        "data": {"object": {
            "id": "sub_1", "customer": "cus_1", "status": status, "cancel_at_period_end": False,
            "metadata": {"user_id": uid} if uid else {},
            "items": {"data": [{"price": {"id": price}, "current_period_end": 1_800_000_000}]},
        }},
    }


def test_signature_accepts_valid():
    body = b'{"id":"evt_1"}'
    verify_stripe_signature(body, sign(body, 1000), SECRET, now=1010)


@pytest.mark.parametrize("header,now", [
    (sign(b"other", 1000), 1010),            # body changed
    (sign(b'{"id":"evt_1"}', 1000, "wrong"), 1010),  # wrong secret
    (sign(b'{"id":"evt_1"}', 1000), 2000),   # too old (replay)
    ("v1=abc", 1010),                        # no timestamp
    ("", 1010),
])
def test_signature_rejects(header, now):
    with pytest.raises(SignatureError):
        verify_stripe_signature(b'{"id":"evt_1"}', header, SECRET, now=now)


def test_signature_needs_secret():
    with pytest.raises(SignatureError):
        verify_stripe_signature(b"x", sign(b"x", 1000), "", now=1000)


def test_plan_of():
    assert plan_of(None) == "free"
    assert plan_of({"plan": "pro", "status": "active"}) == "pro"
    assert plan_of({"plan": "pro", "status": "past_due"}) == "pro"
    assert plan_of({"plan": "pro", "status": "canceled"}) == "free"
    assert plan_of(None, billing_enabled=False) == "pro"


def test_free_runs_one_automation():
    autos = [{"id": 1}, {"id": 2}, {"id": 3}]
    assert runnable_automations(autos, "free") == [{"id": 1}]
    assert runnable_automations(autos, "pro") == autos


def test_subscription_row_active_pro():
    row = subscription_row(sub_event(), PRO)
    assert row["user_id"] == "u1" and row["plan"] == "pro" and row["status"] == "active"
    assert row["stripe_customer_id"] == "cus_1" and row["current_period_end"].startswith("2027-01-15")


def test_subscription_row_deleted_is_free():
    row = subscription_row(sub_event(kind="customer.subscription.deleted"), PRO)
    assert row["status"] == "canceled" and row["plan"] == "free"


def test_subscription_row_unknown_price_is_free():
    assert subscription_row(sub_event(price="price_other"), PRO)["plan"] == "free"


def test_subscription_row_ignores_other_events():
    assert subscription_row({"type": "invoice.paid", "data": {"object": {}}}, PRO) is None


def test_checkout_link():
    ev = {"type": "checkout.session.completed", "data": {"object": {
        "mode": "subscription", "client_reference_id": "u1", "customer": "cus_1", "subscription": "sub_1"}}}
    assert checkout_link(ev) == {"user_id": "u1", "stripe_customer_id": "cus_1", "stripe_subscription_id": "sub_1"}
    ev["data"]["object"]["mode"] = "payment"
    assert checkout_link(ev) is None


def test_out_of_order_events_ignored():
    assert is_newer({"last_event_at": 200}, {"last_event_at": 100})
    assert not is_newer({"last_event_at": 100}, {"last_event_at": 200})
    assert is_newer({"last_event_at": 1}, None)


def test_trial_only_for_new_subscribers():
    assert trial_days(None, 14) == 14
    assert trial_days({"stripe_customer_id": "cus_1"}, 14) == 14
    assert trial_days({"stripe_subscription_id": "sub_1"}, 14) == 0
    assert trial_days(None, 0) == 0


def test_home_tokens():
    a, b = new_home_token(), new_home_token()
    assert a != b and looks_like_home_token(a)
    assert hash_token(a) == hash_token(a) and hash_token(a) != hash_token(b) and a not in hash_token(a)
    assert not looks_like_home_token("eyJhbGciOi.jwt.token")


def test_sync_rate_by_plan():
    assert sync_allowed(None, "free", 1000) == (True, 300)
    assert sync_allowed(900, "free", 1000) == (False, 201)
    assert sync_allowed(960, "pro", 1000) == (True, 30)
