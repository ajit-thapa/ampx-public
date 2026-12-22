// The Energy page has one menu of five, Devices holds the rest, and the live flow shows on Today only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend");

test("energy menu is five buttons and the flow slot follows the view", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://ha.local/hearth", pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.requestAnimationFrame = (f) => setTimeout(f, 0);
  w.HTMLElement.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() });
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-home.js"), "utf8").replace(/import\.meta\.url/g, `"http://ha.local/hearth_static/hearth-home.js"`));
  const el = w.document.createElement("hearth-home");
  w.document.body.append(el);
  el.setConfig({ title: "x", load_font: false, energy_page: true });
  el.hass = { states: {}, config: { unit_system: { length: "km", temperature: "°C" }, location_name: "x", time_zone: "Australia/Sydney" }, user: { id: "u", name: "x", is_admin: true }, language: "en", locale: { language: "en", number_format: "language", time_format: "language" }, themes: { darkMode: false }, areas: {}, devices: {}, entities: {}, connected: true, callWS: async () => ({}), callService: async () => ({}), connection: { subscribeMessage: async () => () => {}, subscribeEvents: async () => () => {} }, formatEntityState: (s) => s.state, formatEntityAttributeValue: (_s, a) => String(a) };
  await new Promise((r) => setTimeout(r, 80));
  const root = el.shadowRoot;
  const main = [...root.querySelectorAll(".ax-eview:not(.ax-esub) [data-eview]")];
  assert.deepEqual(main.map((b) => b.textContent.trim()), ["Today", "Plan", "History", "Analysis", "Devices"]);
  assert.deepEqual([...root.querySelectorAll("#energy-sub [data-eview]")].map((b) => b.textContent.trim()), ["Battery", "Car", "Charger"]);
  const slot = root.querySelector("#energy");
  const fake = w.document.createElement("section"); fake.id = "hearth-flow-slot"; slot.insertBefore(fake, root.querySelector("#energy-body"));
  el._eview = "energy/plan"; el.energyView();
  assert.equal(fake.hidden, true, "flow shows outside Today");
  assert.equal(root.querySelector("#energy-sub").hidden, true);
  el._eview = "devices/ev"; el.energyView();
  assert.equal(root.querySelector("#energy-sub").hidden, false);
  el._eview = "today"; el.energyView();
  assert.equal(fake.hidden, false, "flow hidden on Today");
  el.remove(); w.close();
});
