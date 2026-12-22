"""Sensor directions are learnt from how the sensors move."""

from custom_components.hearth.signs import SignLearner


def _charge(learner, raw, start=50.0, steps=6):
    soc, decided = start, False
    learner.battery(soc, raw)
    for _ in range(steps):
        soc += 1
        decided = learner.battery(soc, raw) or decided
    return decided


def test_battery_that_counts_charging_negative_is_flipped():
    learner = SignLearner()
    assert _charge(learner, -3.0)
    assert learner.invert("battery") is True


def test_battery_that_counts_charging_positive_is_read_as_is():
    learner = SignLearner()
    _charge(learner, 2.5)
    assert learner.invert("battery") is False


def test_battery_undecided_with_mixed_readings_and_tiny_flows():
    learner = SignLearner()
    soc = 50.0
    for raw in (2.0, -2.0, 0.1, 2.0, -2.0, 0.05):
        soc += 1
        learner.battery(soc, raw)
    assert learner.invert("battery") is None


def test_grid_sign_from_house_power():
    learner = SignLearner()
    for _ in range(5):
        # 4 kW solar, battery idle, house uses 1 kW: 3 kW goes out, the sensor says +3
        learner.grid(3.0, 4.0, 0.0, 1.0)
    assert learner.invert("grid") is True


def test_grid_sign_without_house_power_waits_for_the_battery():
    learner = SignLearner()
    assert not learner.grid(-3.0, 0.0, None, None)  # battery side not known yet
    for _ in range(5):
        learner.grid(2.0, 0.0, 0.0, None)  # night, no solar: +2 can only be import
    assert learner.invert("grid") is False
    other = SignLearner()
    for _ in range(5):
        other.grid(-2.0, 0.0, 0.0, None)  # the house can't use less than nothing: import counts negative
    assert other.invert("grid") is True


def test_decision_survives_a_restart():
    learner = SignLearner()
    _charge(learner, -3.0)
    again = SignLearner(learner.dump())
    assert again.invert("battery") is True


def test_house_power_that_leaves_out_the_car_does_not_mislead_the_grid_sign():
    learner = SignLearner()
    for _ in range(5):
        # no solar, battery idle, car charging 7 kW from the grid, house sensor reads 1 kW (car excluded).
        # The sensor says +8: import counts positive.
        learner.grid(8.0, 0.0, 0.0, 1.0, ev_kw=7.0)
    assert learner.invert("grid") is False


def test_a_wrong_decision_is_overturned_by_near_unanimous_evidence_and_can_be_reset():
    learner = SignLearner()
    for _ in range(5):
        learner.grid(3.0, 4.0, 0.0, 1.0)  # export counts positive
    assert learner.invert("grid") is True
    for _ in range(7):
        learner.grid(2.0, 0.0, 0.0, 1.0)  # night: +2 with house 1 kW and no solar is import-positive
    assert learner.invert("grid") is True  # seven is not enough
    learner.grid(2.0, 0.0, 0.0, 1.0)
    assert learner.invert("grid") is False
    learner.reset("grid")
    assert learner.invert("grid") is None
