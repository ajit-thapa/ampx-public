"""Bills found in calendars and to-do lists: what counts, amounts, totals and the evening reminder."""

from datetime import date

import pytest
from homeassistant.core import HomeAssistant, SupportsResponse
from homeassistant.util import dt as dt_util

from custom_components.hearth import money

from .test_household import _setup

TODAY = date(2026, 12, 28)


@pytest.mark.parametrize("title", ["Water bill", "AGL electricity bill due", "Bills", "Car insurance", "Pay rent", "Rent", "Rego", "Bill due"])
def test_words_that_are_bills(title):
    assert money.is_bill(title)


@pytest.mark.parametrize("title", ["Lunch with Bill", "Bill's birthday", "Uncle Bill", "Parent evening", "Library books due", "Gift $20 for party", "Rental car pickup"])
def test_words_that_are_not(title):
    assert not money.is_bill(title)


def test_a_calendar_named_for_bills_needs_no_words():
    assert money.is_bill("Netflix", "family_bills Family bills")
    assert not money.is_bill("Netflix", "family Family")


def test_collect_reads_amounts_and_drops_repeats():
    rows = [{"title": "Rego $412.50", "when": "2027-01-05", "source": ""},
            {"title": "Water bill", "note": "Amount: $1,210", "when": "2026-12-29T09:00:00+11:00", "source": ""},
            {"title": "Water bill", "when": "2026-12-29", "source": ""},
            {"title": "Water bill", "when": None, "source": ""}]
    assert money.collect(rows) == [{"name": "Water bill", "date": "2026-12-29", "amount": 1210.0},
                                   {"name": "Rego", "date": "2027-01-05", "amount": 412.5}]


def test_summary_and_reminder():
    bills = [{"name": "Old", "date": "2026-12-27", "amount": 5.0}, {"name": "Water bill", "date": "2026-12-29", "amount": 210.0},
             {"name": "Strata", "date": "2027-01-20", "amount": None}]
    s = money.summary(bills, TODAY)
    assert [(b["name"], b["days"]) for b in s["bills"]] == [("Water bill", 1), ("Strata", 23)]
    assert s["week"] == {"count": 1, "total": 210.0, "no_amount": 0}
    assert s["month"] == {"count": 2, "total": 210.0, "no_amount": 1}
    assert money.reminder(bills, TODAY) == "Due tomorrow: Water bill ($210.00)."
    assert money.reminder(bills, date(2027, 1, 1)) is None


async def test_feature_reads_home_and_reminds(hass: HomeAssistant):
    brain, pushes = await _setup(hass)
    tomorrow = dt_util.now().date().toordinal() + 1
    day = date.fromordinal(tomorrow).isoformat()
    down = {"on": False}

    async def events(call):
        eid = call.data["entity_id"]
        eid = eid[0] if isinstance(eid, list) else eid
        if down["on"] or eid == "calendar.broken":
            raise RuntimeError("down")
        return {eid: {"events": [{"summary": "Water bill $210", "start": day}, {"summary": "Swimming", "start": day}]}}

    hass.services.async_register("calendar", "get_events", events, supports_response=SupportsResponse.ONLY)
    hass.states.async_set("calendar.broken", "off")
    hass.states.async_set("calendar.family", "off")
    await brain.money.refresh()
    assert [b["name"] for b in brain.money.status()["bills"]] == ["Water bill"]
    await brain.money.remind()
    await hass.async_block_till_done()
    assert pushes[-1].data["title"] == "💰 Bill due"
    assert "Water bill ($210.00)" in pushes[-1].data["message"]
    down["on"] = True
    await brain.money.refresh()
    assert brain.money.bills, "an outage keeps the last list"
