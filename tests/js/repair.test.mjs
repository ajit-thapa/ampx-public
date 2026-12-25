// The orb sheet lists what is wrong with one-tap fixes, escapes everything, and the mark appears only when needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend");
async function mount(calls, admin = true, states = {}) {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://ha.local/hearth", pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.HTMLElement.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() });
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-home.js"), "utf8").replace(/import\.meta\.url/g, `"http://ha.local/hearth_static/hearth-home.js"`));
  const el = w.document.createElement("hearth-home");
  w.document.body.append(el);
  el.setConfig({ title: "x", load_font: false, price_entity: "sensor.old_price" });
  el.hass = { states, config: { unit_system: { length: "km", temperature: "°C" }, location_name: "x", time_zone: "UTC" }, user: { id: "u", name: "x", is_admin: admin }, language: "en",
    callWS: async (m) => { calls.push(m); if (m.type === "hearth/repair") return { done: "Rates set", repair: { state: "ok", items: [], total: 0, log: [], checked: {} } }; throw new Error("off"); }, callService: async () => {} };
  await new Promise((r) => setTimeout(r, 60));
  return { w, el };
}
const REPAIR = { state: "attention", total: 2, undo: true, checked: { at: "2026-12-25T01:00:00+00:00", entities: 290, integrations: 41, links: 512 },
  standing: [{ label: "Battery power", was: "NeoESS", now: "Local <b>x</b>" }], log: [{ at: "2026-12-25T00:00:00+00:00", kind: "fixed", text: "NeoESS is working again" }],
  items: [{ id: "rates", kind: "rates", title: "Prices shown are examples, not your plan", text: "Found 11.11c", button: "Use my old rates" },
    { id: "auto:x", kind: "automation", title: "<img src=x onerror=1>", text: "gone", link: "/config/automation/dashboard" }] };

test("the sheet shows fixes, stand-ins and counts, escaped", async () => {
  const { w, el } = await mount([]);
  el._hearthData = { repair: REPAIR }; el.openMind();
  const fx = el._mind.querySelector(".fx");
  assert.match(fx.textContent, /2 things to fix/); assert.match(fx.textContent, /290 entities, 41 integrations and 512 links/);
  assert.match(fx.textContent, /reading Local <b>x<\/b> while NeoESS is down/);
  assert.equal(fx.querySelectorAll("img").length, 0); assert.equal(fx.querySelectorAll('[data-fix="apply"]').length, 1);
  w.close();
});
test("tapping a fix sends its id and shows the result", async () => {
  const calls = [], { w, el } = await mount(calls);
  el._hearthData = { repair: REPAIR }; el.openMind();
  el._mind.querySelector('[data-fix="apply"]').click();
  await new Promise((r) => setTimeout(r, 20));
  const sent = calls.find((c) => c.type === "hearth/repair");
  assert.equal(sent.action, "apply"); assert.equal(sent.item, "rates"); assert.equal(sent.id, undefined);
  assert.match(el._mind.querySelector(".fx-m").textContent, /Rates set/);
  w.close();
});
test("a guest sees the list but no fix buttons, and the mark hides when all is well", async () => {
  const { w, el } = await mount([], false);
  el._hearthData = { repair: REPAIR }; el.openMind(); el.orbMark();
  assert.equal(el._mind.querySelectorAll("[data-fix]").length, 0);
  assert.equal(el.$("#orb-fix").hidden, false); assert.equal(el.$("#orb-fix").textContent, "2 to fix");
  el._hearthData = { repair: { state: "ok", items: [], total: 0, log: [], checked: {} } }; el.orbMark();
  assert.equal(el.$("#orb-fix").hidden, true);
  w.close();
});
test("Hearth's own price beats the one named on the card, and the car target comes from the car", async () => {
  const st = (id, v, a = {}) => ({ entity_id: id, state: v, attributes: a, last_updated: new Date().toISOString(), last_changed: new Date().toISOString() });
  const { w, el } = await mount([], true, { "sensor.hearth_import_rate": st("sensor.hearth_import_rate", "11.11", { unit_of_measurement: "c/kWh" }), "sensor.old_price": st("sensor.old_price", "15", { unit_of_measurement: "c/kWh" }) });
  el._hearthData = { profile: { ev: { target: "number.car", target_pct: 90 } } }; el.uiPrefs = { charge: { target: 70 } };
  assert.equal(el.hearthPrice().state, "11.11"); assert.equal(el.tcfg("charge").target, 90);
  el._hearthData = { profile: { ev: { target: "", target_pct: 70 } } };
  assert.equal(el.tcfg("charge").target, 70);
  w.close();
});
test("the sheet says whether the new database is in step", async () => {
  const { w, el } = await mount([]);
  el._hearthData = { repair: REPAIR, database: { at: "2026-12-25T01:00:00+00:00", readings: 12345, size: 3145728, off: [] } }; el.openMind();
  assert.match(el._mind.querySelector(".fx").textContent, /12,345 readings in the new database \(3\.0 MB\), in step with the old files/);
  el._hearthData = { repair: REPAIR, database: { at: null } }; el.drawMind();
  assert.doesNotMatch(el._mind.querySelector(".fx").textContent, /new database/);
  w.close();
});
