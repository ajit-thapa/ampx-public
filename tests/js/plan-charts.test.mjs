// The plan page draws a price strip on the 48 h card and a 24 h price clock; the clock follows the scrubber.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend");

function rows() {
  const out = [], t0 = Date.UTC(2026, 11, 22, 8, 0);
  for (let i = 0; i < 96; i++) {
    const h = ((8 + i / 2) % 24);
    out.push({ t: new Date(t0 + i * 1800000).toISOString().slice(0, 16), rate: h >= 17 && h < 21 ? 52 : h >= 10 && h < 14 ? 11 : 28, fit: 5, period: h >= 17 && h < 21 ? "peak" : h >= 10 && h < 14 ? "off_peak" : "shoulder",
      load: .4, pv: 0, action: h >= 10 && h < 14 ? "top-up" : h >= 18 && h < 20 ? "export" : "self-use", grid: 0, soc: 50 });
  }
  return out;
}

test("price strip and clock draw from the plan rows and the clock hand follows the scrubber", () => {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://ha.local/hearth", pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-studio.js"), "utf8").replace(/import\.meta\.url/g, `"http://ha.local/hearth_static/hearth-studio.js"`));
  const el = w.document.createElement("hearth-studio");
  el._data = { plan: { rows: rows() }, control: {} };
  el._hass = { states: {} };
  el._pf = () => ({ names: {}, photos: {} });
  const host = w.document.createElement("div");
  host.innerHTML = el._schedCard() + el._clockCard();
  w.document.body.append(host);
  el._root = host;
  assert.equal(host.querySelectorAll(".pstrip rect").length, 96, "a coloured slot for every half hour");
  assert.equal(host.querySelectorAll("#clk line[stroke-width='5']").length, 48, "a tick for every half hour of the next 24 h");
  assert.ok(host.querySelectorAll("#clk .cw").length >= 2, "top-up and export windows on the dial");
  assert.ok(host.querySelector(".pscale i"), "price scale in the legend");
  assert.match(host.querySelector("#sch-low").textContent, /^Low \d+% at \w+ \d\d:\d\d$/, "lowest planned battery level named in the header");
  assert.equal(host.querySelectorAll("#sch svg[aria-label*='solar and house use']").length, 0, "no sun strip when the plan has no solar");
  el._clockShow(0);
  assert.match(host.querySelector("#clk-act").textContent, /grid|Running|Selling/);
  const before = host.querySelector("#clk-hand").style.transform;
  el._clockShow(12);
  assert.notEqual(host.querySelector("#clk-hand").style.transform, before, "the hand moves");
  el._clockShow(60);
  assert.equal(host.querySelector("#clk-hand").style.opacity, "0.3", "beyond the first day the hand dims");
  w.close();
});

test("a short plan draws no clock", () => {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://ha.local/hearth", runScripts: "outside-only" });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-studio.js"), "utf8").replace(/import\.meta\.url/g, `"http://ha.local/x.js"`));
  const el = w.document.createElement("hearth-studio");
  el._data = { plan: { rows: rows().slice(0, 10) } };
  assert.equal(el._clockCard(), "");
  w.close();
});

test("week-vs-week scorecard shows price per kWh and says which way is better", () => {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://ha.local/hearth", runScripts: "outside-only" });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-studio.js"), "utf8").replace(/import\.meta\.url/g, `"http://ha.local/x.js"`));
  const el = w.document.createElement("hearth-studio");
  assert.match(el._scoreCard(), /Loading/);
  el._score = { now: { import: 60, import_cost: 12, savings: 9 }, prev: { import: 80, import_cost: 20, savings: 7 } };
  const html = el._scoreCard();
  assert.match(html, /20\.0c/, "12 dollars over 60 kWh is 20c a kWh");
  assert.match(html, /▼ 20%/, "price per kWh is down 20% (25c to 20c)");
  assert.match(html, /▲ 29%/, "savings up");
  el._score = null;
  assert.match(el._scoreCard(), /Needs the energy sensors/);
  w.close();
});

test("evidence card shows calibration, plan-vs-metered and forecast score, and escapes text", () => {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://ha.local/hearth", pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-studio.js"), "utf8").replace(/import\.meta\.url/g, `"http://ha.local/hearth_static/hearth-studio.js"`));
  const el = w.document.createElement("hearth-studio");
  assert.match(el._evidenceCard(), /Loading/);
  el._evid = { calibration: { confidence: "high", apply: true, capacity_kwh: 48.9, efficiency_pct: 90.1, configured_kwh: 50, configured_eff_pct: 90, reason: "<b>x</b>" },
    compare: { days: 12, saving_c_per_day: 85, hearth_days: 5, other_days: 7, hearth_saving_c_per_day: 120, other_saving_c_per_day: 60 },
    hindsight: { days: 9, avg_gap_c_per_day: 40 }, forecast: { primary: { mape_pct: 18.2, bias: 0.93, days: 9 } } };
  const html = el._evidenceCard();
  assert.match(html, /<details>/, "collapsed by default so the page stays calm");
  assert.match(html, /48\.9 kWh · 90\.1%/);
  assert.match(html, /0\.85/);
  assert.match(html, /1\.20 \/ 0\.60/);
  assert.match(html, /0\.40/);
  assert.match(html, /primary 18\.2% off, bias 0\.93/);
  el._evid = { ...el._evid, calibration: { ...el._evid.calibration, apply: false } };
  assert.ok(!/<b>x<\/b>/.test(el._evidenceCard()), "reason text is escaped");
});

test("sun and house strip appears when the plan has solar, on the same card", () => {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://ha.local/hearth", pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-studio.js"), "utf8").replace(/import\.meta\.url/g, `"http://ha.local/hearth_static/hearth-studio.js"`));
  const el = w.document.createElement("hearth-studio");
  const r = rows().map((x, i) => ({ ...x, pv: i % 48 > 10 && i % 48 < 30 ? 2.5 : 0 }));
  el._data = { plan: { rows: r }, control: {} };
  el._hass = { states: {} };
  el._pf = () => ({ names: {}, photos: {} });
  const host = w.document.createElement("div");
  host.innerHTML = el._schedCard();
  assert.equal(host.querySelectorAll("#sch svg[aria-label*='solar and house use']").length, 1);
  assert.equal(host.querySelectorAll(".card").length, 1, "no extra card added");
});
