# Changelog fragments

Each change adds one small file here instead of editing `CHANGELOG.md`, so two branches never conflict on it.

- Name: `<short-topic>.md`, for example `sensor-health.md`.
- Content: one or more bullet lines, each starting with `New:`, `Change:` or `Fix:`.
- At release, merge the fragments into a new `## x.y.z` section at the top of `CHANGELOG.md`, delete the fragment files, and bump the version in `__init__.py` and `manifest.json`.

`python scripts/merge_changelog.py 0.79.0` does the merge.
