// Settings > Appwrite: status, a check button for admins, and server text is escaped.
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

const open = (el) => { el.openHub("appwrite"); return el.root.querySelector(".ax-hub"); };
test("not set up: only the way to the form, no save button", async () => {
  const { w, el } = await mount([]);
  el._hearthData = { appwrite: { configured: false, host: "", last: null } };
  const hub = open(el);
  assert.match(hub.textContent, /Not set up/); assert.equal(hub.querySelector("[data-aw-check]"), null);
  assert.ok(hub.querySelector("[data-act=setup]")); assert.equal(hub.querySelector("[data-save]"), null);
  w.close();
});
test("the check button runs the check and shows the answer, escaped", async () => {
  const calls = [], { w, el } = await mount(calls);
  const base = el._hass.callWS;
  el._hass.callWS = async (m) => { if (m.type !== "hearth/appwrite_check") return base(m); calls.push(m);
    return { configured: true, host: "aw.local", last: { ok: true, text: "Connected to Appwrite 1.8.0. 1 database in the project.", databases: ["<img src=x>"], at: "2026-12-25T01:00:00+00:00" } }; };
  el._hearthData = { appwrite: { configured: true, host: "aw.local", last: null } };
  const hub = open(el); hub.querySelector("[data-aw-check]").click();
  assert.match(el.root.querySelector(".aw").textContent, /Checking/);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(calls.filter((c) => c.type === "hearth/appwrite_check").length, 1);
  assert.ok(el.root.querySelector(".aw.ok")); assert.match(el.root.querySelector(".aw").textContent, /Connected to Appwrite 1\.8\.0/);
  assert.equal(el.root.querySelectorAll(".ax-hub img").length, 0);
  w.close();
});
test("a failed check is shown as a fault; a guest gets no buttons", async () => {
  const { w, el } = await mount([], false);
  el._hearthData = { appwrite: { configured: true, host: "aw.local", last: { ok: false, text: "No answer in time.", at: "2026-12-25T01:00:00+00:00" } } };
  const hub = open(el);
  assert.ok(hub.querySelector(".aw.bad")); assert.equal(hub.querySelector("[data-aw-check]"), null);
  w.close();
});
test("restore asks first, names the copy's date, and sends its id only after a yes", async () => {
  const calls = [], { w, el } = await mount(calls);
  const base = el._hass.callWS, state = { configured: true, host: "aw.local", last: null, backup: true, copy: { at: "2026-12-24T16:24:00+00:00", size: 2097152, kept: 5 }, copy_error: "" };
  el._hass.callWS = async (m) => { if (m.type !== "hearth/appwrite_copy") return base(m); calls.push(m);
    return m.action === "find" ? { newest: { id: "hearth-20261224-162400", at: "2026-12-24T16:24:00+00:00", size: 5 }, appwrite: state } : { done: "Restored.", appwrite: state }; };
  el._hearthData = { appwrite: state };
  open(el);
  const sent = () => calls.filter((c) => c.type === "hearth/appwrite_copy"), tap = async (a) => { el.root.querySelector(`[data-aw-copy=${a}]`).click(); await new Promise((r) => setTimeout(r, 20)); };
  assert.match(el.root.querySelector(".ax-hub").textContent, /2\.0 MB · 5 kept/);
  await tap("find");
  assert.match(el.root.querySelector(".aw-ask").textContent, /Restore the copy from Thu/);
  el._hass.config.time_zone = "Australia/Sydney";
  assert.match(el.appwriteHtml(), /Restore the copy from Fri/);   // day and hour from the same clock
  await tap("cancel");
  assert.equal(el.root.querySelector(".aw-ask"), null); assert.equal(sent().length, 1);
  await tap("find"); await tap("restore");
  assert.equal(JSON.stringify(sent().at(-1)), JSON.stringify({ type: "hearth/appwrite_copy", action: "restore", item: "hearth-20261224-162400" }));
  assert.match(el.root.querySelector(".ax-hub").textContent, /Restored\./);
  w.close();
});
