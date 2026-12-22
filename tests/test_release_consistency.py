"""One version everywhere, so a release never ships with stale cache-busters or a missing changelog entry."""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PKG = ROOT / "custom_components" / "hearth"


def test_manifest_frontend_and_changelog_agree():
    manifest = json.loads((PKG / "manifest.json").read_text())["version"]
    frontend = re.search(r'FRONTEND_VERSION = "([^"]+)"', (PKG / "__init__.py").read_text()).group(1)
    newest = re.search(r"^## (\d+\.\d+\.\d+)", (ROOT / "CHANGELOG.md").read_text(), re.M).group(1)
    assert manifest == frontend == newest


def test_translations_match_strings():
    assert (PKG / "strings.json").read_text() == (PKG / "translations" / "en.json").read_text()
