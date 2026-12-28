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

const press = (amb, digits) => { for (const n of digits) amb.querySelector(`.amb-pad [data-n="${n}"]`).click(); };

test("a wall screen asks for the PIN, other screens never do", async () => {
  const { w, el } = await boot();
  el.uiPrefs = { display: { pin: "0427" } };
  el.openAmbient();
  el.shadowRoot.querySelector(".ax-amb").click();
  assert.equal(el._amb, null, "a phone or laptop just wakes");
  el._wall = true;
  el.openAmbient();
  const amb = el.shadowRoot.querySelector(".ax-amb");
  amb.click();
  assert.ok(amb.querySelector(".amb-pad"), "PIN pad shows");
  press(amb, "1111");
  assert.match(amb.querySelector(".amb-pad p").textContent, /Wrong/);
  assert.ok(el._amb, "still locked");
  press(amb, "0427");
  assert.equal(el._amb, null, "right PIN opens the panel");
  el.openAmbient(); el._amb.click();
  for (let i = 0; i < 5; i++) press(el._amb, "9999");
  press(el._amb, "0427");
  assert.ok(el._amb, "five wrong tries make it wait");
  el.uiPrefs = { display: { pin: "12" } };
  assert.equal(el.ambientCfg().pin, "", "a PIN that is too short is no lock");
  el.remove(); w.close();
});

test("wall chips: price, battery and a bill by name without its amount", async () => {
  const { w, el } = await boot();
  el._hearthData = { energy: { import_rate: 11.25 }, battery: { name: "NeoESS", soc: 74.4, kw: 5 }, money: { bills: [{ name: "<b>Water</b> bill", days: 1, date: "2026-12-29", amount: 210 }] } };
  el._hearthAt = Date.now();
  el.openAmbient();
  const chips = el._amb.querySelector(".amb-chips");
  assert.match(chips.textContent, /11.3c\/kWh/);
  assert.match(chips.textContent, /NeoESS 74% · charging/);
  assert.match(chips.textContent, /Tomorrow · <b>Water<\/b> bill/);
  assert.doesNotMatch(chips.textContent, /210/);
  assert.equal(chips.querySelector("b"), null, "names are escaped");
  el.remove(); w.close();
});

test("photos come from the media folder, and rest at night", async () => {
  const { w, el } = await boot();
  const asked = [];
  el._hass.callWS = async (m) => { asked.push(m);
    if (m.type === "media_source/browse_media") return { children: m.media_content_id.endsWith("/trip") ? [{ media_class: "image", media_content_id: "b" }] : [{ media_class: "image", media_content_id: "a" }, { media_class: "video", media_content_id: "v" }, { can_expand: true, media_class: "directory", media_content_id: "x/trip" }] };
    if (m.type === "media_source/resolve_media") return { url: "/media/x.jpg" };
    return {}; };
  el.uiPrefs = { display: { dim_from: 0, dim_to: 24 } };
  el.openAmbient();
  assert.equal(asked.filter((m) => m.type.startsWith("media_source")).length, 0, "nothing at night");
  el.uiPrefs = { display: { dim_from: 3, dim_to: 3 } };
  el.drawAmbient();
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual([...el._photos].sort(), ["a", "b"]);
  el.drawAmbient();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(asked.some((m) => m.type === "media_source/resolve_media"));
  el.remove(); w.close();
});

test("bills block lists bills, and says how to add one when there are none", async () => {
  const { w, el } = await boot();
  const t = { count: 2, total: 210, no_amount: 1 };
  const html = el.hearthMoney({ money: { bills: [{ name: "Water <i>", days: 1, date: "2026-12-29", amount: 210 }, { name: "Strata", days: 9, date: "2027-01-06", amount: null }], week: t, month: t } });
  assert.match(html, /Tomorrow · Water &lt;i&gt;/);
  assert.match(html, /\$210/);
  assert.match(html, /1 without an amount/);
  assert.match(el.hearthMoney({ money: { bills: [], week: t, month: t } }), /calendar once/);
  assert.equal(el.hearthMoney({}), "");
  el.remove(); w.close();
});

test("chores: tick from the wall without the PIN, scan shows at once, names are escaped", async () => {
  const { w, el } = await boot();
  const asked = [];
  const chores = { items: [{ id: "make-bed", name: "<i>Make bed", done: false }, { id: "dishwasher", name: "Dishwasher", appliance: "Dishwasher", done: false, hint: "solar" }], left: 2, stars: 3, goal: 9, who: "Sam", reward: "Park", tags: ["tag.a"] };
  el._hass.callWS = async (m) => { asked.push(m); return m.type === "hearth/chore" ? { ...chores, stars: 4, items: [{ ...chores.items[0], done: true }, chores.items[1]] } : m.type === "hearth/overview" ? { chores } : {}; };
  el._hearthData = { chores }; el._hearthAt = Date.now();
  el.uiPrefs = { display: { pin: "0427" } };
  const html = el.choresHTML();
  assert.match(html, /&lt;i&gt;Make bed/);
  assert.match(html, /3 of 9 stars/);
  assert.match(html, /solar to spare/);
  el._wall = true; el.openAmbient();
  const b = el._amb.querySelectorAll("[data-chore]");
  assert.equal(b.length, 1, "machines are not for tapping");
  b[0].click();
  await new Promise((r) => setTimeout(r, 10));
  const sent = asked.filter((m) => m.type === "hearth/chore");
  assert.deepEqual([sent.length, sent[0].chore, sent[0].done], [1, "make-bed", true]);
  assert.equal(el._amb.querySelector(".amb-pad"), null, "no PIN asked");
  assert.match(el._amb.querySelector(".amb-chores").textContent, /4\/9.*All done/);
  asked.length = 0;
  el.choreScan({ "tag.a": { state: "1" } }, { "tag.a": { state: "2" } });
  await new Promise((r) => setTimeout(r, 700));
  assert.ok(asked.some((m) => m.type === "hearth/overview"));
  el._hearthData = { chores: { items: [] } };
  assert.equal(el.choresHTML(), "", "nothing set, nothing shown");
  el.remove(); w.close();
});
