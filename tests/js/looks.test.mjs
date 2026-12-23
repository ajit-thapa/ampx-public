// Looks: Soft, Liquid, Aurora, Flat. The choice is per device and reaches the panel, Studio and the flow card.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function mount(cfg = {}, store = {}) {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://ha.local/hearth", pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window;
  for (const [k, v] of Object.entries(store)) w.localStorage.setItem(k, v);
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.HTMLElement.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() });
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-home.js"), "utf8").replace(/import\.meta\.url/g, `"http://ha.local/hearth_static/hearth-home.js"`));
  const el = w.document.createElement("hearth-home");
  w.document.body.append(el);
  el.setConfig({ title: "x", load_font: false, ...cfg });
  el.hass = { states: {}, config: { unit_system: { length: "km", temperature: "°C" }, location_name: "x", time_zone: "UTC" }, user: { id: "u", name: "x", is_admin: true }, language: "en", callWS: async () => ({}) };
  await wait(60);
  return { w, el };
}
const root = (el) => el.shadowRoot.querySelector("main.hearth");

test("default look is liquid, and a card config look is the fallback", async () => {
  let { w, el } = await mount();
  assert.equal(root(el).dataset.look, "liquid");
  w.close();
  ({ w, el } = await mount({ look: "aurora" }));
  assert.equal(root(el).dataset.look, "aurora");
  w.close();
});

test("an unknown stored look falls back to liquid; this device's choice, soft included, beats the card config", async () => {
  let { w, el } = await mount({}, { "hearth-look": "<script>" });
  assert.equal(root(el).dataset.look, "liquid");
  w.close();
  ({ w, el } = await mount({ look: "aurora" }, { "hearth-look": "soft" }));
  assert.equal(root(el).dataset.look, "soft");
  w.close();
  ({ w, el } = await mount({ look: "aurora" }, { "hearth-look": "flat" }));
  assert.equal(root(el).dataset.look, "flat");
  w.close();
});

test("the Settings picker lists four looks and saves the choice on this device", async () => {
  const { w, el } = await mount();
  el.ui.page = "settings";
  el.signatures = {};
  el.queue();
  await wait(40);
  const buttons = [...el.shadowRoot.querySelectorAll("button[data-act=look]")];
  assert.deepEqual(buttons.map((b) => b.dataset.look), ["soft", "liquid", "aurora", "flat"]);
  assert.equal(buttons[1].getAttribute("aria-pressed"), "true");
  buttons[0].click();
  await wait(40);
  assert.equal(root(el).dataset.look, "soft");
  assert.equal(w.localStorage.getItem("hearth-look"), "soft");
  assert.equal(el.shadowRoot.querySelector("button[data-look=soft]").getAttribute("aria-pressed"), "true");
  w.close();
});

test("each look names itself by mode: Liquid White and Liquid Glass", async () => {
  const { w, el } = await mount({}, { "hearth-look": "liquid", "hearth-home:theme": "light" });
  el.ui.page = "settings";
  el.signatures = {};
  el.queue();
  await wait(40);
  assert.match(el.shadowRoot.querySelector("button[data-look=liquid] small").textContent, /Liquid White/);
  el.themeMode = "dark";
  el.signatures = {};
  el.queue();
  await wait(40);
  assert.match(el.shadowRoot.querySelector("button[data-look=liquid] small").textContent, /Liquid Glass/);
  w.close();
});

test("the flow card carries the look class only when it stands alone", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://ha.local/", runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.localStorage.setItem("hearth-look", "liquid");
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-flow-card.js"), "utf8"));
  const S = (v, u = "kW") => ({ state: String(v), attributes: { unit_of_measurement: u } });
  const make = (cfg) => {
    const el = w.document.createElement("hearth-flow-card");
    w.document.body.append(el);
    el.setConfig({ pv: "sensor.pv", grid: "sensor.grid", battery: "sensor.b", load: "sensor.l", soc: "sensor.soc", ...cfg });
    el.hass = { states: { "sensor.pv": S(1), "sensor.grid": S(0), "sensor.b": S(0), "sensor.l": S(1), "sensor.soc": S(50, "%") }, themes: { darkMode: true }, callWS: async () => ({}) };
    return el;
  };
  const a = make({}), b = make({ embedded: true });
  await wait(60);
  assert.match(a.shadowRoot.querySelector("ha-card").className, /lk-liquid/);
  assert.doesNotMatch(b.shadowRoot.querySelector("ha-card").className, /lk-/);
  w.localStorage.setItem("hearth-look", "nonsense");
  assert.equal(a._lk(), "");
  w.close();
});
