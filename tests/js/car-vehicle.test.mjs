// Car page: the Vehicle card with tyre pressures, doors, lock and the age of the reading.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend");

async function mount() {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://ha.local/hearth", pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.HTMLElement.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() });
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-home.js"), "utf8").replace(/import\.meta\.url/g, `"http://ha.local/hearth_static/hearth-home.js"`));
  const el = w.document.createElement("hearth-home");
  w.document.body.append(el);
  el.setConfig({ title: "x", load_font: false });
  el.hass = { states: {}, config: { unit_system: { length: "km", temperature: "°C" }, location_name: "x", time_zone: "UTC" }, user: { id: "u", name: "x", is_admin: true }, language: "en", callWS: async () => ({}) };
  await new Promise((r) => setTimeout(r, 60));
  return { w, el };
}

const st = (state, attributes = {}) => ({ state: String(state), attributes });
const tyre = (v) => st(v, { unit_of_measurement: "kPa", device_class: "pressure" });
const cfg = { tyre_fl: "sensor.t_fl", tyre_fr: "sensor.t_fr", tyre_rl: "sensor.t_rl", tyre_rr: "sensor.t_rr", locked: "binary_sensor.lk", doors: "binary_sensor.dr", windows: "binary_sensor.wn", updated: "sensor.up", tyre_target: 280 };

test("tyres are coloured against the target and the advice names the low one", async () => {
  const { w, el } = await mount();
  const S = {
    "sensor.t_fl": tyre(287), "sensor.t_fr": tyre(276), "sensor.t_rl": tyre(205), "sensor.t_rr": tyre(290),
    "binary_sensor.lk": st("off", { device_class: "lock" }), "binary_sensor.dr": st("off"), "binary_sensor.wn": st("on"),
    "sensor.up": st(new Date(Date.now() - 5 * 60000).toISOString()),
  };
  const box = w.document.createElement("div"); box.innerHTML = el.vehicleCard(cfg, S);
  const get = (k) => box.querySelector(`.vh-t[data-t=${k}]`).dataset.s;
  assert.equal(get("fl"), "ok"); assert.equal(get("fr"), "ok"); assert.equal(get("rr"), "ok");
  assert.equal(get("rl"), "low", "205 kPa is far under 280");
  assert.match(box.querySelector(".vh-advice").textContent, /Rear left is 75 kPa under the 280 target/);
  const chips = [...box.querySelectorAll(".vh-chip")].map((c) => c.textContent.trim() + ":" + c.dataset.bad);
  assert.deepEqual(chips, ["Locked: Locked:0", "Doors: Closed:0", "Windows: Open:1"], "lock device class: off means locked; open window flagged");
  assert.match(box.querySelector(".vh-age").textContent, /5 min old/);
  w.close();
});

test("pressures in bar and psi are read as kPa, and a car with nothing configured shows no card", async () => {
  const { w, el } = await mount();
  const S = { "sensor.t_fl": st(2.8, { unit_of_measurement: "bar" }), "sensor.t_fr": st(40.6, { unit_of_measurement: "psi" }), "sensor.t_rl": tyre(280), "sensor.t_rr": tyre(280) };
  const box = w.document.createElement("div"); box.innerHTML = el.vehicleCard(cfg, S);
  assert.equal(box.querySelector(".vh-t[data-t=fl] b").textContent, "280");
  assert.equal(box.querySelector(".vh-t[data-t=fr] b").textContent, "280");
  assert.match(box.querySelector(".vh-advice").textContent, /close to the 280 kPa target/);
  assert.equal(el.vehicleCard({}, {}), "");
  w.close();
});
