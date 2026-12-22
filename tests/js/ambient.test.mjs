// The Energy page has one menu of five, Devices holds the rest, and the live flow shows on Today only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend");


const boot = async () => {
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
  el.setConfig({ title: "x", load_font: false });
  el.hass = { states: { "weather.home": { entity_id: "weather.home", state: "sunny", attributes: { temperature: 24.4 } } }, config: { unit_system: { length: "km", temperature: "°C" }, location_name: "x", time_zone: "Australia/Sydney" }, user: { id: "u", name: "x", is_admin: true }, language: "en", locale: { language: "en", number_format: "language", time_format: "language" }, themes: { darkMode: false }, areas: {}, devices: {}, entities: {}, connected: true, callWS: async () => ({}), callService: async () => ({}), connection: { subscribeMessage: async () => () => {}, subscribeEvents: async () => () => {} }, formatEntityState: (s) => s.state, formatEntityAttributeValue: (_s, a) => String(a) };
  await new Promise((r) => setTimeout(r, 80));
  return { w, el };
};

test("ambient screen opens, shows the clock and closes on touch", async () => {
  const { w, el } = await boot();
  el.openAmbient();
  const amb = el.shadowRoot.querySelector(".ax-amb");
  assert.ok(amb, "overlay is there");
  assert.match(amb.querySelector(".amb-time").textContent, /^\d\d:\d\d$/);
  amb.click();
  assert.equal(el.shadowRoot.querySelector(".ax-amb"), null, "a touch wakes the panel");
  el.remove(); w.close();
});

test("ambient settings come from the one shared profile: night dim and idle start", async () => {
  const { w, el } = await boot();
  el.uiPrefs = { display: { dim_from: 0, dim_to: 24, dim_level: 40, idle_min: 5 } };
  const cfg = el.ambientCfg();
  assert.deepEqual([cfg.idle, cfg.level], [5, 40]);
  assert.equal(el.ambientNight(cfg), true, "inside the dim hours");
  el.openAmbient();
  assert.equal(el.shadowRoot.querySelector(".ax-amb").style.filter, "brightness(40%)");
  el.closeAmbient();
  el.uiPrefs = { display: { dim_from: 3, dim_to: 3 } };
  assert.equal(el.ambientNight(el.ambientCfg()), false, "equal hours never dim");
  el.uiPrefs = { display: { hide: ["Weather"] } };
  el.openAmbient();
  assert.doesNotMatch(el.shadowRoot.querySelector(".amb-chips").textContent, /sunny/i);
  el.closeAmbient();
  el.uiPrefs = {};
  el.openAmbient();
  assert.match(el.shadowRoot.querySelector(".amb-chips").textContent, /sunny/i);
  el.remove(); w.close();
});

test("top bar has one menu, no repeated title, and its items work", async () => {
  const { w, el } = await boot();
  const root = el.shadowRoot;
  assert.equal(root.querySelectorAll(".top-right > .theme, .top-right button.theme").length, 1, "one button in the top bar");
  assert.equal(root.querySelector("#brand").hidden, true, "no second Home title");
  const menu = root.querySelector(".ax-menu");
  assert.equal(menu.hidden, true);
  root.querySelector("[data-act=menu]").click();
  assert.equal(menu.hidden, false);
  assert.deepEqual([...menu.querySelectorAll("button")].map((b) => b.dataset.act), ["theme", "ambient", "builder", "hub"]);
  root.querySelector(".ax-menu [data-act=ambient]").click();
  assert.equal(menu.hidden, true, "menu closes on a choice");
  assert.ok(root.querySelector(".ax-amb"), "ambient opened from the menu");
  el.closeAmbient();
  el.remove(); w.close();
});

test("page titles under the tabs are visually hidden, kept for screen readers", async () => {
  const src = fs.readFileSync(path.join(FRONT, "hearth-home.js"), "utf8");
  for (const id of ["energy .ax-ehead", "weather>", "car>", "bins>"]) assert.ok(src.includes(`#${id}`) || src.includes(`#${id.replace(">", "")}>.page-title`), id);
  assert.match(src, /clip:rect\(0 0 0 0\)/);
});
