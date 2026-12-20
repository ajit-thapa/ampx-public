// The flow card is built once; small changes move numbers only, a change of shape rebuilds it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/ampx/frontend");
const S = (v, u = "kW") => ({ state: String(v), attributes: { unit_of_measurement: u } });
const hass = (pv, grid, b, l, soc, ev) => ({ states: { "sensor.pv": S(pv), "sensor.grid": S(grid), "sensor.b": S(b), "sensor.l": S(l), "sensor.soc": S(soc, "%"), "sensor.ev": S(ev), "sensor.house_load_excl_ev": S(l) }, themes: { darkMode: false }, callWS: async () => ({}) });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("flow card patches in place and rebuilds on a change of shape", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(FRONT, "ampx-flow-card.js"), "utf8"));
  const el = w.document.createElement("ampx-flow-card");
  w.document.body.append(el);
  el.setConfig({ pv: "sensor.pv", grid: "sensor.grid", battery: "sensor.b", load: "sensor.l", soc: "sensor.soc", ev_power: "sensor.ev", style: "classic" });
  el.hass = hass(4.2, -1.4, 1.1, 2.0, 62, 0);
  await wait(30);
  const svg = el.shadowRoot.querySelector("svg.fl");
  assert.ok(svg.querySelector(".halo.beat") && svg.querySelector(".rays") && svg.querySelector(".wv"));
  await wait(1100);
  el.hass = hass(4.3, -1.5, 1.15, 2.0, 63, 0);
  await wait(1100);
  assert.equal(el.shadowRoot.querySelector("svg.fl"), svg, "same picture");
  assert.equal(el.shadowRoot.querySelector('[data-v="solar"]').textContent, "4.3 kW");
  el.hass = hass(0.2, 3.0, -0.5, 3.2, 40, 3.0);
  await wait(1100);
  assert.notEqual(el.shadowRoot.querySelector("svg.fl"), svg, "rebuilt");
  assert.ok(el.shadowRoot.querySelector(".rip.in"), "importing ripples run inward");
});

test("a load sensor that leaves the car out is the home as it stands", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(FRONT, "ampx-flow-card.js"), "utf8"));
  const el = w.document.createElement("ampx-flow-card");
  w.document.body.append(el);
  el.setConfig({ pv: "sensor.pv", grid: "sensor.grid", battery: "sensor.b", load: "sensor.house_load_excl_ev", ev_power: "sensor.ev", style: "classic" });
  el.hass = hass(0, 5.0, 0, 1.5, 50, 3.5);
  await wait(30);
  assert.equal(el.shadowRoot.querySelector('[data-v="home"]').textContent, "1.5 kW");
});

test("the halo rings are the default picture; orbs, shell and classic stay available", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(FRONT, "ampx-flow-card.js"), "utf8"));
  const mk = (cfg) => { const el = w.document.createElement("ampx-flow-card"); w.document.body.append(el); el.setConfig({ pv: "sensor.pv", grid: "sensor.grid", battery: "sensor.b", load: "sensor.l", soc: "sensor.soc", ev_power: "sensor.ev", ...cfg }); el.hass = hass(4.2, -1.4, 1.1, 2.0, 62, 0); return el; };
  const a = mk({ side: true, style: "orbs" }), b = mk({ style: "classic" }), o = mk({ style: "orbs" }), h = mk({}), sh = mk({ style: "shell" });
  await wait(30);
  assert.ok(a.shadowRoot.querySelector("canvas.neural"), "neural canvas");
  assert.match(a.shadowRoot.querySelector("canvas.neural").getAttribute("aria-label"), /Live energy flow/);
  assert.ok(a.shadowRoot.querySelector(".soc"), "charge gauges stay as text");
  assert.ok(o.shadowRoot.querySelector("canvas.orbs") && !o.shadowRoot.querySelector(".soc"), "orbs by default, gauges only on request");
  assert.ok(h.shadowRoot.querySelector("svg.fl.hlo") && !h.shadowRoot.querySelector("canvas"), "halo by default");
  assert.ok(sh.shadowRoot.querySelector("canvas.neural:not(.orbs)"), "shell kept");
  assert.ok(b.shadowRoot.querySelector("svg.fl") && !b.shadowRoot.querySelector("canvas"));
  a.hass = hass(4.3, -1.5, 1.15, 2.0, 63, 0);
  await wait(1100);
  assert.equal(a.shadowRoot.querySelector(".socv").textContent.startsWith("63"), true, "gauges update without a rebuild");
});

test("power readings: W and kW sensors, inverted battery, home with and without the car", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(FRONT, "ampx-flow-card.js"), "utf8"));
  const mk = (cfg, states) => { const el = w.document.createElement("ampx-flow-card"); w.document.body.append(el); el.setConfig({ pv: "sensor.pv", grid: "sensor.grid", battery: "sensor.b", load: "sensor.l", ev_power: "sensor.ev", style: "classic", ...cfg }); el.hass = { states, themes: { darkMode: false }, callWS: async () => ({}) }; return el; };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
  const base = { "sensor.pv": S(0), "sensor.grid": S(0), "sensor.l": S(2), "sensor.ev": S(0) };
  near(mk({}, { ...base, "sensor.b": S(8000, "W") })._flows().batt, 8);
  near(mk({}, { ...base, "sensor.b": S(8, "kW") })._flows().batt, 8);
  near(mk({ battery_invert: true }, { ...base, "sensor.b": S(8) })._flows().batt, -8);
  assert.equal(mk({}, { ...base, "sensor.b": S(5, "kWh") })._flows().batt, 0, "an energy counter is not power");
  near(mk({}, { ...base, "sensor.b": S(0), "sensor.ev": S(1.5) })._flows().home, 0.5);
  near(mk({ load: "sensor.house_load_excl_ev" }, { ...base, "sensor.b": S(0), "sensor.ev": S(1.5), "sensor.house_load_excl_ev": S(2) })._flows().home, 2);
});

test("halo: rings follow the numbers in place, pulses only where power moves", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(FRONT, "ampx-flow-card.js"), "utf8"));
  const el = w.document.createElement("ampx-flow-card"); w.document.body.append(el);
  el.setConfig({ pv: "sensor.pv", grid: "sensor.grid", battery: "sensor.b", load: "sensor.l", soc: "sensor.soc", ev_power: "sensor.ev" });
  el.hass = hass(4.3, -1.5, 1.15, 2.0, 63, 0);
  await wait(30);
  const r = el.shadowRoot;
  assert.equal(r.querySelector('[data-ring="batt"].rg').style.getPropertyValue("--p"), "63.0");
  const pulses = () => (r.innerHTML.match(/<animateMotion/g) || []).length;
  assert.ok(pulses() > 0, "pulses run while power moves");
  assert.ok(r.querySelector('[data-v="home"]').textContent.length > 0);
  const before = r.querySelector("svg.fl");
  el.hass = hass(4.3, -1.5, 1.15, 2.0, 70, 0);
  await wait(1100);
  assert.equal(r.querySelector("svg.fl"), before, "same picture, no rebuild");
  assert.equal(r.querySelector('[data-ring="batt"].rg').style.getPropertyValue("--p"), "70.0");
  el.hass = hass(0, 0, 0, 0, 70, 0);
  await wait(1100);
  assert.equal(pulses(), 0, "nothing moves at rest");
});
