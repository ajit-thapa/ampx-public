from custom_components.hearth import analysis


def test_classify_gas_cost():
    assert analysis.classify_bill("sensor.gas_gas_cost", "GloBird gas cost", None, "$") == ("gas", "cost")


def test_classify_gas_usage_mj_is_kwh():
    kind, what = analysis.classify_bill("sensor.gas_gas_usage", "Gas usage", "energy", "MJ")
    assert (kind, what) == ("gas", "usage")
    assert analysis.to_kwh(36.0, "MJ") == 10.0
    assert analysis.to_kwh(5.0, "kWh") == 5.0


def test_classify_electric_cost_default():
    assert analysis.classify_bill("sensor.electricity_bill", "AGL bill", "monetary", "AUD") == ("elec", "cost")


def test_classify_usage_by_unit():
    assert analysis.classify_bill("sensor.electricity_import", "AGL import", None, "kWh") == ("elec", "usage")


def test_month_rows_fills_gaps_and_rounds():
    rows = analysis.month_rows(2026, {"2026-02": 12.3456, "2026-01": 1.0})
    assert len(rows) == 12
    assert rows[0] == ("2026-01", 1.0) and rows[1] == ("2026-02", 12.35) and rows[2] == ("2026-03", None)
