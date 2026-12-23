// Home orb: a drawn weather icon and the temperature, one scene per condition.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend");

async function mount(states) {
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
  el.hass = { states, config: { unit_system: { length: "km", temperature: "°C" }, location_name: "x", time_zone: "UTC" }, user: { id: "u", name: "x", is_admin: true }, language: "en", callWS: async () => ({}) };
  await new Promise((r) => setTimeout(r, 60));
  return { w, el, root: el.shadowRoot };
}
const wx = (state, temperature = 24.4) => ({ "weather.home": { entity_id: "weather.home", state, attributes: { temperature, temperature_unit: "°C", friendly_name: "Home" }, last_changed: "2026-12-23T00:00:00Z", last_updated: "2026-12-23T00:00:00Z", context: {} } });

test("the orb shows an icon, the condition and the temperature", async () => {
  const { w, el, root } = await mount(wx("rainy"));
  el.renderStage();
  const box = root.querySelector("#orb-wx");
  assert.equal(box.hidden, false);
  assert.ok(box.querySelector("svg .wx-cloud") && box.querySelector("svg .wx-drop"), "a cloud with rain drops");
  assert.equal(box.querySelector("b").textContent, "24°");
  assert.match(box.getAttribute("aria-label"), /^Rain, 24°$/);
  w.close();
});

test("each condition draws its own scene and a missing weather entity hides the icon", async () => {
  const { w, el, root } = await mount(wx("sunny"));
  const scene = (s, night) => { const d = w.document.createElement("div"); d.innerHTML = w.eval("weatherIconSVG")(s, night); return d; };
  assert.ok(scene("sunny", false).querySelector(".wx-sun"), "sun by day");
  assert.ok(scene("sunny", true).querySelector(".wx-moon"), "moon by night");
  assert.ok(scene("partlycloudy", false).querySelector(".wx-sun .wx-rays") && scene("partlycloudy", false).querySelector(".wx-cloud"));
  assert.ok(scene("lightning-rainy", false).querySelector(".wx-bolt") && scene("lightning-rainy", false).querySelector(".wx-drop"));
  assert.ok(scene("snowy", false).querySelector(".wx-flake"));
  assert.ok(scene("windy", false).querySelector(".wx-wind"));
  assert.ok(scene("unheard-of", false).querySelector(".wx-cloud"), "an unknown condition falls back to a cloud");
  const none = await mount({});
  none.el.renderStage();
  assert.equal(none.root.querySelector("#orb-wx").hidden, true);
  none.w.close(); w.close();
});
