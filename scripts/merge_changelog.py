"""Merge changelog.d/*.md fragments into a new CHANGELOG.md section: python scripts/merge_changelog.py 0.79.0"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def merge(version: str, root: Path = ROOT) -> str:
    frags = sorted(p for p in (root / "changelog.d").glob("*.md") if p.name != "README.md")
    lines = [ln.rstrip() for p in frags for ln in p.read_text().splitlines() if ln.strip()]
    if not lines:
        raise SystemExit("no changelog fragments to merge")
    log = root / "CHANGELOG.md"
    head, sep, rest = log.read_text().partition("\n## ")
    log.write_text(f"{head}\n## {version}\n\n" + "\n".join(ln if ln.startswith("- ") else f"- {ln}" for ln in lines) + f"\n\n## {rest}" if sep else head)
    for p in frags:
        p.unlink()
    return version


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    print("merged into", merge(sys.argv[1]))
