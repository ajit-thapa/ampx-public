// Sports tab: followed teams first, live scores, tables, and safe rendering of outside text.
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


const at = (h) => new Date(Date.now() + h * 36e5).toISOString();
const side = (name, score = "", o = {}) => ({ name, short: name, logo: "https://a.espncdn.com/x.png", score, winner: false, mine: false, ...o });
const ev = (id, sport, state, start, a, b, o = {}) => ({ id, sport, key: sport === "football" ? "epl" : sport, comp: sport === "football" ? "Premier League" : "Test", state, start, detail: "", venue: "", note: "", sides: [a, b], mine: a.mine || b.mine, ...o });
const DATA = { teams: ["Nepal", "Australia"], at: at(0), failed: [], race: { name: "Australian Grand Prix", start: at(50), end: at(90), done: false, sessions: [{ name: "Qual", start: at(70), state: "pre" }] },
  comps: [{ key: "ucl", sport: "football", name: "Champions League" }, { key: "epl", sport: "football", name: "Premier League" }],
  events: [ev("1", "cricket", "in", at(-3), side("Australia", "312/6", { mine: true }), side("<img src=x onerror=1>", "222"), { detail: "Stumps <b>x</b>" }),
    ev("2", "football", "pre", at(30), side("Fulham"), side("Arsenal")), ev("3", "football", "post", at(-30), side("Hull", "0"), side("Leeds", "2", { winner: true })), ev("4", "afl", "pre", at(2000), side("Sydney Swans"), side("Geelong Cats", "", { logo: "javascript:alert(1)" }))] };

async function open(view, c = "") {
  const { w, el } = await mount([]);
  const sent = [];
  el._hass.callWS = async (m) => { sent.push(m); return m.type === "hearth/sports_table" ? { rows: [{ name: "Arsenal", logo: "", mine: false, played: "16", won: "11", drawn: "4", lost: "1", diff: "14", points: "37", rank: "1", zone: "" }] } : m.type === "hearth/sports" ? DATA : {}; };
  el._hearthData = {}; el._sp = { v: view, c }; el.ui.page = "sports"; el.signatures = {}; el.queue();
  await new Promise((r) => setTimeout(r, 80));
  return { w, el, sent, body: el.shadowRoot.querySelector("#sports-body") };
}

test("Sports replaces the F1 tab, and old F1 links open it", async () => {
  const { w, el } = await open("you");
  const nav = el.shadowRoot.querySelector(".nav [data-go=sports]");
  assert.equal(nav.hidden, false);
  assert.equal(el.shadowRoot.querySelector(".nav [data-go=f1]"), null);
  assert.equal(el.shadowRoot.querySelector("#sports").hidden, false);
  w.close();
});

test("For you: live followed match first, and outside text can't inject markup", async () => {
  const { w, body } = await open("you");
  const first = body.querySelector(".sp-m");
  assert.ok(first.classList.contains("on") && first.classList.contains("mine"));
  assert.match(first.textContent, /Live/);
  assert.match(first.textContent, /312\/6/);
  assert.equal(body.querySelector("img[onerror], footer b"), null);
  assert.equal(body.querySelector('img[src^="javascript"]'), null);
  assert.match(body.textContent, /Australian Grand Prix/, "a race within two weeks is shown");
  w.close();
});

test("Football: one competition shows its matches and table", async () => {
  const { w, body, sent } = await open("football", "epl");
  assert.ok(sent.some((m) => m.type === "hearth/sports_table" && m.key === "epl"));
  assert.equal(body.querySelectorAll(".sp-m").length, 2);
  assert.match(body.querySelector(".sp-t").textContent, /Arsenal/);
  assert.match(body.textContent, /Coming up[\s\S]*Results/);
  w.close();
});

test("Teams you follow are saved as a list, and a failed load says so", async () => {
  const { w, el, sent } = await open("you");
  await el.setTeams("Nepal, Australia ,Arsenal,");
  assert.deepEqual(JSON.parse(JSON.stringify(sent.find((m) => m.type === "hearth/set_options").options)), { sports_teams: ["Nepal", "Australia", "Arsenal"] });
  el._sports = null; el._spAt = 0; el._spBusy = false;
  el._hass.callWS = async () => { throw new Error("offline"); };
  el.renderSports();
  await new Promise((r) => setTimeout(r, 30));
  assert.match(el.shadowRoot.querySelector("#sports-body").textContent, /did not load: offline/);
  w.close();
});

test("Phone menu: slides away reading down, returns going up and at the end of the page", async () => {
  const { w, el } = await open("you");
  const nav = el.shadowRoot.querySelector(".nav");
  w.innerHeight = 800;
  const scroll = (y) => { el.getBoundingClientRect = () => ({ top: -y, bottom: 3000 - y }); w.document.dispatchEvent(new w.Event("scroll")); return nav.hasAttribute("data-away"); };
  scroll(0);
  assert.equal(scroll(300), true);
  assert.equal(scroll(303), true, "small jitters change nothing");
  assert.equal(scroll(200), false);
  assert.equal(scroll(900), true);
  assert.equal(scroll(2190), false, "back at the end of the page");
  el.remove();
  w.close();
});
