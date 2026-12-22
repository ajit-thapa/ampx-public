from custom_components.hearth import price_rules as pr

S = pr.Settings(spike_c=100, negative_charge=True, curtail_negative=True)


def now(buy=20.0, sell=5.0, soc=60.0, hour=12.0, floor=30.0):
    return pr.Now(buy, sell, soc, hour, floor)


def test_quiet_prices_do_nothing():
    res = pr.decide(now(), [], S)
    assert res.battery is None and res.loads == []


def test_spike_exports_down_to_the_floor():
    d = pr.decide(now(sell=250), [], S).battery
    assert d.action == pr.EXPORT and d.rule == pr.BUILTIN_SPIKE and "30%" in d.reason


def test_spike_stops_at_the_floor():
    assert pr.decide(now(sell=250, soc=31), [], S).battery is None


def test_spike_keeps_going_until_price_falls_clearly():
    assert pr.decide(now(sell=90), [], S, active=pr.BUILTIN_SPIKE).battery.rule == pr.BUILTIN_SPIKE
    assert pr.decide(now(sell=90), [], S).battery is None
    assert pr.decide(now(sell=70), [], S, active=pr.BUILTIN_SPIKE).battery is None


def test_negative_import_charges_until_full():
    assert pr.decide(now(buy=-3, sell=-5), [], S).battery.action == pr.CHARGE
    assert pr.decide(now(buy=-3, sell=-5, soc=100), [], S).battery.action == pr.CURTAIL


def test_negative_feed_in_curtails():
    d = pr.decide(now(buy=8, sell=-2), [], S).battery
    assert d.action == pr.CURTAIL


def test_builtins_can_be_turned_off():
    off = pr.Settings(spike_c=0, negative_charge=False, curtail_negative=False)
    assert pr.decide(now(buy=-3, sell=300), [], off).battery is None


def test_own_rules_come_before_builtins_and_loads_all_apply():
    rules = pr.clean_rules([
        {"name": "Evening sell", "sell_above": 50, "from_hour": 17, "to_hour": 21, "do": "export", "kw": 5},
        {"buy_below": 10, "do": "load_on", "entity": "switch.pool"},
        {"buy_below": 10, "do": "load_on", "entity": "switch.hot_water"},
    ])
    res = pr.decide(now(buy=5, sell=300, hour=18), rules, S)
    assert res.battery.rule == rules[0]["id"] and res.battery.kw == 5
    assert [d.entity for d in res.loads] == ["switch.pool", "switch.hot_water"]
    assert pr.decide(now(buy=5, sell=300, hour=12), rules, S).battery.rule == pr.BUILTIN_SPIKE


def test_hours_wrap_past_midnight():
    rule = pr.clean_rule({"from_hour": 22, "to_hour": 6, "do": "charge"})
    assert pr.matches(rule, now(hour=23)) and pr.matches(rule, now(hour=2))
    assert not pr.matches(rule, now(hour=12))


def test_unknown_price_fails_a_condition():
    rule = pr.clean_rule({"buy_above": 50, "do": "normal"})
    assert not pr.matches(rule, now(buy=None))


def test_clean_rules_drops_broken_ones():
    rules = pr.clean_rules([
        {"do": "explode", "buy_above": 1},
        {"do": "load_on", "buy_below": 5},          # no device
        {"do": "charge"},                            # no condition
        {"do": "charge", "buy_below": "abc", "soc_below": 80, "id": "x"},
        {"do": "normal", "sell_below": 0, "id": "x"},
    ])
    assert [r["id"] for r in rules] == ["x", "x_"]
    assert "buy_below" not in rules[0]


def test_disabled_rule_is_skipped():
    rules = pr.clean_rules([{"buy_below": 50, "do": "charge", "enabled": False}])
    assert pr.decide(now(), rules, S).battery is None


def test_should_end_waits_one_interval():
    want = pr.Decision(pr.EXPORT, "spike", "x")
    assert not pr.should_end("spike", 0, want, 1000)
    assert not pr.should_end("spike", 0, None, 100)
    assert pr.should_end("spike", 0, None, 400)
    assert not pr.should_end(None, None, None, 400)


def test_replay_scores_a_spike():
    rows = [{"t": 18, "buy": 30, "sell": 10, "load": 1, "pv": 0} for _ in range(4)]
    rows.append({"t": 19, "buy": 30, "sell": 1500, "load": 1, "pv": 0})
    out = pr.replay(rows, [], S, pr.Battery(capacity_kwh=20, max_kw=10), soc0=80)
    assert out["saved_c"] > 0 and out["fired"] == {"spike": 1}
    assert out["min_soc"] >= 20


def test_replay_curtail_never_pays_to_export():
    rows = [{"t": 12, "buy": 5, "sell": -10, "load": 0.5, "pv": 5} for _ in range(6)]
    out = pr.replay(rows, [], S, pr.Battery(capacity_kwh=5), soc0=100)
    assert out["rules_c"] <= 0 <= out["self_use_c"]


def test_to_slots_carries_last_price_and_dates():
    day = 86400 * 20000  # 2024-10-04
    rows = pr.to_slots([(day, 20.0), (day + 3600, 30.0)], [(day, 5.0)], [1.0] * 24, {"2024-10-04": 24.0},
                       day, day + 7200)
    assert [r["buy"] for r in rows] == [20.0, 20.0, 30.0, 30.0]
    assert rows[0]["load"] == 0.5 and rows[0]["sell"] == 5.0
    assert pr._date(day) == "2024-10-04"


def test_ladder_lets_a_price_rule_export_but_keeps_the_reserve():
    from custom_components.hearth import ladder as L

    base = dict(period="peak", mode=L.DISCHARGE, soc=60, reserve=20, house_rule=False, export_pays=False)
    v = L.evaluate(L.Inputs(source=L.PRICE_RULE, **base))
    assert v.rule == L.PRICE_RULE and v.action == L.EXPORT
    assert L.evaluate(L.Inputs(source=L.PLAN, **base)).rule == L.EXPORT_CAP
    low = {**base, "soc": 20.5}
    assert L.evaluate(L.Inputs(source=L.PRICE_RULE, **low)).rule == L.RESERVE
