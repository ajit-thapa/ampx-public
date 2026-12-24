// The flow card is built once; small changes move numbers only, a change of shape rebuilds it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend");
const S = (v, u = "kW") => ({ state: String(v), attributes: { unit_of_measurement: u } });
const hass = (pv, grid, b, l, soc, ev) => ({ states: { "sensor.pv": S(pv), "sensor.grid": S(grid), "sensor.b": S(b), "sensor.l": S(l), "sensor.soc": S(soc, "%"), "sensor.ev": S(ev), "sensor.house_load_excl_ev": S(l) }, themes: { darkMode: false }, callWS: async () => ({}) });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("flow card patches in place and rebuilds on a change of shape", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-flow-card.js"), "utf8"));
  const el = w.document.createElement("hearth-flow-card");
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
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-flow-card.js"), "utf8"));
  const el = w.document.createElement("hearth-flow-card");
  w.document.body.append(el);
  el.setConfig({ pv: "sensor.pv", grid: "sensor.grid", battery: "sensor.b", load: "sensor.house_load_excl_ev", ev_power: "sensor.ev", style: "classic" });
  el.hass = hass(0, 5.0, 0, 1.5, 50, 3.5);
  await wait(30);
  assert.equal(el.shadowRoot.querySelector('[data-v="home"]').textContent, "1.5 kW");
});

test("the orbs are the default picture; shell and classic stay available", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-flow-card.js"), "utf8"));
  const mk = (cfg) => { const el = w.document.createElement("hearth-flow-card"); w.document.body.append(el); el.setConfig({ pv: "sensor.pv", grid: "sensor.grid", battery: "sensor.b", load: "sensor.l", soc: "sensor.soc", ev_power: "sensor.ev", ...cfg }); el.hass = hass(4.2, -1.4, 1.1, 2.0, 62, 0); return el; };
  const a = mk({ side: true }), b = mk({ style: "classic" }), o = mk({}), sh = mk({ style: "shell" });
  await wait(30);
  assert.ok(a.shadowRoot.querySelector("canvas.neural"), "neural canvas");
  assert.match(a.shadowRoot.querySelector("canvas.neural").getAttribute("aria-label"), /Live energy flow/);
  assert.ok(a.shadowRoot.querySelector(".soc"), "charge gauges stay as text");
  assert.ok(o.shadowRoot.querySelector("canvas.orbs") && !o.shadowRoot.querySelector(".soc"), "orbs by default, gauges only on request");
  assert.ok(sh.shadowRoot.querySelector("canvas.neural:not(.orbs)"), "shell kept");
  assert.ok(b.shadowRoot.querySelector("svg.fl") && !b.shadowRoot.querySelector("canvas"));
  a.hass = hass(4.3, -1.5, 1.15, 2.0, 63, 0);
  await wait(1100);
  assert.equal(a.shadowRoot.querySelector(".socv").textContent.startsWith("63"), true, "gauges update without a rebuild");
});

test("power readings: W and kW sensors, inverted battery, home with and without the car", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-flow-card.js"), "utf8"));
  const mk = (cfg, states) => { const el = w.document.createElement("hearth-flow-card"); w.document.body.append(el); el.setConfig({ pv: "sensor.pv", grid: "sensor.grid", battery: "sensor.b", load: "sensor.l", ev_power: "sensor.ev", style: "classic", ...cfg }); el.hass = { states, themes: { darkMode: false }, callWS: async () => ({}) }; return el; };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
  const base = { "sensor.pv": S(0), "sensor.grid": S(0), "sensor.l": S(2), "sensor.ev": S(0) };
  near(mk({}, { ...base, "sensor.b": S(8000, "W") })._flows().batt, 8);
  near(mk({}, { ...base, "sensor.b": S(8, "kW") })._flows().batt, 8);
  near(mk({ battery_invert: true }, { ...base, "sensor.b": S(8) })._flows().batt, -8);
  assert.equal(mk({}, { ...base, "sensor.b": S(5, "kWh") })._flows().batt, 0, "an energy counter is not power");
  near(mk({}, { ...base, "sensor.b": S(0), "sensor.ev": S(1.5) })._flows().home, 0.5);
  near(mk({ load: "sensor.house_load_excl_ev" }, { ...base, "sensor.b": S(0), "sensor.ev": S(1.5), "sensor.house_load_excl_ev": S(2) })._flows().home, 2);
});

test("the grid shows its price only while power moves, and which way the money goes", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-flow-card.js"), "utf8"));
  const el = w.document.createElement("hearth-flow-card");
  w.document.body.append(el);
  el.setConfig({ pv: "sensor.pv", grid: "sensor.grid", battery: "sensor.b", load: "sensor.l", style: "classic" });
  const h = hass(0, 5.0, 0, 1.5, 50, 0);
  h.states["sensor.hearth_import_rate"] = S(11.11, "c/kWh");
  h.states["sensor.hearth_feed_in_rate"] = S(28, "c/kWh");
  el.hass = h;
  await wait(30);
  assert.match(el.shadowRoot.querySelector('[data-s="grid"]').textContent, /importing · 11\.1c/);
  assert.deepEqual({ ...el._gridPrice(5) }, { rate: "11.1c/kWh", hour: "costs $0.56/h" });
  assert.deepEqual({ ...el._gridPrice(-7) }, { rate: "28c/kWh", hour: "earns $1.96/h" });
  assert.equal(el._gridPrice(0.01), null);
  h.states["sensor.hearth_feed_in_rate"] = S(-4, "c/kWh");
  assert.equal(el._gridPrice(-5).hour, "costs $0.20/h");
  delete h.states["sensor.hearth_feed_in_rate"];
  assert.equal(el._gridPrice(-5), null);
  el.remove();
  w.close();
});
