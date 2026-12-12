"""The orb's mind: a short read of the home from the AI (or rules when no AI is set up).

Pure Python. ``context`` packs the live state into a compact prompt, ``parse`` reads the model's
JSON back, and ``fallback`` gives a rule-based answer of the same shape.
"""

from __future__ import annotations

from datetime import datetime
import json
import re
from typing import Any

MOODS = ("thriving", "happy", "calm", "tired", "worried")

SYSTEM = (
    "You are Domu, the calm, warm mind of a smart home in Sydney with solar, a home battery and an EV. "
    "Read the state and answer ONLY with JSON: "
    '{"mood": one of thriving|happy|calm|tired|worried, "headline": max 7 words, '
    '"insight": 1-2 short sentences with the single most useful thing right now (numbers, times), '
    '"actions": up to 3 of {"label": max 6 words, "why": max 10 words}}. '
    "Prefer energy timing (cheap window, solar, battery, EV), then comfort, then devices. "
    "Never invent numbers. Plain English, no emoji."
)


def _f(v: Any, nd: int = 0) -> str:
    try:
        return f"{float(v):.{nd}f}"
    except (TypeError, ValueError):
        return "?"


def context(snap: dict[str, Any], live: dict[str, float], alerts: list[dict[str, Any]], now: datetime, *,
            vibe: dict[str, Any] | None = None, names: dict[str, str] | None = None, extra: list[str] | None = None) -> str:
    n = names or {}
    bat, ev = n.get("battery") or "Home battery", n.get("ev") or "EV"
    rt = (snap.get("battery_runtime") or {}).get("hours")
    lines = [
        f"Time {now:%a %H:%M}. Tariff {snap.get('period') or '?'} {_f(snap.get('import_rate'), 1)}c buy, "
        f"{_f(snap.get('feed_in_rate'), 1)}c sell; cheap window {snap.get('shoulder_window') or '?'}.",
        f"Now kW: solar {_f(live.get('pv'), 1)}, grid {_f(live.get('grid'), 1)} (+import), "
        f"battery {_f(live.get('batt'), 1)} (+charging), house {_f(live.get('load'), 1)}, EV {_f(live.get('ev'), 1)}.",
        f"{bat} {_f(snap.get('battery_soc'))}%" + (f" (lasts ~{_f(rt, 1)} h)" if rt else "")
        + f"; {ev} {_f(snap.get('ev_soc'))}%{' plugged in' if snap.get('ev_plugged') else ''}.",
        f"Solar forecast today {_f(snap.get('pv_today'))} kWh, tomorrow {_f(snap.get('pv_tomorrow'))} kWh.",
    ]
    if alerts:
        lines.append("Alerts: " + "; ".join(f"{a['title']} ({a.get('advice', '')[:90]})" for a in alerts[:4]))
    if vibe:
        lines.append(f"Vibe {vibe.get('label')} {vibe.get('score')}/100: {', '.join(vibe.get('parts') or [])}.")
    lines += [e for e in (extra or []) if e][:4]
    return "\n".join(lines)[:1500]


def parse(text: str) -> dict[str, Any] | None:
    m = re.search(r"\{.*\}", text or "", re.S)
    if not m:
        return None
    try:
        d = json.loads(m.group(0))
    except ValueError:
        return None
    if not isinstance(d, dict) or not d.get("headline"):
        return None
    acts = [a for a in (d.get("actions") or []) if isinstance(a, dict) and a.get("label")][:3]
    return {"mood": d.get("mood") if d.get("mood") in MOODS else "calm",
            "headline": str(d["headline"])[:60], "insight": str(d.get("insight") or "")[:300],
            "actions": [{"label": str(a["label"])[:50], "why": str(a.get("why") or "")[:80]} for a in acts]}


def fallback(snap: dict[str, Any], alerts: list[dict[str, Any]], vibe: dict[str, Any] | None, now: datetime) -> dict[str, Any]:
    score = (vibe or {}).get("score")
    mood = ("thriving" if score >= 85 else "happy" if score >= 70 else "calm" if score >= 50 else "tired" if score >= 30
            else "worried") if isinstance(score, (int, float)) else "calm"
    if alerts:
        a = alerts[0]
        return {"mood": "worried" if a["level"] == "warn" and mood in ("tired", "worried") and len(alerts) > 2 else
                ("tired" if a["level"] == "warn" else mood),
                "headline": a["title"], "insight": a.get("advice", ""),
                "actions": [{"label": x["title"], "why": x.get("text", "")[:80]} for x in alerts[1:3]], "source": "rules"}
    window = snap.get("shoulder_window") or "the cheap window"
    tip = (f"Cheap power now until {window.split(' to ')[-1]}: run the big loads." if snap.get("period") == "shoulder"
           else f"Next cheap power {window}. Solar tomorrow {_f(snap.get('pv_tomorrow'))} kWh.")
    return {"mood": mood, "headline": (vibe or {}).get("label") or "All calm", "insight": tip,
            "actions": [{"label": "Run loads in the cheap window", "why": window}], "source": "rules"}


# --- Bins: a short note from Domu about waste, so bin day teaches something ---

BINS_TOPICS = (
    "what actually happens to landfill waste, and why volume matters",
    "how kerbside recycling is sorted, and what one wrong item does to a batch",
    "food scraps and garden waste: methane in landfill versus compost",
    "soft plastics and why they jam recycling machinery",
    "one practical way to put less in the red bin this week",
    "packaging: buying less of it beats recycling it",
    "e-waste and batteries, which never belong in a kerbside bin",
    "repair, refill and reuse before recycling",
)

BINS_SYSTEM = (
    "You are Domu, the calm mind of an Australian home. Write ONE short note for bin day: "
    "2 to 3 sentences, max 55 words, plain English, no emoji, no greeting, no lists. "
    "Teach something concrete about waste on the given topic and end with one practical action "
    "for this household. Use Australian kerbside bin terms (red lid general waste, yellow lid recycling, "
    "green lid garden organics). Never invent council rules or statistics you are unsure of."
)


def bins_topic(now: datetime) -> str:
    return BINS_TOPICS[now.toordinal() % len(BINS_TOPICS)]


def bins_context(bins: list[dict[str, Any]], now: datetime) -> str:
    due = [b for b in bins if (b.get("days") or 0) <= 1]
    which = ", ".join(str(b.get("name") or "bin") for b in (due or bins)[:4]) or "no bins"
    when = "tomorrow" if due else "later this week"
    rest = "; ".join(f"{b.get('name')}: {b.get('state')}" for b in bins[:4])
    return (f"Bins out {when}: {which}. All bins: {rest or 'unknown'}. "
            f"Today is {now:%A %d %B}. Topic for today: {bins_topic(now)}.")


def clean_note(text: str) -> str:
    note = " ".join((text or "").split()).strip().strip('"').strip()
    return note[:320].rstrip()


def bins_fallback(bins: list[dict[str, Any]], now: datetime) -> str:
    due = [str(b.get("name") or "bin") for b in bins if (b.get("days") or 0) <= 1]
    lead = f"{' and '.join(due)} out tonight. " if due else ""
    lines = (
        "Everything in the red bin is buried, where it stays for decades and gives off methane as it rots. The less you put in, the less is buried: this week, try keeping food scraps out of it.",
        "Yellow-bin recycling is sorted by machine, and one greasy box or bagged load can send a whole batch to landfill. Put recyclables in loose, empty and dry.",
        "Food scraps in landfill make methane; the same scraps in the green bin or a compost heap turn into soil. Scrape plates into the green bin instead.",
        "Soft plastics (anything you can scrunch) tangle the sorting machinery, so they do not belong in the yellow bin. Keep a bag by the door for a supermarket drop-off instead.",
        "The red bin is the expensive one: it is the only waste you pay to bury. Pick the one thing you throw out most this week and find a refill or reusable version of it.",
        "Most packaging is thrown away within minutes of getting home. Buying loose fruit and veg cuts that before it starts, and skips the recycling question entirely.",
        "Batteries and e-waste must never go in a kerbside bin: they start truck fires. Put them in a box in the garage and take them to a collection point.",
        "Recycling is the last step, not the first: repairing, refilling and passing things on all save far more than the bin does. Pick one item to repair rather than replace.",
    )
    return lead + lines[now.toordinal() % len(lines)]
