import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location("merge_changelog", Path(__file__).resolve().parent.parent / "scripts" / "merge_changelog.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


def test_fragments_become_the_newest_section(tmp_path):
    (tmp_path / "changelog.d").mkdir()
    (tmp_path / "changelog.d" / "README.md").write_text("ignored")
    (tmp_path / "changelog.d" / "b.md").write_text("Fix: two\n")
    (tmp_path / "changelog.d" / "a.md").write_text("- New: one\n")
    (tmp_path / "CHANGELOG.md").write_text("# Hearth — changelog\n\n## 0.1.0\n\n- old\n")
    mod.merge("0.2.0", tmp_path)
    text = (tmp_path / "CHANGELOG.md").read_text()
    assert text.index("## 0.2.0") < text.index("## 0.1.0")
    assert "- New: one\n- Fix: two" in text
    assert [p.name for p in (tmp_path / "changelog.d").iterdir()] == ["README.md"]
