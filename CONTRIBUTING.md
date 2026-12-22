# Contributing to Hearth

Thanks for helping. Bug reports, tested fixes and clear feature ideas are all welcome.

## Before you start

- Open an issue first for anything bigger than a small fix, so we can agree on the approach.
- Hearth must stay brand-neutral: no entity ids, names, rates or photos from one home in code or defaults.
- Anything that writes to a battery, charger or car must respect observe only, the reserve, the house rule and the peak guard, and must start off or in shadow mode.

## Setting up

```
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements_test.txt
pytest -q
```

Pure logic lives in modules with no Home Assistant imports (`ladder.py`, `tariff.py`, `optimizer.py`, `price_rules.py`, `powerguard.py` and others). Put new decision logic there with plain unit tests, and keep the Home Assistant side thin. `docs/LOGIC.md` maps the modules.

## Pull requests

- One change per pull request, with tests.
- `strings.json` and `translations/en.json` must match.
- Add a line to `CHANGELOG.md` under the next version.
- CI runs the tests, hassfest and the HACS check.

By contributing you agree that your work is released under the MIT licence.
