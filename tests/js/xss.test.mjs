// Feeds hostile names, states and attributes through the Home panel and checks nothing becomes live markup.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import path from "node:path";

const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../custom_components/hearth/frontend");
const EVIL = `"><img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script>`;

function boot() {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://ha.local/hearth", pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.requestAnimationFrame = (f) => setTimeout(f, 0);
  w.HTMLElement.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() });
  return dom;
}

function hostileHass() {
  const ids = ["sensor.pv", "sensor.grid", "sensor.battery", "sensor.soc", "light.kitchen", "switch.pump", "climate.lounge",
    "media_player.tv", "weather.home", "camera.door", "lock.front", "cover.garage", "binary_sensor.motion", "person.me", "sensor.sl7_cabin_temperature"];
  const states = {};
  for (const id of ids) {
    states[id] = {
      entity_id: id, state: id.startsWith("sensor.") ? "12.5" : "on", last_changed: new Date().toISOString(), last_updated: new Date().toISOString(),
      attributes: { friendly_name: EVIL, media_title: EVIL, unit_of_measurement: "kW", current_temperature: 21, temperature: 22, hvac_action: EVIL, icon: "mdi:flash", device_class: "power" },
    };
  }
  states["weather.home"].state = EVIL;
  return {
    states, config: { unit_system: { length: "km", temperature: "°C" }, location_name: EVIL, time_zone: "Australia/Sydney" },
    user: { id: "u", name: EVIL, is_admin: true }, language: "en", locale: { language: "en", number_format: "language", time_format: "language" },
    themes: { darkMode: false }, areas: {}, devices: {}, entities: {}, connected: true,
    callWS: async () => ({}), callService: async () => ({}), connection: { subscribeMessage: async () => () => {}, subscribeEvents: async () => () => {} },
    formatEntityState: (s) => s.state, formatEntityAttributeValue: (_s, a) => String(a),
  };
}

test("hostile entity names never become markup or run script", async () => {
  const dom = boot();
  const w = dom.window;
  const src = await import("node:fs").then((fs) => fs.readFileSync(path.join(FRONT, "hearth-home.js"), "utf8"));
  w.eval(src.replace(/import\.meta\.url/g, `"http://ha.local/hearth_static/hearth-home.js"`));
  const el = w.document.createElement("hearth-home");
  w.document.body.append(el);
  el.setConfig({ title: "x", load_font: false });
  el.hass = hostileHass();
  for (const page of ["home", "energy", "devices", "settings", "climate", "media"]) {
    try { el.ui.page = page; el.queue?.(); } catch { /* a page this build does not have */ }
    await new Promise((r) => setTimeout(r, 60));
  }
  const scope = el.root || el.shadowRoot || w.document.body;
  const html0 = scope.innerHTML, pwned = w.__pwned;
  const live = [...scope.querySelectorAll("img[src='x'], [onerror], script")].map((n) => n.outerHTML.slice(0, 200));
  el.remove();
  w.close();
  assert.equal(pwned, undefined, "injected script ran");
  const html = html0;
  assert.ok(html.length > 500, "panel did not render");
  assert.ok(html.includes("&lt;img") || html.includes("&amp;lt;img") || html.includes("&quot;&gt;"), "hostile text never reached the page, so this test proves nothing");
  assert.deepEqual(live, [], "injected markup became real elements");
});
