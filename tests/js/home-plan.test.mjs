// Home's Plan card: price clock, skyline, rate strip and the "play the day" sweep, all fed by the live plan.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend");

function plan() {
  const out = [], t0 = Date.UTC(2026, 11, 22, 0, 0);
  for (let i = 0; i < 48; i++) {
    const h = i / 2;
    out.push({ t: new Date(t0 + i * 1800000).toISOString().slice(0, 16) + "Z", rate: h >= 17 && h < 21 ? 52 : h >= 10 && h < 14 ? 11 : 28, fit: 5, period: "peak",
      load: .4, pv: h >= 8 && h < 17 ? .8 : 0, action: h >= 10 && h < 14 ? "top-up" : h >= 18 && h < 20 ? "export" : "self-use", grid: 0, soc: 40 + i });
  }
  return { rows: out, summary: "Top up at midday, sell in the evening", saving: 1.5 };
}

async function mount() {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://ha.local/hearth", pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window;
  // the page clock is pinned to the plan fixture day, at midday-ish, so the orb mood checks always run
  const RealDate = w.Date, FIXED = Date.UTC(2026, 11, 22, 10, 0);
  w.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(FIXED); } static now() { return FIXED; } };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.HTMLElement.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() });
  w.eval(fs.readFileSync(path.join(FRONT, "hearth-home.js"), "utf8").replace(/import\.meta\.url/g, `"http://ha.local/hearth_static/hearth-home.js"`));
  const el = w.document.createElement("hearth-home");
  w.document.body.append(el);
  el.setConfig({ title: "x", load_font: false, energy_page: true });
  el.hass = { states: {}, config: { unit_system: { length: "km", temperature: "°C" }, location_name: "x", time_zone: "UTC" }, user: { id: "u", name: "x", is_admin: true }, language: "en", callWS: async () => ({}) };
  await new Promise((r) => setTimeout(r, 60));
  const body = el.shadowRoot.querySelector("#energy-body");
  body.innerHTML = el.hearthPlan({ plan: plan() });
  return { w, el, root: el.shadowRoot, body };
}

test("clock, strip and skyline draw from the plan and the readout follows the chosen moment", async () => {
  const { w, el, root } = await mount();
  assert.equal(root.querySelectorAll("#pl .pl-tk").length, 96, "a tick every quarter hour");
  assert.equal(root.querySelectorAll("#pl .pl-bar").length, 48, "a bar for every half hour");
  assert.ok(root.querySelectorAll("#pl .pl-arc[data-s=topup]").length >= 2, "top-up window on the dial and in the skyline");
  assert.ok(root.querySelector("#pl .pl-arc[data-s=export]"), "export window");
  assert.ok(root.querySelector("#pl .pl-arc[data-s=sun]"), "sun forecast arc");
  el._planAt = Date.UTC(2026, 11, 22, 11, 0);
  el.planShow();
  assert.match(root.querySelector("#pl-time").textContent, /^11:00/);
  assert.match(root.querySelector("#pl-st").textContent, /TOP-UP/);
  assert.match(root.querySelector("#pl-b1").textContent, /11\.0c in/);
  assert.match(root.querySelector("#pl-b3").textContent, /Next (14:00|0?2:00 PM)/);
  assert.equal(root.querySelector("#pl-hand").style.transform, "rotate(165.0deg)", "11:00 sits 165 degrees round the dial");
  assert.equal(root.querySelector("#pl-lab").textContent, "PLAN");
  el._planAt = null; el.planShow();
  assert.equal(root.querySelector("#pl-lab").textContent, "NOW");
  el.remove(); w.close();
});

test("legend, view switch and scrubbing work without redrawing the card", async () => {
  const { w, el, root } = await mount();
  const click = (sel) => el.planAct(root.querySelector(sel));
  click("[data-plan='s:export']");
  assert.equal(root.querySelector("#pl").dataset.hide, "export");
  assert.equal(root.querySelector("[data-plan='s:export']").getAttribute("aria-pressed"), "false");
  click("[data-plan='s:export']");
  assert.equal(root.querySelector("#pl").dataset.hide, "");
  click("[data-plan=sky]");
  assert.equal(root.querySelector("#pl").dataset.mode, "sky");
  assert.equal(root.querySelector("[data-plan=sky]").getAttribute("aria-pressed"), "true");
  const strip = root.querySelector("[data-plan-scrub=strip]");
  strip.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 100 });
  el.planScrub({ clientX: 200, clientY: 0, pointerId: 1 }, strip, true);
  assert.match(root.querySelector("#pl-time").textContent, /^12:00/, "the middle of the strip is noon");
  const clock = root.querySelector("[data-plan-scrub=clock]");
  clock.getBoundingClientRect = () => ({ left: 0, top: 0, width: 420, height: 428 });
  el.planScrub({ clientX: 420, clientY: 214, pointerId: 1 }, clock, true);  // due east is 06:00
  assert.match(root.querySelector("#pl-time").textContent, /^0?6:00/);
  el.remove(); w.close();
});

test("play sweeps the day, pause stops it, and a reduced-motion user steps slot by slot", async () => {
  const { w, el, root } = await mount();
  let frames = [], id = 0;
  w.requestAnimationFrame = globalThis.requestAnimationFrame = (f) => { frames.push(f); return ++id; };
  w.cancelAnimationFrame = globalThis.cancelAnimationFrame = () => { frames = []; };
  el._planAt = Date.UTC(2026, 11, 22, 6, 0);
  el.planPlay();
  assert.equal(root.querySelector("#pl-play").getAttribute("aria-pressed"), "true");
  const f = frames.shift(), t = w.performance.now();
  f(t + 1000);  // one second later: 90 plan minutes on
  assert.match(root.querySelector("#pl-time").textContent, /^0?7:30/);
  el.planPlay();
  assert.equal(root.querySelector("#pl-play").getAttribute("aria-pressed"), "false");
  assert.equal(el._planRaf, 0);
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  globalThis.matchMedia = w.matchMedia;
  el._planAt = Date.UTC(2026, 11, 22, 6, 0);
  el.planPlay();
  assert.equal(el._planReduce, true, "no sweep under reduced motion");
  el.planStop();
  el.remove(); w.close();
});

test("the Energy clock chart draws the plan, and follows the clock and the scrubber", async () => {
  const { w, el, root } = await mount();
  el.hearth = () => ({ plan: plan() });
  el.renderStage();
  const ring = root.querySelector("#plan-ring");
  assert.equal(ring.querySelectorAll(".pl-tk").length, 96, "a tick every quarter hour");
  assert.ok(ring.querySelectorAll(".pl-tk[data-t=cheap]").length && ring.querySelectorAll(".pl-tk[data-t=dear]").length, "ticks carry the price tier of their slot");
  assert.ok(ring.querySelector(".pl-arc[data-s=topup]") && ring.querySelector(".pl-arc[data-s=export]"), "top-up and export lanes");
  const len = n => Math.hypot(n.getAttribute("x2") - n.getAttribute("x1"), n.getAttribute("y2") - n.getAttribute("y1"));
  const avg = t => { const a = [...ring.querySelectorAll(`.pl-tk[data-t=${t}]`)].filter((n, i) => i % 3).map(len); return a.reduce((x, y) => x + y, 0) / a.length; };
  assert.ok(avg("dear") > avg("cheap") + 4, "dearer slots have longer ticks");
  assert.equal(root.querySelector("#pr-read"), null);
  assert.equal(root.querySelector(".stage-copy .clock"), null, "time lives in the orb and on the chart");
  assert.ok(ring.closest("#energy"), "the chart is on Energy");
  assert.equal(root.querySelector(".stage").dataset.ring, undefined, "Home keeps the plain orb");
  el._planAt = Date.UTC(2026, 11, 22, 19, 0); el.planShow();
  assert.equal(root.querySelector("#pr-hand").dataset.k, "export");
  assert.equal(root.querySelector("#pr-hand").style.transform, "rotate(285.0deg)", "19:00 is 285 degrees round the dial");
  assert.equal(ring.querySelector(".pc-seg"), null, "no inner cost ring: the time indicator carries the price");
  assert.equal(ring.querySelector(".pl-arc[data-s=cheap]"), null, "no green lane in the middle");
  assert.ok(ring.querySelectorAll(".pr-ray").length >= 8, "rays mark the hours of sun");
  assert.ok(ring.querySelector("#pr-rise") && ring.querySelector("#pr-set"), "lines at sunrise and sunset");
  assert.equal(root.querySelector("#pr-hand").dataset.t, "dear", "19:00 is the dear rate: amber indicator");
  assert.equal(root.querySelector(".stage").dataset.tier, "dear", "the orb clock digits take the tier colour from stage[data-tier]");
  assert.equal(root.querySelector(".stage").dataset.tier, "dear", "19:00 is the dear rate, so the orb goes coral");
  const calm = !["night", "alert"].includes(root.querySelector(".stage").dataset.mood); // the clock of the machine running the test decides
  if (calm) assert.equal(root.querySelector(".stage").style.getPropertyValue("--orb-hue"), "10");
  el._planAt = Date.UTC(2026, 11, 22, 12, 0); el.planShow();
  assert.equal(root.querySelector(".stage").dataset.tier, "cheap", "12:00 is the cheap rate, so the orb goes green");
  assert.equal(root.querySelector("#pr-hand").dataset.t, "cheap", "and the indicator goes green");
  if (calm) assert.equal(root.querySelector(".stage").style.getPropertyValue("--orb-hue"), "152");
  el._planAt = Date.UTC(2026, 11, 22, 19, 0); el.planShow();
  assert.match(root.querySelector("#pr-a1-t").textContent, /^52\.0c in · /);
  assert.match(root.querySelector("#pr-a2-t").textContent, /Selling to the grid/);
  assert.match(root.querySelector("#pr-a3-t").textContent, /^Next /);
  assert.equal(root.querySelector("#ring-clock").textContent, "19:00");
  assert.equal(root.querySelector("#ring-clock").dataset.plan, "PLAN");
  el._planAt = null; el.planShow();
  assert.equal(root.querySelector("#ring-clock").dataset.plan, "NOW");
  el.hearth = () => ({});
  el.renderStage();
  el._planRows = null;
  el.planShow();
  const bare = root.querySelector("#plan-ring");
  assert.equal(bare.querySelectorAll("#pr-hand").length, 1, "no plan still keeps the clock: dial and hand");
  assert.equal(bare.querySelectorAll(".pl-tk").length, 96);
  assert.ok(bare.querySelector("#pr-hand").style.transform.startsWith("rotate("), "the hand shows the time of day");
  assert.equal(bare.querySelectorAll(".pr-ray, .pl-arc").length, 0, "nothing planned to draw");
  assert.match(bare.querySelector("#pr-a2-t").textContent, /Waiting for prices/);
  el.remove(); w.close();
});

test("tapping the dog makes it run and say what the home needs", async () => {
  const { w, el, root } = await mount();
  el.hearth = () => ({ plan: plan(), battery: { soc: 60, kw: 2 } });
  el.renderStage();
  const pet = root.querySelector("#home-pet");
  pet.click();
  assert.equal(pet.dataset.run, "1");
  assert.match(pet.querySelector(".pet-say").textContent, /Battery 60% · charging/);
  el.remove(); w.close();
});

test("the dog always says what the battery plan needs", async () => {
  const { w, el, root } = await mount();
  el.hearth = () => ({ plan: plan(), battery: { soc: 84, kw: 0 }, outlook: { text: "Charge from the grid 13:15 to 14:00." } });
  el.renderStage();
  assert.equal(root.querySelector(".pet-say").textContent, "Battery 84%. Charge from the grid 13:15 to 14:00.");
  el.remove(); w.close();
});
