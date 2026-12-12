/* AmpX: one sidebar screen. Home (the Aura domu panel), Energy Studio and Analysis as tabs,
   so nothing has to be added to a dashboard by hand. Vanilla custom element, no build step. */
const HERE = new URL(import.meta.url);
const BASE = HERE.href.replace(/ampx-app\.js.*$/, "");
const VER = HERE.search; // same ?v= as this file, so the browser reuses modules HA already loaded
const TABS = [
  ["home", "Home", "ampx-home.js"],
  ["studio", "Energy Studio", "ampx-studio.js"],
  ["analysis", "Analysis", "ampx-analysis.js"],
];
const KEY = "ampx-app:tab";
const loaded = {};
const load = file => (loaded[file] ||= import(`${BASE}${file}${VER}`).catch(err => { delete loaded[file]; throw err; }));

class AmpXApp extends HTMLElement {
  constructor() {
    super();
    this._root = this.attachShadow({ mode: "open" });
    let t = "home";
    try { t = localStorage.getItem(KEY) || "home"; } catch (e) { /* private mode */ }
    this._tab = TABS.some(x => x[0] === t) ? t : "home";
    this._views = {};
  }
  set hass(hass) {
    this._hass = hass;
    if (!this._built) this._build();
    Object.values(this._views).forEach(v => { v.hass = hass; });
  }
  set narrow(v) { this._narrow = v; this._root.host.toggleAttribute("narrow", !!v); Object.values(this._views).forEach(x => { x.narrow = v; }); }
  set panel(p) { this._panel = p; }
  set route(r) { this._route = r; }

  _build() {
    this._built = true;
    this._root.innerHTML = `
      <style>
        :host { display: flex; flex-direction: column; height: 100%; min-height: 100vh; background: var(--primary-background-color); color: var(--primary-text-color); }
        .bar { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 8px; padding: 6px 12px;
          background: var(--app-header-background-color, var(--primary-background-color)); border-bottom: 1px solid var(--divider-color, rgba(127,127,127,.2)); }
        .menu { display: none; border: 0; background: none; color: inherit; width: 40px; height: 40px; border-radius: 50%; cursor: pointer; }
        :host([narrow]) .menu { display: inline-flex; align-items: center; justify-content: center; }
        .menu svg { width: 22px; height: 22px; }
        .brand { font-weight: 700; letter-spacing: .02em; margin-right: 6px; }
        .tabs { display: flex; gap: 4px; padding: 3px; border-radius: 12px; background: var(--secondary-background-color, rgba(127,127,127,.12)); }
        .tabs button { border: 0; background: none; color: var(--secondary-text-color); font: inherit; font-size: 14px; padding: 7px 14px; border-radius: 9px; cursor: pointer; min-height: 36px; }
        .tabs button[aria-selected="true"] { background: var(--card-background-color, #fff); color: var(--primary-text-color); font-weight: 600; box-shadow: 0 1px 3px rgba(0,0,0,.12); }
        .tabs button:focus-visible, .menu:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
        .view { flex: 1; min-height: 0; overflow: auto; }
        .view > * { display: block; }
        .msg { padding: 24px; color: var(--secondary-text-color); }
        @media (max-width: 520px) { .brand { display: none; } .tabs { flex: 1; } .tabs button { flex: 1; padding: 7px 6px; } }
      </style>
      <div class="bar">
        <button class="menu" aria-label="Menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>
        <span class="brand">AmpX</span>
        <div class="tabs" role="tablist">${TABS.map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${k === this._tab}">${n}</button>`).join("")}</div>
      </div>
      <div class="view" role="tabpanel"></div>`;
    this._root.querySelector(".menu").onclick = () => this.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true }));
    this._root.querySelectorAll("[data-tab]").forEach(b => { b.onclick = () => this._show(b.dataset.tab); });
    this._show(this._tab);
  }

  async _show(tab) {
    this._tab = tab;
    try { localStorage.setItem(KEY, tab); } catch (e) { /* private mode */ }
    this._root.querySelectorAll("[data-tab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
    const view = this._root.querySelector(".view");
    const file = TABS.find(x => x[0] === tab)[2];
    let el = this._views[tab];
    if (!el) {
      try { await load(file); } catch (e) {
        if (this._tab === tab) view.innerHTML = `<div class="msg">This part of AmpX could not load. Reload the page.</div>`;
        return;
      }
      if (this._tab !== tab) return;
      el = document.createElement(`ampx-${tab}`);
      if (tab === "home") el.setConfig({ title: this._hass?.config?.location_name || "Home", energy_page: true, embedded: true });
      if (tab === "analysis") el.setConfig({ embedded: true });
      this._views[tab] = el;
    }
    if (this._hass) el.hass = this._hass;
    if (this._narrow !== undefined) el.narrow = this._narrow;
    if (view.firstElementChild !== el) view.replaceChildren(el);
  }
}

if (!customElements.get("ampx-app")) customElements.define("ampx-app", AmpXApp);
