import pytest

from custom_components.hearth.analysis import kw, kwh, rate


def test_accepts_plain_numbers():
    assert kwh(3.5) == 3.5
    assert kw("2.0") == 2.0
    assert rate(32.12) == 32.12


def test_rejects_non_finite_and_none():
    for f in (kwh, kw, rate):
        with pytest.raises(ValueError):
            f(float("nan"))
        with pytest.raises(ValueError):
            f(float("inf"))
        with pytest.raises(ValueError):
            f(None)


def test_sign_policy():
    with pytest.raises(ValueError):
        kwh(-1.0)
    assert kwh(-1.0, allow_negative=True) == -1.0
    assert kw(-2.0) == -2.0  # battery/grid power is signed
    with pytest.raises(ValueError):
        kw(-2.0, allow_negative=False)
    with pytest.raises(ValueError):
        rate(-1.0)
