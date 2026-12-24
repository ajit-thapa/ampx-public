// Car page: the Battery care card shows the score, advice and a chemistry picker; text is escaped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend");

async function mount(calls) {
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
  el.hass = { states: {}, config: { unit_system: { length: "km", temperature: "°C" }, location_name: "x", time_zone: "UTC" }, user: { id: "u", name: "x", is_admin: true }, language: "en", callWS: async (m) => { calls.push(m); return {}; } };
  await new Promise((r) => setTimeout(r, 60));
  return { w, el };
}
const PROFILES = [{ id: "lfp", name: "LFP (lithium iron phosphate)" }, { id: "nmc", name: "NMC (nickel manganese cobalt)" }];
const pack = (over = {}) => ({ configured: true, kind: "home", name: "Home battery", chem: "lfp", chem_name: "LFP (lithium iron phosphate)", cap_kwh: 50, state: "ok", score: 82, grade: "fair", hours: 300,
  advice: [{ code: "hot", level: "warn", text: "Above 40°C for 12% of the time.", params: {} }], days_since_full: 9.4, aging_x: 1.3, efc_per_day: 0.6, cycle_years: 18.3, storage: [40, 60], ...over });

test("the card shows score, grade, advice and the chemistry picker", async () => {
  const { w, el } = await mount([]);
  el._hearthData = { care: { packs: [pack()], profiles: PROFILES } };
  const d = w.document.createElement("div");
  d.innerHTML = el.careCards();
  assert.equal(d.querySelector(".care b").textContent, "82");
  assert.match(d.textContent, /Could be gentler/);
  assert.match(d.querySelector(".care-adv").textContent, /Above 40°C/);
  assert.equal(d.querySelector("select.care-chem").value, "lfp");
  assert.equal(d.querySelectorAll("select.care-chem option").length, 2);
  w.close();
});

test("learning, unconfigured and unknown chemistry states render sensibly", async () => {
  const { w, el } = await mount([]);
  const html = (p) => { el._hearthData = { care: { packs: [p], profiles: PROFILES } }; return el.careCards(); };
  assert.match(html(pack({ state: "learning", score: null, grade: null, advice: [], hours: 2 })), /Learning/);
  assert.equal(html({ configured: false }), "");
  assert.match(html(pack({ state: "unknown_chem", score: null, grade: null, chem: "zzz", advice: [] })), /Pick a chemistry/);
  assert.equal(el.careCards().length > 0, true);
  el._hearthData = {};
  assert.equal(el.careCards(), "");
  w.close();
});

test("advice and names are escaped", async () => {
  const { w, el } = await mount([]);
  el._hearthData = { care: { packs: [pack({ name: "<img src=x onerror=1>", advice: [{ code: "x", level: "warn", text: "<script>1</script>", params: {} }] })], profiles: PROFILES } };
  const d = w.document.createElement("div");
  d.innerHTML = el.careCards();
  assert.equal(d.querySelector("img"), null);
  assert.equal(d.querySelector("script"), null);
  w.close();
});

test("changing the chemistry saves the option and reloads the overview", async () => {
  const calls = [];
  const { w, el } = await mount(calls);
  calls.length = 0;
  await el.setCareChem("car", "nmc");
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), { type: "hearth/set_options", options: { care_car_chem: "nmc" } });
  assert.equal(calls[1].type, "hearth/overview");
  await el.setCareChem("home", "lfp");
  assert.deepEqual(JSON.parse(JSON.stringify(calls[2].options)), { care_home_chem: "lfp" });
  w.close();
});

test("Explain with AI button asks the backend and shows the answer, errors stay quiet", async () => {
  const calls = [];
  const { w, el } = await mount(calls);
  el._hearthData = { care: { packs: [pack()], profiles: PROFILES } };
  let d = w.document.createElement("div");
  d.innerHTML = el.careCards();
  const btn = d.querySelector("button[data-act=care-ask]");
  assert.equal(btn.textContent, "Explain with AI");
  el._hass.callWS = async (m) => { calls.push(m); return { answer: "Charge to 100 less <b>often</b>." }; };
  await el.careAsk_("home", false);
  assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))), { type: "hearth/care_ask", pack: "home", force: false });
  d.innerHTML = el.careCards();
  assert.equal(d.querySelector("button[data-act=care-ask]").textContent, "Ask again");
  assert.match(d.querySelector(".care-ai p").textContent, /less <b>often<\/b>/);
  assert.equal(d.querySelector(".care-ai p b"), null);
  el._hass.callWS = async () => { throw new Error("No AI agent is set up in Home Assistant yet"); };
  await el.careAsk_("home", true);
  d.innerHTML = el.careCards();
  assert.match(d.querySelector(".care-ai p").textContent, /No AI agent/);
  el._hearthData = { care: { packs: [pack({ state: "learning", score: null })], profiles: PROFILES } };
  d.innerHTML = el.careCards();
  assert.equal(d.querySelector("button[data-act=care-ask]"), null);
  w.close();
});

test("Battery tab: shows only when a pack is configured, renders both cards, chemistry and AI re-render in place", async () => {
  const calls = [];
  const { w, el } = await mount(calls);
  el._hearthData = {};
  assert.equal(el.tabAvailable("battery"), false);
  el._hearthData = { care: { packs: [{ configured: false }, { configured: false }], profiles: PROFILES } };
  assert.equal(el.tabAvailable("battery"), false);
  el._hearthData = { care: { packs: [pack(), pack({ kind: "car", name: "SL7" })], profiles: PROFILES } };
  assert.equal(el.tabAvailable("battery"), true);
  el.ui.page = "battery";
  el.signatures = {};
  el.queue();
  await new Promise((r) => setTimeout(r, 40));
  const root = el.shadowRoot;
  assert.equal(root.querySelector("#battery").hidden, false);
  assert.equal(root.querySelector(".nav [data-go=battery]").hidden, false);
  assert.equal(root.querySelectorAll("#battery-body .care").length, 2);
  assert.equal(root.querySelector("#car-body .care"), null);
  el._hass.callWS = async (m) => { calls.push(m); return { answer: "ok" }; };
  await el.careAsk_("car", false);
  assert.match(root.querySelector("#battery-body").textContent, /ok/);
  w.close();
});

test("Battery tab: the outlook card shows the target time, the grid charge and escapes its text", async () => {
  const { w, el } = await mount([]);
  const lv = Array.from({ length: 20 }, (_, i) => [`2026-12-25T${String(9 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}+11:00`, 40 + i * 2]);
  const o = { soc: 40, sun_only: 72, at_ready: 100, solar_pace: 0.8, ready: "2026-12-25T17:00+11:00", text: "<img src=x>", levels: lv,
    charge: { do: true, start: "2026-12-25T11:30+11:00", end: "2026-12-25T14:00+11:00", minutes: 150, kw: 5, stop: 84 } };
  el._hearthData = { care: { packs: [pack()], profiles: PROFILES }, outlook: o };
  el.ui.page = "battery"; el.signatures = {}; el.queue();
  await new Promise((r) => setTimeout(r, 40));
  const card = el.shadowRoot.querySelector("#battery-body .outlook");
  assert.match(card.textContent, /Full by 17:00/);
  assert.match(card.textContent, /11:30–14:00/);
  assert.match(card.textContent, /2 h 30 min/);
  assert.ok(card.querySelector(".ol-grid") && !card.innerHTML.includes("NaN"));
  assert.equal(card.querySelector("img"), null);
  el._hearthData = { care: { packs: [pack()], profiles: PROFILES } };
  assert.equal(el.outlookCard(), "");
  w.close();
});

test("Battery tab: whole battery with kWh left, each named pack below it, and setup fields that save", async () => {
  const { w, el } = await mount([]);
  const p = (name, soc, kwh, left) => ({ name, soc, kwh, left, room: kwh - left, usable: left - kwh * .1, measured: true });
  const battery = { ...p("NeoESS", 50, 50, 25), reserve: 10, kw: 4.2, packs: [p("Host", 44, 30, 13.2), p("<b>F</b>", 59, 20, 11.8)] };
  const outlook = { soc: 50, sun_only: 80, at_ready: 96, solar_pace: 1, ready: "2026-12-25T17:00+11:00", text: "x", levels: [], charge: null,
    packs: [{ name: "Host", full_at: "2026-12-25T16:45+11:00" }] };
  el._hearthData = { care: { packs: [pack()], profiles: PROFILES }, battery, outlook, options: { battery_packs: [30, 20], battery_max_kw: 9.3 } };
  el.ui.page = "battery"; el.signatures = {}; el.queue();
  await new Promise((r) => setTimeout(r, 40));
  const card = el.shadowRoot.querySelector("#battery-body .bt"), packs = card.querySelectorAll(".bt-pack");
  assert.match(card.querySelector(".bt-all").textContent, /50%25\.0 of 50\.0 kWh leftCharging 4\.2 kW/);
  assert.equal(packs.length, 2);
  assert.match(packs[0].textContent, /Host.*44%.*13\.2 of 30\.0 kWh/s);
  assert.match(packs[0].textContent, /16:45/);
  assert.equal(packs[1].querySelector("h4").textContent, "<b>F</b>");
  const sent = [];
  el._hass.callWS = async (m) => { sent.push(m); return el._hearthData; };
  await el.setOutlook("battery_packs", "30, 20");
  await el.setOutlook("battery_pack_names", "Garage host, Follower");
  await el.setOutlook("battery_max_kw", "9.3");
  await el.setOutlook("battery_max_kw", "abc");
  assert.deepEqual(JSON.parse(JSON.stringify(sent.filter((m) => m.type === "hearth/set_options").map((m) => m.options))),
    [{ battery_packs: [30, 20] }, { battery_pack_names: ["Garage host", "Follower"] }, { battery_max_kw: 9.3 }]);
  el._hearthData = {};
  assert.equal(el.batteryCard(), "");
  w.close();
});

test("Settings: every tab in the menu list has its own icon", async () => {
  const { w, el } = await mount([]);
  el.ui.page = "settings"; el.signatures = {}; el.queue();
  await new Promise((r) => setTimeout(r, 40));
  const paths = [...el.shadowRoot.querySelectorAll(".tab-toggles .f1-row > svg path")].map((p) => p.getAttribute("d"));
  assert.ok(paths.length >= 10);
  assert.ok(paths.every((d) => d && d !== "undefined"), "no missing icons");
  w.close();
});
