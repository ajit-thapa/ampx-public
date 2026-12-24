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

const alert = (o) => ({ id: "a", level: "info", title: "T", text: "t", advice: "do it", ...o });
const data = (o = {}) => ({ alerts: [], advice: [], health: [], control: {}, journal: [], plan: {}, ...o });
const html = (el, d) => { el.hearth = () => d; return el.hearthHome(); };
const frag = (w, h) => { const x = w.document.createElement("div"); x.innerHTML = h; return x; };

test("Home focus card: alerts first, then tips, three shown, the rest folded, faults left out", async () => {
  const { w, el } = await mount([]);
  const d = frag(w, html(el, data({
    alerts: [alert({ id: "i1", title: "Info alert" }), alert({ id: "w1", level: "warn", title: "Warn alert", advice: "fix now" })],
    advice: [{ level: "warn", text: "Warn tip", why: "because" }, { level: "info", text: "Info tip" }],
    health: ["Dryer plug offline"],
  })));
  const rows = [...d.querySelectorAll(".hf-row")];
  assert.deepEqual(rows.slice(0, 3).map((r) => r.querySelector("b").textContent), ["Warn alert", "Info alert", "Warn tip"]);
  assert.equal(d.querySelector(".hf-h span").textContent, "Needs a look");
  assert.match(rows[0].textContent, /fix now/);
  assert.equal(d.querySelector(".hf-more > summary").textContent, "1 more");
  assert.equal(d.querySelectorAll(".hf-more .hf-row").length, 1);
  assert.doesNotMatch(d.textContent, /Dryer plug/);
  assert.equal(rows[0].querySelector("button[data-act=snooze]").dataset.id, "w1");
  assert.equal(rows.at(-1).querySelector("button"), null); // tips cannot be snoozed
  w.close();
});

test("Home focus card: empty when calm, hides snoozed alerts, escapes text, tips-only header", async () => {
  const { w, el } = await mount([]);
  assert.equal(frag(w, html(el, data())).querySelector(".hf"), null);
  w.localStorage.setItem("hearth-alert-snooze", JSON.stringify({ s: Date.now() + 3600e3 }));
  assert.equal(frag(w, html(el, data({ alerts: [alert({ id: "s" })] }))).querySelector(".hf"), null);
  const d = frag(w, html(el, data({ advice: [{ level: "info", text: "<img src=x onerror=1>", why: "<b>x</b>" }] })));
  assert.equal(d.querySelector("img"), null);
  assert.equal(d.querySelector(".hf-h span").textContent, "Suggestions");
  w.close();
});

test("Hearth decides is one line: what it is doing, when, and the next move", async () => {
  const { w, el } = await mount([]);
  const at = new Date(Date.now() - 600e3).toISOString(), next = new Date(Date.now() + 3600e3).toISOString();
  const d = frag(w, html(el, data({ journal: [{ action: "top up", rule: "autopilot", time: at, reason: "cheap" }], plan: { rows: [{ t: next, action: "export" }] } })));
  const sum = d.querySelector(".hs-d > summary").textContent;
  assert.match(sum, /Hearth/);
  assert.match(sum, /Topping up the battery/);
  assert.match(sum, /Next: export/);
  assert.ok(d.querySelector(".ax-rules"), "the rule ladder stays one fold deeper");
  assert.match(frag(w, html(el, data())).querySelector(".hs-main").textContent, /Waiting for the first decision/);
  w.close();
});

test("Energy alerts: one card, warnings first, two shown, hidden ones can come back", async () => {
  const { w, el } = await mount([]);
  el.tabVisible = () => true;
  const d = data({ alerts: [alert({ id: "big_load", title: "Big load", text: "Running at 32c, about $0.31 so far." }), alert({ id: "soc_ev", level: "warn", title: "<i>Car</i>", text: "below 30%" }), alert({ id: "x", title: "Third" })],
    outlook: { text: "Charge now", charge: { do: true, start: new Date(Date.now() - 6e5).toISOString(), end: new Date(Date.now() + 36e5).toISOString() } } });
  let c = frag(w, el.hearthAlerts(d));
  assert.match(c.querySelector("h2").textContent, /1 thing needs you/);
  const top = [...c.querySelectorAll(".al > .al-row")];
  assert.equal(top.length, 2);
  assert.equal(top[0].querySelector("b").textContent, "<i>Car</i>");
  assert.equal(top[0].querySelector("[data-go]").dataset.go, "car");
  assert.equal(top[0].querySelector("small"), null, "a reason that adds nothing is left out");
  assert.match(top[1].querySelector("small").textContent, /\$0\.31/);
  assert.match(c.querySelector("details").textContent, /2 more[\s\S]*Grid charge planned now/);
  w.localStorage.setItem("hearth-alert-snooze", JSON.stringify({ soc_ev: Date.now() + 36e5 }));
  c = frag(w, el.hearthAlerts(d));
  assert.match(c.querySelector("h2").textContent, /Good to know/);
  assert.match(c.querySelector("[data-act=unsnooze]").textContent, /Show 1 hidden/);
  assert.match(frag(w, el.hearthAlerts(data())).textContent, /Nothing needs you/);
  w.close();
});
