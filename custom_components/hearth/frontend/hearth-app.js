/* Hearth: one sidebar screen with one menu. The Hearth panel is the whole screen; its
   Energy page holds Energy Studio and Analysis as views. Vanilla custom element, no build step. */
const HERE = new URL(import.meta.url);
const BASE = HERE.href.replace(/hearth-app\.js.*$/, "");
const VER = HERE.search; // same ?v= as this file, so the browser reuses modules HA already loaded
globalThis.__hearthStudio = `${BASE}hearth-studio.js${VER}`; // the Energy page loads Studio views from here

class HearthApp extends HTMLElement {
  constructor() {
    super();
    this._root = this.attachShadow({ mode: "open" });
  }
  set hass(hass) {
    this._hass = hass;
    if (!this._built) this._build();
    if (this._home) this._home.hass = hass;
  }
  set narrow(v) { this._narrow = !!v; if (this._home) this._home.narrow = this._narrow; }
  set panel(p) { this._panel = p; }
  set route(r) { this._route = r; }

  async _build() {
    this._built = true;
    this._root.innerHTML = `<style>:host{display:block;min-height:100vh;background:var(--primary-background-color);color:var(--primary-text-color)}
      .msg{padding:24px;color:var(--secondary-text-color)}</style><div class="msg">Loading Hearth…</div>`;
    try { await import(`${BASE}hearth-home.js${VER}`); } catch (e) {
      this._root.querySelector(".msg").textContent = "Hearth could not load. Reload the page.";
      return;
    }
    const el = document.createElement("hearth-home");
    el.setConfig({ title: this._hass?.config?.location_name || "Home", energy_page: true, embedded: true });
    if (this._narrow !== undefined) el.narrow = this._narrow;
    if (this._hass) el.hass = this._hass;
    this._home = el;
    this._root.replaceChildren(this._root.querySelector("style"), el);
  }
}

if (!customElements.get("hearth-app")) customElements.define("hearth-app", HearthApp);
