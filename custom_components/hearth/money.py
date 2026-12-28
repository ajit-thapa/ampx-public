"""Bills coming up, read from calendar events and dated to-do items. Pure logic, no Home Assistant.

Nothing is typed into Hearth: a bill put in any calendar once (repeating if it repeats) is found by
its words, or because its calendar or list is named for bills. An amount is used when the text has one.
"""

from __future__ import annotations

import re
from collections.abc import Iterable
from datetime import date, timedelta
from typing import Any

DAYS_AHEAD = 35
_SOURCE = re.compile(r"\b(bills?|finances?|money|payments?)\b", re.I)
# Words that mean a payment on their own. "Bill" is also a name, so it is handled separately.
_WORDS = re.compile(
    r"\b(invoice|rent due|pay rent|^rent$|mortgage|insurance|rego|subscription|premium due|council rates|water rates"
    r"|strata|body corporate|loan repayment|credit card|school fees|childcare fees|payment|direct debit)\b", re.I)
_BILL = re.compile(r"\bbills\b|\b(?P<before>[\w']+)\s+bill\b(?!['’])|^\s*bill\s+(due|payment)\b", re.I)
_PERSON = {"with", "for", "uncle", "grandpa", "meet", "see", "call", "visit", "and", "to", "from", "at", "mr", "dr", "text", "ring"}
_AMOUNT = re.compile(r"(?:A?\$|AUD\s?)\s?(\d[\d,]*(?:\.\d{1,2})?)", re.I)


def is_bill(title: str, source: str = "") -> bool:
    if _SOURCE.search(source.replace("_", " ")):
        return True
    if _WORDS.search(title):
        return True
    m = _BILL.search(title)
    return bool(m) and (m.group("before") or "").lower() not in _PERSON


def amount(*texts: str | None) -> float | None:
    """The first dollar amount in the texts."""
    for text in texts:
        if m := _AMOUNT.search(text or ""):
            return float(m.group(1).replace(",", ""))
    return None


def _tidy(title: str) -> str:
    """The name without its amount: "Water bill ($210)" is "Water bill"."""
    name = re.sub(r"\(\s*\)", "", _AMOUNT.sub("", title))
    return re.sub(r"\s{2,}", " ", name).strip(" -–:,·") or title.strip()


def collect(rows: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    """Bills from raw rows ``{title, note, when, source}``: soonest first, the same bill once a day."""
    found: dict[tuple[str, str], dict[str, Any]] = {}
    for r in rows:
        title = str(r.get("title") or "").strip()
        try:
            day = date.fromisoformat(str(r.get("when") or "")[:10])
        except ValueError:
            continue
        if not title or not is_bill(title, str(r.get("source") or "")):
            continue
        name, cost = _tidy(title), amount(title, r.get("note"))
        key = (name.lower(), day.isoformat())
        if key not in found or (found[key]["amount"] is None and cost is not None):
            found[key] = {"name": name, "date": day.isoformat(), "amount": cost}
    return sorted(found.values(), key=lambda b: (b["date"], b["name"].lower()))


def summary(bills: list[dict[str, Any]], today: date) -> dict[str, Any]:
    """What is due from today: the list with days left, and totals for 7 and 30 days."""
    items = []
    for b in bills:
        days = (date.fromisoformat(b["date"]) - today).days
        if 0 <= days <= DAYS_AHEAD:
            items.append({**b, "days": days})

    def total(limit: int) -> dict[str, Any]:
        part = [i for i in items if i["days"] <= limit]
        return {"count": len(part), "total": round(sum(i["amount"] or 0 for i in part), 2),
                "no_amount": sum(i["amount"] is None for i in part)}

    return {"bills": items, "week": total(7), "month": total(30)}


def reminder(bills: list[dict[str, Any]], today: date) -> str | None:
    """The evening-before line, or None when nothing is due tomorrow."""
    due = [b for b in bills if b["date"] == (today + timedelta(days=1)).isoformat()]
    if not due:
        return None
    return "Due tomorrow: " + ", ".join(b["name"] + (f" (${b['amount']:,.2f})" if b["amount"] is not None else "") for b in due) + "."
