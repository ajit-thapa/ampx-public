/* Hearth Energy Studio. Vanilla custom element: live power flow, rate ribbon,
   24h chart, plan, history & analytics and house status. No build step, no libraries. */
const C = {
  solar: "#84CC16", grid: "#A855F7", batt: "#22C55E", ev: "#F59E0B", home: "#38BDF8",
  peak: "#F97316", shoulder: "#4ADE80", off_peak: "#F59E0B",
};
/** Cheap to dear on one scale (green, amber, red). t runs 0..1 across the visible price range. */
const priceCol = t => { t = Math.max(0, Math.min(1, t)); return t < .5 ? `color-mix(in srgb, #22C55E ${(100 - t * 200).toFixed(0)}%, #FACC15)` : `color-mix(in srgb, #FACC15 ${(100 - (t - .5) * 200).toFixed(0)}%, #EF4444)`; };
const ICONS = {
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  grid: '<path d="M12 2 7 22M12 2l5 20M8.5 8h7M6.5 14h11M9 8l6 6M15 8l-6 6"/>',
  battery: '<rect x="2.5" y="7" width="16" height="10" rx="2.5"/><path d="M21.5 11v2M6.5 10v4M10.5 10v4"/>',
  car: '<path d="M4 16v-3l2-5h12l2 5v3M4 16h16M4 16v3h3v-3M20 16v3h-3v-3"/><circle cx="8" cy="13" r="1"/><circle cx="16" cy="13" r="1"/>',
  home: '<path d="m3 11 9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>',
  chart: '<path d="M4 20V11M10 20V4M16 20v-9M22 20H2"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  spark: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0"/>',
  moon: '<path d="M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z"/>',
  arrow: '<path d="M7 17 17 7M8 7h9v9"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
};
const icon = (n, cls = "ic") => `<svg viewBox="0 0 24 24" class="${cls}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
const bigNum = (v, d = 1, unit = "") => {
  if (v === null || v === undefined || Number.isNaN(v)) return `<span class="n">–</span>`;
  const [i, f] = Math.abs(v).toFixed(d).split(".");
  return `<span class="n">${v < 0 ? "−" : ""}${i}${f ? `<span class="dec">.${f}</span>` : ""}</span>${unit ? `<span class="u">${unit}</span>` : ""}`;
};
const fmtH = h => (h === null || h === undefined || !Number.isFinite(h) ? "–" : h >= 1 ? Math.floor(h) + "h " + String(Math.round((h % 1) * 60)).padStart(2, "0") + "m" : Math.max(Math.round(h * 60), 1) + "m");
const NS = "http://www.w3.org/2000/svg";
/** Find an entity among a device's entities by domain and a pattern on its id or name. */
const pick = (list, doms, re, test) => list.find(x => doms.includes(x.dom) && re.test(x.key) && (!test || test(x)));
const pickAll = (list, doms, re, test) => list.filter(x => doms.includes(x.dom) && re.test(x.key) && (!test || test(x)));
const unitOf = st => ((st && st.attributes && st.attributes.unit_of_measurement) || "").toLowerCase();
const kwScale = st => (unitOf(st) === "w" ? 0.001 : unitOf(st) === "mw" ? 1000 : 1);
const inW = (h, w) => !w || w[0] === w[1] ? false : w[0] < w[1] ? h >= w[0] && h < w[1] : h >= w[0] || h < w[1];
const wl = w => (w ? `${w[0]}–${w[1] || 24}` : "");
let _tzf = null, _tzName = null;
function tzParts(ms, tz) {
  if (!_tzf || _tzName !== tz) { _tzName = tz; _tzf = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short" }); }
  const o = {}; _tzf.formatToParts(new Date(ms)).forEach(x => { o[x.type] = x.value; });
  return { key: `${o.year}-${o.month}-${o.day}`, hour: Number(o.hour) % 24, month: Number(o.month), biz: o.weekday !== "Sat" && o.weekday !== "Sun" };
}
/** Rate at an hour ({hour, month, biz}) from the plan in the profile (public holidays treated as normal days). */
function tariffAt(h, r) {
  let per = "off_peak", imp = r.off;
  const peakDay = r.peak_days === "everyday" || h.biz;
  if (inW(h.hour, r.sw)) { per = "shoulder"; imp = r.shoulder; }
  else if (inW(h.hour, r.pw) && peakDay) { per = "peak"; imp = (r.months || []).includes(h.month) ? r.hi : r.lo; }
  const fit = inW(h.hour, r.few) ? r.fitE : inW(h.hour, r.fmw) ? r.fitM : r.fitO;
  return { per, imp, fit };
}
const dayLabel = (key, long) => long ? key.slice(8) + "/" + key.slice(5, 7) : new Date(key + "T12:00").toLocaleDateString([], { weekday: "short" });
const TABS = [["now", "Now", "bolt"], ["energy", "Energy", "chart"], ["devices", "Devices", "battery"], ["house", "House", "home"], ["assistant", "Assistant", "spark"]];
// Second level: one home for each thing, so nothing is shown twice.
const SUBS = {
  energy: [["today", "Today"], ["analysis", "Analysis"], ["plan", "Plan"], ["history", "History"], ["compare", "Compare plans"]],
  devices: [["battery", "Battery"], ["ev", "EV"], ["charger", "Charger"], ["all", "All devices"]],
  assistant: [["memory", "Memory"], ["reminders", "Reminders"], ["routines", "Routines"], ["suggestions", "Suggestions"], ["tools", "Tools"]],
};
// Old tab names (links, saved state) and where they live now
const ALIAS = { ev: ["devices", "ev"], battery: ["devices", "battery"], plan: ["energy", "plan"], analytics: ["energy", "history"], history: ["energy", "history"] };
const PUSH_CATS = [["health", "House health"], ["autopilot", "Autopilot"], ["energy", "Battery and export"], ["routines", "Routines"], ["suggestions", "Suggestions"], ["speech", "Urgent announcements"]];
// Older installs kept the background in one of these places
const LEGACY_BG = ["/local/simple_dreams_light.jpg", "/local/images/simple_dreams_light.jpg", "/local/backgrounds/simple_dreams_light.jpg", "/local/cortex/simple_dreams_light.jpg"];
const INVERTER_BRANDS = /inverter|sungrow|neovolt|byte.?watt|alpha.?ess|goodwe|growatt|solis|fronius|huawei|\bsma\b|victron|enphase|solaredge|deye|sofar|fox.?ess|sigen|powerwall|saj|redback|selectronic/i;
const CAT_ICON = { fact: "📌", preference: "⭐", person: "👤", place: "📍", routine: "🔁", note: "📝" };

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fx = (v, n = 1) => (v === null || v === undefined || Number.isNaN(v) ? "–" : Number(v).toFixed(n));

class HearthStudio extends HTMLElement {
  constructor() {
    super();
    let t = "now", sub = {};
    try { t = localStorage.getItem("hearth-studio-tab") || "now"; sub = JSON.parse(localStorage.getItem("hearth-studio-sub") || "{}"); } catch (e) { /* ignore */ }
    this._sub = sub && typeof sub === "object" ? sub : {};
    if (ALIAS[t]) { this._sub[ALIAS[t][0]] = ALIAS[t][1]; t = ALIAS[t][0]; }
    this._tab = TABS.some(x => x[0] === t) || t === "settings" ? t : "now";
    this._series = null;
    this._seriesAt = 0;
  }
  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) {
      this._build();
      this._load();
      this._timer = setInterval(() => this._load(), 30000);
    } else if (this._data && Date.now() - (this._lastPaint || 0) > 1500) {
      this._lastPaint = Date.now();
      ({ now: () => this._paintLive(), "devices/battery": () => this._battWidgets(), "devices/ev": () => this._paintEv(), "devices/charger": () => this._paintWc(),
         "energy/today": () => this._paintVisuals() })[this._key()]?.();
    }
  }
  set narrow(v) { this._narrow = v; }
  disconnectedCallback() { clearInterval(this._timer); cancelAnimationFrame(this._schedRaf); }

  // ---- data -----------------------------------------------------------
  async _load() {
    try {
      this._data = await this._hass.callWS({ type: "hearth/overview" });
    } catch (e) {
      this._root.querySelector("#view").textContent = "Hearth is not loaded: " + (e.message || e.code);
      return;
    }
    const a = this._root.activeElement;
    if (a && (a.tagName === "INPUT" || a.tagName === "SELECT")) return;
    const mt = this._root.querySelector("#mtext");
    if (this._tab === "assistant" && mt && mt.value) return;
    const ci = this._root.querySelector("#chatin");
    if (this._tab === "assistant" && (this._chatBusy || (ci && ci.value))) return;
    if (this._key() === "energy/compare" && this._root.querySelector("#plans input:focus, #plans select:focus")) return;
    this._render();
    this._fetchFor(false);
  }
  /** Current view: "now", "house", "settings" or "tab/sub". */
  _key() { const subs = SUBS[this._tab]; return subs ? `${this._tab}/${this._subOf(this._tab)}` : this._tab; }
  _subOf(tab) { const subs = SUBS[tab] || []; const s = this._sub[tab]; return subs.some(x => x[0] === s) ? s : (subs[0] || [])[0]; }
  /** Load the slower data a view needs (history, statistics), at most every few minutes. */
  _fetchFor(entering) {
    const k = this._key(), stale = (at, ms) => Date.now() - (at || 0) > ms, more = this._moreAt || {};
    if (k === "energy/today") {
      if (entering ? !this._series : stale(this._seriesAt, 300000)) this._loadSeries();
      this._energy().then(() => this._key() === "energy/today" && this._paintSplit()).catch(() => {});
    }
    if (k === "energy/plan" && stale(this._earnAt, 120000)) this._loadEarn();
    if (k === "energy/history" && stale(more.analytics, 300000)) this._loadMore("analytics");
    if (k === "energy/compare") this._energy().then(() => this._key() === "energy/compare" && this._paintCompare()).catch(() => {});
    if (k === "devices/battery" && stale(more.battery, 300000)) this._loadMore("battery");
    if (k === "devices/ev" && stale(this._evAt, 300000)) this._loadEv();
  }

  _kw(id, invert = false) {
    const st = id && this._hass.states[id];
    if (!st) return null;
    const v = parseFloat(st.state);
    if (Number.isNaN(v)) return null;
    const unit = (st.attributes.unit_of_measurement || "kW").toLowerCase();
    const kw = unit === "w" ? v / 1000 : unit === "mw" ? v * 1000 : v;
    return invert ? -kw : kw;
  }
  _num(id) {
    const st = id && this._hass.states[id];
    const v = st ? parseFloat(st.state) : NaN;
    return Number.isNaN(v) ? null : v;
  }

  // ---- this home: names, photos, entities -------------------------------
  _pf() {
    const p = (this._data && this._data.profile) || {};
    return { names: {}, photos: {}, battery: {}, ev: {}, charger: {}, solar: {}, day: {}, tariff: {}, house: [], bills: [], automations: [], ...p };
  }
  _name(k) { return this._pf().names[k] || { battery: "Home battery", ev: "EV", charger: "EV charger", plan: "My plan" }[k]; }
  /** Background photo: the uploaded one, else (older installs) the first legacy path that loads. */
  _applyBg() {
    const url = this._pf().photos.background || "", bg = this._root.querySelector(".bg");
    if (!bg || this._bgUrl === url) return;
    this._bgUrl = url;
    const list = url ? [url, ...(/simple_dreams_light/.test(url) ? LEGACY_BG : [])] : [];
    bg.classList.remove("on"); bg.style.backgroundImage = "";
    const tryBg = i => { if (i >= list.length) return; const im = new Image();
      im.onload = () => { if (this._bgUrl !== url) return; bg.style.backgroundImage = `url("${list[i]}")`; bg.classList.add("on"); }; im.onerror = () => tryBg(i + 1); im.src = list[i]; };
    tryBg(0);
  }
  /** Entities of the given devices, ready for pattern matching on id and name. */
  _devEnts(devIds) {
    const ents = this._hass.entities || {}, devs = new Set(devIds.filter(Boolean));
    if (!devs.size) return [];
    return Object.values(ents).filter(e => devs.has(e.device_id) && !e.hidden).map(e => {
      const st = this._hass.states[e.entity_id];
      return { id: e.entity_id, dom: e.entity_id.split(".")[0], st, dev: e.device_id, key: (e.entity_id + " " + ((st && st.attributes.friendly_name) || e.name || "")).toLowerCase() };
    }).filter(x => x.st);
  }
  _devOf(ids) { const ents = this._hass.entities || {}; return ids.filter(Boolean).map(id => ents[id] && ents[id].device_id).filter(Boolean); }
  /** A sensor's name without its device's name in front ("Wall Connector Handle temperature" → "Handle temperature"). */
  _short(x) {
    const dv = this._hass.devices && this._hass.devices[x.dev], n = (x.st.attributes || {}).friendly_name || x.id, dn = dv && (dv.name_by_user || dv.name);
    const t = dn && n.toLowerCase().startsWith(dn.toLowerCase()) ? n.slice(dn.length).trim() : n;
    return (t || n).charAt(0).toUpperCase() + (t || n).slice(1);
  }
  /** Car, charger and battery details found on the devices behind the configured entities (cached). */
  _disc() {
    const pf = this._pf(), devs = this._hass.devices || {};
    const sig = JSON.stringify([pf.ev, pf.charger, pf.battery, pf.solar.power, pf.grid, Object.keys(this._hass.entities || {}).length]);
    if (this._dc && this._dc.sig === sig) return this._dc;
    const id = x => (x ? x.id : ""), num = x => !Number.isNaN(parseFloat(x.st.state)), pw = x => ["w", "kw"].includes(unitOf(x.st));
    const ev = this._devEnts(this._devOf([pf.ev.soc, pf.ev.plug, pf.ev.start])), ch = this._devEnts(this._devOf([pf.charger.power, pf.charger.energy]));
    const brand = Object.values(devs).filter(dv => INVERTER_BRANDS.test(`${dv.manufacturer || ""} ${dv.model || ""} ${dv.name || ""}`)).map(dv => dv.id);
    const bt = this._devEnts([...new Set([...this._devOf([pf.battery.soc, pf.battery.power, pf.battery.mode, pf.solar.power, pf.grid]), ...brand])]);
    const E = {
      soc: pf.ev.soc, plug: pf.ev.plug, target: pf.ev.target,
      power: id(pick(ev, ["sensor"], /charg\w*[ _]?power|battery[ _]power|\bpower\b/, pw)),
      charging: id(pick(ev, ["binary_sensor"], /charging/)),
      remain: id(pick(ev, ["sensor"], /remain|time[ _]to[ _]full|time[ _]left/)),
      locked: id(pick(ev, ["lock"], /./) || pick(ev, ["binary_sensor"], /lock/)),
      loc: id(pick(ev, ["device_tracker"], /./)),
      full: id(pick(ev, ["switch"], /full/)), sched: id(pick(ev, ["switch"], /schedul/)), daily: id(pick(ev, ["switch"], /repeat|daily/)),
      start: id(pick(ev, ["time"], /start/)), end: id(pick(ev, ["time"], /end|stop|finish/)),
      go: pf.ev.start || id(pick(ev, ["button"], /start[ _]?charg|charge[ _]?start/)), poll: id(pick(ev, ["button"], /poll|refresh|wake|update/)),
    };
    const W = {
      power: pf.charger.power, status: id(pick(ch, ["sensor"], /status|state/, x => !num(x))),
      session: id(pick(ch, ["sensor"], /session/, num)), volt: id(pick(ch, ["sensor"], /voltage/, num)),
      vehicle: id(pick(ch, ["binary_sensor"], /vehicle|connected|plug/)),
      amps: pickAll(ch, ["sensor"], /current/, x => unitOf(x.st) === "a").sort((a, b) => a.id.localeCompare(b.id)).slice(0, 3).map(x => [this._short(x), x.id]),
      temps: pickAll(ch, ["sensor"], /temp/, x => num(x) && /°c|°f/.test(unitOf(x.st))).slice(0, 4).map(x => [this._short(x).replace(/\s*temperature$/i, ""), x.id]),
    };
    const find = (label, re, list = bt) => [label, id(pick(list, ["sensor"], re, x => !/today|daily|period/.test(x.key)))];
    const B = {
      tiles: [find("Voltage", /battery[ _]voltage/), find("Current", /battery[ _]current/), find("Health (SOH)", /\bsoh\b|state[ _]of[ _]health/),
        find("Max cell temp", /max[ _]cell[ _]temp/), find("Min cell temp", /min[ _]cell[ _]temp/), find("Max cell V", /max[ _]cell[ _]volt/), find("Min cell V", /min[ _]cell[ _]volt/)].filter(x => x[1]),
      health: [find("Inverter", /inverter[ _]fault/), find("Battery", /battery[ _]fault/), find("Protection", /protection/), find("Grid freq", /grid[ _]freq/)].filter(x => x[1]),
      life: [find("Lifetime charged", /(?<!dis)charge[ _]energy|total[ _]charged|lifetime[ _]charge/), find("Lifetime discharged", /discharge[ _]energy|total[ _]discharged|lifetime[ _]discharge/)].filter(x => x[1]),
      controls: bt.filter(x => ["switch", "number", "select", "time"].includes(x.dom) && x.st.state !== "unavailable"
        && /feed.?in|cutoff|dispatch|export limit|active power|discharg|charg\w*\s+(start|end)|minimum soc|grid power offset|pv switch/i.test(x.st.attributes.friendly_name || ""))
        .map(x => ({ ...x.st, entity_id: x.id, dev: x.dev })).sort((a, b) => (a.attributes.friendly_name || "").localeCompare(b.attributes.friendly_name || "")),
    };
    B.cellT = [B.tiles.find(t => t[0] === "Max cell temp"), B.tiles.find(t => t[0] === "Min cell temp")].filter(Boolean).map(t => t[1]);
    this._dc = { sig, ev: E, ch: W, bt: B };
    return this._dc;
  }
  _rates() { const t = this._pf().tariff; return { shoulder: 0, off: 0, hi: 0, lo: 0, fitE: 0, fitM: 0, fitO: 0, supply: 0, sw: [10, 14], pw: [16, 20], few: [17, 21], fmw: [7, 8], months: [], peak_days: "business", ...t }; }

  /** Live flows in kW. Conventions: grid + = import, battery + = charging. */
  _flows() {
    const s = (this._data && this._data.studio) || {};
    const pv = Math.max(this._kw(s.pv) ?? 0, 0);
    const grid = this._kw(s.grid, s.grid_invert) ?? 0;
    const batt = this._kw(s.battery, s.battery_invert) ?? 0;
    // EV charger (TWCG3) draws on top of the house. The house meter excludes it, so
    // home = house load and total draw = home + EV. Without a house load sensor,
    // fall back to the balance (pv + grid - batt) minus EV.
    const ev = Math.max(this._kw(s.ev) ?? 0, 0);
    const houseNow = this._kw(s.load);
    const balance = Math.max(pv + grid - batt, 0);
    const home = houseNow !== null ? Math.max(houseNow, 0) : Math.max(balance - ev, 0);
    return { pv, grid, batt, ev, load: home + ev, home };
  }

  async _loadSeries() {
    const s = (this._data && this._data.studio) || {};
    const ids = [s.pv, s.grid, s.battery, s.ev, s.soc].filter(Boolean);
    if (!ids.length) { const el = this._root.querySelector("#chart"); if (el) el.innerHTML = '<div class="muted">Pick your solar, grid and battery power sensors in Hearth options to see this chart.</div>'; return; }
    const end = new Date(), start = new Date(end.getTime() - 24 * 3600 * 1000);
    try {
      const res = await this._hass.callWS({
        type: "history/history_during_period", start_time: start.toISOString(), end_time: end.toISOString(),
        entity_ids: ids, minimal_response: true, no_attributes: false, significant_changes_only: false,
      });
      const N = 288, step = (end - start) / N;
      const resample = (id, invert, scale) => {
        const rows = res[id] || [];
        const unit = ((rows[0] && rows[0].a && rows[0].a.unit_of_measurement) || "kW").toLowerCase();
        const k = scale === false ? 1 : unit === "w" ? 0.001 : 1;
        const out = new Array(N).fill(null);
        let j = 0, last = null;
        for (let i = 0; i < N; i++) {
          const t = start.getTime() + i * step;
          while (j < rows.length && (rows[j].lu ?? rows[j].lc) * 1000 <= t) {
            const v = parseFloat(rows[j].s); last = Number.isNaN(v) ? last : v * k; j++;
          }
          out[i] = last === null ? null : (invert ? -last : last);
        }
        return out;
      };
      const pv = resample(s.pv, false), grid = resample(s.grid, s.grid_invert),
        batt = resample(s.battery, s.battery_invert), ev = resample(s.ev, false),
        soc = resample(s.soc, false, false);
      const load = pv.map((p, i) => (p === null ? null : Math.max(p + (grid[i] ?? 0) - (batt[i] ?? 0), 0)));
      this._series = { start, end, pv, grid, batt, ev, soc, load };
      this._seriesAt = Date.now();
      if (this._key() === "energy/today") this._paintChart();
    } catch (e) { /* history is optional */ }
  }

  // ---- frame ----------------------------------------------------------
  _build() {
    this._root = this.attachShadow({ mode: "open" });
    this._root.innerHTML = `<style>${CSS}</style>
      <div class="bg" aria-hidden="true"></div>
      <header class="top">
        <div class="brand"><img class="logo" src="/hearth_static/icon.svg" alt="" width="40" height="40"><div><h1>Hearth</h1><div class="sub" id="greet"></div></div></div>
        <nav id="tabs" aria-label="Sections"></nav>
        <div class="tools"><span id="clock" class="clock"></span>
          <button class="ib" id="chatbtn" aria-label="Ask Hearth" title="Ask Hearth">${icon("chat")}</button>
          <button class="ib" id="bell" aria-label="Alerts" title="Alerts">${icon("bell")}<i class="badge" id="badge" hidden></i></button>
          <button class="ib" id="theme" aria-label="Switch theme"></button>
          <button class="ib" id="gear" aria-label="Settings" title="Settings">${icon("gear")}</button></div>
      </header>
      <div class="drawer" id="drawer" hidden><div class="dback" id="dback"></div><aside role="dialog" aria-label="Alerts and notifications"><div class="dhead"><h2>${icon("bell")} Alerts</h2><button class="ghost" id="dclose" aria-label="Close">✕</button></div><div id="dbody"></div></aside></div>
      <main id="view" aria-live="polite"><div class="grid"><div class="card wide skel"></div><div class="card w8 skel tall"></div><div class="card w4 skel tall"></div></div></main>`;
    const nav = this._root.querySelector("#tabs");
    nav.innerHTML = TABS.map(([k, l, ic]) => `<button data-tab="${k}" aria-label="${l}">${icon(ic)}<span>${l}</span></button>`).join("");
    nav.querySelectorAll("button").forEach(b => b.onclick = () => this._go(b.dataset.tab));
    const dr = this._root.querySelector("#drawer"), openD = v => { dr.hidden = !v; if (v) this._paintDrawer(); };
    this._root.querySelector("#bell").onclick = () => openD(dr.hidden);
    this._root.querySelector("#dback").onclick = this._root.querySelector("#dclose").onclick = () => openD(false);
    this._root.querySelector("#gear").onclick = () => this._go("settings");
    this._root.querySelector("#chatbtn").onclick = () => { this._go("assistant"); const i = this._root.querySelector("#chatin"); if (i) i.focus(); };
    this._root.querySelector("#theme").onclick = () => {
      const next = { auto: "light", light: "dark", dark: "auto" }[this._themePref()];
      try { localStorage.setItem("hearth-studio-theme", next); } catch (e) { /* ignore */ }
      this._applyTheme(); this._paintChart();
    };
    this._applyTheme();
    this._w = 0;
    if (window.ResizeObserver) { this._ro = new ResizeObserver(() => { const w = this.clientWidth; if (Math.abs(w - this._w) > 24) { this._w = w; if (this._tab === "now") this._paintLive(); if (this._key() === "energy/today") this._paintChart(); } }); this._ro.observe(this); }
  }
  // Inside the Home panel ("bare"): no header of its own; the panel picks the view and the theme.
  go(view) { this._go(view); }
  _themePref() { try { return localStorage.getItem("hearth-studio-theme") || "auto"; } catch (e) { return "auto"; } }
  _applyLook() {
    if (this.hasAttribute("bare")) return; // inside the Home panel, the panel sets data-look
    let look = "liquid";
    try { look = localStorage.getItem("hearth-look") || "liquid"; } catch (e) { /* private mode */ }
    this.setAttribute("data-look", /^(soft|liquid|aurora|flat)$/.test(look) ? look : "liquid");
  }
  _applyTheme() {
    this._applyLook();
    if (this.hasAttribute("bare")) return;
    const pref = this._themePref(), hd = this._hass && this._hass.themes ? this._hass.themes.darkMode : undefined;
    const dark = pref === "dark" || (pref === "auto" && (hd !== undefined ? !!hd : !!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches)));
    this.setAttribute("data-theme", dark ? "dark" : "light");
    const b = this._root && this._root.querySelector("#theme");
    if (b) { b.innerHTML = icon(dark ? "sun" : "moon") + (pref === "auto" ? '<i class="auto">A</i>' : ""); b.title = "Theme: " + pref; b.setAttribute("aria-label", "Theme: " + pref + ". Click to change"); }
  }
  _go(tab, sub) {
    if (ALIAS[tab]) [tab, sub] = ALIAS[tab];
    if (tab.includes("/")) [tab, sub] = tab.split("/");
    this._tab = tab;
    if (sub) this._sub[tab] = sub;
    try { localStorage.setItem("hearth-studio-tab", tab); localStorage.setItem("hearth-studio-sub", JSON.stringify(this._sub)); } catch (e) { /* ignore */ }
    this._render();
    if (this.hasAttribute("bare")) this.dispatchEvent(new CustomEvent("hearth-view", { detail: this._key() }));
    this._fetchFor(true);
    try { this._root.querySelector("#view").scrollIntoView({ block: "start" }); } catch (e) { /* ignore */ }
  }

  _render() {
    const d = this._data; if (!d) return;
    this._pc = {};
    const r = this._root;
    r.querySelector("#gear").classList.toggle("on", this._tab === "settings");
    r.querySelectorAll("#tabs button").forEach(b => { b.classList.toggle("on", b.dataset.tab === this._tab); if (b.dataset.tab === this._tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    const now = new Date(), h = now.getHours();
    r.querySelector("#clock").textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    r.querySelector("#greet").innerHTML = `${h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"}<span class="gdate"> · ${now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</span>`;
    const alerts = (d.health || []).length + ((d.security || { ok: true }).ok ? 0 : ((d.security.issues || []).length || 1)), bd = r.querySelector("#badge");
    bd.hidden = !alerts; bd.textContent = alerts > 9 ? "9+" : String(alerts || "");
    this._applyBg();
    const view = r.querySelector("#view"), k = this._key(), subs = SUBS[this._tab];
    const views = {
      now: () => this._viewNow(), house: () => this._viewHouse(), settings: () => this._viewSettings(),
      "energy/today": () => this._viewToday(), "energy/analysis": () => `<div id="ana-slot"></div>`, "energy/plan": () => this._viewPlan(), "energy/history": () => this._viewAnalytics(), "energy/compare": () => this._viewCompare(),
      "devices/battery": () => this._viewBattery(), "devices/ev": () => this._viewEv(), "devices/charger": () => this._viewCharger(), "devices/all": () => this._viewDevices(),
    };
    const sn = subs && this._tab !== "assistant" && !this.hasAttribute("bare") ? `<nav class="subnav" aria-label="${esc(this._tab)} sections">${subs.map(([s2, l]) => `<button data-sub="${s2}" class="${this._subOf(this._tab) === s2 ? "on" : ""}">${l}</button>`).join("")}</nav>` : "";
    view.innerHTML = sn + (this._tab === "assistant" ? this._viewAssistant() : views[k]());
    view.querySelectorAll("[data-sub]").forEach(b => b.onclick = () => this._go(this._tab, b.dataset.sub));
    view.querySelectorAll("[data-go]").forEach(b => b.onclick = () => this._go(b.dataset.go));
    view.querySelectorAll("[data-photo]").forEach(b => b.onclick = () => this._uploadPhoto(b.dataset.photo));
    view.querySelectorAll("[data-photo-del]").forEach(b => b.onclick = () => this._removePhoto(b.dataset.photoDel));
    const wires = {
      now: () => this._paintLive(), house: () => this._wireHouse(), settings: () => this._wireSettings(),
      "energy/today": () => { this._paintVisuals(); this._paintChart(); if (this._en) this._paintSplit(); },
      "energy/analysis": () => {
        if (!customElements.get("hearth-analysis")) { view.querySelector("#ana-slot").innerHTML = `<p class="muted">Loading the analysis card…</p>`; return; }
        if (!this._ana) { this._ana = document.createElement("hearth-analysis"); this._ana.setConfig({ embedded: true }); }
        view.querySelector("#ana-slot").appendChild(this._ana);
        this._ana.hass = this._hass;
      },
      "energy/plan": () => { this._wirePlan(); this._paintEarn(); },
      "energy/history": () => this._paintMore("analytics"),
      "energy/compare": () => { this._wirePlans(); if (this._en) this._paintCompare(); },
      "devices/battery": () => { this._battWidgets(); this._paintMore("battery"); this._wireCtl(); },
      "devices/ev": () => { this._wireEv(); this._paintEv(); },
      "devices/charger": () => this._paintWc(),
      "devices/all": () => { this._wireExtras(); this._loadDevices(); },
    };
    if (this._tab === "assistant") { this._wireChat(); this._wireAssistant(); } else wires[k]();
  }
  _paintDrawer() {
    const d = this._data, el = this._root.querySelector("#dbody"); if (!el || !d) return;
    const sec = d.security || { ok: true, issues: [] }, issues = [...(sec.ok ? [] : sec.issues || []), ...(d.health || [])];
    const muted = new Set(d.mute_push || []), cat = Object.fromEntries(PUSH_CATS);
    const ago = t => { const m = Math.round((Date.now() - new Date(t)) / 60000); return m < 1 ? "now" : m < 60 ? m + "m" : m < 1440 ? Math.round(m / 60) + "h" : Math.round(m / 1440) + "d"; };
    el.innerHTML = `<h3>Needs attention</h3>${issues.length ? issues.map(i => `<div class="ditem warn">${icon("bell")}<span>${esc(i)}</span></div>`).join("") : `<div class="ditem ok">${icon("check")}<span>All clear</span></div>`}
      <h3>Recent notifications</h3>${(d.pushes || []).length ? d.pushes.slice(0, 25).map(p => `<div class="ditem"><span class="pill" style="--pc:${p.muted ? "#8a8279" : C.grid}">${esc(cat[p.category] || p.category)}</span><span class="dt">${esc(p.text)}</span><span class="muted">${ago(p.time)}${p.repeat ? " · repeat, not sent" : p.muted ? " · muted" : p.sent ? "" : " · not sent"}</span></div>`).join("") : '<div class="muted">Nothing yet.</div>'}
      <h3>Push to my phone</h3><div class="dchips">${PUSH_CATS.map(([k, l]) => `<button class="chip ${muted.has(k) ? "" : "on"}" data-dmute="${k}">${muted.has(k) ? "🔕" : "🔔"} ${l}</button>`).join("")}</div>
      <div class="toast" id="d-msg"></div>`;
    el.querySelectorAll("[data-dmute]").forEach(b => b.onclick = () => {
      const set = new Set(d.mute_push || []); set.has(b.dataset.dmute) ? set.delete(b.dataset.dmute) : set.add(b.dataset.dmute);
      d.mute_push = [...set]; this._paintDrawer(); this._saveOpts({ mute_push: d.mute_push }, "#d-msg");
    });
  }
  /** Write HTML only when it changed, so animations and focus survive the 1.5 s live refresh. */
  _paintTo(sel, html) {
    const el = this._root.querySelector(sel); if (!el) return;
    this._pc = this._pc || {};
    if (this._pc[sel] === html) return;
    this._pc[sel] = html; el.innerHTML = html;
  }
  _socNow() { return this._num(this._pf().battery.soc); }

  // ---- NOW ------------------------------------------------------------
  /** Today's money, indicative: current rates applied to today's kWh. */
  _money() {
    const s = this._data.studio || {}, e = this._data.energy, n = id => (id ? this._num(id) : null);
    const gen = n(s.day_pv) ?? 0, exp = n(s.day_export) ?? 0, imp = n(s.day_import) ?? 0, used = n(s.day_load);
    const p = (e.import_rate ?? 0) / 100, f = (e.feed_in_rate ?? 0) / 100, self = Math.max(gen - exp, 0);
    return { gen, exp, imp, used, self, p, f, avoided: self * p, earned: exp * f, spent: imp * p, net: self * p + exp * f - imp * p,
      ss: used && used > 0.5 ? Math.max(0, Math.min(100, (1 - imp / used) * 100)) : null };
  }
  _insight() {
    const d = this._data, sec = d.security || { ok: true, issues: [] }, last = ((d.autopilot || {}).decisions || [])[0];
    const pf = this._pf();
    if (!pf.battery.soc && !pf.solar.power && !pf.grid) return { tone: "act", ic: "gear", title: "Finish setting up Hearth", text: "Pick your solar, grid and battery sensors, then your tariff.", go: "settings" };
    if ((d.health || []).length) return { tone: "warn", ic: "bell", title: d.health.length > 1 ? `${d.health.length} things need attention` : "Needs attention", text: d.health[0] + (d.health.length > 1 ? ` and ${d.health.length - 1} more` : ""), go: "house" };
    if (!sec.ok) return { tone: "warn", ic: "bell", title: "Security", text: (sec.issues || [])[0] || "Check doors and locks", go: "house" };
    const tip = (d.advice || []).find(t => t.level !== "info");
    if (tip) return { tone: tip.level === "warn" ? "warn" : "act", ic: tip.level === "warn" ? "bell" : "bolt", title: tip.text, text: tip.why || "Hearth suggests", go: "now" };
    if (last) return { tone: "ok", ic: "spark", title: `Autopilot: ${last.window === "topup" ? "top-up" : "evening export"} ${last.do ? "go" : "hold"}`, text: last.reason || "", go: "plan" };
    return { tone: "ok", ic: "check", title: "All systems normal", text: "Nothing needs your attention right now.", go: null };
  }
  _kpisHtml() {
    const m = this._money(), e = this._data.energy, $ = v => (v < 0 ? "−$" : "$") + Math.abs(v).toFixed(2);
    const k = (ic, col, label, val, sub) => `<div class="kpi"><span class="kic" style="--k:${col}">${icon(ic)}</span><div class="kbody"><div class="klab">${label}</div><div class="kval">${val}</div><div class="ksub">${sub}</div></div></div>`;
    const fc = e.pv_today;
    return k("sun", C.solar, "Solar today", bigNum(m.gen, 1, "kWh"), fc === null || fc === undefined ? "no forecast" : `forecast ${fx(fc, 0)} kWh`)
      + k("home", C.home, "Home used", bigNum(m.used, 1, "kWh"), m.ss === null ? "–" : `${fx(m.ss, 0)}% self-sufficient`)
      + k("grid", C.grid, "From grid", bigNum(m.imp, 1, "kWh"), `${fx(m.exp, 1)} kWh sent back`)
      + k("bolt", m.net >= 0 ? C.shoulder : C.peak, "Net today", `<span class="n">${m.net < 0 ? "−" : ""}$${Math.abs(m.net).toFixed(2).replace(/\.(\d+)$/, '<span class="dec">.$1</span>')}</span>`, `${$(m.avoided)} saved · ${$(m.earned)} earned`);
  }
  _viewNow() {
    const d = this._data, e = d.energy, ins = this._insight(), ap = d.autopilot || { mode: "off" };
    const mode = this._face() ? [this._engineName(), C.batt] : { auto: ["Autopilot", C.shoulder], shadow: ["Advising", C.off_peak], off: ["Manual", "#8a8279"] }[ap.mode] || ["Manual", "#8a8279"];
    const hours = d.schedule.map(r => {
      const p = r.import <= 12 ? "shoulder" : r.import >= 40 ? "peak" : "off_peak";
      return `<i class="${r.hour === d.hour ? "cur" : ""}" style="background:${C[p]}" title="${r.hour}:00 · ${r.import}c import · ${r.feed_in}c feed-in"></i>`;
    }).join("");
    const go = (t, label) => `<button class="go" data-go="${t}" aria-label="${label}">${icon("arrow")}</button>`;
    return `<section class="grid now">
      <div class="card wide insight ${ins.tone}"><span class="orb" id="orb" role="img"></span>
        <div class="itx"><b>${esc(ins.title)}</b><span>${esc(ins.text)}</span><div class="ochips">${this._houseChips()}</div></div>
        <button class="pill btn" style="--pc:${mode[1]}" data-go="battery" aria-label="Open battery control">${mode[0]}</button>
        ${ins.go ? `<button class="go" data-go="${ins.go}" aria-label="Details">${icon("arrow")}</button>` : ""}</div>
      <div class="card wide kpis" id="kpis"></div>
      <div class="card w8 hero"><div class="chead"><h2>Energy flow</h2><span class="chip live"><i></i>Live</span></div><div id="flow"></div></div>
      <div class="card w4 side">
        <div class="chead"><h2>Battery</h2>${go("battery", "Open battery")}</div><div id="arc"></div>
        <div class="sep"></div>
        <div class="chead"><h2>Tariff now</h2>${go("plan", "Open plan")}</div>
        <div class="ratenow"><span class="pill" style="--pc:${C[e.period]}">${esc(e.period.replace("_", " "))}</span><div class="kval">${bigNum(e.import_rate, 2, "c/kWh")}</div></div>
        <div class="ribbon" title="Import rate by hour">${hours}</div>
        <div class="ticks"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>
        <div class="nextline" id="nextline"></div><div class="prog"><i id="np"></i></div></div>
      <div class="card wide"><div class="chead"><h2>Hearth suggests</h2><button class="ghost" data-go="energy/today">Today's energy ↗</button></div>${this._adviceHtml()}</div>
    </section>`;
  }

  _viewToday() {
    const pf = this._pf(), sum = String((this._st(pf.summary) || {}).state || "").split(/\s*[·|]\s*/).filter(Boolean), best = this._st(pf.best_time);
    const go = (t, label) => `<button class="go" data-go="${t}" aria-label="${label}">${icon("arrow")}</button>`;
    return `<section class="grid">
      ${sum.length ? `<div class="card wide"><div class="sumchips" style="margin:0">${sum.map(t => `<span class="chip">${esc(t)}</span>`).join("")}
        ${best ? `<span class="chip best">⏰ Best appliance time: <b>${esc(best.state)}</b></span>` : ""}</div></div>` : ""}
      <div class="card wide"><div class="chead"><h2>Last 24 hours</h2><span class="legend"><b style="color:${C.solar}">●</b> Solar <b style="color:${C.home}">●</b> Home <b style="color:${C.grid}">●</b> Grid <b style="color:${C.batt}">●</b> Battery %</span></div>
        <div id="chart" class="chart"><div class="muted">Loading history…</div></div></div>
      <div class="card w8"><div class="chead"><h2>Where energy went today</h2>${go("energy/history", "History")}</div><div id="mix"></div></div>
      ${this._moneyCard("w4")}
      <div class="card w8"><div class="chead"><h2>Solar vs forecast</h2></div><div class="solrow"><div id="sol"></div><div id="short"></div></div></div>
      <div class="card w4"><div class="chead"><h2>Energy storage</h2>${go("devices/battery", "Battery")}</div><div class="estore one"><div class="esub"><div data-bhost="house"></div></div><div class="esub"><div data-bhost="ev"></div></div></div></div>
    </section>`;
  }

  _paintLive() {
    if (!this._data) return;  // a resize can fire before the first load
    const f = this._flows();
    this._paintTo("#kpis", this._kpisHtml());
    this._paintTo("#flow", flowSvg(f, { soc: this._socNow(), compact: this.clientWidth < 640 }));
    this._paintArc(f);
    this._battWidgets();
    this._paintVisuals();
    this._paintOrb(f);
  }
  /** Home pulse: colour = tariff period, beat = how hard the grid works, red = something is wrong. */
  _paintOrb(f) {
    const o = this._root.querySelector("#orb"); if (!o) return;
    const d = this._data, h = d.household || {}, alarm = (h.safety || []).some(x => x.on), warn = (d.health || []).length > 0;
    const col = alarm ? C.alert || "#EF4444" : C[(d.energy || {}).period] || C.off_peak, g = f.grid;
    const beat = Math.max(1.2, 6 - Math.min(Math.abs(g), 8) * 0.6);
    o.style.setProperty("--oc", col); o.style.setProperty("--ob", beat.toFixed(1) + "s");
    o.classList.toggle("warn", !alarm && warn);
    o.setAttribute("aria-label", alarm ? "Alarm" : g < -0.05 ? `Exporting ${fx(-g, 1)} kW` : g > 0.05 ? `Importing ${fx(g, 1)} kW` : "Self-powered");
    o.title = o.getAttribute("aria-label");
  }
  /** Short house notes under the insight: alarms, bin day, appliances done, health. */
  _houseChips() {
    const d = this._data, h = d.household || {}, out = [];
    (h.safety || []).filter(x => x.on).forEach(x => out.push(["bad", `${x.name}: ${x.kind}`]));
    if (h.bins_tomorrow) out.push(["warn", h.bins_tomorrow.replace(/\.$/, "")]);
    else { const b = (h.bins || [])[0]; if (b && b.days === 0) out.push(["", `${b.name} today`]); }
    (h.events || []).slice(0, 2).forEach(e => out.push(["ok", e.text]));
    (h.appliances || []).filter(a => a.running).forEach(a => out.push(["", `${a.name} running`]));
    if ((d.health || []).length) out.push(["warn", `${d.health.length} health issue${d.health.length > 1 ? "s" : ""}`]);
    return out.map(([c, t]) => `<span class="hchip ${c}">${esc(t)}</span>`).join("");
  }
  _paintArc(f) {
    const b = this._pf().battery, soc = this._socNow(), cap = b.capacity || 10, floor = b.reserve ?? null;
    const chg = f.batt > 0.05, dis = f.batt < -0.05;
    let eta = "";
    if (soc !== null) {
      if (chg && soc < 99.5) eta = `Full in ${fmtH((100 - soc) / 100 * cap / f.batt)}`;
      else if (dis) eta = `${fmtH(Math.max(soc - (floor ?? 0), 0) / 100 * cap / -f.batt)} to reserve`;
    }
    const kwh = soc === null ? "" : `${fx(soc * cap / 100, 1)} of ${fx(cap, 0)} kWh`;
    const bg = (this._data.energy || {}).budget, rt = (this._data.energy || {}).battery_runtime;
    // house load alone, no solar: when the battery would reach its reserve
    if (rt && rt.hours > 0 && !chg) eta = [rt.hours >= 48 ? "Lasts 2+ days" : `Lasts until ${new Date(rt.empty_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}${rt.covers_cheap ? " ✓ cheap window" : ""}`][0];
    this._paintTo("#arc", (bg ? budgetBar(bg) : "") + arcGauge(soc, { state: chg ? `Charging ${fx(f.batt)} kW` : dis ? `Discharging ${fx(-f.batt)} kW` : "Standby", sub: [eta, kwh].filter(Boolean).join(" · "), color: levelColor(soc),
      marks: [{ pct: floor, color: C.peak, label: "Reserve" }] }));
  }

  _paintVisuals() {
    const r = this._root, e = this._data.energy, d = this._data, m = this._money();
    this._paintTo("#sol", solarBars(m.gen, e.pv_today, e.pv_tomorrow, e.low_solar, e.solar_day));
    if (this._en) this._paintSplit(); else this._paintTo("#mix", mixBar(m.self, m.exp, m.imp));
    this._paintTo("#short", shortGauge(e.pv_shortfall));
    if (r.querySelector("[data-bhost]")) this._battWidgets();
    // time to the next rate change
    const now = Date.now(), next = new Date(e.next_change).getTime(), sch = d.schedule || [];
    let h = d.hour, cur = (sch.find(x => x.hour === h) || {}).import, back = 0;
    while (back < 24 && (sch.find(x => x.hour === (h + 23) % 24) || {}).import === cur) { h = (h + 23) % 24; back++; }
    const st = new Date(); st.setHours(h, 0, 0, 0); if (st.getTime() > now) st.setDate(st.getDate() - 1);
    const frac = Math.max(0, Math.min((now - st.getTime()) / Math.max(next - st.getTime(), 1), 1)), mins = Math.max(Math.round((next - now) / 60000), 0);
    const nl = r.querySelector("#nextline"), np = r.querySelector("#np"), col = C[e.next_period] || C.ev;
    if (nl) nl.innerHTML = `Next: <b style="color:${col}">${esc(e.next_period.replace("_", " "))}</b> at ${new Date(next).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · in ${fmtH(mins / 60)}`;
    if (np) { np.style.width = frac * 100 + "%"; np.style.background = col; }
  }

  _paintChart() {
    const el = this._root.querySelector("#chart"), s = this._series;
    if (!el || !s) return;
    const W = Math.max(Math.round(el.clientWidth) || 900, 320), H = W < 560 ? 220 : 260, L = 40, R = 40, T = 12, B = 26, N = 288;
    const x = i => L + (i / (N - 1)) * (W - L - R);
    const vals = [...s.pv, ...s.load, ...s.grid].filter(v => v !== null);
    const hiP = Math.max(1, ...vals) * 1.1, loP = Math.min(0, ...vals) * 1.1;
    const clampY = y => Math.max(T, Math.min(H - B, y));
    const yP = v => clampY(T + (1 - (v - loP) / (hiP - loP || 1)) * (H - T - B));
    const ySoc = v => clampY(T + (1 - v / 100) * (H - T - B));
    const line = (arr, y, color, w = 2, dash = "") => {
      let dstr = "", pen = false;
      arr.forEach((v, i) => { if (v === null) { pen = false; return; } dstr += (pen ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); pen = true; });
      return `<path d="${dstr}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ""}/>`;
    };
    let ad = "";
    s.pv.forEach((v, i) => { ad += (i ? "L" : "M") + x(i).toFixed(1) + " " + yP(Math.max(v ?? 0, 0)).toFixed(1); });
    const area = `<path d="${ad}L${x(N - 1)} ${yP(0)}L${x(0)} ${yP(0)}Z" fill="url(#pvg)"/>`;
    let grid = "";
    for (let k = 0; k <= 4; k++) {
      const v = loP + ((hiP - loP) * k) / 4, y = yP(v);
      grid += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="gl"/><text x="${L - 8}" y="${y + 3}" text-anchor="end" class="ax">${v.toFixed(v >= 10 ? 0 : 1)}</text>`;
    }
    for (let k = 0; k <= 100; k += 50) grid += `<text x="${W - R + 8}" y="${ySoc(k) + 3}" class="ax">${k}%</text>`;
    let hrs = "";
    for (let h = 0; h <= 24; h += W < 560 ? 6 : 3) {
      const t = new Date(s.start.getTime() + (h / 24) * (s.end - s.start)), i = (h / 24) * (N - 1);
      hrs += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" class="ax">${t.toLocaleTimeString([], { hour: "numeric" })}</text>`;
    }
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="24 hour energy chart"><defs><linearGradient id="pvg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${C.solar}" stop-opacity=".45"/><stop offset="1" stop-color="${C.solar}" stop-opacity=".02"/></linearGradient></defs>
      ${grid}${hrs}<line x1="${L}" x2="${W - R}" y1="${yP(0)}" y2="${yP(0)}" class="zl"/>
      ${area}${line(s.pv, yP, C.solar, 2)}${line(s.load, yP, C.home, 2.4)}${line(s.grid, yP, C.grid, 1.6, "4 4")}${line(s.soc, ySoc, C.batt, 2.4)}
      <line class="cur" x1="0" x2="0" y1="${T}" y2="${H - B}" style="display:none"/></svg><div class="tip" hidden></div>`;
    const svg = el.querySelector("svg"), tip = el.querySelector(".tip"), cur = el.querySelector(".cur");
    const show = ev => {
      const rc = svg.getBoundingClientRect(), px = (ev.clientX - rc.left) * (W / rc.width);
      const i = Math.round(Math.max(0, Math.min(1, (px - L) / (W - L - R))) * (N - 1)), cx = x(i);
      cur.setAttribute("x1", cx); cur.setAttribute("x2", cx); cur.style.display = "";
      const t = new Date(s.start.getTime() + (i / (N - 1)) * (s.end - s.start)), v = (a, u, d = 1) => (a[i] === null || a[i] === undefined ? "–" : a[i].toFixed(d) + u);
      tip.innerHTML = `<b>${t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</b><span><i style="background:${C.solar}"></i>Solar ${v(s.pv, " kW")}</span><span><i style="background:${C.home}"></i>Home ${v(s.load, " kW")}</span><span><i style="background:${C.grid}"></i>Grid ${v(s.grid, " kW")}</span><span><i style="background:${C.batt}"></i>Battery ${v(s.soc, "%", 0)}</span>`;
      tip.hidden = false; const tw = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(cx / W * rc.width + 12, rc.width - tw)) + "px";
    };
    svg.onpointermove = show; svg.onpointerdown = show;
    svg.onpointerleave = () => { tip.hidden = true; cur.style.display = "none"; };
  }

  // ---- EV -------------------------------------------------------------
  async _loadEv() {
    this._evAt = Date.now();
    const EV = this._disc().ev, ids = [EV.soc, EV.power || this._pf().charger.power].filter(Boolean);
    if (!ids.length) return;
    const end = new Date(), start = new Date(end.getTime() - 24 * 3600 * 1000);
    try {
      const res = await this._hass.callWS({
        type: "history/history_during_period", start_time: start.toISOString(), end_time: end.toISOString(),
        entity_ids: ids, minimal_response: true, no_attributes: true, significant_changes_only: false,
      });
      const N = 144, step = (end - start) / N;
      const rs = id => {
        const rows = res[id] || [], out = new Array(N).fill(null); let j = 0, last = null;
        for (let i = 0; i < N; i++) {
          const t = start.getTime() + i * step;
          while (j < rows.length && (rows[j].lu ?? rows[j].lc) * 1000 <= t) { const v = parseFloat(rows[j].s); if (!Number.isNaN(v)) last = v; j++; }
          out[i] = last;
        }
        return out;
      };
      const pid = ids[1] || EV.power, k = kwScale(this._st(pid));
      this._evSeries = { start, end, soc: rs(EV.soc), power: rs(pid).map(v => (v === null ? null : v * k)) };
      if (this._key() === "devices/ev") this._paintEv();
    } catch (e) { /* optional */ }
  }

  _evPlan() {
    const d = this._data, e = d.energy, sch = d.schedule || [];
    const pe = this._pf().ev, soc = this._num(pe.soc) ?? 0, cap = pe.capacity || 60, kw = pe.charger_kw || 7;
    const t0 = this._num(pe.target);
    if (this._evTarget === undefined && t0 !== null && t0 >= 20 && t0 <= 100) this._evTarget = Math.round(t0);
    const target = this._evTarget ?? 80;
    const need = Math.max(target - soc, 0) * cap / 100;
    const f = this._flows(), surplus = Math.max(f.pv - f.home - Math.max(f.batt, 0), 0);
    const cheapest = sch.length ? Math.min(...sch.map(r => r.import)) : e.import_rate;
    const cheapHours = sch.filter(r => r.import === cheapest).map(r => r.hour);
    const now = e.import_rate;
    return { soc, cap, kw, target, need, hours: need / kw, now, cheapest, cheapHours,
      costNow: need * now / 100, costCheap: need * cheapest / 100, surplus, cover: Math.min(surplus / kw, 1) };
  }

  _viewEv() {
    const pf = this._pf(), name = this._name("ev"), img = pf.photos.ev;
    if (!pf.ev.soc) return `<section class="grid">${this._needSetup(name, "Pick your car's battery level and plug sensors in Hearth setup, on Sensors.", "energy")}</section>`;
    return `<section class="grid">
      <div class="card evhero wide"><div class="stage">
          <div class="carbox"><div class="carpic ${img ? "" : "nophoto"}">${img ? `<img src="${esc(img)}" alt="${esc(name)}" onerror="this.style.display='none'">${carOverlay()}` : carSvg("hero")}</div>
            <div class="carglow" id="ev-glow"></div>
            <div class="cartop"><span class="carname">${esc(name)}</span><span class="ctr"><button class="ghost photobtn" data-photo="ev" title="${img ? "Change the photo" : "Add a photo of your car"}" aria-label="${img ? "Change the photo" : "Add a photo of your car"}">${icon("camera")}${img ? "" : " Add photo"}</button><span id="ev-state" class="pill"></span></span></div>
            <div class="carbar"><div class="barbg"><i id="ev-fill"></i><u id="ev-mark"></u></div>
              <div class="barlbl"><b id="ev-big"></b><span id="ev-sub" class="muted"></span></div></div></div>
          <div class="evside"><div class="stats" id="ev-stats"></div></div></div></div>
      <div class="card w6"><h2>Charge planner <span class="muted">drag to set target</span></h2>
        <div class="big" id="ev-target-big"></div>
        <input type="range" id="ev-target" min="20" max="100" step="1" value="${this._evTarget ?? 80}" class="slider">
        <div class="seg" style="margin:8px 0">${[60, 80, 90, 100].map(v => `<button data-tgt="${v}">${v}%</button>`).join("")}</div>
        <div id="ev-plan"></div></div>
      ${this._evCtlCard()}
      <div class="card wide"><h2>Last 24 hours <span class="legend"><b style="color:${C.ev}">■</b> charge level <b style="color:${C.solar}">━</b> power</span></h2>
        <div class="chart"><svg id="ev-chart" viewBox="0 0 900 220" preserveAspectRatio="none"></svg></div></div>
    </section>`;
  }

  _viewCharger() {
    const W = this._disc().ch, name = this._name("charger");
    if (!W.power) return `<section class="grid">${this._needSetup(name, "Pick your charger's power sensor in Hearth setup, on Sensors.", "studio")}</section>`;
    const lab = (n, i) => (W.amps.length === 3 ? "ABC"[i] : n);
    const wcA = W.amps.map(([n], i) => `<div class="phase"><span>${esc(lab(n, i))}</span><div><i data-a="${i}"></i></div><b data-av="${i}">–</b></div>`).join("");
    const temps = W.temps.map(([n], i) => `<div class="phase"><span>${esc(n)}</span><div><i data-t="${i}"></i></div><b data-tv="${i}">–</b></div>`).join("");
    return `<section class="grid">
      <div class="card wide"><h2>${esc(name)} <span id="wc-state" class="pill"></span></h2>
        <div class="stats" id="wc-stats"></div>
        ${wcA ? `<div class="muted" style="margin-top:10px">Current (A)</div>${wcA}` : ""}
        ${temps ? `<div class="muted" style="margin-top:10px">Temperature (°C)</div>${temps}` : ""}</div>
    </section>`;
  }
  /** Placeholder for a view whose entities aren't chosen yet, with a link to the right options page. */
  _needSetup(title, text) {
    return `<div class="card wide"><h2>${esc(title)}</h2><div class="muted" style="margin:6px 0 12px">${esc(text)}</div>
      <a class="lnk" href="/config/integrations/integration/hearth" target="_top">Open Hearth setup ↗</a></div>`;
  }
  _evCtlCard() {
    if (this._face()) return "";
    const EV = this._disc().ev, sw = this._rates().sw, win = EV.start && EV.end;
    const rows = [EV.go ? '<div class="row"><span>Start charging now</span><button id="ev-go">Start</button></div>' : "",
      EV.poll ? '<div class="row"><span>Refresh car data</span><button id="ev-poll">Poll</button></div>' : "",
      ...[["full", "Charge to full"], ["sched", "Schedule"], ["daily", "Repeat daily"]].map(([k, l]) => (EV[k] ? `<label class="row"><span>${l}</span><input type="checkbox" class="sw" data-sw="${k}"></label>` : "")),
      win ? '<div class="row"><span>Window</span><span><input type="time" id="ev-start"> – <input type="time" id="ev-end"></span></div>' : "",
      win ? `<div class="seg" style="margin-top:8px"><button id="ev-cheap" title="Set the schedule to the cheapest hours">Cheapest hours</button>${sw[0] !== sw[1] ? `<button id="ev-sun" title="Set the schedule to the cheap window">Cheap window ${wl(sw)}</button>` : ""}</div>` : ""].join("");
    if (!rows) return "";
    return `<div class="card w6"><h2>Charging controls</h2>${rows}<div class="muted" id="ev-ctlmsg" style="margin-top:6px"></div></div>`;
  }
  _wireEv() {
    const q = s => this._root.querySelector(s);
    const call = async (dom, svc, data) => {
      try { await this._hass.callService(dom, svc, data); q("#ev-ctlmsg").textContent = ""; }
      catch (e) { q("#ev-ctlmsg").textContent = "Failed: " + (e.message || e); }
    };
    const slider = q("#ev-target"); if (!slider) return;
    slider.oninput = () => { this._evTarget = Number(slider.value); this._paintEv(); };
    this._root.querySelectorAll("[data-tgt]").forEach(b => b.onclick = () => { this._evTarget = Number(b.dataset.tgt); slider.value = this._evTarget; this._paintEv(); });
    this._wireEvCtl(call);
  }
  _wireEvCtl(call) {
    if (this._face()) return;
    const q = s => this._root.querySelector(s), EV = this._disc().ev, on = (sel, fn) => { const el = q(sel); if (el) el.onclick = fn; };
    if (!call) call = (dom, svc, data) => this._hass.callService(dom, svc, data).then(() => { const m = q("#ev-ctlmsg"); if (m) m.textContent = ""; }, e => { const m = q("#ev-ctlmsg"); if (m) m.textContent = "Failed: " + (e.message || e); });
    on("#ev-go", () => call(EV.go.split(".")[0], "press", { entity_id: EV.go }));
    on("#ev-poll", () => call("button", "press", { entity_id: EV.poll }));
    this._root.querySelectorAll("[data-sw]").forEach(c => c.onchange = () =>
      call("switch", c.checked ? "turn_on" : "turn_off", { entity_id: EV[c.dataset.sw] }));
    const setT = (id, v) => v && call("time", "set_value", { entity_id: id, time: v.length === 5 ? v + ":00" : v });
    if (!q("#ev-start")) return;
    q("#ev-start").onchange = e => setT(EV.start, e.target.value);
    q("#ev-end").onchange = e => setT(EV.end, e.target.value);
    const preset = async (a, b) => {
      await call("time", "set_value", { entity_id: EV.start, time: a });
      await call("time", "set_value", { entity_id: EV.end, time: b });
      if (EV.sched) await call("switch", "turn_on", { entity_id: EV.sched });
    };
    const pad = n => String(n % 24).padStart(2, "0") + ":00:00", sw = this._rates().sw;
    on("#ev-sun", () => preset(pad(sw[0]), pad(sw[1])));
    on("#ev-cheap", () => {
      const h = this._evPlan().cheapHours;
      if (!h.length) return;
      preset(pad(Math.min(...h)), pad(Math.max(...h) + 1));
    });
  }

  _paintEv() {
    const q = s => this._root.querySelector(s); if (!q("#ev-state")) return;
    const st = id => this._hass.states[id], EV = this._disc().ev;
    const on = id => st(id) && st(id).state === "on";
    const home = st(EV.loc) && st(EV.loc).state === "home";
    const pl = this._evPlan();
    const f = this._flows(), kwNow = EV.power ? (this._kw(EV.power) ?? 0) : f.ev;
    const charging = EV.charging ? on(EV.charging) : kwNow > 0.1, plugged = on(EV.plug) || !!this._data.energy.ev_plugged;
    const pill = q("#ev-state");
    pill.textContent = charging ? "Charging" : plugged ? "Plugged in" : !EV.loc ? "Unplugged" : home ? "Home" : "Away";
    pill.style.setProperty("--pc", charging ? C.shoulder : plugged ? C.off_peak : "#8a8279");
    this._battWidgets();
    const fill = q("#ev-fill"); if (fill) {
      fill.style.width = Math.max(0, Math.min(pl.soc, 100)) + "%"; fill.style.backgroundColor = charging ? C.shoulder : C.ev;
      q("#ev-mark").style.left = pl.target + "%";
      q("#ev-big").textContent = Math.round(pl.soc) + "%";
      q("#ev-sub").textContent = `${fx(pl.soc * pl.cap / 100, 1)} of ${fx(pl.cap, 0)} kWh · target ${pl.target}%` + (charging ? ` · ⚡ charging ${fx(kwNow)} kW` : plugged ? " · plugged in" : "");
      q("#ev-glow").className = "carglow" + (plugged || charging ? " on" : "") + (charging ? " chg" : "");
      fill.classList.toggle("chg", charging); const cb = q(".carbox"); cb.classList.toggle("chg", charging); cb.classList.toggle("plug", plugged || charging); carOverlaySet(cb, pl.soc, plugged, charging);
      const draw = q(".carpic.nophoto");
      if (draw) { const w = 406 * Math.max(0, Math.min(pl.soc, 100)) / 100; draw.style.setProperty("--bc", levelColor(pl.soc)); draw.querySelectorAll(".bfill").forEach((r, i) => { r.style.width = w + "px"; if (!i) r.style.fill = levelColor(pl.soc); }); const fc = draw.querySelector(".fclip"); if (fc) fc.style.width = w + "px"; draw.classList.toggle("chg", charging); draw.classList.toggle("plug", plugged || charging); }
    }
    const lk = st(EV.locked), locked = lk ? (EV.locked.startsWith("lock.") ? lk.state === "locked" : lk.state === "off") : null;
    q("#ev-stats").innerHTML = [
      ["Power", charging ? fx(kwNow) + " kW" : "–", C.ev], EV.remain ? ["Time left", (st(EV.remain) || {}).state && st(EV.remain).state !== "unknown" ? st(EV.remain).state : "–", C.shoulder] : null,
      ["Solar surplus", fx(pl.surplus) + " kW", C.solar], locked === null ? null : ["Locked", locked ? "yes" : "no", locked ? C.shoulder : C.peak],
    ].filter(Boolean).map(([l, v, col]) => `<div class="stat" style="border-color:${col}"><span class="muted">${l}</span><b>${v}</b></div>`).join("");
    // planner
    q("#ev-target-big").innerHTML = `${pl.target}% <small>needs ${fx(pl.need, 1)} kWh · ${fx(pl.hours, 1)} h at ${fx(pl.kw)} kW</small>`;
    const solarPct = Math.round(pl.cover * 100);
    q("#ev-plan").innerHTML = `
      <div class="row"><span>Cost at today's ${fx(pl.now, 1)}c</span><b>$${fx(pl.costNow, 2)}</b></div>
      <div class="row"><span>Cost at cheapest ${fx(pl.cheapest, 1)}c${pl.cheapHours.length ? ` (${pl.cheapHours[0]}:00–${pl.cheapHours[pl.cheapHours.length - 1] + 1}:00)` : ""}</span><b class="ok">$${fx(pl.costCheap, 2)}</b></div>
      <div class="row"><span>You save by waiting</span><b>$${fx(pl.costNow - pl.costCheap, 2)}</b></div>
      <div class="row"><span>Solar covers right now</span><b>${solarPct}%</b></div>
      <div class="hbar" style="grid-template-columns:1fr"><div><i style="width:${solarPct}%;background:${C.solar}"></i></div></div>`;
    this._paintEvCtl();
    this._paintEvChart();
  }

  _paintWc() {
    const q = s => this._root.querySelector(s), st = id => this._hass.states[id], on = id => st(id) && st(id).state === "on";
    if (!q("#wc-state")) return;
    const W = this._disc().ch, wc = st(W.status), veh = W.vehicle ? on(W.vehicle) : null, wcKw = this._kw(W.power) ?? 0;
    const wp = q("#wc-state"); wp.textContent = wc ? wc.state.replace(/_/g, " ") : wcKw > 0.1 ? "charging" : "idle"; wp.style.setProperty("--pc", veh || wcKw > 0.1 ? C.shoulder : "#8a8279");
    q("#wc-stats").innerHTML = [["Power", fx(wcKw) + " kW"], W.session ? ["Session", fx(this._num(W.session), 1) + " kWh"] : null, W.volt ? ["Grid", fx(this._num(W.volt), 0) + " V"] : null, veh === null ? null : ["Vehicle", veh ? "connected" : "no"]]
      .filter(Boolean).map(([l, v]) => `<div class="stat" style="border-color:${C.ev}"><span class="muted">${l}</span><b>${v}</b></div>`).join("");
    W.amps.forEach(([, id], i) => { const a = this._num(id) ?? 0; q(`[data-a="${i}"]`).style.width = Math.min(a / 32 * 100, 100) + "%"; q(`[data-a="${i}"]`).style.background = C.ev; q(`[data-av="${i}"]`).textContent = fx(a, 0); });
    W.temps.forEach(([, id], i) => { const t = this._num(id) ?? 0; q(`[data-t="${i}"]`).style.width = Math.min(t / 90 * 100, 100) + "%"; q(`[data-t="${i}"]`).style.background = t > 70 ? C.peak : t > 55 ? C.off_peak : C.shoulder; q(`[data-tv="${i}"]`).textContent = fx(t, 0); });
  }
  _paintEvCtl() {
    const q = s => this._root.querySelector(s), st = id => this._hass.states[id], on = id => st(id) && st(id).state === "on";
    const EV = this._disc().ev;
    this._root.querySelectorAll("[data-sw]").forEach(c => { c.checked = on(EV[c.dataset.sw]); });
    if (!q("#ev-start")) return;
    const hm = id => ((st(id) || {}).state || "").slice(0, 5);
    const s1 = q("#ev-start"), s2 = q("#ev-end");
    if (this._root.activeElement !== s1) s1.value = hm(EV.start);
    if (this._root.activeElement !== s2) s2.value = hm(EV.end);
  }

  _paintEvChart() {
    const svg = this._root.querySelector("#ev-chart"), s = this._evSeries; if (!svg || !s) return;
    const W = 900, H = 220, L = 34, R = 34, T = 10, B = 24, N = s.soc.length;
    const x = i => L + (i / (N - 1)) * (W - L - R);
    const maxP = Math.max(...s.power.filter(v => v !== null), 1) * 1.1;
    const ys = v => T + (1 - v / 100) * (H - T - B), yp = v => T + (1 - v / maxP) * (H - T - B);
    const line = (arr, fn) => arr.map((v, i) => v === null ? "" : (i && arr[i - 1] !== null ? "L" : "M") + x(i).toFixed(1) + " " + fn(v).toFixed(1)).join("");
    const soc = line(s.soc, ys);
    let grid = "";
    for (let k = 0; k <= 4; k++) { const v = k * 25; grid += `<line x1="${L}" x2="${W - R}" y1="${ys(v)}" y2="${ys(v)}" stroke="currentColor" opacity=".1"/><text x="${L - 4}" y="${ys(v) + 3}" text-anchor="end" class="ax">${v}%</text>`; }
    let hrs = "";
    for (let k = 0; k <= 24; k += 4) { const t = new Date(s.start.getTime() + k / 24 * (s.end - s.start)); hrs += `<text x="${x(Math.min(k / 24 * (N - 1), N - 1))}" y="${H - 6}" text-anchor="middle" class="ax">${t.getHours()}:00</text>`; }
    svg.innerHTML = `${grid}${hrs}<path d="${soc} L${x(N - 1)} ${ys(0)} L${x(0)} ${ys(0)} Z" fill="${C.ev}" opacity=".15"/>
      <path d="${soc}" fill="none" stroke="${C.ev}" stroke-width="2.5"/><path d="${line(s.power, yp)}" fill="none" stroke="${C.solar}" stroke-width="2"/>
      <text x="${W - R + 4}" y="${yp(maxP) + 10}" class="ax">${maxP.toFixed(0)}</text>`;
  }

  _battWidgets() {
    const r = this._root, f = this._flows(), s = this._data.studio || {};
    const pf = this._pf(), EV = this._disc().ev;
    BIMG.house = pf.photos.battery || ""; BIMG.ev = pf.photos.ev || "";
    r.querySelectorAll("[data-bhost]").forEach(h => { if (!h.querySelector(".batt")) h.innerHTML = battHTML(h.dataset.bhost, this._name(h.dataset.bhost === "house" ? "battery" : "ev")); });
    const house = r.querySelector('[data-b="house"]'), ev = r.querySelector('[data-b="ev"]');
    if (house) {
      const soc = this._socNow(), cap = pf.battery.capacity || 10, floor = pf.battery.reserve ?? null;
      battSet(house, { pct: soc, charging: f.batt > 0.05, discharging: f.batt < -0.05,
        sub: `${fx(soc === null ? null : soc * cap / 100, 1)} of ${fx(cap, 0)} kWh · ` + (f.batt > 0.05 ? "▼ charging " + fx(f.batt) + " kW" : f.batt < -0.05 ? "▲ discharging " + fx(-f.batt) + " kW" : "idle"),
        marks: [{ pct: floor, color: C.peak, label: "Reserve" }] });
    }
    if (ev) {
      const soc = this._num(EV.soc), cap = pf.ev.capacity || 60;
      const chg = !!EV.charging && this._hass.states[EV.charging] && this._hass.states[EV.charging].state === "on";
      const kw = f.ev;
      battSet(ev, { pct: soc, charging: chg || kw > 0.05, plugged: !!this._data.energy.ev_plugged || (this._hass.states[EV.plug] || {}).state === "on",
        sub: `${fx(soc === null ? null : soc * cap / 100, 1)} of ${fx(cap, 0)} kWh · ` + (chg || kw > 0.05 ? "⚡ charging " + fx(kw) + " kW" : (this._data.energy.ev_plugged ? "plugged in" : "unplugged")),
        marks: [{ pct: this._key() === "devices/ev" && this._evTarget !== undefined ? this._evTarget : this._num(EV.target), color: C.home, label: "Target" }] });
    }
  }

  // ---- generic data loaders -------------------------------------------
  async _hist(ids, hours, n = 144, scale = {}) {
    const end = new Date(), start = new Date(end.getTime() - hours * 3600000);
    const res = await this._hass.callWS({ type: "history/history_during_period", start_time: start.toISOString(), end_time: end.toISOString(),
      entity_ids: ids, minimal_response: true, no_attributes: true, significant_changes_only: false }).catch(() => ({}));
    const step = (end - start) / n, out = { start, end };
    ids.forEach(id => {
      const rows = res[id] || [], a = new Array(n).fill(null); let j = 0, last = null;
      for (let i = 0; i < n; i++) {
        const t = start.getTime() + i * step;
        while (j < rows.length && (rows[j].lu ?? rows[j].lc) * 1000 <= t) { const v = parseFloat(rows[j].s); if (!Number.isNaN(v)) last = v * (scale[id] ?? 1); j++; }
        a[i] = last;
      }
      out[id] = a;
    });
    return out;
  }
  /** Loads 30 days of hourly energy deltas + daily power/SOC stats + EV energy (cached 5 min). */
  async _energy() {
    if (this._en && Date.now() - this._en.at < 300000) return this._en;
    if (this._enP) return this._enP;
    this._enP = (async () => {
      const tz = (this._hass.config && this._hass.config.time_zone) || undefined, pf = this._pf(), dy = pf.day;
      const ids = { pv: dy.pv, imp: dy.import, exp: dy.export, chg: dy.charge, dis: dy.discharge, load: dy.load, ev: pf.charger.energy };
      Object.keys(ids).forEach(k => { if (!ids[k]) delete ids[k]; });
      const pw = { pv: pf.solar.power, load: pf.load, grid: pf.grid, soc: pf.battery.soc };
      Object.keys(pw).forEach(k => { if (!pw[k]) delete pw[k]; });
      const scale = {}; Object.entries(pw).forEach(([k, id]) => { scale[k] = k === "soc" ? 1 : kwScale(this._st(id)); });
      const start = new Date(Date.now() - 32 * 86400000).toISOString();
      const ws = extra => this._hass.callWS({ type: "recorder/statistics_during_period", start_time: start, ...extra }).catch(() => ({}));
      const [hr, dayP, evD] = await Promise.all([
        ws({ statistic_ids: [...new Set(Object.values(ids))], period: "hour", types: ["state"] }),
        Object.keys(pw).length ? ws({ statistic_ids: Object.values(pw), period: "day", types: ["mean", "min", "max"] }) : {},
        ids.ev ? ws({ statistic_ids: [ids.ev], period: "day", types: ["change"] }) : {}]);
      const hours = new Map();
      let evLast;
      Object.keys(ids).forEach(k => {
        const rows = (hr[ids[k]] || []).slice().sort((a, b) => new Date(a.start) - new Date(b.start)), last = {}, life = k === "ev";
        let prevLife;
        rows.forEach(r => {
          const t = +new Date(r.start), v = r.state;
          if (v === null || v === undefined) return;
          const p = tzParts(t, tz), prev = last[p.key];
          // daily counters reset at midnight; the wall connector's counter is lifetime, so diff against the previous hour
          let d = life ? (prevLife === undefined ? 0 : v - prevLife) : prev === undefined ? v : v - prev;
          if (life) { prevLife = v; if (d < 0) d = 0; }
          if (d < 0) d = v < prev / 2 ? v : 0;  // a real reset starts near zero; a small dip is the meter correcting itself
          if (d > 40) d = 0;          // implausible hour: glitch
          last[p.key] = v;
          let h = hours.get(t);
          if (!h) { h = { t, ...p, pv: 0, imp: 0, exp: 0, chg: 0, dis: 0, load: 0, ev: 0 }; hours.set(t, h); }
          h[k] = d;
        });
        if (life) evLast = prevLife;
      });
      const byDay = (res, id, f) => { const m = {}; (res[id] || []).forEach(r => { m[tzParts(+new Date(r.start), tz).key] = f(r); }); return m; };
      const power = {};
      Object.entries(pw).forEach(([k, id]) => { power[k] = byDay(dayP, id, r => ({ min: r.min * scale[k], max: r.max * scale[k], mean: r.mean * scale[k] })); });
      this._en = { at: Date.now(), tz, ids, evLast, hours: [...hours.values()].sort((a, b) => a.t - b.t), power, ev: ids.ev ? byDay(evD, ids.ev, r => r.change) : {} };
      this._enP = null;
      return this._en;
    })();
    try { return await this._enP; } finally { this._enP = null; }
  }
  /** Daily + hourly rows with costs. Today is topped up from the live counters. */
  _enCompute() {
    const en = this._en; if (!en) return null;
    const r = this._rates(), hrs = en.hours.map(h => ({ ...h })), now = Date.now(), cur = Math.floor(now / 3600000) * 3600000, pc = tzParts(now, en.tz);
    ["pv", "imp", "exp", "chg", "dis", "load"].forEach(k => {
      const live = this._num(en.ids[k]); if (live === null) return;
      const have = hrs.filter(h => h.key === pc.key).reduce((a, h) => a + h[k], 0);
      if (live > have + 0.005) {
        let h = hrs.find(x => x.t === cur);
        if (!h) { h = { t: cur, ...pc, pv: 0, imp: 0, exp: 0, chg: 0, dis: 0, load: 0, ev: 0 }; hrs.push(h); }
        h[k] += live - have;
      }
    });
    const evNow = this._num(en.ids.ev);
    if (evNow !== null && en.evLast !== undefined && evNow > en.evLast && evNow - en.evLast < 30) {
      let h = hrs.find(x => x.t === cur);
      if (!h) { h = { t: cur, ...pc, pv: 0, imp: 0, exp: 0, chg: 0, dis: 0, load: 0, ev: 0 }; hrs.push(h); }
      h.ev = (h.ev || 0) + evNow - en.evLast;
    }
    const days = new Map();
    hrs.forEach(h => {
      const t = tariffAt(h, r); h.per = t.per; h.rate = t.imp; h.fit = t.fit;
      h.used = h.load > 0 ? h.load : Math.max(h.pv + h.imp + h.dis - h.exp - h.chg, 0);
      h.cImp = h.imp * h.rate / 100; h.cExp = h.exp * h.fit / 100; h.cBase = h.used * h.rate / 100;
      let d = days.get(h.key);
      if (!d) { d = { key: h.key, pv: 0, imp: 0, exp: 0, chg: 0, dis: 0, used: 0, cImp: 0, cExp: 0, cBase: 0, per: { shoulder: { kwh: 0, cost: 0 }, peak: { kwh: 0, cost: 0 }, off_peak: { kwh: 0, cost: 0 } }, expEve: 0, cExpEve: 0 }; days.set(h.key, d); }
      ["pv", "imp", "exp", "chg", "dis", "used", "cImp", "cExp", "cBase"].forEach(k => { d[k] += h[k]; });
      d.per[h.per].kwh += h.imp; d.per[h.per].cost += h.cImp;
      if (inW(h.hour, r.few)) { d.expEve += h.exp; d.cExpEve += h.cExp; }
    });
    const list = [...days.values()].sort((a, b) => a.key.localeCompare(b.key)).slice(-30);
    list.forEach(d => {
      d.supply = r.supply / 100; d.net = d.cImp - d.cExp + d.supply; d.saved = d.cBase - (d.cImp - d.cExp);
      d.ss = d.used > 0.5 ? Math.max(0, Math.min(100, (1 - d.imp / d.used) * 100)) : null;
      d.sc = d.pv > 0.5 ? Math.max(0, Math.min(100, (1 - d.exp / d.pv) * 100)) : null;
      d.ev = en.ev[d.key] ?? null;
      const g = k => (en.power[k] || {})[d.key] || null;
      d.pvMax = g("pv") ? g("pv").max : null; d.loadMax = g("load") ? g("load").max : null; d.gridMax = g("grid") ? g("grid").max : null; d.gridMin = g("grid") ? g("grid").min : null;
      d.soc = g("soc") ? { min: g("soc").min, mean: g("soc").mean, max: g("soc").max } : null;
    });
    return { days: list, hrs, rates: r };
  }
  _st(id) { return this._hass.states[id]; }
  _tile(label, id, color) {
    const st = this._st(id), v = st ? st.state : "–", u = st && st.attributes.unit_of_measurement ? " " + st.attributes.unit_of_measurement : "";
    const num = parseFloat(v), show = Number.isNaN(num) ? v : (Math.abs(num) >= 100 ? num.toFixed(0) : num.toFixed(Math.abs(num) < 10 ? 2 : 1)).replace(/\.?0+$/, "");
    return `<div class="stat" style="border-color:${color || C.ev}"><span class="muted">${esc(label)}</span><b>${esc(show)}<small>${esc(u)}</small></b></div>`;
  }
  async _loadMore(tab) {
    const pf = this._pf();
    if (tab === "battery") {
      const fl = this._flowIds(), sc = Object.fromEntries(fl.map(x => [x[1], kwScale(this._st(x[1]))])), cell = this._disc().bt.cellT;
      const [flh, soc, tmp] = await Promise.all([fl.length ? this._hist(fl.map(x => x[1]), 24, 144, sc) : null, pf.battery.soc ? this._hist([pf.battery.soc], 48, 144) : null, cell.length ? this._hist(cell, 24, 144) : null]);
      this._bt = { fl: flh, soc, tmp };
    } else if (tab === "analytics") {
      const pvId = pf.solar.power, fc = pf.solar.forecast_now;
      const [, sol] = await Promise.all([this._energy().catch(() => null),
        pvId && fc ? this._hist([pvId, fc], 36, 216, { [pvId]: kwScale(this._st(pvId)), [fc]: kwScale(this._st(fc)) }) : null]);
      this._an = { sol, pvId, fc };
    }
    this._moreAt = { ...(this._moreAt || {}), [tab]: Date.now() };
    if (this._key() === { battery: "devices/battery", analytics: "energy/history" }[tab]) this._paintMore(tab);
  }

  // ---- BATTERY ---------------------------------------------------------
  /** Power sensors for the battery page's flow chart: solar, house, battery, grid (whatever is set). */
  _flowIds() {
    const pf = this._pf();
    return [["Solar", pf.solar.power, C.solar], ["House", pf.load, C.home], ["Battery", pf.battery.power, C.batt], ["Grid", pf.grid, C.grid]].filter(x => x[1]);
  }
  _viewBattery() {
    const pf = this._pf(), B = this._disc().bt, name = this._name("battery");
    if (!pf.battery.soc) return `<section class="grid">${this._needSetup(name, "Pick your battery's charge level sensor in Hearth setup, on Sensors.")}</section>`;
    const health = B.health.map(([l, id]) => { const st = this._st(id), ok = st && /^(ok|normal|none|0|off|no fault)$/i.test(st.state);
      return this._tile(l, id, st && (ok || !isNaN(parseFloat(st.state))) ? C.shoulder : C.peak); }).join("");
    const details = [B.tiles.length ? `<div class="card w6 flat"><h2>Monitor</h2><div class="stats">${B.tiles.map(([l, id]) => this._tile(l, id, C.batt)).join("")}</div></div>` : "",
      health || B.life.length ? `<div class="card w6 flat"><h2>System health</h2>${health ? `<div class="stats">${health}</div>` : ""}
          ${B.life.length ? `<div class="stats" style="margin-top:10px">${B.life.map(([l, id]) => this._tile(l, id, C.batt)).join("")}</div>` : ""}</div>` : "",
      this._flowIds().length ? '<div class="card wide flat"><h2>Power flows, 24 h (kW)</h2><div id="bt-flows"></div></div>' : "",
      B.cellT.length ? '<div class="card wide flat"><h2>Cell temperatures, 24 h (°C)</h2><div id="bt-tmp"></div></div>' : ""].join("");
    return `<section class="grid">
      ${this._ctlCards()}
      ${this._journalCard()}
      <div class="card w4"><div class="chead"><h2>${esc(name)}</h2><button class="ghost" data-photo="battery" title="Upload a photo of your battery">${icon("camera")}</button></div><div data-bhost="house"></div></div>
      <div class="card w8"><h2>Charge level, 48 h (%)</h2><div id="bt-soc"></div></div>
      ${details ? `<details class="card wide more"><summary><b>Battery details</b><span class="muted">found on your battery and inverter devices</span></summary>
        <div class="grid inner">${details}</div></details>` : ""}
    </section>`;
  }

  /** Which rule of the decision ladder drove the battery, what it did and why. Newest first. */
  _journalCard() {
    const rows = (this._data.journal || []).slice(0, 12);
    const RULE = { stale: "Readings stale", peak_guard: "Peak guard", ev_grid: "EV on grid", reserve: "Reserve", house_rule: "House rule",
      export_cap: "No export", manual: "Manual", plan: "Day plan", autopilot: "Autopilot", self_consumption: "Self-consumption" };
    const ACT = { hand_back: "Handed back to the inverter", stop_charge: "Stopped grid charging", house_only: "Battery on house only",
      resume: "Back to normal", stop_discharge: "Stopped export", pause_ev: "Pause the EV", topup: "Grid top-up", export: "Export", hold: "Hold", none: "" };
    const guard = ["stale", "peak_guard", "reserve", "house_rule", "export_cap"];
    const col = r => guard.includes(r) ? C.off_peak : r === "self_consumption" ? "#8a8279" : C.shoulder;
    const when = t => String(t || "").slice(5, 16).replace("T", " ");
    const row = x => `<div class="row"><span><span class="pill" style="--pc:${col(x.rule)}">${esc(RULE[x.rule] || x.rule)}</span>
        ${x.observe ? '<span class="pill">would</span>' : ""} <b>${esc(ACT[x.action] ?? x.action)}</b> <span class="muted">${esc(x.reason || "")}</span></span>
      <span class="muted">${x.soc === null || x.soc === undefined ? "" : Math.round(x.soc) + "% · "}${esc(when(x.time))}</span></div>`;
    return `<div class="card wide" id="journal"><h2>Decision journal <span class="muted">which rule drove the battery, and why</span></h2>
      ${this._list(rows, row, "No decisions logged yet. The first appears within a minute.")}</div>`;
  }

  // ---- BATTERY CONTROL: automatic or manual ----------------------------
  _ctlMode() {
    const c = this._data.control || {};
    return c.autopilot_mode === "auto" ? "auto" : c.autopilot_mode === "shadow" ? "advise" : (c.auto_topup || c.auto_export ? "timers" : "manual");
  }
  /** Battery and inverter output settings, found on their devices so no entity ids are hard-coded. */
  _neoControls() { return this._disc().bt.controls; }
  /** True when the inverter's own schedule decides and Hearth is only the face: no controls, no Hearth decisions. */
  _face() { return !!((this._data || {}).control || {}).face; }
  _engineName() {
    const c = (this._data || {}).control || {};
    const l = c.engine_label || String(c.decision_engine || "");
    return l.charAt(0).toUpperCase() + l.slice(1);
  }
  _inverterRuns() { return ((this._data || {}).control || {}).decision_engine === "inverter"; }
  _faceCard() {
    const c = this._data.control || {}, eng = this._engineName();
    const dm = c.mode_entity && this._hass.states[c.mode_entity], dispatch = (dm && dm.state) || "–";
    const dcol = /discharge/i.test(dispatch) ? C.off_peak : /charge/i.test(dispatch) ? C.grid : C.shoulder;
    return `<div class="card wide ctl"><h2>Battery control <span class="pill" style="--pc:${dcol}">dispatch: ${esc(dispatch)}</span></h2>
      <div class="evnote">${icon("home")}<span><b>${esc(eng)} decides.</b> The battery follows the schedule set in the inverter's own app; Hearth only shows what it does.</span></div>
      <div class="rowend" style="margin-top:8px"><span class="muted">To let Hearth plan and control the battery, set the decision engine to Hearth.</span></div></div>`;
  }
  _ctlCards() {
    const d = this._data, c = d.control; if (!c) return "";
    if (this._face()) return this._faceCard() + this._neoCard(false, "face");
    const mode = this._ctlMode(), manual = mode === "manual";
    const MODES = [["manual", "✋", "Manual", "You decide. Hearth starts nothing. Peak, reserve and house rule limits still stop a dispatch."],
      ["timers", "⏱", "Timers", "Fixed windows: grid top-up in the shoulder, export in the evening."],
      ["advise", "💡", "Advise", "Autopilot plans each window and tells you. It takes no action."],
      ["auto", "🤖", "Autopilot", "Your local AI plans inside hard limits, then acts by itself."]];
    const dm = c.mode_entity && this._hass.states[c.mode_entity], dispatch = dm ? dm.state : "–";
    const dcol = /discharge/i.test(dispatch) ? C.off_peak : /charge/i.test(dispatch) ? C.grid : C.shoulder;
    const ap = d.autopilot || { decisions: [] }, last = (ap.decisions || [])[0];
    const slider = (k, label, min, max, step, unit) => `<div class="lim"><div class="limh"><span>${label}</span><b><output data-out="${k}">${c[k]}</output> ${unit}</b></div>
      <input type="range" class="slider" data-opt="${k}" value="${c[k]}" min="${min}" max="${max}" step="${step}"></div>`;
    const tiles = MODES.map(([k, ic, t, sub]) => `<button class="mt ${k === mode ? "on" : ""} ${k === "manual" ? "man" : "aut"}" data-cm="${k}"><span class="mti">${ic}</span><b>${t}</b><span class="muted">${sub}</span></button>`).join("");
    const manualPane = `<h3>Manual dispatch</h3>
      <div class="mbtns"><button class="mb exp" id="m-exp"><span>⬆</span>Discharge to grid<small>${c.export_kw} kW down to ${c.export_floor}%</small></button>
        <button class="mb top" id="m-top"><span>⬇</span>Charge from grid<small>${c.topup_kw} kW up to 100%</small></button>
        <button class="mb stp" id="m-stop"><span>■</span>Stop<small>back to normal</small></button></div>`;
    const autoPane = `<h3>Latest Autopilot decision</h3>${last ? `<div class="dd"><b>${last.window === "topup" ? "Top-up" : "Export"} ${last.do ? "✅ go" : "⏸ hold"}</b><span>${esc(last.reason || "")}</span><span class="muted">${esc(last.result || "")}</span></div>` : '<div class="muted">No decision yet.</div>'}
      <div class="seg" style="margin-top:8px"><button id="ap-topup">Plan top-up</button><button id="ap-export">Plan export</button></div>
      ${mode === "advise" || mode === "auto" ? `<label class="row" style="margin-top:6px"><span>Ask the local AI first</span>${this._toggle(`data-optb="use_ai"`, c.use_ai)}</label>` : ""}`;
    return `<div class="card wide ctl"><h2>Battery control <span class="pill" style="--pc:${dcol}">dispatch: ${esc(dispatch)}</span></h2>
      <div class="mtiles">${tiles}</div>
      <div class="ctl2">
        <div><h3>Limits <span class="muted">used by timers, Autopilot and manual dispatch</span></h3>
          ${slider("export_kw", "Export power", 0.5, 10, 0.5, "kW")}${slider("export_floor", "Export floor, battery stops at", 10, 90, 1, "%")}${slider("topup_kw", "Top-up power", 0.5, 10, 0.5, "kW")}
          <div class="evfirst"><label class="row"><span><b>Observe only</b><span class="muted">Hearth decides and logs every decision, but sends nothing to the battery or the car. Turn it off to let Hearth control them.</span></span>${this._toggle(`data-optobs="1"`, c.observe)}</label>
            ${c.observe ? `<div class="evnote">${icon("home")}<span>Observe mode: nothing is sent. The decision journal below shows what Hearth would do.</span></div>` : ""}</div>
          <div class="evfirst"><div class="row"><span><b>Decision engine</b><span class="muted">Hearth plans and writes the battery and EV, or the inverter follows its own schedule and Hearth only shows it.</span></span><div class="seg"><button data-engine="hearth" class="${(c.decision_engine || "hearth") === "hearth" ? "on" : ""}">Hearth</button><button data-engine="inverter" class="${c.decision_engine === "inverter" ? "on" : ""}">Inverter</button></div></div></div>
          <div class="evfirst"><label class="row"><span><b>House rule</b><span class="muted">Outside ${wl(this._rates().sw)} the house never buys grid power: exports stop at what the house needs until then, and an off-peak EV charges from the grid while the battery covers only the house.</span></span>${this._toggle(`data-optrule="1"`, c.house_rule)}</label>
            ${d.energy.house_note ? `<div class="evnote">${icon("home")}<span>${esc(d.energy.house_note)}</span></div>` : ""}</div>
          <div class="evfirst"><label class="row"><span><b>EV first</b><span class="muted">While the EV charges during an export, the battery feeds the car first. It exports until the daily supply charge is covered, then only ${Math.round((c.ev_trickle_kw ?? 0.2) * 1000)} W to cover the inverter.</span></span>${this._toggle(`data-optev="1"`, c.ev_priority)}</label>
            <div class="row"><span class="muted">Supply charge today</span><b>$${fx(d.energy.export_earned, 2)} earned · ${d.energy.supply_left > 0 ? "$" + fx(d.energy.supply_left, 2) + " to go" : "covered ✓"}</b></div>
            ${d.energy.ev_guard ? `<div class="evnote">${icon("car")}<span>${esc(d.energy.ev_guard)}</span></div>` : ""}</div></div>
        <div>${manual ? manualPane : autoPane}</div></div>
      <div class="toast" id="ctl-msg"></div></div>
      ${this._neoCard(manual, mode)}`;
  }
  _toggle(attrs, on, dis = false) { return `<label class="tg"><input type="checkbox" ${attrs} ${on ? "checked" : ""}${dis ? " disabled" : ""}><i></i></label>`; }
  _neoCard(manual, mode) {
    const group = n => /dispatch/i.test(n) ? "Dispatch" : /feed.?in/i.test(n) ? "Grid feed-in" : /cutoff|minimum soc|charg\w*\s+(start|end)/i.test(n) ? "Battery limits" : "Inverter";
    const order = ["Grid feed-in", "Dispatch", "Battery limits", "Inverter"], groups = {};
    for (const st of this._neoControls()) {
      const id = st.entity_id, a = st.attributes, dm = id.split(".")[0], fn = a.friendly_name || id, short = () => this._short({ id, st, dev: st.dev });
      const w = dm === "switch" ? this._toggle(`data-ctl="${id}"`, st.state === "on")
        : dm === "number" ? `<div class="nstep"><button data-step="-1" data-for="${id}">−</button><input type="number" data-ctl="${id}" value="${esc(st.state)}" step="${a.step || "any"}" min="${a.min ?? ""}" max="${a.max ?? ""}"><button data-step="1" data-for="${id}">+</button>${a.unit_of_measurement ? `<span class="muted">${esc(a.unit_of_measurement)}</span>` : ""}</div>`
        : dm === "select" ? `<select data-ctl="${id}">${(a.options || []).map(o => `<option${o === st.state ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`
        : `<input type="time" data-ctl="${id}" value="${esc(String(st.state).slice(0, 5))}">`;
      (groups[group(fn)] = groups[group(fn)] || []).push(`<div class="srow"><span>${esc(short(fn))}</span>${w}</div>`);
    }
    const blocks = order.filter(g => groups[g]).map(g => `<div class="grp"><h3>${g}</h3>${groups[g].join("")}</div>`).join("");
    const label = { timers: "Timers", advise: "Advise", auto: "Autopilot", face: this._engineName() }[mode];
    if (!blocks) return "";
    return `<div class="card wide"><h2>Inverter and battery settings</h2>
      ${manual ? "" : mode === "face" ? `<div class="lockbar"><span>🔒 Read only: <b>${esc(label)}</b> drives these. Hearth shows them.</span></div>`
        : `<div class="lockbar"><span>🔒 Locked while Hearth runs <b>${label}</b>, so it and your edits don't fight.</span><button id="to-manual">Switch to Manual</button></div>`}
      <div class="grps ${manual ? "" : "locked"}">${blocks}</div>
      ${mode === "face" ? "" : '<div class="muted" style="margin-top:8px">These write straight to your battery and inverter entities.</div>'}</div>`;
  }
  _wireCtl() {
    if (this._face()) return;  // the face writes nothing
    const r = this._root, q = s => r.querySelector(s), msg = (t, bad) => { const m = q("#ctl-msg"); if (m) { m.textContent = t; m.className = "toast" + (t ? " show" : "") + (bad ? " bad" : ""); } };
    const presets = { manual: { autopilot_mode: "off", auto_topup: false, auto_export: false }, timers: { autopilot_mode: "off", auto_topup: true, auto_export: true },
      advise: { autopilot_mode: "shadow", auto_topup: false, auto_export: false }, auto: { autopilot_mode: "auto" } };
    const save = async options => { msg("Saving…"); try { await this._hass.callWS({ type: "hearth/set_options", options }); msg("Saved. Hearth is reloading…"); setTimeout(() => this._load(), 3500); } catch (e) { msg("Failed: " + (e.message || e.code), true); } };
    r.querySelectorAll("[data-cm]").forEach(b => b.onclick = () => { if (b.dataset.cm !== this._ctlMode()) save(presets[b.dataset.cm]); });
    const tm = q("#to-manual"); if (tm) tm.onclick = () => save(presets.manual);
    const key = { export_kw: "export_kw", topup_kw: "topup_kw", export_floor: "export_floor_soc" };
    r.querySelectorAll("[data-opt]").forEach(i => {
      const out = q(`[data-out="${i.dataset.opt}"]`);
      i.oninput = () => { if (out) out.textContent = i.value; };
      i.onchange = () => { const v = parseFloat(i.value); if (!Number.isNaN(v)) save({ [key[i.dataset.opt]]: v }); };
    });
    r.querySelectorAll("[data-optb]").forEach(i => i.onchange = () => save({ autopilot_use_ai: i.checked }));
    r.querySelectorAll("[data-optev]").forEach(i => i.onchange = () => save({ ev_priority: i.checked }));
    r.querySelectorAll("[data-optrule]").forEach(i => i.onchange = () => save({ house_off_grid: i.checked }));
    r.querySelectorAll("[data-optobs]").forEach(i => i.onchange = () => {
      if (!i.checked && !confirm("Let Hearth send commands to the battery and the car?")) { i.checked = true; return; }
      save({ observe_only: i.checked });
    });
    r.querySelectorAll("[data-engine]").forEach(b => b.onclick = () => save({ decision_engine: b.dataset.engine }));
    const act = async (action, extra) => { msg("Sending…"); try { const x = await this._hass.callWS({ type: "hearth/action", action, ...extra }); msg(typeof x.result === "string" ? x.result : "Done"); } catch (e) { msg("Failed: " + (e.message || e.code), true); } setTimeout(() => this._load(), 1500); };
    const val = k => parseFloat((q(`[data-opt="${k}"]`) || {}).value);
    const click = (id, fn) => { const el = q(id); if (el) el.onclick = fn; };
    click("#m-exp", () => act("manual_export", { kw: val("export_kw"), soc: val("export_floor") }));
    click("#m-top", () => act("manual_topup", { kw: val("topup_kw"), soc: 100 }));
    click("#m-stop", () => act("manual_stop"));
    click("#ap-topup", () => act("autopilot_topup")); click("#ap-export", () => act("autopilot_export"));
    const call = (dm, sv, data) => this._hass.callService(dm, sv, data).then(() => msg("Sent to " + data.entity_id), e => msg("Failed: " + (e.message || e), true));
    r.querySelectorAll("[data-ctl]").forEach(el => el.onchange = () => {
      const id = el.dataset.ctl, dm = id.split(".")[0];
      if (dm === "switch") call("switch", el.checked ? "turn_on" : "turn_off", { entity_id: id });
      else if (dm === "number") { const v = parseFloat(el.value); if (!Number.isNaN(v)) call("number", "set_value", { entity_id: id, value: v }); }
      else if (dm === "select") call("select", "select_option", { entity_id: id, option: el.value });
      else call("time", "set_value", { entity_id: id, time: el.value.length === 5 ? el.value + ":00" : el.value });
    });
    r.querySelectorAll("[data-step]").forEach(b => b.onclick = () => {
      const i = q(`input[data-ctl="${b.dataset.for}"]`); if (!i) return;
      const st = parseFloat(i.step) || 1, v = (parseFloat(i.value) || 0) + st * Number(b.dataset.step);
      i.value = String(Math.round(Math.min(i.max === "" ? Infinity : +i.max, Math.max(i.min === "" ? -Infinity : +i.min, v)) * 1000) / 1000);
      i.dispatchEvent(new Event("change"));
    });
  }

  // ---- ADVICE, SOLAR SPLIT --------------------------------------------
  _adviceHtml() {
    const tips = this._data.advice || [];
    if (!tips.length) return '<div class="muted">No tips right now.</div>';
    const ic = { warn: "bell", act: "bolt", info: "spark" };
    return `<div class="tips">${tips.map(t => `<div class="tip-row ${t.level}"><span class="tic">${icon(ic[t.level] || "spark")}</span><div><b>${esc(t.text)}</b>${t.why ? `<span>${esc(t.why)}</span>` : ""}</div></div>`).join("")}</div>
      <div class="muted" style="margin-top:10px">Instant checks, no AI needed. <button class="ghost" data-go="assistant">Ask Hearth ↗</button></div>`;
  }
  /** Today's energy split by path, rebuilt hour by hour from the meter counters. */
  _splitToday() {
    const c = this._enCompute(); if (!c || !c.hrs.length) return null;
    const key = tzParts(Date.now(), this._en.tz).key, o = { s2h: 0, s2e: 0, s2b: 0, s2g: 0, b2h: 0, b2e: 0, b2g: 0, g2h: 0, g2e: 0, g2b: 0 };
    const m = (a, b) => Math.max(Math.min(a, b), 0);
    c.hrs.filter(h => h.key === key).forEach(h => {
      // The house meter includes the car, so split it: the EV takes its own share and the rest is the house.
      const ev = Math.min(h.ev || 0, h.used), house = Math.max(h.used - ev, 0);
      let sol = h.pv;
      const s2h = m(sol, house); sol -= s2h; const s2e = m(sol, ev); sol -= s2e; const s2b = m(sol, h.chg); sol -= s2b; const s2g = m(sol, h.exp);
      let bat = h.dis;
      const b2h = m(bat, house - s2h); bat -= b2h; const b2e = m(bat, ev - s2e); bat -= b2e; const b2g = m(bat, h.exp - s2g);
      o.s2h += s2h; o.s2e += s2e; o.s2b += s2b; o.s2g += s2g; o.b2h += b2h; o.b2e += b2e; o.b2g += b2g;
      o.g2h += Math.max(house - s2h - b2h, 0); o.g2e += Math.max(ev - s2e - b2e, 0); o.g2b += Math.max(h.chg - s2b, 0);
    });
    return o;
  }
  _paintSplit() {
    const dy = this._pf().day;
    if (!dy.pv && !dy.import && !dy.export) { const m = this._money(); this._paintTo("#mix", mixBar(m.self, m.exp, m.imp)); return; }
    const sp = this._splitToday();
    this._paintTo("#mix", sp ? sankeySvg(sp, this.clientWidth < 640) : '<div class="muted">Loading today\'s split…</div>');
    wireSankey(this._root);
  }

  // ---- PLAN COMPARISON -------------------------------------------------
  _planCompare(c, keys, n) {
    const hrs = c.hrs.filter(h => keys.has(h.key)), r = c.rates;
    const cur = { id: "current", name: `Current plan (${this._name("plan")})`, current: true, supply: r.supply, cost: h => [tariffAt(h, r).imp, tariffAt(h, r).fit] };
    const mine = (this._data.plans || []).map(p => ({ ...p, cost: h => [planRate(p.import, p.import_default, h), planRate(p.fit, p.fit_default, h)] }));
    const rows = [cur, ...mine].map(p => {
      let imp = 0, exp = 0;
      hrs.forEach(h => { const [a, b] = p.cost(h); imp += h.imp * a / 100; exp += h.exp * b / 100; });
      const supply = (p.supply || 0) / 100 * n, total = imp - exp + supply;
      return { ...p, imp, exp, supply, total, month: total / n * 30 };
    }).sort((a, b) => a.total - b.total);
    const base = rows.find(x => x.current), mx = Math.max(...rows.map(x => Math.abs(x.month)), 1);
    const $ = v => (v < 0 ? "−$" : "$") + Math.abs(v).toFixed(2);
    return `<div class="card wide"><div class="chead"><h2>Plan comparison <span class="muted">your real usage, last ${n} day${n === 1 ? "" : "s"}</span></h2><span class="seg">${[7, 14, 30].map(x => `<button data-cmpr="${x}" class="${x === (this._cmpRange || 30) ? "on" : ""}">${x}d</button>`).join("")}</span></div>
      ${rows.map((x, i) => `<div class="pc ${x.current ? "cur" : ""}"><div class="pcn"><b>${esc(x.name)}</b>${i === 0 ? '<span class="pill" style="--pc:' + C.shoulder + '">cheapest</span>' : ""}${x.current ? '<span class="pill" style="--pc:' + C.grid + '">now</span>' : ""}
          <span class="muted">${$(x.imp)} bought · ${$(x.exp)} earned · ${$(x.supply)} supply</span></div>
        <div class="pcb"><i style="width:${Math.max(Math.abs(x.month) / mx * 100, 2)}%;background:${x.current ? C.grid : i === 0 ? C.shoulder : C.off_peak}"></i></div>
        <div class="pcv"><b>${$(x.month)}</b><span class="muted">/month</span>${x.current ? "" : `<span class="${x.total < base.total ? "ok" : "bad"}">${x.total < base.total ? "saves " : "costs "}${$(Math.abs(base.month - x.month))}</span>`}</div></div>`).join("")}
      <div class="muted" style="margin-top:8px">${mine.length ? "Replays each hour you actually bought and sold. A different plan could also change how you would run the battery, so treat this as a guide." : "Add the rates from another retailer's offer below to see what it would have cost you."}</div></div>`;
  }

  // ---- COMPARE PLANS ----------------------------------------------------
  _viewCompare() {
    return `<section class="grid"><div id="cmp" style="display:contents"><div class="card wide muted">Loading your usage…</div></div>
      <div class="card wide"><div class="chead"><h2>Your plans</h2><button id="pl-add" class="ghost">+ Add plan</button></div><div id="plans"></div>
        <div class="row"><span class="muted">Rates in cents per kWh, supply in cents per day. Bands are hours from–to; anything outside a band uses the default.</span><button id="pl-save">Save plans</button></div><div class="toast" id="pl-msg"></div></div></section>`;
  }
  _paintCompare() {
    const el = this._root.querySelector("#cmp"), c = this._enCompute(); if (!el) return;
    if (!c || !c.days.length) { el.innerHTML = '<div class="card wide muted">No statistics yet.</div>'; return; }
    const days = c.days.slice(-(this._cmpRange || 30)), keys = new Set(days.map(d => d.key));
    el.innerHTML = this._planCompare(c, keys, days.length);
    el.querySelectorAll("[data-cmpr]").forEach(b => b.onclick = () => { this._cmpRange = Number(b.dataset.cmpr); this._paintCompare(); });
  }
  _wirePlans() {
    const q = s => this._root.querySelector(s);
    this._plansDraft = this._plansDraft || JSON.parse(JSON.stringify(this._data.plans || []));
    this._paintPlans();
    q("#pl-add").onclick = () => { this._plansDraft.push({ id: "p" + Date.now().toString(36), name: "New plan", supply: 110, import_default: 30, import: [{ from: 10, to: 14, rate: 15, days: "all" }], fit_default: 5, fit: [] }); this._paintPlans(); };
    q("#pl-save").onclick = async () => {
      const m = q("#pl-msg"), show = (t, bad) => { m.textContent = t; m.className = "toast show" + (bad ? " bad" : ""); };
      try { const x = await this._hass.callWS({ type: "hearth/plans_save", plans: this._plansDraft }); this._data.plans = x.plans; show("Saved."); this._paintCompare(); }
      catch (e) { show("Failed: " + (e.message || e.code), true); }
    };
  }

  // ---- DEVICES (all) ---------------------------------------------------------
  _viewDevices() {
    return `<section class="grid">
      <div class="card wide"><div class="chead"><h2>Devices</h2><span class="muted">Energy hardware Hearth reads and controls</span></div><div id="devs"><div class="muted">Loading devices…</div></div></div>
      ${this._sysCards()}
    </section>`;
  }

  // ---- SETTINGS (gear) ---------------------------------------------------------
  _viewSettings() {
    const st = this._data.settings || {}, gw = this._data.gateway || {}, muted = new Set(this._data.mute_push || []);
    return `<section class="grid">
      <div class="card wide sethead"><div><h2>Settings</h2><div class="muted">How Hearth behaves. Device controls live under Devices; plans under Energy → Compare plans.</div></div>
        <a class="lnk" href="/config/integrations/integration/hearth" target="_top">All integration options ↗</a></div>
      <div class="card w6"><h2>AI and chat</h2>
        <div class="row"><span>Answer style</span><span class="seg" id="set-style">${[["brief", "Brief"], ["normal", "Normal"], ["detailed", "Detailed"]].map(([k, l]) => `<button data-style="${k}" class="${(st.style || "brief") === k ? "on" : ""}">${l}</button>`).join("")}</span></div>
        <div class="row col"><span>Household instructions <span class="muted">followed in every chat, e.g. "Call me Sam. Use 24-hour time."</span></span>
          <textarea id="set-notes" maxlength="600" rows="3" placeholder="Anything the assistant should always know or do">${esc(st.notes || "")}</textarea>
          <div class="rowend"><span class="muted" id="notes-n">${(st.notes || "").length}/600</span><button id="set-notes-save">Save</button></div></div>
        <div class="row"><span>Conversation agent</span><select id="set-agent"><option value="">Home Assistant default</option></select></div>
        <div class="row"><span>AI calls allowed per hour</span><div class="nstep"><input type="number" id="set-aph" min="0" max="120" step="1" value="${st.ai_per_hour ?? 12}"></div></div>
        <div class="row"><span>Speakers</span><b class="${st.speakers ? "ok" : "bad"}">${st.speakers ? "set up" : "none chosen"}</b></div>
        <div class="row"><span>Camera vision (AI Task)</span><b class="${st.ai_task || gw.task ? "ok" : "bad"}">${st.ai_task ? "set up" : gw.task ? "AI gateway" : "not set up"}</b></div>
        <div class="row"><span>AI gateway</span>${gw.configured ? `<b class="ok" title="${esc(gw.url)}">${esc(gw.model)}${gw.task_model !== gw.model ? " · tasks " + esc(gw.task_model) : ""}</b>` : '<b class="bad">off</b>'}</div>
        ${gw.configured ? `<div class="muted">${esc(gw.url)} · Hearth's own Assistant answers unless another agent is picked above.</div>` : '<div class="muted">Point Hearth at OmniRoute, LiteLLM, Ollama, vLLM or LM Studio under Hearth options → AI gateway.</div>'}</div>
      <div class="card w6"><h2>Phone notifications</h2><div class="muted" style="margin-bottom:6px">Choose what Hearth pushes to your phone. Everything is still listed under the bell.</div>
        ${PUSH_CATS.map(([k, l]) => `<label class="row"><span>${l}</span>${this._toggle(`data-mute="${k}"`, !muted.has(k))}</label>`).join("")}</div>
      ${this._homeCard()}${this._photoCard()}${this._tariffCard()}${this._checkCard()}
      <div class="toast wide" id="set-msg" style="grid-column:1/-1"></div>
    </section>`;
  }
  _homeCard() {
    const pf = this._pf(), n = pf.names, b = pf.battery, e = pf.ev;
    const txt = (k, l, v) => `<div class="row"><span>${l}</span><input class="tin" data-home="${k}" maxlength="40" value="${esc(v || "")}"></div>`;
    const num = (k, l, v, min, max, step, u) => `<div class="row"><span>${l}</span><div class="nstep"><input type="number" data-homen="${k}" value="${v ?? ""}" min="${min}" max="${max}" step="${step}"><span class="muted">${u}</span></div></div>`;
    return `<div class="card w6"><h2>Your home</h2>
      ${txt("battery_name", "Battery name", n.battery)}${txt("ev_name", "EV name", n.ev)}${txt("charger_name", "Charger name", n.charger)}${txt("plan_name", "Electricity plan", n.plan)}
      ${num("battery_kwh", "Battery capacity", b.capacity, 1, 500, 0.1, "kWh")}${this._face() ? "" : num("battery_reserve_pct", "Battery reserve", b.reserve, 0, 100, 1, "%")}
      ${num("battery_efficiency", "Round-trip efficiency", b.efficiency, 50, 100, 1, "%")}${num("ev_kwh", "EV battery", e.capacity, 1, 300, 0.1, "kWh")}
      ${num("ev_charger_kw", "Charger power", e.charger_kw, 1, 50, 0.1, "kW")}
      <div class="rowend" style="margin-top:8px"><span class="muted">Entities are picked in Hearth options.</span><button id="home-save">Save</button></div></div>`;
  }
  _photoCard() {
    const ph = this._pf().photos, slot = (k, l, sub) => `<div class="phslot"><div class="phthumb">${ph[k] ? `<img src="${esc(ph[k])}" alt="" onerror="this.remove()">` : icon("camera")}</div>
      <div class="phn"><b>${l}</b><span class="muted">${ph[k] ? "custom" : sub}</span></div>
      <button class="ghost" data-photo="${k}">${icon("upload")} ${ph[k] ? "Replace" : "Upload"}</button>${ph[k] ? `<button class="ghost" data-photo-del="${k}" aria-label="Remove ${l} photo">✕</button>` : ""}</div>`;
    return `<div class="card w6"><h2>Photos</h2>${slot("ev", this._name("ev"), "drawing")}${slot("battery", this._name("battery"), "drawing")}${slot("background", "Background", "none")}
      <div class="muted" style="margin-top:8px">PNG with a transparent or plain background works best. Photos are resized here and stored in your Home Assistant config folder.</div></div>`;
  }
  _tariffCard() {
    const r = this._rates(), MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const rate = (k, l, v, u = "c") => `<label><span>${l}</span><span class="win"><input type="number" step="0.001" data-tar="${k}" value="${v}"><span class="muted">${u}</span></span></label>`;
    const win = (a, b, l, w) => `<div class="row"><span>${l}</span><span class="win"><input type="number" min="0" max="23" data-win="${a}" value="${w[0]}" aria-label="${l} from">–<input type="number" min="0" max="24" data-win="${b}" value="${w[1] || 24}" aria-label="${l} to"><span class="muted">h</span></span></div>`;
    return `<div class="card wide"><div class="chead"><h2>Tariff <span class="muted">${esc(this._name("plan"))}</span></h2><button id="tar-save">Save</button></div>
      <div class="tgrid">${rate("rate_shoulder", "Cheap window", r.shoulder)}${rate("rate_off_peak", "Off-peak", r.off)}${rate("rate_high_peak", "Peak, high season", r.hi)}${rate("rate_low_peak", "Peak, rest of year", r.lo)}
        ${rate("supply_charge", "Supply", r.supply, "c/day")}${rate("fit_evening", "Feed-in, evening", r.fitE)}${rate("fit_morning", "Feed-in, morning", r.fitM)}${rate("fit_other", "Feed-in, other", r.fitO)}</div>
      <div class="tarw">${win("shoulder_start", "shoulder_end", "Cheap window", r.sw)}${win("peak_start", "peak_end", "Peak", r.pw)}
        <div class="row"><span>Peak applies on</span><select data-tar-days>${[["business", "Weekdays except holidays"], ["weekdays", "Weekdays"], ["everyday", "Every day"]].map(([k, l]) => `<option value="${k}"${r.peak_days === k ? " selected" : ""}>${l}</option>`).join("")}</select></div>
        ${win("fit_evening_start", "fit_evening_end", "Evening feed-in", r.few)}${win("fit_morning_start", "fit_morning_end", "Morning feed-in", r.fmw)}</div>
      <div class="row col"><span>High season months <span class="muted">peak uses the high-season rate</span></span><div class="dchips">${MON.map((m, i) => `<button class="chip ${(r.months || []).includes(i + 1) ? "on" : ""}" data-mon="${i + 1}">${m}</button>`).join("")}</div></div>
      <div class="muted">Cents per kWh. Hours run from–to; a window like 0–0 is off. Holidays come from the calendar picked in options.</div></div>`;
  }
  _checkCard() {
    const pf = this._pf(), d = pf.day, ok = v => !!(Array.isArray(v) ? v.length : v);
    const items = [["Solar power", pf.solar.power], ["Grid power", pf.grid], ["Battery power", pf.battery.power], ["Battery level", pf.battery.soc], ["Battery control", pf.battery.mode],
      ["Solar forecast", pf.solar.today], ["Daily energy counters", d.pv && d.import && d.export], ["Public holidays", pf.holidays], ["EV battery level", pf.ev.soc],
      ["Charger power", pf.charger.power], ["Phone notifications", pf.notify], ["Speakers", (this._data.settings || {}).speakers]];
    const miss = items.filter(x => !ok(x[1])).length;
    return `<div class="card wide"><div class="chead"><h2>Setup check <span class="muted">${miss ? miss + " not set" : "all set"}</span></h2><a class="lnk" href="/config/integrations/integration/hearth" target="_top">Pick entities ↗</a></div>
      <div class="checks">${items.map(([l, v]) => `<span class="chk ${ok(v) ? "ok" : ""}">${ok(v) ? icon("check") : "○"} ${l}</span>`).join("")}</div>
      <div class="muted" style="margin-top:8px">Only what you set is used; pages without their entities show a short setup note instead.</div></div>`;
  }
  /** Resize a picked image in the browser, then store it through Hearth. */
  _uploadPhoto(kind) {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/png,image/jpeg,image/webp,image/gif";
    inp.onchange = () => {
      const file = inp.files && inp.files[0]; if (!file) return;
      this._toast("Uploading…");
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = async () => {
        URL.revokeObjectURL(url);
        const max = kind === "background" ? 2200 : 1400, k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
        const png = file.type === "image/png" && kind !== "background", cv = document.createElement("canvas");
        cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
        cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
        const data = cv.toDataURL(png ? "image/png" : "image/jpeg", 0.86);
        try { await this._hass.callWS({ type: "hearth/upload", kind, data }); this._toast("Saved. Hearth is reloading…"); this._dc = null; setTimeout(() => this._load(), 3000); }
        catch (e) { this._toast("Upload failed: " + (e.message || e.code), true); }
      };
      im.onerror = () => { URL.revokeObjectURL(url); this._toast("That file isn't an image this browser can read.", true); };
      im.src = url;
    };
    inp.click();
  }
  async _removePhoto(kind) {
    try { await this._hass.callWS({ type: "hearth/upload", kind }); this._toast("Photo removed."); setTimeout(() => this._load(), 3000); }
    catch (e) { this._toast("Failed: " + (e.message || e.code), true); }
  }
  _toast(text, bad) {
    let t = this._root.querySelector("#gtoast");
    if (!t) { t = document.createElement("div"); t.id = "gtoast"; t.setAttribute("role", "status"); this._root.appendChild(t); }
    t.textContent = text; t.className = "gtoast show" + (bad ? " bad" : "");
    clearTimeout(this._toastT); this._toastT = setTimeout(() => { t.className = "gtoast"; }, 4000);
  }
  _saveOpts(opts, msgSel = "#set-msg") {
    const m = this._root.querySelector(msgSel), msg = (t, bad) => { if (m) { m.textContent = t; m.className = "toast show" + (bad ? " bad" : ""); } };
    return this._hass.callWS({ type: "hearth/set_options", options: opts }).then(() => { msg("Saved. Hearth is reloading…"); setTimeout(() => this._load(), 3500); }, e => msg("Failed: " + (e.message || e.code), true));
  }
  _wireSettings() {
    const r = this._root, q = s => r.querySelector(s), d = this._data, save = o => this._saveOpts(o);
    this._agents().then(list => {
      const sel = q("#set-agent"); if (!sel) return;
      const gwAgent = (d.gateway || {}).agent;
      sel.innerHTML = `<option value="">${gwAgent ? "Hearth Assistant (AI gateway)" : "Home Assistant default"}</option>` + list.filter(a => a.id !== gwAgent).map(a => `<option value="${esc(a.id)}"${a.id === (d.settings || {}).agent ? " selected" : ""}>${esc(a.name)}</option>`).join("");
      sel.onchange = () => save({ conversation_agent: sel.value });
    });
    r.querySelectorAll("[data-style]").forEach(b => b.onclick = () => save({ assistant_style: b.dataset.style }));
    const nt = q("#set-notes"); nt.oninput = () => { q("#notes-n").textContent = nt.value.length + "/600"; };
    q("#set-notes-save").onclick = () => save({ assistant_notes: nt.value.trim() });
    q("#set-aph").onchange = e => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v)) save({ ai_per_hour: v }); };
    const muteSave = () => save({ mute_push: [...r.querySelectorAll("[data-mute]")].filter(i => !i.checked).map(i => i.dataset.mute) });
    r.querySelectorAll("[data-mute]").forEach(i => i.onchange = muteSave);
    q("#home-save").onclick = () => {
      const o = {};
      r.querySelectorAll("[data-home]").forEach(i => { const v = i.value.trim(); if (v) o[i.dataset.home] = v; });
      r.querySelectorAll("[data-homen]").forEach(i => { const v = parseFloat(i.value); if (!Number.isNaN(v)) o[i.dataset.homen] = v; });
      save(o);
    };
    r.querySelectorAll("[data-mon]").forEach(b => b.onclick = () => b.classList.toggle("on"));
    q("#tar-save").onclick = () => {
      const o = { peak_days: q("[data-tar-days]").value, high_months: [...r.querySelectorAll("[data-mon].on")].map(b => Number(b.dataset.mon)) };
      r.querySelectorAll("[data-tar]").forEach(i => { const v = parseFloat(i.value); if (!Number.isNaN(v)) o[i.dataset.tar] = v; });
      r.querySelectorAll("[data-win]").forEach(i => { const v = parseInt(i.value, 10); if (!Number.isNaN(v)) o[i.dataset.win] = Math.max(0, Math.min(24, v)); });
      save(o);
    };
  }
  _paintPlans() {
    const el = this._root.querySelector("#plans"); if (!el) return;
    const P = this._plansDraft;
    const band = (pi, kind, b, bi) => `<div class="band"><input type="number" min="0" max="23" value="${b.from}" data-b="${pi}:${kind}:${bi}:from" aria-label="From hour"><span>–</span><input type="number" min="1" max="24" value="${b.to}" data-b="${pi}:${kind}:${bi}:to" aria-label="To hour">
      <input type="number" step="0.01" value="${b.rate}" data-b="${pi}:${kind}:${bi}:rate" aria-label="Rate"><span class="muted">c</span>
      <select data-b="${pi}:${kind}:${bi}:days">${["all", "weekday", "weekend"].map(x => `<option${x === (b.days || "all") ? " selected" : ""}>${x}</option>`).join("")}</select>
      <button class="ghost" data-bdel="${pi}:${kind}:${bi}" aria-label="Remove band">✕</button></div>`;
    el.innerHTML = P.length ? P.map((p, i) => `<div class="plan"><div class="planh"><input value="${esc(p.name)}" data-p="${i}:name" aria-label="Plan name" class="pname"><button class="ghost" data-pdel="${i}">Delete</button></div>
      <div class="pgrid"><label>Supply <input type="number" step="0.01" value="${p.supply}" data-p="${i}:supply"> c/day</label>
        <label>Import default <input type="number" step="0.01" value="${p.import_default}" data-p="${i}:import_default"> c</label>
        <label>Feed-in default <input type="number" step="0.01" value="${p.fit_default}" data-p="${i}:fit_default"> c</label></div>
      <div class="bands"><h3>Import bands <button class="ghost" data-badd="${i}:import">+ band</button></h3>${(p.import || []).map((b, j) => band(i, "import", b, j)).join("") || '<div class="muted">Flat rate.</div>'}</div>
      <div class="bands"><h3>Feed-in bands <button class="ghost" data-badd="${i}:fit">+ band</button></h3>${(p.fit || []).map((b, j) => band(i, "fit", b, j)).join("") || '<div class="muted">Flat rate.</div>'}</div></div>`).join("")
      : '<div class="muted">No plans yet. Add one with the rates from another retailer\'s offer.</div>';
    const num = v => (v === "" ? 0 : Number(v));
    el.querySelectorAll("[data-p]").forEach(i => i.onchange = () => { const [pi, k] = i.dataset.p.split(":"); P[pi][k] = k === "name" ? i.value : num(i.value); });
    el.querySelectorAll("[data-b]").forEach(i => i.onchange = () => { const [pi, kind, bi, k] = i.dataset.b.split(":"); P[pi][kind][bi][k] = k === "days" ? i.value : num(i.value); });
    el.querySelectorAll("[data-pdel]").forEach(b => b.onclick = () => { P.splice(Number(b.dataset.pdel), 1); this._paintPlans(); });
    el.querySelectorAll("[data-badd]").forEach(b => b.onclick = () => { const [pi, kind] = b.dataset.badd.split(":"); (P[pi][kind] = P[pi][kind] || []).push({ from: 16, to: 20, rate: 40, days: "weekday" }); this._paintPlans(); });
    el.querySelectorAll("[data-bdel]").forEach(b => b.onclick = () => { const [pi, kind, bi] = b.dataset.bdel.split(":"); P[pi][kind].splice(Number(bi), 1); this._paintPlans(); });
  }
  async _loadDevices() {
    if (!this._devs || Date.now() - this._devs.at > 120000) {
      try {
        const [devs, ents] = await Promise.all([this._hass.callWS({ type: "config/device_registry/list" }), this._hass.callWS({ type: "config/entity_registry/list" })]);
        this._devs = { at: Date.now(), devs, ents };
      } catch (e) { const el = this._root.querySelector("#devs"); if (el) el.innerHTML = '<div class="muted">Device list needs an admin user.</div>'; return; }
    }
    this._paintDevices();
  }
  _paintDevices() {
    const el = this._root.querySelector("#devs"); if (!el || !this._devs) return;
    const { devs, ents } = this._devs, s = this._data.studio || {}, ignore = new Set((this._data.settings || {}).health_ignore || []);
    const dc = this._disc(), known = new Set([s.pv, s.grid, s.battery, s.ev, s.soc, s.ev_soc, s.day_pv, s.day_load, s.day_export, s.day_import,
      ...Object.values(dc.ev).filter(x => typeof x === "string"), dc.ch.power, dc.ch.status, ...dc.bt.tiles.map(x => x[1]), (this._data.control || {}).mode_entity].filter(Boolean));
    const byDev = {}; ents.forEach(e => { if (e.device_id && !e.disabled_by) (byDev[e.device_id] = byDev[e.device_id] || []).push(e.entity_id); });
    const energy = new RegExp(INVERTER_BRANDS.source + "|solcast|forecast\\.solar|wall connector|charger|wallbox|zappi|evse", "i");
    const list = devs.filter(dv => (byDev[dv.id] || []).some(id => known.has(id)) || energy.test(`${dv.manufacturer || ""} ${dv.model || ""} ${dv.name || ""}`))
      .map(dv => {
        const ids = byDev[dv.id] || [], sts = ids.map(id => this._hass.states[id]).filter(Boolean);
        const down = sts.filter(x => x.state === "unavailable").length, last = Math.max(0, ...sts.map(x => +new Date(x.last_updated)));
        return { dv, ids, down, total: sts.length, last, watched: ids.length && !ids.every(id => ignore.has(id)) };
      }).sort((a, b) => (b.down > 0) - (a.down > 0) || (a.dv.name_by_user || a.dv.name || "").localeCompare(b.dv.name_by_user || b.dv.name || ""));
    const ago = t => { if (!t) return "–"; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"; };
    el.innerHTML = list.length ? `<div class="devs">${list.map(x => `<div class="dev">
        <span class="dst ${x.total === 0 ? "" : x.down === x.total ? "off" : x.down ? "part" : "on"}" title="${x.down ? x.down + " of " + x.total + " unavailable" : "online"}"></span>
        <div class="dn"><b>${esc(x.dv.name_by_user || x.dv.name || "Device")}</b><span class="muted">${esc([x.dv.manufacturer, x.dv.model].filter(Boolean).join(" · "))}</span></div>
        <div class="dm"><span>${x.total} entities${x.down ? ` · <b class="bad">${x.down} offline</b>` : ""}</span><span class="muted">updated ${ago(x.last)}</span></div>
        <label class="dw" title="Report this device in house health">Health ${this._toggle(`data-watch="${x.dv.id}"`, x.watched)}</label>
        <a class="lnk" href="/config/devices/device/${x.dv.id}" target="_top" aria-label="Open in Home Assistant">${icon("arrow")}</a></div>`).join("")}</div>
      <div class="toast" id="dev-msg"></div>` : '<div class="muted">No energy devices found.</div>';
    el.querySelectorAll("[data-watch]").forEach(t => t.onchange = async () => {
      const ids = byDev[t.dataset.watch] || [], set = new Set(ignore);
      ids.forEach(id => (t.checked ? set.delete(id) : set.add(id)));
      const m = el.querySelector("#dev-msg");
      try { await this._hass.callWS({ type: "hearth/set_options", options: { health_ignore: [...set] } }); m.textContent = t.checked ? "House health watches it again." : "House health will ignore it."; m.className = "toast show"; setTimeout(() => this._load(), 3500); }
      catch (e) { m.textContent = "Failed: " + (e.message || e.code); m.className = "toast show bad"; }
    });
  }

  // ---- CHAT -----------------------------------------------------------
  async _agents() {
    if (this._agentList) return this._agentList;
    try { const r = await this._hass.callWS({ type: "conversation/agent/list", language: this._hass.language }); this._agentList = (r.agents || []).map(a => ({ id: a.id, name: a.name })); }
    catch (e) { this._agentList = []; }
    return this._agentList;
  }
  _chatState() {
    if (!this._chat) { try { this._chat = JSON.parse(sessionStorage.getItem("hearth-chat") || "null"); } catch (e) { /* ignore */ } }
    if (!this._chat) this._chat = { msgs: [], cid: null };
    return this._chat;
  }
  _chatPrefs() {
    let p = {}; try { p = JSON.parse(localStorage.getItem("hearth-chat-prefs") || "{}"); } catch (e) { /* ignore */ }
    return { speak: "off", cat: "energy", mine: [], ...p };
  }
  _setChatPrefs(ch) { const p = { ...this._chatPrefs(), ...ch }; try { localStorage.setItem("hearth-chat-prefs", JSON.stringify(p)); } catch (e) { /* ignore */ } return p; }
  _chatCard() {
    const pr = this._chatPrefs(), mic = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    const cats = [["energy", "Energy"], ["ev", "EV"], ["house", "House"], ["routines", "Routines"], ["remind", "Reminders"], ["mine", "My prompts"]];
    return `<div class="card wide chat"><div class="chead"><h2>${icon("spark")} Ask Hearth</h2>
        <div class="chtools"><select id="chat-agent" aria-label="Agent"></select>
          <select id="chat-speak" aria-label="Speak replies"><option value="off">Silent</option><option value="device">Speak here</option><option value="house">Speak on speakers</option></select>
          <button class="ghost" id="chat-export" title="Download this chat">Export</button><button class="ghost" id="chat-new">New chat</button></div></div>
      <div class="msgs" id="msgs" aria-live="polite"></div>
      <div class="pcats seg">${cats.map(([k, l]) => `<button data-pcat="${k}" class="${pr.cat === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="qp" id="qp"></div>
      <form class="chatf" id="chatf">${mic ? `<button type="button" class="mic" id="chatmic" aria-label="Speak your message">${icon("mic")}</button>` : ""}
        <input id="chatin" autocomplete="off" placeholder="Ask anything, or tell Hearth what to do…" aria-label="Message">
        <button type="button" class="star" id="chatstar" aria-label="Save as one of my prompts" title="Save as my prompt">${icon("star")}</button>
        <button type="submit" aria-label="Send" id="chatsend">${icon("send")}</button></form></div>`;
  }
  _promptsFor(cat) {
    const P = {
      energy: ["What should I do with energy right now?", "Why did the battery top up today?", "How much did solar save me today?", "Start exporting the battery", "Stop the battery dispatch", "Switch the battery to Autopilot", "Is tomorrow a low solar day?"],
      ev: ["When should I charge the EV?", "How full is the EV and how long to 80%?", "Is the EV charging right now?", "What will a full charge cost in the shoulder window?"],
      house: ["Is the house locked up?", "Who came to the door today?", "What happened around the house today?", "Look at the front door camera", "Any house health problems?", "Be quiet for an hour"],
      routines: ["Make a goodnight routine that turns off all lights at 23:00", "What routines do I have?", "Run the goodnight routine", "Tell me when the garage door opens"],
      remind: ["Remind me at 9pm to put the bins out", "Remind me in 30 minutes to check the oven", "What reminders do I have?", "Give me today's briefing", "Give me the weekly summary"],
    };
    return cat === "mine" ? this._chatPrefs().mine : P[cat] || [];
  }
  _paintPrompts() {
    const el = this._root.querySelector("#qp"); if (!el) return;
    const cat = this._chatPrefs().cat, list = this._promptsFor(cat);
    el.innerHTML = list.length ? list.map((p, i) => `<span class="chipw"><button class="chip" data-qp="${esc(p)}">${esc(p)}</button>${cat === "mine" ? `<button class="ghost x" data-qdel="${i}" aria-label="Remove prompt">✕</button>` : ""}</span>`).join("")
      : '<span class="muted">Type a message and press ☆ to keep it here.</span>';
    el.querySelectorAll("[data-qp]").forEach(b => b.onclick = () => this._chatSend(b.dataset.qp));
    el.querySelectorAll("[data-qdel]").forEach(b => b.onclick = () => { const m = this._chatPrefs().mine; m.splice(Number(b.dataset.qdel), 1); this._setChatPrefs({ mine: m }); this._paintPrompts(); });
  }
  _paintChat() {
    const el = this._root.querySelector("#msgs"); if (!el) return;
    const c = this._chatState(), fmt = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\n/g, "<br>");
    const lastAi = c.msgs.map(m => m.who).lastIndexOf("ai");
    el.innerHTML = c.msgs.length ? c.msgs.map((m, i) => `<div class="mwrap ${m.who}"><div class="msg ${m.who}${m.err ? " err" : ""}">${fmt(m.text)}</div>
        ${m.who === "ai" ? `<div class="macts"><button class="ghost" data-mcopy="${i}">Copy</button><button class="ghost" data-mspeak="${i}">Speak</button>${i === lastAi ? '<button class="ghost" data-mretry="1">Retry</button>' : ""}${m.t ? `<span class="muted">${m.t}</span>` : ""}</div>` : ""}</div>`).join("")
        + (this._chatBusy ? '<div class="msg ai typing"><i></i><i></i><i></i></div>' : "")
      : `<div class="empty">${icon("spark")}<b>Ask about your energy, house or reminders.</b>
          <span>Hearth can control the battery, give tips, look at cameras, announce on speakers, set reminders and watches, and create or run routines. With Assist turned on for your agent it can also control any exposed device.</span></div>`;
    const say = t => this._speak(t);
    el.querySelectorAll("[data-mcopy]").forEach(b => b.onclick = () => { try { navigator.clipboard.writeText(c.msgs[b.dataset.mcopy].text); b.textContent = "Copied"; } catch (e) { /* ignore */ } });
    el.querySelectorAll("[data-mspeak]").forEach(b => b.onclick = () => say(c.msgs[b.dataset.mspeak].text, true));
    el.querySelectorAll("[data-mretry]").forEach(b => b.onclick = () => { const last = [...c.msgs].reverse().find(m => m.who === "me"); if (last) { c.msgs.splice(c.msgs.lastIndexOf(last)); this._chatSend(last.text); } });
    el.scrollTop = el.scrollHeight;
  }
  _speak(text, force) {
    const mode = this._chatPrefs().speak, plain = String(text).replace(/\*\*|`/g, "");
    if (mode === "house") { this._hass.callService("hearth", "say", { message: plain }).catch(() => {}); return; }
    if ((mode === "device" || force) && window.speechSynthesis) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(plain); u.lang = this._hass.language || "en"; speechSynthesis.speak(u); }
  }
  _keepChat() { const c = this._chatState(); try { sessionStorage.setItem("hearth-chat", JSON.stringify({ msgs: c.msgs.slice(-40), cid: c.cid })); } catch (e) { /* ignore */ } }
  async _chatSend(text) {
    const q = s => this._root.querySelector(s), c = this._chatState();
    text = (text || "").trim(); if (!text || this._chatBusy) return;
    const t = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    c.msgs.push({ who: "me", text, t: t() }); this._chatBusy = true; this._paintChat(); this._keepChat();
    const sel = q("#chat-agent"), agent = sel ? sel.value : "";
    try {
      const res = await this._hass.callWS({ type: "conversation/process", text, conversation_id: c.cid || undefined, agent_id: agent || (this._data.gateway || {}).agent || undefined, language: this._hass.language });
      c.cid = res.conversation_id || c.cid;
      const reply = (((res.response || {}).speech || {}).plain || {}).speech || "Done.";
      c.msgs.push({ who: "ai", text: reply, err: (res.response || {}).response_type === "error", t: t() });
      this._speak(reply);
    } catch (e) { c.msgs.push({ who: "ai", text: "Couldn't reach the agent: " + (e.message || e.code), err: true, t: t() }); }
    this._chatBusy = false; this._paintChat(); this._keepChat();
    if (/export|top.?up|charg|stop|battery|autopilot|routine|quiet|watch/i.test(text)) setTimeout(() => this._load(), 2500);
  }
  _wireChat() {
    const r = this._root, q = s => r.querySelector(s), c = this._chatState(), pr = this._chatPrefs();
    this._agents().then(list => {
      const sel = q("#chat-agent"); if (!sel) return;
      let pick = null; try { pick = localStorage.getItem("hearth-chat-agent"); } catch (e) { /* ignore */ }
      const def = pick ?? ((this._data.settings || {}).agent || "");
      const gwAgent = (this._data.gateway || {}).agent;
      sel.innerHTML = `<option value="">${gwAgent ? "Hearth Assistant" : "Default agent"}</option>` + list.filter(a => a.id !== gwAgent).map(a => `<option value="${esc(a.id)}"${a.id === def ? " selected" : ""}>${esc(a.name)}</option>`).join("");
      sel.onchange = () => { try { localStorage.setItem("hearth-chat-agent", sel.value); } catch (e) { /* ignore */ } c.cid = null; };
    });
    const sp = q("#chat-speak"); sp.value = pr.speak; sp.onchange = () => this._setChatPrefs({ speak: sp.value });
    r.querySelectorAll("[data-pcat]").forEach(b => b.onclick = () => { this._setChatPrefs({ cat: b.dataset.pcat }); r.querySelectorAll("[data-pcat]").forEach(x => x.classList.toggle("on", x === b)); this._paintPrompts(); });
    q("#chatf").onsubmit = e => { e.preventDefault(); const i = q("#chatin"); const t = i.value; i.value = ""; this._chatSend(t); };
    q("#chatstar").onclick = () => { const v = q("#chatin").value.trim(); if (!v) return; const m = this._chatPrefs().mine.filter(x => x !== v); m.unshift(v); this._setChatPrefs({ mine: m.slice(0, 20), cat: "mine" }); r.querySelectorAll("[data-pcat]").forEach(x => x.classList.toggle("on", x.dataset.pcat === "mine")); this._paintPrompts(); };
    q("#chat-new").onclick = () => { c.msgs = []; c.cid = null; this._keepChat(); this._paintChat(); };
    q("#chat-export").onclick = () => {
      const txt = c.msgs.map(m => `[${m.t || ""}] ${m.who === "me" ? "You" : "Hearth"}: ${m.text}`).join("\n\n") || "(empty chat)";
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/plain" })); a.download = `hearth-chat-${new Date().toISOString().slice(0, 10)}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    const micB = q("#chatmic");
    if (micB) micB.onclick = () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (this._rec) { this._rec.stop(); return; }
      const rec = new SR(); rec.lang = this._hass.language || navigator.language || "en"; rec.interimResults = true; this._rec = rec; micB.classList.add("on");
      rec.onresult = e => { const t = [...e.results].map(x => x[0].transcript).join(""); q("#chatin").value = t; if (e.results[e.results.length - 1].isFinal) { rec.stop(); q("#chatin").value = ""; this._chatSend(t); } };
      rec.onend = rec.onerror = () => { this._rec = null; micB.classList.remove("on"); };
      rec.start();
    };
    this._paintPrompts(); this._paintChat();
  }

  // ---- ANALYTICS -------------------------------------------------------
  _viewAnalytics() {
    return `<section class="grid"><div id="an-body" style="display:contents"><div class="card wide muted">Loading history…</div></div></section>`;
  }
  _anBody() {
    const c = this._enCompute();
    if (!c || !c.days.length) return `<div class="card wide"><h2>History</h2><div class="muted">No statistics yet. Energy history appears once Home Assistant has compiled a few hours of data.</div></div>`;
    const R = this._anRange || 14, days = c.days.slice(-R), keys = new Set(days.map(d => d.key)), long = days.length > 10, lbl = days.map(d => dayLabel(d.key, long));
    const sum = k => days.reduce((a, d) => a + (d[k] || 0), 0), n = days.length;
    const pv = sum("pv"), used = sum("used"), imp = sum("imp"), exp = sum("exp"), chg = sum("chg"), dis = sum("dis"), cImp = sum("cImp"), cExp = sum("cExp"), saved = sum("saved");
    const ss = used > 0 ? Math.max(0, Math.min(100, (1 - imp / used) * 100)) : null, sc = pv > 0 ? Math.max(0, Math.min(100, (1 - exp / pv) * 100)) : null;
    const supply = days.reduce((a, d) => a + d.supply, 0), net = cImp - cExp + supply, ev = sum("ev");
    const pf = this._pf(), rt = this._rates(), cap = pf.battery.capacity || 10, f = (v, d = 0) => fx(v, d), $ = v => (v < 0 ? "-$" : "$") + fx(Math.abs(v), 2);
    const T = (l, v, col, sub) => `<div class="stat" style="border-color:${col}"><span class="muted">${l}</span><b>${v}</b>${sub ? `<span class="muted">${sub}</span>` : ""}</div>`;
    const best = (k, max = true) => days.filter(d => d[k] !== null && d[k] !== undefined).reduce((a, d) => (!a || (max ? d[k] > a[k] : d[k] < a[k]) ? d : a), null);
    const bd = (d, k, u) => d ? `${dayLabel(d.key, true)} · ${fx(d[k], 1)}${u}` : "–";
    const seg = `<span class="seg">${[7, 14, 30].map(x => `<button data-anr="${x}" class="${x === R ? "on" : ""}">${x}d</button>`).join("")}</span>`;
    const chart = (series, o) => lineChart(series, { labels: lbl, ...o });
    // hourly profile
    const prof = h => { const a = new Array(24).fill(0); c.hrs.filter(x => keys.has(x.key)).forEach(x => { a[x.hour] += x[h]; }); return a.map(v => v / n); };
    const per = ["shoulder", "peak", "off_peak"].map(p => ({ id: p, name: { shoulder: `Shoulder ${wl(rt.sw)}`, peak: `Peak ${wl(rt.pw)}`, off_peak: "Off-peak" }[p], color: { shoulder: C.shoulder, peak: C.peak, off_peak: C.off_peak }[p],
      kwh: days.reduce((a, d) => a + d.per[p].kwh, 0), cost: days.reduce((a, d) => a + d.per[p].cost, 0) }));
    const pk = Math.max(...per.map(p => p.kwh), 0.1), expEve = sum("expEve"), cExpEve = sum("cExpEve");
    const rowBar = (name, color, kwh, cost, mx) => `<div class="row"><span style="min-width:120px">${name}</span><span style="flex:1;margin:0 10px;background:rgba(127,127,127,.15);border-radius:6px;height:10px;align-self:center"><i style="display:block;height:10px;border-radius:6px;width:${Math.min(kwh / mx * 100, 100)}%;background:${color}"></i></span><b>${f(kwh, 1)} kWh · ${$(cost)}</b></div>`;
    const evDays = days.map(d => d.ev || 0);
    return `<div class="card wide"><h2>Last ${n} day${n === 1 ? "" : "s"} ${seg}</h2><div class="stats">
        ${T("Solar", f(pv) + " kWh", C.solar, f(pv / n, 1) + " kWh/day")}${T("Used", f(used) + " kWh", C.home, f(used / n, 1) + " kWh/day")}
        ${T("Imported", f(imp) + " kWh", C.grid, $(cImp) + " at tariff")}${T("Exported", f(exp) + " kWh", C.shoulder, $(cExp) + " earned")}
        ${T("Self-sufficiency", ss === null ? "–" : f(ss) + "%", C.batt, "share of use not from grid")}${T("Self-consumption", sc === null ? "–" : f(sc) + "%", "#12b5cb", "share of solar used on-site")}
        ${T("Net bill", $(net), net <= 0 ? C.shoulder : C.peak, "import − export + supply " + $(supply))}${T("Saved vs no solar", $(saved), C.shoulder, "excl. supply charge")}
        ${T("Battery cycles", f(dis / cap, 1), "#7e57c2", f(dis, 0) + " kWh out · " + f(chg, 0) + " in")}${T("Battery out/in", chg > 1 ? f(dis / chg * 100) + "%" : "–", C.batt, "energy returned")}
        ${T("EV charged", ev > 0 ? f(ev, 1) + " kWh" : "–", C.ev, ev > 0 ? f(ev / Math.max(used, 1) * 100) + "% of use" : "")}
        ${T("Avg cost / day", $(net / n), C.off_peak, "incl. supply")}</div>
      <div class="row" style="margin-top:8px"><span class="muted">Best solar: <b>${bd(best("pv"), "pv", " kWh")}</b></span><span class="muted">Most imported: <b>${bd(best("imp"), "imp", " kWh")}</b></span><span class="muted">Most saved: <b>${best("saved") ? dayLabel(best("saved").key, true) + " · " + $(best("saved").saved) : "–"}</b></span></div>
      <div class="muted">Costs use your Plan rates by hour (public holidays treated as normal days). Today updates live.</div></div>
      <div class="card wide"><h2>Daily energy (kWh)</h2>${barChart(lbl, [{ name: "Solar", color: C.solar, data: days.map(d => d.pv) }, { name: "Used", color: C.home, data: days.map(d => d.used) },
        { name: "Imported", color: C.grid, data: days.map(d => d.imp) }, { name: "Exported", color: C.shoulder, data: days.map(d => d.exp) }], { w: 1100, h: 230 })}</div>
      <div class="card w6"><h2>Daily money ($)</h2>${barChart(lbl, [{ name: "Import cost", color: C.peak, data: days.map(d => d.cImp) }, { name: "Export earned", color: C.shoulder, data: days.map(d => d.cExp) },
        { name: "Saved vs no solar", color: C.solar, data: days.map(d => Math.max(d.saved, 0)) }], { unit: "$", dec: 2 })}</div>
      <div class="card w6"><h2>Import by rate period</h2>${per.map(p => rowBar(p.name, p.color, p.kwh, p.cost, pk)).join("")}
        <div class="muted" style="margin-top:6px">Aim: shift peak use to the battery; top up in the ${wl(rt.sw)} cheap window.</div></div>
      <div class="card w6"><h2>Export earnings</h2>${rowBar(`Evening feed-in ${wl(rt.few)}`, C.shoulder, expEve, cExpEve, Math.max(exp, 0.1))}${rowBar("Other hours", C.off_peak, exp - expEve, cExp - cExpEve, Math.max(exp, 0.1))}
        <div class="row"><span>Average per exported kWh</span><b>${exp > 0 ? fx(cExp / exp * 100, 1) + "c" : "–"}</b></div></div>
      <div class="card wide"><h2>Typical day: average kWh per hour</h2>${lineChart([{ name: "Solar", color: C.solar, data: prof("pv"), area: true }, { name: "Used", color: C.home, data: prof("used") },
        { name: "Imported", color: C.grid, data: prof("imp") }, { name: "Exported", color: C.shoulder, data: prof("exp") }], { labels: Array.from({ length: 24 }, (_, h) => h + ":00"), min: 0, w: 1100, h: 220 })}</div>
      <details class="card wide more"><summary><b>More charts</b><span class="muted">self-sufficiency, battery cycling and range, peak power, EV, solar vs forecast, rates, bills</span></summary><div class="grid inner">
      <div class="card w6"><h2>Self-sufficiency & self-consumption (%)</h2>${chart([{ name: "Self-sufficiency", color: "#0f9d58", data: days.map(d => d.ss) }, { name: "Self-consumption", color: "#12b5cb", data: days.map(d => d.sc) }], { min: 0, max: 100 })}</div>
      <div class="card w6"><h2>Battery cycling (kWh/day)</h2>${barChart(lbl, [{ name: "Charged", color: C.batt, data: days.map(d => d.chg) }, { name: "Discharged", color: "#7e57c2", data: days.map(d => d.dis) }])}</div>
      <div class="card w6"><h2>Battery level range (%)</h2>${chart([{ name: "Max", color: C.shoulder, data: days.map(d => d.soc && d.soc.max) }, { name: "Average", color: C.batt, data: days.map(d => d.soc && d.soc.mean) },
        { name: "Min", color: C.off_peak, data: days.map(d => d.soc && d.soc.min) }], { min: 0, max: 100 })}</div>
      <div class="card w6"><h2>Peak power each day (kW)</h2>${chart([{ name: "House load", color: C.home, data: days.map(d => d.loadMax) }, { name: "Solar", color: C.solar, data: days.map(d => d.pvMax) },
        { name: "Grid", color: C.grid, data: days.map(d => d.gridMax === null ? null : Math.abs((this._data.studio || {}).grid_invert ? -d.gridMin : d.gridMax)) }].filter(x => x.data.some(v => v !== null)), { min: 0 })}</div>
      ${pf.charger.energy ? `<div class="card w6"><h2>EV charging (kWh/day)</h2>${barChart(lbl, [{ name: this._name("charger"), color: C.ev, data: evDays }])}</div>` : ""}
      ${pf.solar.power && pf.solar.forecast_now ? '<div class="card wide"><h2>Solar production vs forecast, last 36 h (kW)</h2><div id="an-sol"></div></div>' : ""}
      <div class="card w6"><h2>${(this._data.plan || {}).rows ? "Rates, next 48 h" : "Rates today"} (c/kWh)</h2><div id="an-rate"></div></div>
      ${pf.bills.length ? `<div class="card w6"><h2>Bills and costs</h2><div class="stats">${pf.bills.map(id => this._tile(((this._st(id) || {}).attributes || {}).friendly_name || id, id, C.off_peak)).join("")}</div></div>` : ""}</div></details>`;
  }

  _paintMore(tab) {
    const q = id => this._root.querySelector(id), put = (id, h) => { const el = q(id); if (el) el.innerHTML = h; };
    if (tab === "battery" && this._bt) {
      const { fl, soc, tmp } = this._bt, pf = this._pf(), cell = this._disc().bt.cellT;
      if (fl) put("#bt-flows", lineChart(this._flowIds().map(([n, id, c], i) => ({ name: n, color: c, data: fl[id], area: i === 0 })), { start: fl.start, end: fl.end, h: 240, w: 1100 }));
      if (soc) put("#bt-soc", lineChart([{ name: "SOC", color: C.batt, data: soc[pf.battery.soc], area: true }], { min: 0, max: 100, start: soc.start, end: soc.end }));
      if (tmp) put("#bt-tmp", lineChart(cell.map((id, i) => ({ name: i ? "Min cell" : "Max cell", color: i ? "#4a90d9" : "#e8833a", data: tmp[id] })), { start: tmp.start, end: tmp.end }));
    }
    if (tab === "analytics") {
      const body = q("#an-body");
      if (body && this._en) {
        body.innerHTML = this._anBody();
        body.querySelectorAll("[data-anr]").forEach(b => b.onclick = () => { this._anRange = Number(b.dataset.anr); this._paintMore("analytics"); });
      }
      if (this._an && this._an.sol) {
        const { sol, pvId, fc } = this._an;
        put("#an-sol", lineChart([{ name: "Actual PV", color: "#FFB300", data: sol[pvId], area: true }, { name: "Forecast", color: "#00B0FF", data: sol[fc] }], { start: sol.start, end: sol.end, min: 0, h: 220, w: 1100 }));
      }
      const rows = ((this._data.plan || {}).rows || []);
      if (rows.length) put("#an-rate", lineChart([{ name: "Import", color: "#e45649", data: rows.map(x => x.rate) }, { name: "Feed-in", color: "#50a14f", data: rows.map(x => x.fit) }],
        { step: true, min: 0, start: new Date(rows[0].t), end: new Date(new Date(rows[rows.length - 1].t).getTime() + 1800000) }));
      else put("#an-rate", lineChart([{ name: "Import", color: "#e45649", data: (this._data.schedule || []).map(x => x.import) }, { name: "Feed-in", color: "#50a14f", data: (this._data.schedule || []).map(x => x.feed_in) }],
        { step: true, min: 0, labels: (this._data.schedule || []).map(x => x.hour + ":00") }));
    }
  }

  // ---- PLAN extras: money, rate windows, automations, settings ---------
  _moneyCard(cls = "") {
    const m = this._money(), exp = m.exp, imp = m.imp, p = m.p, f = m.f, self = m.self, net = m.net;
    const h = new Date().getHours(), bd = this._data.energy.business_day, high = this._data.energy.high_season;
    return `<div class="card ${cls}"><h2>Money today</h2>
        <div class="row"><span>Solar used on-site (${fx(self, 1)} kWh)</span><b>$${fx(self * p, 2)} avoided</b></div>
        <div class="row"><span>Exported (${fx(exp, 1)} kWh)</span><b>$${fx(exp * f, 2)} earned</b></div>
        <div class="row"><span>Imported (${fx(imp, 1)} kWh)</span><b>$${fx(imp * p, 2)} spent</b></div>
        <div class="row"><span><b>Net benefit</b></span><b class="${net >= 0 ? "ok" : "bad"}">$${fx(net, 2)}</b></div>
        <div class="muted">Indicative: uses the current rate for all kWh.</div></div>`;
  }
  /** Today's rate windows, grouped from the hourly schedule (holidays included). */
  _rateCard() {
    const d = this._data, sch = d.schedule || [], h = d.hour, r = this._rates(), e = d.energy, segs = [];
    const month = new Date().getMonth() + 1, wd = new Date().getDay(), biz = r.peak_days === "weekdays" ? wd > 0 && wd < 6 : !!e.business_day;
    sch.forEach(x => { const per = tariffAt({ hour: x.hour, month, biz }, r).per, last = segs[segs.length - 1];
      if (last && last.imp === x.import && last.per === per) last.to = x.hour + 1; else segs.push({ from: x.hour, to: x.hour + 1, imp: x.import, per }); });
    if (segs.length > 1 && segs[0].imp === segs[segs.length - 1].imp && segs[0].per === segs[segs.length - 1].per) { const l = segs.pop(); segs[0].from = l.from; }
    const label = { shoulder: "Shoulder", peak: "Peak", off_peak: "Off-peak" }, has = sg => (sg.from < sg.to ? h >= sg.from && h < sg.to : h >= sg.from || h < sg.to);
    const fits = [[r.fmw, r.fitM], [r.few, r.fitE]].filter(([w]) => w[0] !== w[1]).map(([w, v]) => `${wl(w)}: ${fx(v, 2)}c`).join(" · ");
    return `<div class="card w8"><h2>Rate windows <span class="muted">${esc(this._name("plan"))}</span></h2>
        ${segs.map(sg => `<div class="row"><span><span class="dot" style="background:${C[sg.per]}"></span> ${sg.from}–${sg.to % 24 || 24} ${label[sg.per]}</span><span><b>${fx(sg.imp, 2)}c</b> ${has(sg) ? '<b class="ok">◀ now</b>' : ""}</span></div>`).join("")}
        <div class="row"><span>Feed-in</span><span><b>${fits || "–"}</b> <span class="muted">· ${fx(r.fitO, 2)}c other times</span></span></div>
        <div class="muted">Supply ${fx(r.supply, 2)} c/day${r.hi !== r.lo ? ` · ${e.high_season ? "high" : "low"} season` : ""}${e.business_day || r.peak_days === "everyday" ? "" : " · no peak today"}.</div></div>
`;
  }

  _sysCards() {
    const list = this._pf().automations.map(id => { const st = this._st(id); return st ? `<label class="row"><span>${esc(st.attributes.friendly_name || id)}</span><input type="checkbox" class="sw" data-auto="${id}" ${st.state === "on" ? "checked" : ""}></label>` : ""; }).join("");
    return list ? `<div class="card w6"><h2>Your energy automations</h2>${list}<div class="muted" style="margin-top:6px">Turn these off before letting Hearth run the same job.</div></div>` : "";
  }
  _wireExtras() {
    const call = (d, sv, data) => this._hass.callService(d, sv, data).catch(() => {});
    this._root.querySelectorAll("[data-auto]").forEach(c => c.onchange = () => call("automation", c.checked ? "turn_on" : "turn_off", { entity_id: c.dataset.auto }));
    this._root.querySelectorAll("[data-num]").forEach(i => i.onchange = () => { const v = parseFloat(i.value); if (!Number.isNaN(v)) call("input_number", "set_value", { entity_id: i.dataset.num, value: v }); });
  }

  // ---- HOUSEKEEPING extras --------------------------------------------
  _houseExtras() {
    const ups = Object.entries(this._hass.states).filter(([k, s]) => k.startsWith("update.") && s.state === "on").map(([k, s]) => s.attributes.friendly_name || k);
    const pf = this._pf(), w = this._st(pf.weather);
    const extra = pf.house.map(id => { const st = this._st(id); if (!st) return ""; const u = st.attributes.unit_of_measurement;
      return `<div class="row"><span>${esc(st.attributes.friendly_name || id)}</span><b>${esc(st.state)}${u ? " " + esc(u) : ""}</b></div>`; }).join("");
    return `<div class="card w6"><h2>Housekeeping</h2>
        <div class="row"><span>Updates pending</span><b>${ups.length ? esc(ups.join(", ")) : "None"}</b></div>
        ${extra}
        ${w ? `<div class="row"><span>Weather</span><b>${esc(w.state.replace(/-/g, " "))} ${w.attributes.temperature ?? ""}°</b></div>` : ""}</div>`;
  }

  // ---- evening export plan: earnings vs daily supply charge -------------
  async _loadEarn() {
    const id = (this._data.studio || {}).day_export; if (!id) return;
    this._earnAt = Date.now();
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const res = await this._hass.callWS({ type: "history/history_during_period", start_time: start.toISOString(), end_time: new Date().toISOString(),
      entity_ids: [id], minimal_response: true, no_attributes: true, significant_changes_only: false }).catch(() => ({}));
    const sch = this._data.schedule || [], rate = h => (sch.find(r => r.hour === h) || { feed_in: 0 }).feed_in;
    const buckets = {}; let prev = null, kwh = 0, earned = 0;
    (res[id] || []).forEach(r => {
      const v = parseFloat(r.s); if (Number.isNaN(v)) return;
      const t = new Date((r.lu ?? r.lc) * 1000);
      if (prev !== null && v > prev && v - prev < 5) { const d = v - prev, c = rate(t.getHours()); buckets[c] = (buckets[c] || 0) + d; kwh += d; earned += d * c / 100; }
      prev = v;
    });
    this._earn = { buckets, kwh, earned };
    if (this._key() === "energy/plan") this._paintEarn();
  }
  _paintEarn() {
    const el = this._root.querySelector("#earn"), d = this._data; if (!el || !d) return;
    const e = d.energy, m = this._earn || { buckets: {}, kwh: 0, earned: 0 };
    const daily = e.daily_charge ?? 0, sch = d.schedule || [], top = Math.max(...sch.map(r => r.feed_in), 0) || e.feed_in_rate || 1;
    const left = Math.max(daily - m.earned, 0), covered = left <= 0.004, pct = daily ? Math.min(m.earned / daily, 1) * 100 : 0;
    const needKwh = left / (top / 100), expKw = Math.max(-this._flows().grid, 0), nowRate = e.feed_in_rate ?? 0;
    const rows = Object.keys(m.buckets).map(Number).sort((a, b) => b - a).map(c =>
      `<div class="row"><span class="muted">${fx(c, 0)}c × ${fx(m.buckets[c], 1)} kWh</span><b>$${fx(m.buckets[c] * c / 100, 2)}</b></div>`).join("");
    const usable = e.battery_usable ?? 0, can = usable >= needKwh;
    el.innerHTML = `
      <div class="hero-top"><div class="big">$${fx(m.earned, 2)}<small>of $${fx(daily, 2)} supply charge</small></div>
        <span class="pill" style="--pc:${covered ? C.shoulder : C.off_peak};align-self:center">${covered ? "covered ✓" : "$" + fx(left, 2) + " to go"}</span></div>
      <div class="hbar" style="grid-template-columns:1fr;margin:10px 0"><div style="height:14px"><i style="width:${pct}%;background:${covered ? C.shoulder : C.off_peak}"></i></div></div>
      <div class="row"><span>${covered ? "Surplus earned" : "Left to cover"}</span><b>${covered ? "$" + fx(m.earned - daily, 2) : "$" + fx(left, 2) + " ≈ " + fx(needKwh, 2) + " kWh at " + fx(top, 0) + "c"}</b></div>
      <div class="row"><span>Feed-in now</span><b>${fx(nowRate, 0)}c</b></div>
      <div class="row"><span>Exporting now</span><b>${expKw > 0.05 ? fx(expKw) + " kW → $" + fx(expKw * nowRate / 100, 2) + "/h" : "not exporting"}</b></div>
      <div class="row"><span>Exported today</span><b>${fx(m.kwh, 1)} kWh</b></div>${rows}
      ${covered ? "" : `<div class="row"><span>Battery usable</span><b class="${can ? "ok" : "bad"}">${fx(usable, 1)} kWh ${can ? "· enough" : "· short by " + fx(needKwh - usable, 1)}</b></div>`}
      <div class="muted">Earnings = each kWh exported × the feed-in rate at that hour.</div>`;
  }

  // ---- PLAN -----------------------------------------------------------
  _viewPlan() {
    const d = this._data, e = d.energy, sch = d.schedule;
    const W = 900, H = 260, L = 34, T = 14, B = 26, n = sch.length, bw = (W - L - 10) / n;
    const maxR = Math.max(...sch.map(r => Math.max(r.import, r.feed_in)), 1) * 1.1;
    const y = v => T + (1 - v / maxR) * (H - T - B);
    let bars = "", pts = "", labels = "";
    sch.forEach((r, i) => {
      const p = r.import <= 12 ? "shoulder" : r.import >= 40 ? "peak" : "off_peak";
      const bx = L + i * bw;
      bars += `<rect x="${bx + 1}" y="${y(r.import)}" width="${bw - 2}" height="${H - B - y(r.import)}" rx="2" fill="${C[p]}" opacity="${r.hour === d.hour ? 1 : .78}"${r.hour === d.hour ? ' stroke="currentColor" stroke-width="2"' : ""}><title>${r.hour}:00 import ${r.import}c, feed-in ${r.feed_in}c</title></rect>`;
      pts += (i ? "L" : "M") + (bx + bw / 2).toFixed(1) + " " + y(r.feed_in).toFixed(1);
      if (r.hour % 3 === 0) labels += `<text x="${bx + bw / 2}" y="${H - 8}" text-anchor="middle" class="ax">${r.hour}</text>`;
    });
    let grid = "";
    for (let k = 0; k <= 4; k++) { const v = (maxR * k) / 4; grid += `<line x1="${L}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" opacity=".1"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end" class="ax">${v.toFixed(0)}c</text>`; }
    const solarDay = e.solar_day === "low" ? C.peak : C.shoulder;
    const ap = d.autopilot || { mode: "off", decisions: [] };
    const pvT = e.pv_today, pvM = e.pv_tomorrow, mx = Math.max(pvT || 0, pvM || 0, e.low_solar || 30, 1);
    const bar = (v, label) => `<div class="hbar"><span>${label}</span><div><i style="width:${v === null ? 0 : Math.min(v / mx, 1) * 100}%;background:${C.solar}"></i></div><b>${v === null ? "–" : fx(v, 0) + " kWh"}</b></div>`;
    const face = this._face();
    return `<section class="grid">
      ${face ? this._faceCard() : this._planCard()}
      ${face ? "" : this._schedCard()}
      ${face ? "" : this._clockCard()}
      ${face ? "" : this._scoreCard()}
      ${face ? "" : this._evidenceCard()}
      <div class="card wide"><h2>Today's rates <span class="legend"><b style="color:${C.shoulder}">■</b> shoulder <b style="color:${C.off_peak}">■</b> off-peak <b style="color:${C.peak}">■</b> peak <b style="color:#2e7d32">━</b> feed-in</span></h2>
        <div class="chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${grid}${bars}
        <path d="${pts}" fill="none" stroke="#2e7d32" stroke-width="2.5"/>${labels}</svg></div></div>
      ${face ? "" : '<div class="card w8"><h2>Evening export plan</h2><div id="earn"><div class="muted">Loading…</div></div></div>'}
      ${face ? "" : `<div class="card wide"><h2>Autopilot <span class="pill" style="--pc:${ap.mode === "auto" ? C.shoulder : ap.mode === "shadow" ? C.off_peak : "#8a8279"}">${esc(ap.mode)}</span>
        <span class="seg"><button id="ap-topup">Plan top-up</button><button id="ap-export">Plan export</button></span></h2>
        ${(ap.decisions || []).length ? ap.decisions.map(x => `<div class="row"><span><b>${x.window === "topup" ? "Top-up" : "Export"}</b> ${x.do ? "✅" : "⏸"} ${esc(x.reason)}
          ${x.do ? `<span class="muted">· ${x.kw} kW ${x.window === "topup" ? "to " + x.target_soc : "to floor " + x.floor_soc}%</span>` : ""}
          ${x.outcome ? `<br><span class="muted">${esc(x.outcome)}</span>` : ""}</span>
          <span class="muted">${esc(x.source)} · ${esc(x.result)} · ${(x.time || "").slice(5, 16).replace("T", " ")}</span></div>`).join("")
          : `<div class="muted">No decisions yet. Autopilot plans at the start of the shoulder window and the evening feed-in window.</div>`}</div>`}
      <div class="card w4"><h2>Next change</h2>
        <div class="big">${esc(e.next_period.replace("_", " "))}</div>
        <div class="muted">at ${new Date(e.next_change).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })}</div>
        <div class="row"><span>Business day</span><b>${e.business_day ? "yes" : "no (no peak)"}</b></div>
        <div class="row"><span>High season</span><b>${e.high_season ? "yes" : "no"}</b></div></div>
      ${this._rateCard()}
    </section>`;
  }

  /** The 48-hour battery plan: one card, the slot table folded away. */
  _planCard() {
    const p = this._data.plan, c = this._data.control || {};
    if (!p) return `<div class="card wide"><h2>48-hour plan</h2><div class="muted">Planning… (needs the battery level)</div></div>`;
    const $ = v => (v < 0 ? "−$" : "$") + Math.abs(v).toFixed(2), rows = p.rows || [];
    const W = 900, H = 120, x = i => (i / Math.max(rows.length - 1, 1)) * W, y = v => H - 8 - (v / 100) * (H - 16);
    const line = rows.map((r, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(r.soc).toFixed(1)).join("");
    const acol = { "top-up": C.grid, export: C.off_peak };
    const bands = rows.map((r, i) => acol[r.action] ? `<rect x="${x(i)}" y="0" width="${(W / rows.length + 0.5).toFixed(1)}" height="${H}" fill="${acol[r.action]}" opacity=".16"/>` : "").join("");
    const ticks = rows.map((r, i) => (r.t.slice(11, 16) === "00:00" || r.t.slice(11, 16) === "12:00") ? `<text x="${x(i)}" y="${H - 1}" class="ax" text-anchor="middle">${r.t.slice(11, 16) === "00:00" ? new Date(r.t).toLocaleDateString([], { weekday: "short" }) : "noon"}</text>` : "").join("");
    const res = rows.length ? `<line x1="0" x2="${W}" y1="${y(20)}" y2="${y(20)}" stroke="${C.peak}" stroke-dasharray="4 4" opacity=".6"/>` : "";
    const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
    const tbl = rows.filter((_, i) => i % 2 === 0).map(r => `<tr class="${r.action !== "self-use" ? "act" : ""}"><td>${r.t.slice(11, 16)}</td><td>${r.rate.toFixed(0)}c / ${r.fit.toFixed(0)}c</td><td>${r.action}</td><td>${r.load.toFixed(1)}</td><td>${r.pv.toFixed(1)}</td><td>${r.grid > 0 ? "+" : ""}${r.grid.toFixed(1)}</td><td>${r.soc.toFixed(0)}%</td></tr>`).join("");
    return `<div class="card wide plan48"><div class="chead"><h2>48-hour plan</h2>
        <div class="row" style="padding:0;border:0;gap:16px"><label class="row" style="padding:0;border:0;gap:10px"><span class="muted">Optimiser</span>${this._toggle('data-optmpc="1"', c.use_optimizer)}</label>
        <label class="row" style="padding:0;border:0;gap:10px"><span class="muted">Autopilot follows</span>${this._toggle('data-optplan="1"', c.use_planner)}</label></div></div>
      <div class="planhead">${esc(p.summary)}.</div>
      <div class="skstats">${stat($(p.cost), "estimated cost, next 48 h")}${stat($(p.saving), "better than doing nothing")}${stat(Math.round(p.min_soc) + "%", "lowest battery")}${stat(fx(p.exported, 0) + " kWh", "exported")}</div>
      <div class="chart" style="height:${H}px;margin-top:12px"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Planned battery level">${bands}${res}<path d="${line}" fill="none" stroke="${C.batt}" stroke-width="2.4" vector-effect="non-scaling-stroke"/>${ticks}</svg></div>
      <div class="lg"><span><b style="color:${C.batt}">━</b> battery %</span><span><b style="color:${C.grid}">■</b> grid top-up</span><span><b style="color:${C.off_peak}">■</b> export</span><span><b style="color:${C.peak}">┄</b> reserve</span></div>
      <details class="more slots"><summary><b>Hour by hour</b><span class="muted">rate, action, house, solar, grid (+ buy / − sell), battery</span></summary>
        <div class="tblwrap"><table class="ptbl"><thead><tr><th>Time</th><th>Buy / sell</th><th>Action</th><th>House</th><th>Solar</th><th>Grid</th><th>Battery</th></tr></thead><tbody>${tbl}</tbody></table></div></details>
      <div class="muted" style="margin-top:8px">Re-planned every 15 min from ${esc(p.profile_source || "")}, solar forecast and your ${esc(this._name("plan"))} rates, ${p.source === "optimizer" ? `by the built-in optimiser (checked ${p.candidates} plans the battery can follow)` : `by the rules (${p.candidates} candidate plans)`}. EV charging isn't in the plan.${p.house_rule ? (p.house_grid > 0.2 ? ` <b class="bad">The battery can't carry the house to the next cheap window: ${fx(p.house_grid, 1)} kWh from the grid at least.</b>` : " House rule kept: no grid power for the house outside the cheap window.") : ""}</div>
      <div class="toast" id="plan-msg"></div></div>`;
  }

  /** What the NeoESS battery is set to do on its own: charge, discharge and feed-in windows and the SoC limits.
   *  Found by name, so it follows whichever prefix the battery's entities carry. */
  _neoSchedule() {
    const S = (this._hass && this._hass.states) || {};
    const KEYS = { charge_start_time: "cs", charge_end_time: "ce", discharge_start_time: "ds", discharge_end_time: "de", grid_feed_in_time1_start: "fs", grid_feed_in_time1_end: "fe", grid_feed_in_time1_power: "fp", minimum_soc: "min", battery_charge_cap: "cap", grid_charging_battery: "gc", battery_discharge_time_control: "dc", grid_feed_in_function: "ff", grid_feed_in_discharging_cutoff_soc: "cut" };
    const groups = {};
    for (const id of Object.keys(S)) {
      const m = /^(time|number|switch)\.([a-z0-9_]*?)(charge_start_time|charge_end_time|discharge_start_time|discharge_end_time|grid_feed_in_time1_start|grid_feed_in_time1_end|grid_feed_in_time1_power|minimum_soc|battery_charge_cap|grid_charging_battery|battery_discharge_time_control|grid_feed_in_function|grid_feed_in_discharging_cutoff_soc)$/.exec(id);
      if (m) (groups[m[2]] = groups[m[2]] || {})[KEYS[m[3]]] = S[id].state;
    }
    const best = Object.values(groups).sort((a, b) => Object.keys(b).length - Object.keys(a).length)[0];
    if (!best || Object.keys(best).length < 3) return null;
    const mins = v => { const m = /^(\d{1,2}):(\d{2})/.exec(v || ""); return m ? +m[1] * 60 + +m[2] : null; };
    const num = v => { const n = parseFloat(v); return isFinite(n) ? n : null; };
    const win = (a, b, on) => mins(best[a]) != null && mins(best[b]) != null ? { from: mins(best[a]), to: mins(best[b]), on: on == null ? true : on === "on" } : null;
    return { charge: win("cs", "ce", best.gc), discharge: win("ds", "de", best.dc), feedin: win("fs", "fe", best.ff), feedW: num(best.fp), min: num(best.min), cap: num(best.cap), cut: num(best.cut) };
  }

  /** The next 48 hours on one time axis: the retailer's rate periods, the battery's own schedule, what Hearth plans,
   *  and the planned battery level. It draws in once, then a cursor can be played or dragged across the two days.
   *  Motion is transform, opacity and stroke only, runs once, and is off when the person asks for less motion. */
  _schedCard() {
    const p = this._data.plan, rows = (p && p.rows) || [];
    if (rows.length < 4) return "";
    const N = rows.length, SL = 1800000, t0 = Date.parse(rows[0].t), t1 = t0 + N * SL;
    const W = 900, L = 70, R = 10, plotW = W - L - R, X = ms => L + ((ms - t0) / (t1 - t0)) * plotW;
    const yc0 = 118, yc1 = 238, ys = v => yc1 - (Math.max(0, Math.min(100, v)) / 100) * (yc1 - yc0);
    const sched = this._neoSchedule(), hm = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
    const first = !this._schedSeen; this._schedSeen = true;
    const runs = key => { const out = []; rows.forEach((r, i) => { const k = key(r), last = out[out.length - 1]; if (last && last.k === k) last.n++; else out.push({ k, i, n: 1, r }); }); return out; };
    const seg = (a, b, y, h, fill, o, extra = "") => `<rect class="sg" style="--i:${extra}" x="${a.toFixed(1)}" y="${y}" width="${Math.max(b - a, 1).toFixed(1)}" height="${h}" rx="4" fill="${fill}" opacity="${o}"/>`;
    // lane 1: the retailer's rate periods
    let k = 0, lane1 = "";
    for (const g of runs(r => r.period)) {
      const a = X(t0 + g.i * SL), b = X(t0 + (g.i + g.n) * SL), avg = rows.slice(g.i, g.i + g.n).reduce((s, r) => s + r.rate, 0) / g.n;
      lane1 += seg(a + 1, b - 1, 10, 30, C[g.k] || "#888", .85, k++);
      if (b - a > 74) lane1 += `<text x="${((a + b) / 2).toFixed(1)}" y="29" text-anchor="middle" class="sl">${esc(String(g.k).replace("_", " "))} ${avg.toFixed(0)}c</text>`;
    }
    // the price strip: every slot coloured cheap to dear across the 48 hours, so the cheap hours stand out at a glance
    const rmin = Math.min(...rows.map(r => r.rate)), rmax = Math.max(...rows.map(r => r.rate)), rspan = Math.max(rmax - rmin, 1e-6);
    const strip = rows.map((r, i) => `<rect x="${X(t0 + i * SL).toFixed(1)}" y="1" width="${(plotW / N + .6).toFixed(1)}" height="6" fill="${priceCol((r.rate - rmin) / rspan)}"/>`).join("");
    // lane 2: the battery's own windows, repeated each day they fall in
    let lane2 = "";
    const d0 = new Date(t0), day0 = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()).getTime();
    const wins = [["charge", C.grid, 48], ["feedin", C.off_peak, 58], ["discharge", C.batt, 68]];
    if (sched) for (const [name, col, y] of wins) {
      const w = sched[name]; if (!w) continue;
      for (let day = -1; day <= 3; day++) {
        const a = day0 + day * 86400000 + w.from * 60000; let b = day0 + day * 86400000 + w.to * 60000; if (b <= a) b += 86400000;
        if (b <= t0 || a >= t1) continue;
        lane2 += seg(X(Math.max(a, t0)), X(Math.min(b, t1)), y, 8, col, w.on ? .9 : .22, k++);
      }
    }
    // lane 3: what Hearth plans to do with the battery
    let lane3 = "";
    for (const g of runs(r => r.action)) if (g.k === "top-up" || g.k === "export") lane3 += seg(X(t0 + g.i * SL), X(t0 + (g.i + g.n) * SL), 88, 14, g.k === "top-up" ? C.grid : C.off_peak, .8, k++);
    // the planned battery level
    const pts = rows.map((r, i) => [X(t0 + (i + 0.5) * SL), ys(r.soc)]), line = pts.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join("");
    const area = line + `L${pts[N - 1][0].toFixed(1)} ${yc1}L${pts[0][0].toFixed(1)} ${yc1}Z`;
    const hline = (v, label, col) => v == null ? "" : `<line x1="${L}" x2="${W - R}" y1="${ys(v)}" y2="${ys(v)}" stroke="${col}" stroke-dasharray="5 4" opacity=".75"/><text x="${W - R - 2}" y="${ys(v) - 3}" text-anchor="end" class="sl">${label} ${Math.round(v)}%</text>`;
    let grid = "", ticks = "";
    for (const v of [0, 50, 100]) grid += `<line x1="${L}" x2="${W - R}" y1="${ys(v)}" y2="${ys(v)}" stroke="currentColor" opacity=".1"/><text x="${L - 6}" y="${ys(v) + 3}" text-anchor="end" class="ax">${v}%</text>`;
    for (let t = Math.ceil(t0 / 21600000) * 21600000; t < t1; t += 21600000) {
      const dt = new Date(t), mid = dt.getHours() === 0;
      ticks += `<line x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="6" y2="${yc1}" stroke="currentColor" opacity="${mid ? .22 : .07}"/><text x="${X(t).toFixed(1)}" y="${yc1 + 16}" text-anchor="middle" class="ax">${mid ? dt.toLocaleDateString([], { weekday: "short" }) : dt.getHours() + ":00"}</text>`;
    }
    const now = Date.now(), nowX = X(Math.min(Math.max(now, t0), t1));
    // the lowest the battery is planned to get, marked on the line and named in the header
    let lowI = 0; rows.forEach((r, i) => { if (r.soc < rows[lowI].soc) lowI = i; });
    const lowAt = new Date(t0 + lowI * SL), lowTxt = `Low ${Math.round(rows[lowI].soc)}% at ${lowAt.toLocaleDateString([], { weekday: "short" })} ${String(lowAt.getHours()).padStart(2, "0")}:${String(lowAt.getMinutes()).padStart(2, "0")}`;
    const lowDot = `<circle cx="${pts[lowI][0].toFixed(1)}" cy="${pts[lowI][1].toFixed(1)}" r="4.5" fill="${C.batt}" stroke="var(--card-background-color,#fff)" stroke-width="2"/>`;
    // sun against house use (kW): one thin strip on the same time axis, so a low point can be read against its cause
    const kw = v => (v || 0) / 0.5, ymax = Math.max(1, ...rows.map(r => Math.max(kw(r.pv), kw(r.load)))), SH = 64, sy = v => SH - 6 - (v / ymax) * (SH - 14);
    const step = f => rows.map((r, i) => `${i ? "L" : "M"}${X(t0 + i * SL).toFixed(1)} ${sy(f(r)).toFixed(1)}L${X(t0 + (i + 1) * SL).toFixed(1)} ${sy(f(r)).toFixed(1)}`).join("");
    const sunP = step(r => kw(r.pv)), useP = step(r => kw(r.load));
    const sunStrip = rows.some(r => r.pv > 0.01) ? `<svg viewBox="0 0 ${W} ${SH}" preserveAspectRatio="none" style="width:100%;height:${SH}px;display:block;margin-top:2px" role="img" aria-label="Forecast solar and house use in kilowatts, same time axis">
        <text x="${L - 8}" y="14" text-anchor="end" class="sl">Sun</text><text x="${L - 8}" y="30" text-anchor="end" class="sl" opacity=".7">House</text>
        <path d="${sunP}L${X(t1).toFixed(1)} ${sy(0)}L${L} ${sy(0)}Z" fill="${C.solar}" opacity=".22"/><path d="${sunP}" fill="none" stroke="${C.solar}" stroke-width="2"/>
        <path d="${useP}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="4 3" opacity=".7"/>
        <text x="${W - R - 2}" y="12" text-anchor="end" class="ax">${ymax.toFixed(0)} kW</text>
        <line x1="${nowX.toFixed(1)}" x2="${nowX.toFixed(1)}" y1="0" y2="${SH}" stroke="currentColor" stroke-width="1.5" opacity=".4"/></svg>` : "";
    const lbl = (y, t) => `<text x="${L - 8}" y="${y}" text-anchor="end" class="sl">${t}</text>`;
    const intro = first ? " intro" : "", cur = this._schedP == null ? (nowX - L) / plotW : this._schedP;
    const nm = sched ? [sched.charge && `charge ${hm(sched.charge.from)}–${hm(sched.charge.to)}${sched.charge.on ? "" : " (off)"}`, sched.feedin && `feed-in ${hm(sched.feedin.from)}–${hm(sched.feedin.to)}${sched.feedW ? " at " + (sched.feedW >= 1000 ? (sched.feedW / 1000).toFixed(1) + " kW" : Math.round(sched.feedW) + " W") : ""}${sched.feedin.on ? "" : " (off)"}`, sched.discharge && `discharge ${hm(sched.discharge.from)}–${hm(sched.discharge.to)}${sched.discharge.on ? "" : " (off)"}`].filter(Boolean).join(" · ") : "";
    return `<div class="card wide sch${intro}" id="sch" data-n="${N}" data-t0="${t0}" data-w="${plotW}" data-l="${L}">
      <div class="chead"><h2>Plan and battery schedule <span class="muted">next 48 h</span></h2>
        <span class="muted" id="sch-low">${lowTxt}</span><span class="muted" id="sch-solver">${this._solverText()}</span>
        <button class="mini" id="sch-play" aria-pressed="false" aria-label="Play through the next 48 hours">▶ Play</button></div>
      <div class="schread" id="sch-read" aria-live="off"></div>
      <div class="chart" style="height:${yc1 + 24}px"><svg viewBox="0 0 ${W} ${yc1 + 24}" preserveAspectRatio="none" role="img" aria-label="Rate periods, battery schedule and planned battery level for the next 48 hours">
        ${ticks}${lbl(29, "Rates")}${lbl(66, "Battery")}${lbl(99, "Hearth")}${lbl(yc0 + 8, "Level")}${grid}
        <g class="pstrip">${strip}</g><g class="lanes">${lane1}${lane2}${lane3}</g>
        <path class="area" d="${area}" fill="${C.batt}" opacity=".13"/>
        ${hline(sched && sched.min, "battery min", C.peak)}${hline(sched && sched.cap, "charge cap", C.grid)}
        <path class="socl" pathLength="1" d="${line}" fill="none" stroke="${C.batt}" stroke-width="2.6" stroke-linejoin="round"/>${lowDot}
        <line class="nowl" x1="${nowX.toFixed(1)}" x2="${nowX.toFixed(1)}" y1="4" y2="${yc1}" stroke="currentColor" stroke-width="1.5" opacity=".55"/>
        <g id="sch-cur" style="transform:translateX(${(cur * plotW).toFixed(1)}px)"><line x1="${L}" x2="${L}" y1="4" y2="${yc1}" stroke="${C.home}" stroke-width="2"/><circle id="sch-dot" cx="${L}" cy="${ys(rows[Math.min(N - 1, Math.floor(cur * N))].soc)}" r="4.5" fill="${C.home}"/></g>
      </svg></div>${sunStrip}
      <input type="range" id="sch-scrub" min="0" max="1000" value="${Math.round(cur * 1000)}" aria-label="Move through the next 48 hours" style="width:100%;margin-top:6px">
      <div class="lg"><span class="pscale" aria-label="Price scale, cheap to dear"><i></i> ${rmin.toFixed(0)}c to ${rmax.toFixed(0)}c</span><span><b style="color:${C.grid}">■</b> grid charge</span><span><b style="color:${C.off_peak}">■</b> feed-in / export</span><span><b style="color:${C.batt}">■</b> discharge allowed</span><span><b style="color:${C.batt}">━</b> planned battery %</span>${nm ? `<span class="muted">NeoESS: ${esc(nm)}${sched.min != null ? " · min " + Math.round(sched.min) + "%" : ""}${sched.cap != null ? " · cap " + Math.round(sched.cap) + "%" : ""}</span>` : ""}</div></div>`;
  }
  /** This week against last week: what grid power cost per kWh, how much was bought, what it all saved. Loaded once per visit. */
  _scoreCard() {
    const sc = this._score;
    if (!sc) return `<div class="card score" id="score"><h2>This week vs last week</h2><div class="muted">${sc === null ? "Needs the energy sensors and a little history." : "Loading…"}</div></div>`;
    const a = sc.now, b = sc.prev;
    const avg = t => t.import > 0.05 ? t.import_cost / t.import * 100 : null;
    const items = [
      { label: "Paid per kWh from the grid", a: avg(a), b: avg(b), fmt: v => `${v.toFixed(1)}c`, goodDown: true },
      { label: "Bought from the grid", a: a.import, b: b.import, fmt: v => `${v.toFixed(0)} kWh`, goodDown: true },
      { label: "Grid cost", a: a.import_cost, b: b.import_cost, fmt: v => `$${v.toFixed(2)}`, goodDown: true },
      { label: "Saved by solar, battery and timing", a: a.savings, b: b.savings, fmt: v => `$${v.toFixed(2)}`, goodDown: false },
    ].filter(i => i.a != null && i.b != null);
    if (!items.length) return `<div class="card score" id="score"><h2>This week vs last week</h2><div class="muted">Not enough history yet.</div></div>`;
    const bars = items.map(i => {
      const mx = Math.max(i.a, i.b, 1e-6), d = i.b ? (i.a - i.b) / Math.abs(i.b) * 100 : 0, good = i.goodDown ? d <= 0 : d >= 0;
      return `<div class="sc-row"><span class="muted">${i.label}</span>
        <div class="sc-bars" role="img" aria-label="${i.label}: this week ${i.fmt(i.a)}, last week ${i.fmt(i.b)}"><i style="width:${(i.a / mx * 100).toFixed(1)}%;background:${good ? C.batt : C.peak}"></i><i class="prev" style="width:${(i.b / mx * 100).toFixed(1)}%"></i></div>
        <b>${i.fmt(i.a)}</b><span class="sc-d" style="color:${Math.abs(d) < 1 ? "inherit" : good ? C.batt : C.peak}">${Math.abs(d) < 1 ? "same" : (d > 0 ? "▲ " : "▼ ") + Math.abs(d).toFixed(0) + "%"}</span></div>`;
    }).join("");
    return `<div class="card score" id="score"><h2>This week vs last week <span class="muted">solid bar this week, faint bar last week</span></h2>${bars}</div>`;
  }
  /** What the battery really does and what the plan would have cost. Watch-only evidence, never a bill. */
  _evidenceCard() {
    const ev = this._evid;
    if (!ev) return `<div class="card score" id="evid"><details><summary>Evidence</summary><div class="muted">${ev === null ? "Not available yet." : "Loading…"}</div></details></div>`;
    const cal = ev.calibration || {}, cmp = ev.compare || {}, hs = ev.hindsight || {}, fc = ev.forecast || {};
    const conf = { high: C.batt, medium: C.off_peak, low: "#8a8279", none: "#8a8279" }[cal.confidence] || "#8a8279";
    const rows = [];
    rows.push(`<div class="sc-row"><span class="muted">Battery, learnt from real runs</span><b>${cal.capacity_kwh != null ? `${cal.capacity_kwh} kWh · ${cal.efficiency_pct}%` : "–"}</b><span class="pill" style="--pc:${conf}">${esc(cal.confidence || "none")}</span></div>`);
    rows.push(`<div class="sc-row"><span class="muted">Configured</span><b>${esc(cal.configured_kwh ?? "–")} kWh · ${esc(cal.configured_eff_pct ?? "–")}%</b><span class="muted">${cal.apply ? "learnt values in use" : esc(cal.reason || "")}</span></div>`);
    rows.push(`<div class="sc-row"><span class="muted">Plan vs metered (per day, ${cmp.days || 0} days)</span><b>${cmp.saving_c_per_day != null ? (cmp.saving_c_per_day / 100).toFixed(2) : "–"}</b><span class="muted">$ positive = plan would have cost less</span></div>`);
    if (cmp.hearth_days && cmp.other_days) rows.push(`<div class="sc-row"><span class="muted">Hearth days vs other days</span><b>${(cmp.hearth_saving_c_per_day / 100).toFixed(2)} / ${(cmp.other_saving_c_per_day / 100).toFixed(2)}</b><span class="muted">$ per day</span></div>`);
    rows.push(`<div class="sc-row"><span class="muted">A better forecast would save</span><b>${hs.avg_gap_c_per_day != null ? (hs.avg_gap_c_per_day / 100).toFixed(2) : "–"}</b><span class="muted">$ per day (${hs.days || 0} days)</span></div>`);
    const srcs = Object.entries(fc);
    if (srcs.length) rows.push(`<div class="sc-row"><span class="muted">Solar forecast</span><b>${srcs.map(([k, v]) => `${esc(k)} ${v.mape_pct}% off, bias ${v.bias}`).join(" · ")}</b><span class="muted"></span></div>`);
    const head = cal.capacity_kwh != null ? `battery ${cal.capacity_kwh} kWh · ${cal.confidence}` : "still learning";
    return `<div class="card score" id="evid"><details><summary><b>Evidence</b> <span class="muted">${esc(head)} · watch-only, not a bill saving</span></summary>${rows.join("")}</details></div>`;
  }
  async _loadEvidence() {
    if (this._evidBusy || !this._hass) return;
    this._evidBusy = true;
    try { this._evid = await this._hass.callWS({ type: "hearth/evidence" }); } catch (e) { this._evid = null; }
    this._evidBusy = false;
    const el = this._root && this._root.querySelector("#evid");
    if (el) el.outerHTML = this._evidenceCard();
  }
  async _loadScore() {
    if (this._scoreBusy || !this._hass) return;
    this._scoreBusy = true;
    try {
      const day = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
      const [now, prev] = await Promise.all([this._hass.callWS({ type: "hearth/analysis", period: "week" }), this._hass.callWS({ type: "hearth/analysis", period: "week", date: day })]);
      this._score = { now: now.total, prev: prev.total };
    } catch (e) { this._score = null; }
    this._scoreBusy = false;
    const el = this._root && this._root.querySelector("#score");
    if (el) el.outerHTML = this._scoreCard();
  }
  /** A 24-hour dial: a tick for every half hour coloured cheap to dear, the plan's top-up and export windows inside it, a hand for the moment you are looking at. */
  _clockCard() {
    const p = this._data.plan, rows = (p && p.rows) || [];
    if (rows.length < 48) return "";
    const day = rows.slice(0, 48), cx = 180, cy = 180, ang = d => (d.getHours() + d.getMinutes() / 60) / 24 * 360;
    const pt = (a, r) => { const q = (a - 90) * Math.PI / 180; return [cx + r * Math.cos(q), cy + r * Math.sin(q)]; };
    const arc = (a0, a1, r) => { const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${(a1 - a0 + 360) % 360 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
    const rmin = Math.min(...day.map(r => r.rate)), rmax = Math.max(...day.map(r => r.rate)), span = Math.max(rmax - rmin, 1e-6);
    let ticks = "", wins = "";
    day.forEach(r => { const a = ang(new Date(r.t)), [x0, y0] = pt(a, 128), [x1, y1] = pt(a, 156); ticks += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${priceCol((r.rate - rmin) / span)}" stroke-width="5" stroke-linecap="round"/>`; });
    const runs = [];
    day.forEach((r, i) => { if (r.action !== "top-up" && r.action !== "export") return; const last = runs[runs.length - 1]; if (last && last.k === r.action && last.e === i - 1) last.e = i; else runs.push({ k: r.action, s: i, e: i }); });
    for (const g of runs) wins += `<path class="cw" d="${arc(ang(new Date(day[g.s].t)), ang(new Date(day[g.e].t)) + 7.5, 112)}" fill="none" stroke="${g.k === "top-up" ? C.grid : C.off_peak}" stroke-width="9" stroke-linecap="round"/>`;
    let hours = "";
    for (const h of [0, 6, 12, 18]) { const [x, y] = pt(h * 15, 86); hours += `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" class="ax">${String(h).padStart(2, "0")}</text>`; }
    return `<div class="card clk" id="clk" data-t0="${Date.parse(day[0].t)}">
      <div class="chead"><h2>Price clock <span class="muted">next 24 h</span></h2></div>
      <svg viewBox="0 0 360 360" role="img" aria-label="Twenty-four hour clock coloured from cheap to dear electricity, with the battery top-up and export windows">
        ${ticks}${wins}${hours}
        <g id="clk-hand" style="transform-origin:${cx}px ${cy}px"><line x1="${cx}" y1="${cy - 96}" x2="${cx}" y2="${cy - 124}" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="${cx}" cy="${cy - 124}" r="5" fill="${C.home}"/></g>
        <text id="clk-time" x="${cx}" y="${cy - 2}" text-anchor="middle" class="ck-t">--:--</text>
        <text id="clk-rate" x="${cx}" y="${cy + 20}" text-anchor="middle" class="ax">&nbsp;</text>
        <text id="clk-act" x="${cx}" y="${cy + 40}" text-anchor="middle" class="sl">&nbsp;</text>
      </svg>
      <div class="lg"><span class="pscale"><i></i> ${rmin.toFixed(0)}c to ${rmax.toFixed(0)}c</span><span><b style="color:${C.grid}">■</b> top-up</span><span><b style="color:${C.off_peak}">■</b> export</span></div>
    </div>`;
  }
  _clockShow(i) {
    const box = this._root.querySelector("#clk"); if (!box) return;
    const rows = ((this._data.plan || {}).rows) || [], hand = box.querySelector("#clk-hand");
    const r = rows[Math.min(rows.length - 1, Math.max(0, i))], d = new Date(r.t), names = { "top-up": "Charging from the grid", export: "Selling to the grid", "self-use": "Running the house" };
    const inDay = i < 48;
    const deg = (d.getHours() + d.getMinutes() / 60) / 24 * 360;
    hand.style.transition = this._schedRaf || deg < (this._clkDeg ?? 0) - 180 ? "none" : ""; // no easing mid-play or across midnight
    this._clkDeg = deg;
    hand.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    hand.style.opacity = inDay ? 1 : .3;
    box.querySelector("#clk-time").textContent = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    box.querySelector("#clk-rate").textContent = `${r.rate.toFixed(0)}c · ${inDay ? "" : "tomorrow, "}${Math.round(r.soc)}%`;
    box.querySelector("#clk-act").textContent = names[r.action] || r.action;
  }
  /** The exact-schedule solver (HiGHS) Hearth can use for the planned MPC phase; read from the readiness sensor. */
  _solverText() {
    const st = this._hass && this._hass.states["sensor.hearth_mpc_readiness"], v = st && st.attributes && st.attributes.solver;
    if (!v) return "Solver: checking…";
    return v.ok ? `Solver: HiGHS ${esc(String(v.version))} · ${Number(v.ms).toFixed(0)} ms` : "Solver: not installed";
  }
  _wireSched() {
    const root = this._root, box = root.querySelector("#sch"); if (!box) return;
    const rows = ((this._data.plan || {}).rows) || [], N = rows.length, plotW = +box.dataset.w;
    const cur = root.querySelector("#sch-cur"), dot = root.querySelector("#sch-dot"), read = root.querySelector("#sch-read"), scrub = root.querySelector("#sch-scrub"), btn = root.querySelector("#sch-play");
    const yc0 = 118, yc1 = 238, ys = v => yc1 - (Math.max(0, Math.min(100, v)) / 100) * (yc1 - yc0);
    const show = p => {
      this._schedP = p;
      const r = rows[Math.min(N - 1, Math.max(0, Math.floor(p * N)))];
      cur.style.transform = `translateX(${(p * plotW).toFixed(1)}px)`;
      dot.setAttribute("cy", ys(r.soc));
      const kw = v => (v * 2).toFixed(1);
      read.textContent = `${new Date(r.t).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })} · ${String(r.period).replace("_", " ")} ${r.rate.toFixed(0)}c, sells ${r.fit.toFixed(0)}c · ${r.action} · battery ${Math.round(r.soc)}% · house ${kw(r.load)} kW · solar ${kw(r.pv)} kW · grid ${kw(r.grid)} kW`;
      scrub.value = Math.round(p * 1000);
      this._clockShow(Math.min(N - 1, Math.max(0, Math.floor(p * N))));
    };
    cancelAnimationFrame(this._schedRaf); this._schedRaf = 0;
    show(this._schedP == null ? (Date.now() - Date.parse(rows[0].t)) / (N * 1800000) : this._schedP);
    const stop = () => { cancelAnimationFrame(this._schedRaf); this._schedRaf = 0; btn.textContent = "▶ Play"; btn.setAttribute("aria-pressed", "false"); cur.style.transition = ""; };
    scrub.oninput = () => { if (this._schedRaf) stop(); show(scrub.value / 1000); };
    btn.onclick = () => {
      if (this._schedRaf) return stop();
      const reduce = globalThis.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
      let p = this._schedP == null || this._schedP > .985 ? 0 : this._schedP, last = 0;
      if (reduce) { // no sweep: step a slot at a time
        this._schedRaf = 1; btn.textContent = "❚❚ Pause"; btn.setAttribute("aria-pressed", "true");
        const id = setInterval(() => { p += 1 / N; if (p >= 1 || !this._schedRaf) { clearInterval(id); stop(); return; } show(p); }, 400);
        return;
      }
      btn.textContent = "❚❚ Pause"; btn.setAttribute("aria-pressed", "true");
      const tick = ts => {
        if (!box.isConnected || document.hidden) return stop();
        if (last) p += (ts - last) / 16000; last = ts;
        if (p >= 1) { show(1); return stop(); }
        show(p); this._schedRaf = requestAnimationFrame(tick);
      };
      this._schedRaf = requestAnimationFrame(tick);
    };
  }
  _wirePlan() {
    this._wireSched();
    if (!this._face() && this._score === undefined) this._loadScore();
    if (!this._face() && this._evid === undefined) this._loadEvidence();
    if (this._face()) return;
    this._root.querySelectorAll("[data-optplan]").forEach(i => i.onchange = () => this._saveOpts({ autopilot_planner: i.checked }, "#plan-msg"));
    this._root.querySelectorAll("[data-optmpc]").forEach(i => i.onchange = () => this._saveOpts({ mpc_enabled: i.checked }, "#plan-msg"));
    const act = async action => { try { await this._hass.callWS({ type: "hearth/action", action }); } catch (e) { /* shown next load */ } this._load(); };
    const t = this._root.querySelector("#ap-topup"), x = this._root.querySelector("#ap-export");
    if (t) t.onclick = () => act("autopilot_topup");
    if (x) x.onclick = () => act("autopilot_export");
  }

  // ---- HOME -----------------------------------------------------------
  _list(arr, fn, empty) { return arr.length ? arr.map(fn).join("") : `<div class="muted">${empty}</div>`; }
  _viewHouse() {
    const d = this._data, sec = d.security || { ok: true, issues: [] }, v = d.visitors || { log: [], parcels: 0, today: 0, spots: {}, cameras: [] };
    const wk = d.week || {}, hm = t => t.slice(5, 16).replace("T", " ");
    const cams = (v.cameras || []).map(c => `<div class="row"><span class="muted">${esc(c)}</span><span><input data-spot="${esc(c)}" value="${esc((v.spots || {})[c] || "")}" placeholder="e.g. front porch" size="14"> <button class="ghost" data-savespot="${esc(c)}">Save</button></span></div>`).join("");
    return `<section class="grid">
      <div class="card"><h2>Security</h2>${sec.ok ? `<div class="big ok">All shut and locked</div>` : sec.issues.map(i => `<div class="row bad">${esc(i)}</div>`).join("")}
        <div class="row"><span class="muted">Read-only sweep</span><button id="seccheck">Check now</button></div><div class="muted" id="hmsg"></div></div>
      <div class="card"><h2>Visitors today: ${v.today} · parcels waiting: ${v.parcels}</h2>
        ${this._list(v.log.slice(0, 6), x => `<div class="row"><span>${esc(x.kind)}: ${esc(x.text)}</span><span class="muted">${hm(x.time)}</span></div>`, "No visitors yet.")}
        ${v.parcels ? `<div class="row"><span></span><button id="collected">Parcels collected</button></div>` : ""}
        ${cams ? `<h2 style="margin-top:12px">Camera spots</h2>${cams}` : ""}</div>
      <div class="card"><h2>House health</h2>${this._list(d.health, h => `<div class="row">${esc(h)}</div>`, `<span class="ok">All clear</span>`)}
        <div class="row"><span class="muted">Speech ${d.hushed ? "hushed" : "active"}</span><button id="hush">${d.hushed ? "Unhush" : "Hush 1h"}</button></div></div>
      ${this._houseExtras()}
      ${this._householdCards()}
      <div class="card w6"><h2>This week</h2>${this._list(Object.keys(wk).sort(), k => `<div class="row"><span class="muted">${esc(k.replace(/_/g, " "))}</span><b>${Number(wk[k]).toFixed(Number.isInteger(wk[k]) ? 0 : 1)}</b></div>`, "Nothing recorded yet.")}</div>
      <div class="card wide"><h2>Timeline</h2>${this._list((d.timeline || []).slice(0, 14), x => `<div class="row"><span>${esc(x.text)}</span><span class="muted">${esc(x.kind)} · ${hm(x.time)}</span></div>`, "No events yet.")}</div>
    </section>`;
  }
  _householdCards() {
    const h = this._data.household || {}, cards = [];
    const when = n => n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
    if ((h.bins || []).length) cards.push(`<div class="card"><h2>Bin day</h2>${h.bins_tomorrow ? `<div class="row warn"><b>${esc(h.bins_tomorrow)}</b></div>` : ""}
      ${h.bins.map(b => `<div class="row"><span>${esc(b.name)}</span><b>${when(b.days)}</b></div>`).join("")}</div>`);
    if ((h.safety || []).length) cards.push(`<div class="card"><h2>Leak, smoke &amp; CO</h2>
      ${h.safety.map(x => `<div class="row ${x.on ? "bad" : ""}"><span>${esc(x.name)}${x.name.toLowerCase().includes(x.kind.split(" ")[0]) ? "" : ` <span class="muted">${esc(x.kind)}</span>`}</span><b>${x.on ? "ALARM" : "OK"}</b></div>`).join("")}</div>`);
    if ((h.appliances || []).length) cards.push(`<div class="card"><h2>Appliances</h2>
      ${h.appliances.map(a => `<div class="row"><span>${esc(a.name)}</span><b${a.running ? ' class="ok"' : ""}>${esc(a.state)}</b></div>`).join("")}
      ${(h.events || []).map(e => `<div class="row muted"><span>${esc(e.text)}</span><span>${esc(e.time.slice(11, 16))}</span></div>`).join("")}</div>`);
    if ((h.loads || []).length) {
      const mx = Math.max(...h.loads.map(l => l.kw), 0.1);
      cards.push(`<div class="card"><h2>Big loads now</h2>${h.loads.map(l => `<div class="lrow"><span>${esc(l.name)}</span><i style="width:${Math.max(l.kw / mx * 100, 2)}%"></i><b>${l.kw >= 1 ? fx(l.kw, 2) + " kW" : Math.round(l.kw * 1000) + " W"}</b></div>`).join("")}</div>`);
    }
    return cards.join("");
  }
  async _act(msg, note) {
    try { const r = await this._hass.callWS({ type: "hearth/action", ...msg }); if (note) this._note = note(r.result); }
    catch (e) { this._note = "Failed: " + (e.message || e.code); }
    await this._load();
  }
  async _ws(msg) { try { await this._hass.callWS(msg); } catch (e) { this._note = "Failed: " + (e.message || e.code); } await this._load(); }
  _flash() { const m = this._root.querySelector("#hmsg"); if (m && this._note) { m.textContent = this._note; } this._note = null; }
  _wireHouse() {
    const r = this._root, click = (id, fn) => { const el = r.querySelector(id); if (el) el.onclick = fn; };
    click("#seccheck", () => this._act({ action: "security_check" }, x => x.text));
    click("#collected", () => this._act({ action: "parcels_collected" }));
    click("#hush", () => this._ws({ type: "hearth/hush", minutes: this._data.hushed ? 0 : 60 }));
    r.querySelectorAll("[data-savespot]").forEach(b => b.onclick = () => {
      const i = r.querySelector(`[data-spot="${b.dataset.savespot}"]`);
      this._act({ action: "set_spot", camera: b.dataset.savespot, spot: i.value.trim() }, () => "Saved");
    });
    this._flash();
  }

  // ---- ASSISTANT (memory, reminders, routines, tools) -------------------
  _viewAssistant() {
    const d = this._data, hm = t => t.slice(5, 16).replace("T", " ");
    const mem = this._list(d.memories.slice().reverse(), m => `<div class="mem"><span>${CAT_ICON[m.category] || "📌"}</span><span class="t">${esc(m.text)}</span><button class="ghost" data-del="${m.id}">✕</button></div>`, "Nothing remembered yet.");
    const rem = this._list(d.reminders, r => `<div class="row"><span>${esc(r.message)}</span><span class="muted">${new Date(r.at).toLocaleString([], { hour: "2-digit", minute: "2-digit", weekday: "short" })} <button class="ghost" data-cancel="reminder:${r.id}">✕</button></span></div>`, "No reminders.");
    const wat = this._list(d.watches, w => `<div class="row"><span>${esc(w.entity_id)}${w.to_state ? " → " + esc(w.to_state) : ""}</span><button class="ghost" data-cancel="watch:${w.id}">✕</button></div>`, "No watches.");
    const sug = this._list(d.suggestions || [], x => `<div class="mem"><span>💡</span><span class="t">${esc(x.text)}</span><button data-acc="${x.id}">Automate</button><button class="ghost" data-dis="${x.id}">✕</button></div>`, "No suggestions yet. Hearth learns from the entities you list under Configure.");
    const rout = this._list(d.routines || [], r => `<div class="row"><span>${esc(r.name)} <span class="muted">${r.schedule ? "at " + esc(r.schedule.at) + " " + esc(r.schedule.days) : r.on_state ? "when " + esc(r.on_state.entity_id) + " is " + esc(r.on_state.to) : "on demand"}</span></span>
      <span><button data-run="${esc(r.name)}">Run</button> <button class="ghost" data-delr="${esc(r.name)}">✕</button></span></div>`, "No routines. Ask the assistant to make one, or accept a suggestion.");
    const speech = this._list((d.speech || []).slice(0, 8), s => `<div class="row"><span>${esc(s.text)}</span><span class="muted">${s.time.slice(11, 16)} ${s.spoken ? "🔊" : "🔇 " + esc(s.reason || "")}</span></div>`, "Nothing said yet.");
    const sub = this._subOf("assistant"), cards = {
      memory: `<div class="card wide"><h2>Memory (${d.memories.length})</h2>
        <div class="row"><input id="mtext" placeholder="Something worth remembering" style="flex:1"><select id="mcat">${d.categories.map(c => `<option>${esc(c)}</option>`).join("")}</select><button id="madd">Add</button></div>${mem}</div>`,
      reminders: `<div class="card w6"><h2>Reminders</h2>${rem}</div><div class="card w6"><h2>Watches</h2>${wat}</div>`,
      routines: `<div class="card wide"><h2>Routines</h2>${rout}</div>`,
      suggestions: `<div class="card wide"><h2>Suggestions</h2>${sug}</div>`,
      tools: `<div class="card w6"><h2>Tools</h2>
        <div class="row"><span>Backup now (${(d.backups || []).length} saved)</span><button id="backup">Back up</button></div>
        <div class="row"><span>Weekly report</span><button id="weekly">Say it now</button></div>
        <div class="row"><span>Speech ${d.hushed ? "hushed" : "active"}</span><button id="hush">${d.hushed ? "Unhush" : "Hush 1h"}</button></div>
        <div class="muted" id="hmsg"></div></div>
      <div class="card w6"><h2>Recent speech</h2>${speech}</div>`,
    };
    return `<section class="grid">${this._chatCard()}</section>
      <nav class="subnav" style="margin-top:16px" aria-label="Assistant sections">${SUBS.assistant.map(([k, l]) => `<button data-sub="${k}" class="${sub === k ? "on" : ""}">${l}${k === "suggestions" && (d.suggestions || []).length ? ` <span class="cnt">${d.suggestions.length}</span>` : k === "reminders" && d.reminders.length ? ` <span class="cnt">${d.reminders.length}</span>` : ""}</button>`).join("")}</nav>
      <section class="grid">${cards[sub]}</section>`;
  }
  _wireAssistant() {
    const r = this._root, click = (id, fn) => { const el = r.querySelector(id); if (el) el.onclick = fn; };
    r.querySelectorAll("[data-del]").forEach(b => b.onclick = () => this._ws({ type: "hearth/memory_delete", target: b.dataset.del }));
    r.querySelectorAll("[data-cancel]").forEach(b => b.onclick = () => { const [kind, id] = b.dataset.cancel.split(":"); this._ws({ type: "hearth/cancel", kind, target: id }); });
    r.querySelectorAll("[data-acc]").forEach(b => b.onclick = () => this._act({ action: "accept_suggestion", target: b.dataset.acc }, () => "Routine created"));
    r.querySelectorAll("[data-dis]").forEach(b => b.onclick = () => this._act({ action: "dismiss_suggestion", target: b.dataset.dis }));
    r.querySelectorAll("[data-run]").forEach(b => b.onclick = () => this._act({ action: "run_routine", target: b.dataset.run }, () => "Ran " + b.dataset.run));
    r.querySelectorAll("[data-delr]").forEach(b => b.onclick = () => this._act({ action: "delete_routine", target: b.dataset.delr }));
    click("#backup", () => this._act({ action: "backup" }, x => "Saved " + String(x).split("/").pop()));
    click("#weekly", () => this._act({ action: "weekly_report" }, () => "Weekly report sent"));
    click("#hush", () => this._ws({ type: "hearth/hush", minutes: this._data.hushed ? 0 : 60 }));
    const add = () => { const t = r.querySelector("#mtext").value.trim(); if (t) this._ws({ type: "hearth/memory_add", text: t, category: r.querySelector("#mcat").value }); };
    click("#madd", add);
    const mt = r.querySelector("#mtext"); if (mt) mt.onkeydown = e => { if (e.key === "Enter") add(); };
    this._flash();
  }
}

/** Rate for an hour from a plan's bands (first match wins), else the default. */
function planRate(bands, def, h) {
  for (const b of bands || []) {
    const dayOk = !b.days || b.days === "all" || (b.days === "weekday") === !!h.biz;
    const inH = b.from <= b.to ? h.hour >= b.from && h.hour < b.to : h.hour >= b.from || h.hour < b.to;
    if (dayOk && inH) return b.rate;
  }
  return def;
}
/** Sankey of today's energy: sources on the left (solar, battery, grid), destinations on the right (house, EV, battery, grid). */
let _skid = 0;
function sankeySvg(o, compact = false) {
  const S = [["solar", "Solar", C.solar, "sun"], ["batt", "Battery", C.batt, "battery"], ["grid", "Grid", C.grid, "grid"]];
  const T = [["home", "House", C.home, "home"], ["ev", "EV", C.ev, "car"], ["batt", "Battery", C.batt, "battery"], ["grid", "Grid", C.grid, "grid"]];
  const L = [["solar", "home", o.s2h], ["solar", "ev", o.s2e], ["solar", "batt", o.s2b], ["solar", "grid", o.s2g], ["batt", "home", o.b2h], ["batt", "ev", o.b2e], ["batt", "grid", o.b2g], ["grid", "home", o.g2h], ["grid", "ev", o.g2e], ["grid", "batt", o.g2b]].filter(l => l[2] > 0.05);
  const tot = L.reduce((a, l) => a + l[2], 0);
  if (tot < 0.05) return '<div class="muted">No energy recorded yet today.</div>';
  const out = id => L.filter(l => l[0] === id).reduce((a, l) => a + l[2], 0), inn = id => L.filter(l => l[1] === id).reduce((a, l) => a + l[2], 0);
  const W = compact ? 400 : 640, H = compact ? 320 : 300, gap = 18, nw = compact ? 10 : 12, x0 = compact ? 96 : 150, x1 = W - x0, uid = "sk" + (++_skid);
  const left = S.filter(n => out(n[0]) > 0.05), right = T.filter(n => inn(n[0]) > 0.05);
  const k = Math.min((H - 16 - gap * (left.length - 1)) / tot, (H - 16 - gap * (right.length - 1)) / tot);
  const place = (arr, f) => { const used = arr.reduce((a, n) => a + Math.max(f(n[0]) * k, 4), 0) + gap * (arr.length - 1); let y = (H - used) / 2; const p = {}; arr.forEach(n => { const h = Math.max(f(n[0]) * k, 4); p[n[0]] = { y, h, off: 0, v: f(n[0]) }; y += h + gap; }); return p; };
  const lp = place(left, out), rp = place(right, inn), col = id => (S.find(n => n[0] === id) || T.find(n => n[0] === id))[2];
  const defs = [], ribs = L.map(([a, b, v], i) => {
    const w = v * k, s = lp[a], t = rp[b], sy = s.y + s.off, ty = t.y + t.off, xm = (x0 + x1) / 2; s.off += w; t.off += w;
    defs.push(`<linearGradient id="${uid}g${i}" x1="0" x2="1"><stop offset="0" stop-color="${col(a)}"/><stop offset="1" stop-color="${col(b)}"/></linearGradient>`);
    const lab = w >= 16 ? `<text x="${xm}" y="${(sy + ty) / 2 + w / 2 + 4}" text-anchor="middle" class="skv">${fx(v, 1)}</text>` : "";
    return `<g class="rib" data-a="${a}" data-b="${b}"><path d="M${x0} ${sy.toFixed(1)}C${xm} ${sy.toFixed(1)} ${xm} ${ty.toFixed(1)} ${x1} ${ty.toFixed(1)}L${x1} ${(ty + w).toFixed(1)}C${xm} ${(ty + w).toFixed(1)} ${xm} ${(sy + w).toFixed(1)} ${x0} ${(sy + w).toFixed(1)}Z" fill="url(#${uid}g${i})"><title>${a === "batt" ? "Battery" : a[0].toUpperCase() + a.slice(1)} → ${b === "home" ? "House" : b === "ev" ? "EV" : b === "batt" ? "Battery" : "Grid"}: ${fx(v, 1)} kWh (${Math.round(v / tot * 100)}%)</title></path>${lab}</g>`;
  }).join("");
  const node = (n, p, isLeft) => {
    const [id, name, c, ic] = n, x = isLeft ? x0 - nw : x1, tx = isLeft ? x0 - nw - (compact ? 6 : 12) : x1 + nw + (compact ? 6 : 12), a = isLeft ? "end" : "start", cy = p.y + p.h / 2, ix = isLeft ? tx - 18 : tx;
    return `<g class="sknode" data-n="${id}" data-side="${isLeft ? "l" : "r"}"><rect x="${x}" y="${p.y}" width="${nw}" height="${p.h}" rx="5" fill="${c}"/>
      ${compact ? "" : `<g transform="translate(${ix} ${cy - 22}) scale(.75)" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[ic]}</g>`}
      <text x="${compact ? tx : isLeft ? tx - 24 : tx + 24}" y="${cy - 8}" text-anchor="${a}" class="sk1">${name}</text>
      <text x="${tx}" y="${cy + 10}" text-anchor="${a}" class="sk2">${fx(p.v, 1)} kWh${compact ? "" : ` · ${Math.round(p.v / tot * 100)}%`}</text></g>`;
  };
  const solar = out("solar"), kept = o.s2h + o.s2e + o.s2b, ev = inn("ev"), evGreen = o.s2e + o.b2e, houseIn = inn("home") + ev, fromGrid = o.g2h + o.g2e;
  const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="sankey" role="img" aria-label="Today's energy flows"><defs>${defs.join("")}</defs>${ribs}${left.map(n => node(n, lp[n[0]], true)).join("")}${right.map(n => node(n, rp[n[0]], false)).join("")}</svg>
    <div class="skstats">${stat(solar > 0.05 ? Math.round(kept / solar * 100) + "%" : "–", "of solar kept at home")}${stat(houseIn > 0.05 ? Math.round((1 - fromGrid / houseIn) * 100) + "%" : "–", "self-sufficient")}
      ${ev > 0.05 ? stat(Math.round(evGreen / ev * 100) + "%", `EV from solar and battery (${fx(ev, 1)} kWh)`) : ""}${stat(fx(o.s2g + o.b2g, 1) + " kWh", "sold to the grid")}</div>`;
}
function wireSankey(root) {
  root.querySelectorAll(".sankey").forEach(svg => {
    const nodes = svg.querySelectorAll(".sknode"), ribs = svg.querySelectorAll(".rib");
    const clear = () => { ribs.forEach(r => r.classList.remove("dim", "hi")); };
    nodes.forEach(n => {
      n.onmouseenter = () => { const id = n.dataset.n, side = n.dataset.side; ribs.forEach(r => { const on = side === "l" ? r.dataset.a === id : r.dataset.b === id; r.classList.toggle("hi", on); r.classList.toggle("dim", !on); }); };
      n.onmouseleave = clear;
    });
    ribs.forEach(r => { r.onmouseenter = () => ribs.forEach(x => { x.classList.toggle("hi", x === r); x.classList.toggle("dim", x !== r); }); r.onmouseleave = clear; });
  });
}

// ---- generic charts ------------------------------------------------------
function lineChart(series, o = {}) {
  const W = o.w || 520, H = o.h || 200, L = 40, R = 12, T = 10, B = 22;
  const all = series.flatMap(s => s.data.filter(v => v != null && !Number.isNaN(v)));
  if (!all.length) return `<div class="muted" style="padding:20px">No data yet.</div>`;
  const lo = o.min ?? Math.min(0, ...all), hi = o.max ?? (Math.max(...all, 1) * 1.08), n = series[0].data.length;
  const x = i => L + (i / Math.max(n - 1, 1)) * (W - L - R), y = v => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  let g = "";
  for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" opacity=".1"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end" class="ax">${Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1)}</text>`; }
  let lab = "";
  if (o.labels) { const st = Math.max(1, Math.ceil(n / 8)); o.labels.forEach((t, i) => { if (i % st === 0) lab += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" class="ax">${esc(t)}</text>`; }); }
  else if (o.start) for (let k = 0; k <= 6; k++) { const t = new Date(o.start.getTime() + (o.end - o.start) * k / 6); lab += `<text x="${x(k / 6 * (n - 1))}" y="${H - 6}" text-anchor="middle" class="ax">${o.days ? t.toLocaleDateString([], { weekday: "short" }) : t.getHours() + ":00"}</text>`; }
  const path = (d, step) => d.map((v, i) => v == null || Number.isNaN(v) ? "" : (i && d[i - 1] != null && !Number.isNaN(d[i - 1]) ? (step ? `H${x(i).toFixed(1)}V` : "L") : "M") + (step && i && d[i - 1] != null ? y(v).toFixed(1) : x(i).toFixed(1) + " " + y(v).toFixed(1))).join("");
  const body = series.map(s => {
    const d = path(s.data, o.step);
    const area = s.area ? `<path d="${d} L${x(n - 1)} ${y(Math.max(lo, 0))} L${x(0)} ${y(Math.max(lo, 0))} Z" fill="${s.color}" opacity=".16"/>` : "";
    return area + `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`;
  }).join("");
  return `<div class="chart" style="height:${H}px"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${g}${lab}${body}</svg></div>${legend(series)}`;
}
function legend(series) { return `<div class="lg">${series.map(s => `<span><b style="color:${s.color}">■</b> ${esc(s.name)}</span>`).join("")}</div>`; }
function barChart(days, series, o = {}) {
  const W = o.w || 520, H = o.h || 200, L = 40, R = 12, T = 10, B = 22, n = days.length;
  if (!n) return `<div class="muted" style="padding:20px">No data yet.</div>`;
  const hi = Math.max(...series.flatMap(s => s.data.map(v => v || 0)), 1) * 1.1, gw = (W - L - R) / n, bw = gw / (series.length + 1), every = o.every || Math.ceil(n / 14), dec = o.dec ?? 1, unit = o.unit || "";
  const y = v => T + (1 - v / hi) * (H - T - B);
  let g = "";
  for (let k = 0; k <= 4; k++) { const v = hi * k / 4; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" opacity=".1"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end" class="ax">${v.toFixed(hi >= 10 ? 0 : 1)}</text>`; }
  const bars = days.map((d, i) => series.map((s, j) => { const v = s.data[i] || 0; return `<rect x="${L + i * gw + bw / 2 + j * bw}" y="${y(v)}" width="${bw - 1}" height="${H - B - y(v)}" rx="2" fill="${s.color}"><title>${d}: ${s.name} ${unit}${v.toFixed(dec)}</title></rect>`; }).join("")
    + (i % every === 0 ? `<text x="${L + i * gw + gw / 2}" y="${H - 6}" text-anchor="middle" class="ax">${d}</text>` : "")).join("");
  return `<div class="chart" style="height:${H}px"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${g}${bars}</svg></div>${legend(series)}`;
}

// ---- battery visuals: home battery tower and car, optional PNG overrides --------
const levelColor = p => (p === null ? "#757575" : p < 20 ? C.peak : p < 40 ? C.off_peak : C.shoulder);
// Drop transparent PNGs here to replace the drawings: /config/www/hearth/<name>.png
const BIMG = { house: "", ev: "" }; // photos from Settings; empty = the drawing
const CAR_BODY = "M26 132C20 126 18 106 21 94C24 86 38 80 62 72C100 52 142 26 192 18C222 14 262 14 294 22C324 30 348 58 364 72C382 78 410 86 420 98C426 106 426 120 422 132L416 140L34 140Z";
const CAR_GLASS = "M348 70C332 44 312 33 288 27L196 26C160 30 120 52 88 70Z";
function carSvg(k) {
  const wheel = x => `<circle cx="${x}" cy="116" r="40" style="fill:var(--card-background-color,#222)"/><circle cx="${x}" cy="116" r="34" fill="#17181a"/><circle cx="${x}" cy="116" r="34" fill="none" stroke="#444" stroke-width="2"/>
      <g class="spin" style="transform-origin:${x}px 116px">${Array.from({ length: 10 }, (_, i) => { const a = i * 36 * Math.PI / 180; return `<line x1="${x + 7 * Math.cos(a)}" y1="${116 + 7 * Math.sin(a)}" x2="${x + 26 * Math.cos(a)}" y2="${116 + 26 * Math.sin(a)}" stroke="#bdbdbd" stroke-width="${i % 2 ? 2 : 4}" stroke-linecap="round"/>`; }).join("")}</g>
      <circle cx="${x}" cy="116" r="27" fill="none" stroke="#e0e0e0" stroke-width="3"/><circle cx="${x}" cy="116" r="6" fill="#9e9e9e"/>`;
  return `<svg viewBox="0 0 440 170" class="battsvg car">
    <defs><clipPath id="cb-${k}"><path d="${CAR_BODY}"/></clipPath><clipPath id="cf-${k}"><rect class="fclip" x="18" y="8" width="0" height="140"/></clipPath>
      <linearGradient id="cg-${k}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
      <linearGradient id="cs-${k}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <linearGradient id="gl-${k}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#cfe8ff" stop-opacity=".55"/><stop offset="1" stop-color="#1b2a38" stop-opacity=".85"/></linearGradient></defs>
    <ellipse class="cglow" cx="222" cy="156" rx="190" ry="11"/>
    <line class="cflow" x1="0" x2="215" y1="160" y2="160" stroke-width="3" stroke-dasharray="6 10" stroke-linecap="round"/>
    <g clip-path="url(#cb-${k})"><path d="${CAR_BODY}" fill="currentColor" opacity=".13"/>
      <rect class="bfill" x="18" y="8" width="0" height="140"/><rect class="bfill" style="fill:url(#cg-${k})" x="18" y="8" width="0" height="140"/>
      <g clip-path="url(#cf-${k})"><rect class="bsheen" x="-90" y="8" width="90" height="140" fill="url(#cs-${k})"/></g></g>
    <path d="${CAR_GLASS}" fill="url(#gl-${k})"/><line x1="214" x2="214" y1="26" y2="70" stroke="currentColor" stroke-opacity=".5" stroke-width="3"/>
    <path d="M26 132C20 126 18 106 21 94C24 86 38 80 62 72C100 52 142 26 192 18C222 14 262 14 294 22C324 30 348 58 364 72C382 78 410 86 420 98C426 106 426 120 422 132L416 140L34 140Z" fill="none" stroke="currentColor" stroke-width="3" opacity=".65" stroke-linejoin="round"/>
    <path d="M214 70C212 90 212 112 214 128M302 70C300 90 300 112 302 128" fill="none" stroke="currentColor" stroke-opacity=".4" stroke-width="2"/>
    <path d="M196 84h14M284 84h14" stroke="currentColor" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"/>
    <path d="M356 70l16 2c3 1 3 5-1 6l-14 1z" fill="currentColor" opacity=".55"/>
    <path d="M60 134L360 134" stroke="currentColor" stroke-opacity=".35" stroke-width="3"/>
    <path class="clamp" d="M396 92C406 94 414 98 420 104L418 108C410 104 402 101 392 100Z" fill="#fff59d"/>
    <path class="ctail" d="M21 94C22 90 26 88 30 86L40 84L40 90L26 98Z" fill="#ef5350"/>
    <circle cx="62" cy="100" r="5" style="fill:var(--card-background-color,#222)" stroke="currentColor" stroke-opacity=".8"/><path class="cbolt" d="M63 94l-5 8h4l-2 7 6-9h-4z" fill="#fff59d"/>
    <g class="wheels">${wheel(105)}${wheel(372)}</g><g class="bmarks"></g></svg>`;
}
function towerSvg(k) {
  const mods = Array.from({ length: 5 }, (_, i) => `<rect x="36" y="${17 + i * 41}" width="108" height="3" style="fill:var(--card-background-color,#222)"/>`).join("");
  const wave = "M-40 0" + Array.from({ length: 12 }, () => " q10 -6 20 0 t20 0").join("");
  return `<svg viewBox="0 0 190 240" class="battsvg tower">
    <defs><clipPath id="tb-${k}"><rect x="36" y="14" width="108" height="206" rx="10"/></clipPath>
      <linearGradient id="tg-${k}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".35" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>
    <rect x="30" y="224" width="120" height="8" rx="3" fill="currentColor" opacity=".35"/>
    <g clip-path="url(#tb-${k})"><rect x="36" y="14" width="108" height="206" fill="currentColor" opacity=".08"/>
      <g class="twrap"><g class="twaveg"><path class="bfill twv" d="${wave} V260 H-40Z"/></g></g>
      <rect class="bfill tfl" x="36" y="220" width="108" height="0"/>${mods}
      <rect x="36" y="14" width="108" height="206" fill="url(#tg-${k})"/></g>
    <rect x="30" y="8" width="120" height="216" rx="14" fill="none" stroke="currentColor" stroke-width="3" opacity=".6"/>
    <rect x="48" y="22" width="40" height="7" rx="3" fill="currentColor" opacity=".28"/><circle class="tled" cx="126" cy="26" r="4"/>
    <g class="tflow tdn">${[0, 1, 2].map(i => `<path class="tch" style="animation-delay:${-i * 0.55}s" d="M164 191 l8 9 l8 -9" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}</g>
    <g class="tflow tup">${[0, 1, 2].map(i => `<path class="tch" style="animation-delay:${-i * 0.55}s" d="M164 200 l8 -9 l8 9" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}</g>
    <g class="bmarks"></g></svg>`;
}
function towerLevel(el, p, col) {
  const h = 206 * p / 100, y = 220 - h;
  el.querySelectorAll(".twv,.tfl").forEach(r => { r.style.fill = col; });
  const tf = el.querySelector(".tfl"); tf.style.y = y + "px"; tf.style.height = h + "px";
  el.querySelector(".twrap").style.transform = `translateY(${y + 2}px)`;
}
// Battery % chip and plug badge laid over the car photo
function carOverlay() {
  return `<div class="csoc"><span class="cbat"><i></i></span><b>–</b></div>
    <div class="cplug" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2v5M15 2v5M6 7h12v3a6 6 0 0 1-12 0zM12 16v6"/></svg><span></span></div>`;
}
function carOverlaySet(root, pct, plugged, charging) {
  const p = pct === null || pct === undefined ? null : Math.max(0, Math.min(pct, 100)), col = levelColor(p);
  root.querySelectorAll(".csoc").forEach(e => { e.style.setProperty("--p", p ?? 0); e.style.setProperty("--lc", col); e.querySelector("b").textContent = p === null ? "–" : Math.round(p) + "%"; });
  root.querySelectorAll(".cplug").forEach(e => {
    const on = !!(plugged || charging); e.hidden = !on; e.classList.toggle("chg", !!charging);
    e.querySelector("span").textContent = charging ? "Charging" : "Plugged in";
  });
}
function battHTML(key, label) {
  return `<div class="batt ${key === "ev" ? "carw" : "towerw"}" data-b="${key}">
    <div class="bstage">${key === "ev" ? carSvg(key) : towerSvg(key)}
      <div class="bimg" hidden><img alt=""><div class="bfl"></div><div class="bimk"></div>${key === "ev" ? carOverlay() : ""}</div></div>
    ${key === "ev" ? `<div class="bbar" hidden><i></i><span class="bmk"></span></div>` : ""}
    <div class="battmeta"><span class="bbig"></span><b>${esc(label)}</b><span class="muted bsub"></span></div></div>`;
}
function cutout(im) {
  try {
    const W = Math.min(im.naturalWidth, 720), H = Math.round(im.naturalHeight * W / im.naturalWidth);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const cx = cv.getContext("2d", { willReadFrequently: true }); cx.drawImage(im, 0, 0, W, H);
    const img = cx.getImageData(0, 0, W, H), d = img.data;
    if (d[3] < 200 || d[(W - 1) * 4 + 3] < 200) return null; // already transparent
    const px = (x, y) => (y * W + x) * 4, corners = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].map(([x, y]) => [d[px(x, y)], d[px(x, y) + 1], d[px(x, y) + 2]]);
    const ref = [0, 1, 2].map(c => corners.reduce((a, k) => a + k[c], 0) / 4), tol = 46, seen = new Uint8Array(W * H), q = [];
    const near = i => { const j = i * 4; return Math.hypot(d[j] - ref[0], d[j + 1] - ref[1], d[j + 2] - ref[2]) < tol; };
    const push = i => { if (!seen[i] && near(i)) { seen[i] = 1; q.push(i); } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (q.length) { const i = q.pop(), x = i % W, y = (i / W) | 0; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (y > 0) push(i - W); if (y < H - 1) push(i + W); }
    let n = 0; for (let i = 0; i < seen.length; i++) if (seen[i]) { d[i * 4 + 3] = 0; n++; }
    const frac = n / seen.length; if (frac < 0.15 || frac > 0.92) return null;
    cx.putImageData(img, 0, 0); return cv.toDataURL("image/png");
  } catch (e) { return null; }
}
function battImg(root) {
  if (root._img !== undefined) return;
  root._img = "pending";
  const key = root.dataset.b, im = new Image();
  im.onload = () => {
    root._img = "ok";
    const wrap = root.querySelector(".bimg"), pic = wrap && wrap.querySelector("img");
    if (!wrap || !pic) return;
    const plain = key === "ev", src = plain ? BIMG.ev : (cutout(im) || BIMG[key]);
    pic.src = src; wrap.style.setProperty("--m", `url("${src}")`);
    wrap.hidden = false; root.querySelector(".battsvg").style.display = "none"; root.classList.add("photo");
    if (plain) { root._img = "plain"; wrap.classList.add("plain"); root.querySelector(".bbar").hidden = false; }
    if (root._last) battSet(root, root._last);
  };
  im.onerror = () => { root._img = "no"; };
  if (!BIMG[key]) { root._img = "no"; return; }
  im.src = BIMG[key];
}
function battSet(root, o) {
  if (!root) return;
  root._last = o; battImg(root);
  const pct = o.pct === null || o.pct === undefined ? null : Math.max(0, Math.min(o.pct, 100)), p = pct ?? 0, col = levelColor(pct), ev = root.dataset.b === "ev";
  root.classList.toggle("plug", !!(o.plugged || o.charging)); root.classList.toggle("chg", !!o.charging); root.classList.toggle("dis", !!o.discharging); root.style.setProperty("--bc", col);
  root.querySelector(".bbig").textContent = pct === null ? "–" : Math.round(pct) + "%";
  root.querySelector(".bsub").textContent = o.sub || "";
  const marks = (o.marks || []).filter(m => m.pct !== null && m.pct !== undefined);
  if (root._img === "plain") {
    const bar = root.querySelector(".bbar");
    bar.querySelector("i").style.width = p + "%"; carOverlaySet(root, pct, o.plugged, o.charging);
    bar.querySelector(".bmk").innerHTML = marks.map(m => `<u title="${esc(m.label)} ${Math.round(m.pct)}%" style="left:${m.pct}%;background:${m.color}"></u>`).join("");
    return;
  }
  if (root._img === "ok") {
    const wrap = root.querySelector(".bimg");
    wrap.style.setProperty(ev ? "--r" : "--t", (100 - p) + "%");
    root.querySelector(".bimk").innerHTML = marks.map(m => `<i title="${esc(m.label)} ${Math.round(m.pct)}%" style="background:${m.color};${ev ? `left:${m.pct}%;top:0;bottom:0;width:3px` : `bottom:${m.pct}%;left:0;right:0;height:3px`}"></i>`).join("");
    return;
  }
  root.querySelectorAll(".bfill").forEach((r, i) => { if (!i || r.classList.contains("twv") || r.classList.contains("tfl")) r.style.fill = col; });
  if (ev) {
    const w = 406 * p / 100;
    root.querySelectorAll(".bfill").forEach(r => { r.style.width = w + "px"; }); root.querySelector(".fclip").style.width = w + "px";
    root.querySelector(".bmarks").innerHTML = marks.map(m => { const x = 18 + 406 * m.pct / 100; return `<g><title>${esc(m.label)} ${Math.round(m.pct)}%</title><line x1="${x}" x2="${x}" y1="8" y2="148" stroke="${m.color}" stroke-width="3" stroke-dasharray="5 3"/><circle cx="${x}" cy="8" r="4" fill="${m.color}"/></g>`; }).join("");
  } else {
    towerLevel(root, p, col); const y = 220 - 206 * p / 100;
    root.querySelector(".bmarks").innerHTML = marks.map(m => { const my = 220 - 206 * m.pct / 100; return `<g><title>${esc(m.label)} ${Math.round(m.pct)}%</title><line x1="26" x2="154" y1="${my}" y2="${my}" stroke="${m.color}" stroke-width="3" stroke-dasharray="5 3"/><circle cx="26" cy="${my}" r="4" fill="${m.color}"/></g>`; }).join("");
  }
}

// ---- SVG pieces ---------------------------------------------------------
function gauge(pct, label, color, sub) {
  const r = 46, c = 2 * Math.PI * r, p = pct === null ? 0 : Math.max(0, Math.min(pct, 100)) / 100;
  return `<div class="gauge"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="${r}" fill="none" stroke="currentColor" opacity=".12" stroke-width="10"/>
    <circle cx="60" cy="60" r="${r}" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round"
      stroke-dasharray="${c * p} ${c}" transform="rotate(-90 60 60)"/>
    <text x="60" y="64" text-anchor="middle" class="gv">${pct === null ? "–" : Math.round(pct) + "%"}</text></svg>
    <b>${label}</b><span class="muted">${esc(sub)}</span></div>`;
}

/** Live power flow: five tiles joined by animated links (dots travel in the direction of the energy). */
function flowSvg(f, o = {}) {
  const cp = !!o.compact, W = cp ? 400 : 560, side = cp ? 58 : 84;
  const P = { solar: [W / 2, 52], grid: [side, 164], home: [W / 2, 164], batt: [W - side, 164], ev: [W / 2, 276] };
  const sz = big => [big ? (cp ? 124 : 136) : (cp ? 96 : 112), big ? 96 : 76];
  const node = (k, label, kw, color, ic, big) => {
    const [cx, cy] = P[k], [w, h] = sz(big), on = Math.abs(kw) >= 0.05;
    return `<g class="node ${on ? "act" : ""}" style="--nc:${color}"><rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="24" class="nbg"/>
      <g transform="translate(${cx - 12} ${cy - h / 2 + 9})" class="nic" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[ic]}</g>
      <text x="${cx}" y="${cy + (big ? 14 : 11)}" text-anchor="middle" class="nval${big ? " big" : ""}">${fx(Math.abs(kw))}<tspan class="nu"> kW</tspan></text>
      <text x="${cx}" y="${cy + h / 2 - 9}" text-anchor="middle" class="nlab">${esc(label)}</text></g>`;
  };
  const link = (a, b, kw, color) => {
    const [[x1, y1], [x2, y2]] = [a, b], base = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk"/>`;
    if (Math.abs(kw) < 0.05) return base;
    const rev = kw < 0, w = Math.round(Math.min(3 + Math.abs(kw) * 0.7, 8) * 2) / 2, dur = Math.round(Math.max(0.6, 2.4 - Math.abs(kw) * 0.16) * 10) / 10;
    const [sx, sy, ex, ey] = rev ? [x2, y2, x1, y1] : [x1, y1, x2, y2];
    return base + `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="0.1 14" class="flow" style="animation-duration:${dur}s"/>`;
  };
  const [sw] = sz(false), [hw] = sz(true), hx = P.home[0];
  const soc = o.soc === null || o.soc === undefined ? "" : ` · ${Math.round(o.soc)}%`;
  return `<svg viewBox="0 0 ${W} 330" class="flowsvg" role="img" aria-label="Live power flow">
    ${link([hx, 90], [hx, 116], f.pv, C.solar)}${link([side + sw / 2, 164], [hx - hw / 2, 164], f.grid, C.grid)}${link([hx + hw / 2, 164], [W - side - sw / 2, 164], f.batt, C.batt)}${link([hx, 212], [hx, 238], f.ev, C.ev)}
    ${node("solar", "Solar", f.pv, C.solar, "sun")}${node("grid", f.grid > 0.05 ? "Importing" : f.grid < -0.05 ? "Exporting" : "Grid", f.grid, C.grid, "grid")}
    ${node("batt", (f.batt > 0.05 ? "Charging" : f.batt < -0.05 ? "Discharging" : "Battery") + soc, f.batt, C.batt, "battery")}
    ${node("ev", "EV", f.ev, C.ev, "car")}${node("home", "Home", f.home, C.home, "home", true)}</svg>`;
}

/** Half-circle battery gauge with reserve marker. */
function arcGauge(pct, o) {
  const R = 100, cx = 130, cy = 120, len = Math.PI * R, p = pct === null || pct === undefined ? 0 : Math.max(0, Math.min(pct, 100)) / 100;
  const d = `M${cx - R} ${cy} A${R} ${R} 0 0 1 ${cx + R} ${cy}`;
  const ticks = (o.marks || []).filter(m => m.pct !== null && m.pct !== undefined).map(m => {
    const a = Math.PI * (1 - m.pct / 100), c = Math.cos(a), s = Math.sin(a);
    return `<line x1="${(cx + (R - 17) * c).toFixed(1)}" y1="${(cy - (R - 17) * s).toFixed(1)}" x2="${(cx + (R + 17) * c).toFixed(1)}" y2="${(cy - (R + 17) * s).toFixed(1)}" stroke="${m.color}" stroke-width="3" stroke-linecap="round"><title>${esc(m.label)} ${Math.round(m.pct)}%</title></line>`;
  }).join("");
  return `<svg viewBox="0 0 260 150" class="arc" role="img" aria-label="Battery ${pct === null ? "unknown" : Math.round(pct) + " percent"}">
    <path d="${d}" fill="none" class="atrack" stroke-width="22" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="${o.color}" stroke-width="22" stroke-linecap="round" stroke-dasharray="${(len * p).toFixed(1)} ${len.toFixed(1)}"/>
    ${ticks}
    <text x="130" y="62" text-anchor="middle" class="astate">${esc(o.state)}</text>
    <text x="130" y="112" text-anchor="middle" class="abig">${pct === null || pct === undefined ? "–" : Math.round(pct)}<tspan class="apc">%</tspan></text></svg>
    <div class="asub">${esc(o.sub || "")}</div>`;
}

/** Tonight's battery budget: house until the cheap window, export still needed for the supply charge, spare. */
function budgetBar(b) {
  if (!b || b.hours === 0) return "";
  const need = b.house + b.supply, tot = Math.max(b.usable, need, 0.1), pct = v => Math.max(v / tot * 100, 0);
  const spare = Math.max(b.spare, 0), short = Math.max(-b.spare, 0);
  return `<div class="bud ${b.ok ? "" : "short"}"><div class="budh"><b>Tonight</b><span>${b.ok ? `${fx(spare, 0)} kWh spare` : `${fx(short, 0)} kWh short`}</span></div>
    <div class="budbar"><i style="width:${pct(Math.min(b.house, b.usable))}%;background:${C.home}" title="House until ${b.until}: ${fx(b.house, 1)} kWh"></i>${b.supply ? `<i style="width:${pct(Math.min(b.supply, Math.max(b.usable - b.house, 0)))}%;background:${C.shoulder}" title="Export for the supply charge: ${fx(b.supply, 1)} kWh"></i>` : ""}${spare ? `<i style="width:${pct(spare)}%;background:var(--surface3)" title="Spare: ${fx(spare, 1)} kWh"></i>` : ""}${short ? `<i class="sh" style="width:${pct(short)}%" title="Short: ${fx(short, 1)} kWh"></i>` : ""}</div>
    <div class="budl"><span><i style="background:${C.home}"></i>House to ${b.until} ${fx(b.house, 0)}</span>${b.supply ? `<span><i style="background:${C.shoulder}"></i>Supply export ${fx(b.supply, 0)}</span>` : ""}<span>of ${fx(b.usable, 0)} kWh usable</span></div></div>`;
}
/** Three vertical pill bars: generated so far, today's forecast, tomorrow's forecast, with the low-solar line. */
function solarBars(gen, fc, tom, low, day) {
  const mx = Math.max(gen || 0, fc || 0, tom || 0, low || 0, 1) * 1.12, h = v => (v === null || v === undefined ? 0 : Math.min(v / mx, 1) * 100);
  const col = [C.solar, "var(--o)", "color-mix(in srgb,var(--o) 45%,var(--surface3))"], vals = [gen, fc, tom], lab = ["So far", "Forecast", "Tomorrow"];
  const dc = day === "low" ? C.peak : C.shoulder;
  return `<div class="vbs"><div class="vtr">${vals.map((v, i) => `<div class="vbt"><i style="height:${h(v)}%;background:${col[i]}"></i></div>`).join("")}
      ${low ? `<u class="vline" style="bottom:${h(low)}%"><span>low-solar ${fx(low, 0)}</span></u>` : ""}</div>
    <div class="vlab">${vals.map((v, i) => `<div><b>${v === null || v === undefined ? "–" : fx(v, 0)}<small> kWh</small></b><span>${lab[i]}</span></div>`).join("")}</div>
    <div class="vsub"><span class="dot" style="background:${dc}"></span>${esc(day || "–")} solar day</div></div>`;
}

/** One rounded bar split into solar used on site, sent to the grid and drawn from the grid. */
function mixBar(self, exp, imp) {
  const tot = self + exp + imp;
  if (tot < 0.05) return `<div class="muted">No energy recorded yet today.</div>`;
  const seg = [["Solar used at home", self, C.solar], ["Sent to grid", exp, C.shoulder], ["Bought from grid", imp, C.grid]];
  return `<div class="mixbar">${seg.map(([n, v, c]) => `<i style="flex:${Math.max(v, 0.001)};background:${c}" title="${n} ${fx(v, 1)} kWh"></i>`).join("")}</div>
    <div class="mixleg">${seg.map(([n, v, c]) => `<div><span class="dot" style="background:${c}"></span><span class="mn">${n}</span><b>${fx(v, 1)}<small> kWh</small></b><span class="muted">${Math.round(v / tot * 100)}%</span></div>`).join("")}</div>`;
}

/** Gauge of today's solar surplus (left, green) or shortfall (right, amber to red). */
function shortGauge(v) {
  const lo = -20, hi = 30, pt = (deg, rr = 80) => { const a = (180 - deg) * Math.PI / 180; return [(100 + rr * Math.cos(a)).toFixed(1), (100 - rr * Math.sin(a)).toFixed(1)]; };
  const arc = (a, b) => { const [x1, y1] = pt(a), [x2, y2] = pt(b); return `M${x1} ${y1} A80 80 0 0 1 ${x2} ${y2}`; };
  const deg = x => 180 * (x - lo) / (hi - lo), rot = -90 + (v === null || v === undefined ? 0 : 180 * (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo));
  const msg = v === null || v === undefined ? "–" : v <= 0 ? `<b style="color:${C.shoulder}">${fx(-v, 1)} kWh surplus</b><span>no top-up needed</span>` : `<b style="color:${v > 10 ? C.peak : C.off_peak}">${fx(v, 1)} kWh short</b><span>grid top-up likely</span>`;
  return `<svg viewBox="0 0 200 118" class="fuel" role="img" aria-label="Solar shortfall gauge">
    <path d="${arc(0, deg(0))}" fill="none" stroke="${C.shoulder}" stroke-width="14" stroke-linecap="round"/><path d="${arc(deg(0) + 3, deg(10))}" fill="none" stroke="${C.off_peak}" stroke-width="14"/><path d="${arc(deg(10) + 3, 180)}" fill="none" stroke="${C.peak}" stroke-width="14" stroke-linecap="round"/>
    <g style="transform-origin:100px 100px;transform:rotate(${rot}deg);transition:transform 1s cubic-bezier(.3,1.4,.5,1)"><line x1="100" y1="100" x2="100" y2="36" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></g>
    <circle cx="100" cy="100" r="8" fill="currentColor"/></svg><div class="vsub shortmsg">${msg}</div>`;
}

const CSS = `
*,*:before,*:after{box-sizing:border-box}
:host{
  --o:#16A34A;--o-deep:#15803D;--y:#F59E0B;
  --bg:#F1F5F9;--surface:#FFFFFF;--surface2:#F1F5F9;--surface3:#E2E8F0;
  --text:#0F172A;--muted:#64748B;--line:rgba(15,23,42,.10);--nav:rgba(15,23,42,.05);
  --good:#15803D;--warn:#B45309;--bad:#DC2626;
  --shadow:0 1px 2px rgba(15,23,42,.05),0 10px 28px rgba(15,23,42,.06);
  --r-md:10px;--r-lg:14px;--r-pill:999px;
  --primary-text-color:var(--text);--secondary-text-color:var(--muted);--card-background-color:var(--surface);--primary-background-color:var(--bg);
  --divider-color:var(--line);--primary-color:var(--o-deep);--text-primary-color:#fff;
  display:block;position:relative;isolation:isolate;min-height:100%;padding:20px 24px 56px;color:var(--text);background:var(--bg);
  --ff:"Inter","SF Pro Text",ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font:15px/1.45 var(--ff);font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;
  color-scheme:light}
:host([bare]) header.top,:host([bare]) .bg{display:none}
:host([data-theme=dark]){
  --bg:#0A0E12;--surface:#121820;--surface2:#0F141B;--surface3:#1E293B;
  --text:#F8FAFC;--muted:#94A3B8;--line:rgba(148,163,184,.16);--nav:rgba(255,255,255,.05);
  --o:#4ADE80;--o-deep:#4ADE80;--good:#22C55E;--warn:#F59E0B;--bad:#EF4444;
  --shadow:0 1px 2px #0008,0 12px 30px #0007;--text-primary-color:#06240A;color-scheme:dark}
.bg{position:absolute;inset:0;z-index:-1;pointer-events:none;background:center 0/cover no-repeat;opacity:0;transition:opacity .8s;-webkit-mask-image:linear-gradient(#000,transparent 60%);mask-image:linear-gradient(#000,transparent 60%)}
.bg.on{opacity:.22}:host([data-theme=dark]) .bg.on{opacity:.12}
/* ---- looks (shared with the Home panel; Soft is the default above) ---- */
:host(:is([data-look=liquid],[data-look=aurora],[data-look=flat])){background:var(--stage,var(--bg));background-attachment:fixed}
:host([bare]:is([data-look=liquid],[data-look=aurora],[data-look=flat])){background:transparent}
:host([data-look=liquid]){--bg:#eef2f9;--surface:#ffffffb8;--surface2:#ffffff7a;--surface3:#3a52801c;--text:#161e2d;--muted:#566176;--line:#3a528024;--nav:#3a528012;--shadow:0 12px 32px #3a52802b,inset 0 1px 0 #fff;
  --stage:radial-gradient(60% 50% at 12% 8%,#c9dcff,transparent 70%),radial-gradient(50% 45% at 92% 14%,#ffd9ec,transparent 70%),radial-gradient(55% 50% at 80% 96%,#cdf3ea,transparent 70%),linear-gradient(180deg,#f6f8fd,#e9eef8)}
:host([data-look=liquid][data-theme=dark]){--bg:#070b16;--surface:#ffffff1c;--surface2:#ffffff0f;--surface3:#ffffff26;--text:#f3f6ff;--muted:#c9d1e6;--line:#ffffff2e;--nav:#ffffff14;--shadow:0 14px 36px #00000066,inset 0 1px 0 #ffffff40;
  --stage:radial-gradient(55% 45% at 14% 6%,#1f3578,transparent 70%),radial-gradient(50% 45% at 90% 12%,#4a2266,transparent 70%),radial-gradient(60% 55% at 78% 100%,#0e5a66,transparent 70%),linear-gradient(180deg,#0a1020,#05080f)}
:host([data-look=aurora]){--bg:#f4eefe;--surface:#ffffffb0;--surface2:#ffffff70;--surface3:#5a35a81c;--text:#1d1530;--muted:#5a5070;--line:#5a35a824;--nav:#5a35a812;--shadow:0 12px 32px #5a35a82b,inset 0 1px 0 #fff;
  --stage:radial-gradient(55% 50% at 8% 6%,#d9c6ff,transparent 70%),radial-gradient(50% 45% at 95% 10%,#ffc4d8,transparent 70%),radial-gradient(55% 55% at 70% 100%,#b9ece0,transparent 70%),linear-gradient(180deg,#f8f3ff,#efe9fb)}
:host([data-look=aurora][data-theme=dark]){--bg:#0b0618;--surface:#ffffff20;--surface2:#ffffff10;--surface3:#ffffff2a;--text:#f6f1ff;--muted:#e2daf5;--line:#ffffff33;--nav:#ffffff14;--shadow:0 14px 36px #00000066,inset 0 1px 0 #ffffff48;
  --stage:radial-gradient(60% 50% at 10% 5%,#4a2299,transparent 70%),radial-gradient(50% 45% at 92% 10%,#7e1c57,transparent 70%),radial-gradient(60% 55% at 70% 100%,#0c6464,transparent 70%),linear-gradient(180deg,#120a26,#07040f)}
:host([data-look=flat]){--bg:#f4f5f7;--surface:#fff;--surface2:#eceef1;--surface3:#dfe2e7;--text:#0d0f12;--muted:#474f5c;--line:#d6dae0;--nav:#0d0f120d;--shadow:0 1px 2px #0d0f120d;--stage:#f4f5f7}
:host([data-look=flat][data-theme=dark]){--bg:#000;--surface:#0e0f12;--surface2:#08090b;--surface3:#1a1c21;--text:#f2f4f7;--muted:#a4abb8;--line:#262a31;--nav:#ffffff0d;--shadow:none;--stage:#000}
:host(:is([data-look=liquid],[data-look=aurora])) :is(.card,aside,.tip){-webkit-backdrop-filter:blur(22px) saturate(1.5);backdrop-filter:blur(22px) saturate(1.5)}
@media(prefers-reduced-transparency:reduce){:host(:is([data-look=liquid],[data-look=aurora])){--surface:color-mix(in srgb,var(--bg) 90%,var(--text) 7%);--stage:var(--bg)}:host(:is([data-look=liquid],[data-look=aurora])) :is(.card,aside,.tip){-webkit-backdrop-filter:none;backdrop-filter:none}}

/* ---- header ---- */
.top{display:flex;align-items:center;gap:18px;max-width:1360px;margin:0 auto 22px}
.brand{display:flex;align-items:center;gap:12px;min-width:0}.brand h1{font-size:20px;line-height:1.1;margin:0;font-weight:700;letter-spacing:-.01em}
.logo{border-radius:12px;box-shadow:var(--shadow);flex:none}.sub{font-size:13px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
nav#tabs{display:flex;gap:2px;padding:5px;background:var(--nav);border-radius:var(--r-pill);margin:0 auto}
nav#tabs button{display:flex;align-items:center;gap:8px;background:transparent;color:var(--muted);padding:9px 16px;min-height:42px;font-weight:600}
nav#tabs button:hover{color:var(--text);background:color-mix(in srgb,var(--surface) 60%,transparent);filter:none}
nav#tabs button.on{background:var(--surface);color:var(--text);box-shadow:var(--shadow)}nav#tabs button.on .ic{color:var(--o)}
.ic{width:20px;height:20px;flex:none}
.tools{display:flex;align-items:center;gap:8px;margin-left:auto}.clock{font-size:14px;color:var(--muted);margin-right:4px}
.ib{position:relative;width:42px;height:42px;padding:0;border-radius:50%;background:var(--surface);color:var(--text);border:1px solid var(--line);display:grid;place-items:center;box-shadow:var(--shadow)}
.ib .auto{position:absolute;right:-2px;bottom:-2px;font:700 9px/14px var(--ff);width:14px;height:14px;border-radius:50%;background:var(--o);color:var(--text-primary-color);text-align:center;font-style:normal}
.badge{position:absolute;top:-3px;right:-3px;min-width:18px;height:18px;border-radius:9px;background:var(--bad);color:#fff;font:700 11px/18px var(--ff);text-align:center;padding:0 4px;font-style:normal}.badge[hidden]{display:none}
@media (max-width:1100px){nav#tabs button span{display:none}nav#tabs button.on span{display:inline}.clock{display:none}}
@media (max-width:760px){
  .gdate{display:none}.chead{flex-wrap:wrap}.chead h2{white-space:nowrap}.legend{font-size:12px;gap:8px}
  :host{padding:14px 14px 104px}.top{margin-bottom:16px}.brand h1{font-size:18px}
  nav#tabs{position:fixed;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:20;width:calc(100% - 24px);max-width:460px;justify-content:space-between;padding:6px;
    background:color-mix(in srgb,var(--surface) 90%,transparent);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);border:1px solid var(--line);box-shadow:0 10px 36px #0004}
  nav#tabs button{flex-direction:column;gap:3px;padding:7px 2px;min-height:54px;flex:1;min-width:0;font-size:10.5px;border-radius:20px}
  nav#tabs button span,nav#tabs button.on span{display:inline}nav#tabs button .ic{width:22px;height:22px}}

/* ---- layout ---- */
.grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:16px;max-width:1360px;margin:0 auto;grid-auto-flow:dense}
.card{grid-column:span 4;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);padding:20px;box-shadow:var(--shadow);min-width:0;position:relative}
.wide{grid-column:1/-1}.w4{grid-column:span 4}.w6{grid-column:span 6}.w8{grid-column:span 8}
@media (max-width:1100px){.card,.w4,.w6{grid-column:span 6}.w8,.side{grid-column:1/-1}}
@media (max-width:720px){.card,.w4,.w6,.w8,.side{grid-column:1/-1}.card{padding:16px;border-radius:20px}}
h2{font-size:15px;margin:0 0 12px;font-weight:650;letter-spacing:-.005em;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
h2 .muted,h3 .muted{font-weight:400;font-size:12.5px}
h3{font-size:13px;margin:6px 0 8px;font-weight:650;color:var(--muted);text-transform:uppercase;letter-spacing:.06em;display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
.chead{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}.chead h2{margin:0}
.muted{color:var(--muted);font-size:13px}
.legend,.lg{font-weight:500;font-size:12.5px;color:var(--muted);display:flex;gap:12px;flex-wrap:wrap}.lg{margin-top:6px}.legend b{font-size:10px}
.sep{height:1px;background:var(--line);margin:16px 0}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px;vertical-align:middle}
.skel{min-height:96px;background:linear-gradient(100deg,var(--surface) 30%,var(--surface2) 50%,var(--surface) 70%);background-size:200% 100%;animation:shim 1.4s linear infinite}.skel.tall{min-height:320px}
@keyframes shim{to{background-position:-200% 0}}

/* ---- type ---- */
.big{font-size:32px;font-weight:700;line-height:1.15;letter-spacing:-.02em}.big small{font-size:14px;font-weight:500;color:var(--muted);margin-left:6px;letter-spacing:0}
.n{font-size:30px;font-weight:700;letter-spacing:-.025em;line-height:1.1}.dec{color:var(--muted);font-weight:500}.u{font-size:13px;color:var(--muted);margin-left:5px;font-weight:500}
.ok{color:var(--good)}.bad{color:var(--bad)}.right{text-align:right}
.hero-top{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}

/* ---- controls ---- */
button{font:600 14px/1 var(--ff);cursor:pointer;border:0;border-radius:var(--r-pill);padding:11px 18px;min-height:40px;background:var(--primary-color);color:var(--text-primary-color);transition:transform .12s,filter .15s,background .15s,box-shadow .15s}
button:hover{filter:brightness(1.07)}button:active{transform:scale(.97)}button:disabled{opacity:.5;cursor:default}
button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid color-mix(in srgb,var(--o) 55%,transparent);outline-offset:2px}
button.ghost{background:transparent;color:var(--muted);padding:6px 10px;min-height:32px;font-weight:500}button.ghost:hover{background:var(--surface2);color:var(--text);filter:none}
button.go{width:36px;height:36px;min-height:0;padding:0;display:grid;place-items:center;background:var(--surface2);color:var(--text);flex:none}button.go:hover{background:var(--surface3);filter:none}button.go .ic{width:18px;height:18px}
.seg{display:inline-flex;gap:2px;padding:3px;background:var(--surface2);border-radius:var(--r-pill)}
.seg button{background:transparent;color:var(--muted);padding:7px 14px;min-height:34px;font-weight:600}.seg button:hover{color:var(--text);filter:none}
.seg button.on{background:var(--primary-color);color:var(--text-primary-color)}
input,select{font:500 14px var(--ff);color:var(--text);background:var(--surface2);border:1px solid var(--line);border-radius:12px;padding:9px 12px;min-height:40px}
input[type=range]{padding:0;border:0;background:transparent;min-height:28px;accent-color:var(--o-deep)}
input[type=time]{padding:7px 10px}
.num{width:96px;text-align:right}
input.sw{appearance:none;-webkit-appearance:none;width:46px;height:28px;min-height:0;border-radius:99px;background:var(--surface3);position:relative;cursor:pointer;border:0;padding:0;transition:background .2s;flex:none}
input.sw:after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0005;transition:transform .2s}
input.sw:checked{background:var(--o)}input.sw:checked:after{transform:translateX(18px)}
.tg{position:relative;display:inline-block;width:46px;height:28px;flex:none}.tg input{opacity:0;width:0;height:0;position:absolute;min-height:0}
.tg i{position:absolute;inset:0;border-radius:99px;background:var(--surface3);transition:background .2s;cursor:pointer}
.tg i:after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .2s;box-shadow:0 1px 3px #0005}
.tg input:checked+i{background:var(--o)}.tg input:checked+i:after{transform:translateX(18px)}.tg input:focus-visible+i{outline:3px solid color-mix(in srgb,var(--o) 55%,transparent);outline-offset:2px}
.pill{--pc:#8a8279;display:inline-flex;align-items:center;padding:4px 12px;border-radius:var(--r-pill);font-size:12.5px;font-weight:650;text-transform:capitalize;white-space:nowrap;
  background:color-mix(in srgb,var(--pc) 18%,transparent);color:color-mix(in srgb,var(--pc) 55%,var(--text));border:1px solid color-mix(in srgb,var(--pc) 30%,transparent)}
button.pill{min-height:0;font:650 12.5px/1 var(--ff);padding:5px 12px}
.chip{display:inline-flex;align-items:center;gap:7px;padding:4px 12px;border-radius:var(--r-pill);font-size:12.5px;font-weight:600;background:var(--surface2);color:var(--muted)}
.chip.live i{width:8px;height:8px;border-radius:50%;background:var(--good);animation:blink 1.6s ease-in-out infinite}

/* ---- rows, stats ---- */
.row{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--line);align-items:center;flex-wrap:wrap}.row:last-child{border-bottom:0}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.stat{display:flex;flex-direction:column;gap:2px;background:var(--surface2);border:0 solid;border-radius:var(--r-md);padding:12px 14px;position:relative}
.stat:before{content:"";position:absolute;top:14px;right:14px;width:0;height:0;border:4px solid;border-color:inherit;border-radius:50%}
.stat b{font-size:20px;font-weight:700;letter-spacing:-.01em}.stat b small{font-size:12px;font-weight:500;color:var(--muted);margin-left:3px}.stat .muted{font-size:12.5px}
.hbar{display:grid;grid-template-columns:74px 1fr 70px;gap:8px;align-items:center;margin:8px 0}
.hbar div{height:12px;background:var(--surface3);border-radius:6px;overflow:hidden}.hbar i{display:block;height:100%;border-radius:6px}
.mem{display:flex;gap:10px;padding:10px 0;border-bottom:1px solid var(--line);align-items:center}.mem .t{flex:1}
.phase{display:grid;grid-template-columns:44px 1fr 36px;gap:8px;align-items:center;margin:6px 0;font-size:13px}
.phase div{height:10px;background:var(--surface3);border-radius:5px;overflow:hidden}.phase i{display:block;height:100%;border-radius:5px;transition:width .6s}.phase b{text-align:right}

/* ---- NOW ---- */
.insight{display:flex;align-items:center;gap:14px;padding:14px 18px;border-radius:var(--r-lg)}
.iic{width:42px;height:42px;border-radius:14px;display:grid;place-items:center;flex:none;background:color-mix(in srgb,var(--good) 16%,transparent);color:var(--good)}
.insight.warn .iic{background:color-mix(in srgb,var(--warn) 18%,transparent);color:var(--warn)}.insight.warn{border-color:color-mix(in srgb,var(--warn) 35%,var(--line))}
.itx{display:flex;flex-direction:column;min-width:0;flex:1}.itx b{font-size:15px}.itx span{font-size:13.5px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0;padding:6px 8px}
.kpi{display:flex;gap:14px;align-items:center;padding:14px 16px;border-left:1px solid var(--line);min-width:0}.kpi:first-child{border-left:0}
.kic{width:44px;height:44px;border-radius:15px;display:grid;place-items:center;flex:none;background:color-mix(in srgb,var(--k) 18%,transparent);color:color-mix(in srgb,var(--k) 72%,var(--text))}
.klab{font-size:13px;color:var(--muted);font-weight:500}.kval{line-height:1.15}.ksub{font-size:12.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.kbody{min-width:0}
@media (max-width:1000px){.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.kpi:nth-child(3){border-left:0}.kpi:nth-child(n+3){border-top:1px solid var(--line)}}
@media (max-width:480px){.kpi{padding:12px 8px;gap:10px}.kic{width:38px;height:38px}.n{font-size:24px}.ksub{white-space:normal}.insight{flex-wrap:wrap}.itx{flex-basis:calc(100% - 60px)}}
.hero{display:flex;flex-direction:column}#flow{flex:1;display:flex;align-items:center}.flowsvg{width:100%;max-height:400px;display:block;margin:0 auto}
.lk{stroke:var(--surface3);stroke-width:3;stroke-linecap:round}
.flow{animation:dash linear infinite}@keyframes dash{to{stroke-dashoffset:-14.1}}
.nbg{fill:var(--surface2);stroke:var(--line);stroke-width:1.5;transition:fill .4s,stroke .4s}
.node.act .nbg{stroke:var(--nc);stroke-width:2;fill:color-mix(in srgb,var(--nc) 11%,var(--surface))}
.nic{color:color-mix(in srgb,var(--nc) 80%,var(--text));opacity:.55}.node.act .nic{opacity:1}
.nval{font:700 17px var(--ff);fill:var(--text)}.nval.big{font-size:23px}.nu{font:500 11px var(--ff);fill:var(--muted)}.nlab{font:500 11px var(--ff);fill:var(--muted)}
.arc{width:100%;max-width:300px;display:block;margin:0 auto}.atrack{stroke:var(--surface3)}.astate{font:600 12.5px var(--ff);fill:var(--muted)}
.abig{font:700 44px var(--ff);fill:var(--text);letter-spacing:-.03em}.apc{font-size:20px;font-weight:500;fill:var(--muted)}
.asub{text-align:center;color:var(--muted);font-size:13px;margin-top:-4px}
.ratenow{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.ribbon{display:flex;gap:3px;height:28px}.ribbon i{flex:1;border-radius:7px;opacity:.72}.ribbon i.cur{opacity:1;outline:2px solid var(--text);outline-offset:2px}
.ticks{display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:5px}
.nextline{font-size:13px;color:var(--muted);margin-top:10px}.nextline b{text-transform:capitalize}
.prog{height:6px;background:var(--surface3);border-radius:3px;margin-top:8px;overflow:hidden}.prog i{display:block;height:100%;border-radius:3px;transition:width 1s}
.chart{width:100%;position:relative;height:240px}.chart svg{display:block;width:100%;height:100%;color:var(--text);touch-action:pan-y}#chart{height:auto}#chart svg{height:auto}
.ax{font-size:10.5px;fill:var(--muted)}.gl{stroke:var(--line);stroke-dasharray:3 5}.zl{stroke:var(--surface3)}.cur{stroke:var(--text);stroke-opacity:.35;stroke-width:1.5}
.tip{position:absolute;top:6px;display:flex;flex-direction:column;gap:3px;padding:10px 12px;border-radius:14px;background:var(--surface);border:1px solid var(--line);box-shadow:var(--shadow);font-size:12.5px;pointer-events:none;z-index:2;white-space:nowrap}
.tip[hidden]{display:none}.tip b{font-size:13px}.tip i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px}
.vtr{position:relative;display:grid;grid-template-columns:repeat(3,1fr);gap:12px;height:170px;align-items:stretch}
.vbt{position:relative;background:var(--surface2);border-radius:18px;overflow:hidden}.vbt i{position:absolute;left:0;right:0;bottom:0;border-radius:18px;animation:grow .9s cubic-bezier(.2,.8,.2,1)}@keyframes grow{from{height:0}}
.vline{position:absolute;left:-4px;right:-4px;border-top:2px dashed var(--bad);text-decoration:none;pointer-events:none;opacity:.8}.vline span{position:absolute;right:0;top:-18px;font-size:11px;color:var(--bad);font-weight:600;background:var(--surface);padding:0 4px;border-radius:4px}
.vlab{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;text-align:center;margin-top:10px}.vlab b{display:block;font-size:17px}.vlab small{font-size:11px;color:var(--muted);font-weight:500}.vlab span{font-size:12px;color:var(--muted)}
.vsub{margin-top:12px;font-size:13px;color:var(--muted)}
.mixbar{display:flex;gap:4px;height:64px}.mixbar i{border-radius:16px;min-width:8px;transition:flex .8s}
.mixleg{display:flex;flex-direction:column;margin-top:12px}.mixleg>div{display:grid;grid-template-columns:auto 1fr auto 42px;align-items:center;gap:0;padding:8px 0;border-bottom:1px solid var(--line);font-size:13.5px}.mixleg>div:last-child{border-bottom:0}
.mixleg b{font-size:14px}.mixleg b small{font-size:11px;color:var(--muted);font-weight:500}.mixleg .muted{text-align:right}
.fuel{width:100%;max-width:260px;display:block;margin:4px auto 0;color:var(--text)}
.shortmsg{display:flex;flex-direction:column;align-items:center;text-align:center;margin-top:6px;text-transform:none}.shortmsg b{font-size:18px}
.estore{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.esub{background:var(--surface2);border-radius:20px;padding:16px}
@media (max-width:760px){.estore{grid-template-columns:1fr}}

/* ---- battery control ---- */
.ctl2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px 32px;margin-top:18px}
.mtiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px}
.mt{display:flex;flex-direction:column;gap:5px;align-items:flex-start;text-align:left;padding:14px 16px;border-radius:20px;background:var(--surface2);color:var(--text);border:2px solid transparent;font-weight:500;min-height:0}
.mt .mti{font-size:22px;line-height:1}.mt b{font-size:15px}.mt .muted{font-size:12.5px;line-height:1.4}
.mt:hover{background:var(--surface3);filter:none}
.mt.on{border-color:var(--o);background:color-mix(in srgb,var(--o) 10%,var(--surface))}
.lim{margin:8px 0 14px}.limh{display:flex;justify-content:space-between;font-size:14px;margin-bottom:2px}
.mbtns{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.mb{display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding:14px 16px;border-radius:20px;font-size:15px;font-weight:700;color:#fff;text-align:left;min-height:0}
.mb span{font-size:20px;line-height:1}.mb small{font-weight:500;opacity:.9;font-size:12px}
.mb.exp{background:#C2410C}.mb.top{background:#1D4ED8}.mb.stp{background:transparent;color:var(--text);border:2px solid var(--bad)}.mb.stp span{color:var(--bad)}
.dd{display:flex;flex-direction:column;gap:2px;padding:12px 14px;border-radius:16px;background:var(--surface2)}
.toast{max-height:0;overflow:hidden;opacity:0;margin-top:0;padding:0 14px;border-radius:12px;font-size:13.5px;transition:all .25s;background:color-mix(in srgb,var(--good) 16%,transparent)}
.toast.show{max-height:70px;opacity:1;margin-top:14px;padding:10px 14px}.toast.bad{background:color-mix(in srgb,var(--bad) 18%,transparent)}
.gtoast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,20px);opacity:0;pointer-events:none;z-index:50;padding:10px 18px;border-radius:12px;font-size:14px;background:var(--surface);color:var(--text);box-shadow:0 8px 30px rgba(0,0,0,.18);border:1px solid var(--line);transition:all .25s}
.gtoast.show{opacity:1;transform:translate(-50%,0)}.gtoast.bad{border-color:var(--bad);color:var(--bad)}
@media (max-width:640px){.gtoast{bottom:92px}}
.tin{min-width:0;width:min(220px,52vw)}
.phslot{display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid var(--line)}.phslot:last-of-type{border-bottom:0}
.phthumb{width:64px;height:44px;border-radius:10px;background:var(--surface2);display:grid;place-items:center;overflow:hidden;flex:none;color:var(--muted)}.phthumb img{width:100%;height:100%;object-fit:cover}.phthumb .ic{width:20px;height:20px}
.phn{flex:1;min-width:0;display:flex;flex-direction:column}.phslot .ghost .ic{width:16px;height:16px;vertical-align:-3px}
.tgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:4px 28px;margin-bottom:6px}
.tgrid label{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--line);font-size:14px}.tgrid input{width:92px}
.tarw{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));column-gap:28px}.tarw select{max-width:60%}
.win{display:inline-flex;align-items:center;gap:6px}.win input{width:58px}.win .muted{min-width:34px}.tgrid .win input{width:96px}
.dchips .chip.on{background:color-mix(in srgb,var(--o) 16%,var(--surface2))}
.checks{display:flex;flex-wrap:wrap;gap:8px}.chk{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:var(--r-pill);background:var(--surface2);color:var(--muted);font-size:13px}
.chk.ok{color:var(--text);background:color-mix(in srgb,var(--good) 14%,var(--surface2))}.chk .ic{width:15px;height:15px;color:var(--good)}
.dchips button.chip{cursor:pointer}
.carpic.nophoto{width:min(560px,88%);padding-top:24px}.carpic.nophoto .battsvg{width:100%;height:auto;color:var(--text)}
.ctr{display:inline-flex;align-items:center;gap:8px}
.photobtn{background:color-mix(in srgb,var(--surface) 70%,transparent);border-radius:var(--r-pill);padding:5px 10px;font-size:12.5px;min-height:30px}.photobtn .ic{width:15px;height:15px;vertical-align:-3px}
.lockbar{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 14px;margin-bottom:14px;border-radius:16px;background:var(--surface2);font-size:13.5px}
.grps{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px}.grps.locked{opacity:.5;pointer-events:none;filter:grayscale(.5)}
.grp{padding:12px 16px;border-radius:20px;background:var(--surface2)}
.srow{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid var(--line);min-height:44px}.srow:last-child{border-bottom:0}.srow>span:first-child{font-size:14px}
.nstep{display:inline-flex;align-items:center;gap:6px}.nstep button{width:32px;height:32px;min-height:0;padding:0;border-radius:50%;font-size:17px;line-height:1;background:var(--surface3);color:var(--text)}
.nstep input{width:68px;text-align:center;padding:6px}.nstep .muted{margin-left:2px}

/* ---- EV / battery visuals (kept) ---- */
.evring{width:100%;max-width:220px;display:block;margin:0 auto 10px;color:var(--text)}
.slider{width:100%;height:28px}
.evhero{padding:0;overflow:hidden}
.stage{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(240px,1fr)}
.carbox{position:relative;min-height:360px;padding:54px 0 84px;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(120% 90% at 50% 38%,color-mix(in srgb,var(--o) 16%,transparent),transparent 70%)}
.carglow{position:absolute;left:12%;right:12%;bottom:62px;height:26px;border-radius:50%;background:radial-gradient(closest-side,#4ade8088,transparent);opacity:0;transition:opacity .6s}
.carglow.on{opacity:1;animation:glow 2s ease-in-out infinite}@keyframes glow{50%{opacity:.55}}
.carglow.on:not(.chg){background:radial-gradient(closest-side,#ffa72688,transparent)}
.cartop{position:absolute;top:16px;left:20px;right:20px;display:flex;justify-content:space-between;align-items:center;z-index:2}
.carname{font-size:18px;font-weight:700}
.carbar{position:absolute;left:20px;right:20px;bottom:16px;z-index:2}
.barbg{position:relative;height:14px;border-radius:7px;background:var(--surface3);overflow:visible}
.barbg i{position:absolute;left:0;top:0;bottom:0;border-radius:7px;transition:width .8s,background .4s}
.barbg i.chg{background-image:repeating-linear-gradient(115deg,#ffffff45 0 9px,transparent 9px 18px);background-size:36px 100%;animation:stripes .8s linear infinite}@keyframes stripes{to{background-position:36px 0}}
.barbg u{position:absolute;top:-4px;bottom:-4px;width:3px;margin-left:-1px;border-radius:2px;background:var(--o);text-decoration:none}
.barlbl{display:flex;justify-content:space-between;align-items:baseline;margin-top:8px}.barlbl b{font-size:24px}
.evside{padding:20px;display:flex;flex-direction:column;justify-content:center;gap:10px;background:var(--surface2)}
@media (max-width:760px){.stage{grid-template-columns:1fr}.carbox{min-height:260px}}
.battstack{display:flex;flex-direction:column;gap:22px}
.batt{display:flex;flex-direction:column;gap:6px;color:var(--text);--bc:#2DB67C}
.towerw{flex-direction:row;align-items:center;gap:18px}.towerw .bstage{flex:0 0 42%;max-width:190px}.towerw .battmeta{align-items:flex-start;text-align:left}
.battsvg{width:100%;display:block;margin:0 auto;overflow:visible}.car{max-width:380px}
.bfill{transition:width 1s ease,y 1s ease,height 1s ease,fill .6s}.fclip{transition:width 1s ease}
.chg .battsvg,.chg .bimg{filter:drop-shadow(0 0 8px var(--bc))}
.bsheen{opacity:0}.chg .bsheen{opacity:1;animation:sheen 2s linear infinite}@keyframes sheen{from{transform:translateX(0)}to{transform:translateX(480px)}}
.cglow{fill:var(--bc);opacity:0;filter:blur(8px)}.chg .cglow{opacity:.5;animation:glow 2s ease-in-out infinite}
.cflow{stroke:var(--bc);opacity:0}.chg .cflow{opacity:.8;animation:dashmove .8s linear infinite}@keyframes dashmove{to{stroke-dashoffset:-16}}
.cbolt{opacity:0}.chg .cbolt{animation:pulse 1.1s ease-in-out infinite}@keyframes pulse{50%{opacity:1}0%,100%{opacity:.15}}
.ctail{opacity:.55}.chg .ctail{opacity:1}.clamp{opacity:.25}.chg .clamp{opacity:.9}
.spin{animation:none}
.twaveg{animation:wavex 2.4s linear infinite}@keyframes wavex{to{transform:translateX(40px)}}
.twrap{transition:transform 1s ease}
.tled{fill:#4ade80;animation:blink 2s ease-in-out infinite}@keyframes blink{50%{opacity:.3}}
.tflow{opacity:0}.tch{stroke:var(--bc);opacity:0}.chg .tdn,.dis .tup{opacity:1}
.chg .tdn .tch{animation:down 1.6s linear infinite}.dis .tup .tch{animation:up 1.6s linear infinite}
@keyframes up{0%{transform:translateY(20px);opacity:0}30%{opacity:1}100%{transform:translateY(-150px);opacity:0}}
@keyframes down{0%{transform:translateY(-150px);opacity:0}30%{opacity:1}100%{transform:translateY(20px);opacity:0}}
.bstage{position:relative}
.bimg{position:relative;width:100%;max-width:380px;margin:0 auto}.bimg img{width:100%;display:block;filter:grayscale(1) brightness(.6);opacity:.4}
.bfl{position:absolute;inset:0;-webkit-mask-image:var(--m);mask-image:var(--m);-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;
  background:linear-gradient(105deg,var(--bc) 0 40%,color-mix(in srgb,var(--bc) 55%,#fff) 50%,var(--bc) 60% 100%);background-size:250% 100%;transition:clip-path 1s ease}
.carw .bfl{clip-path:inset(0 var(--r,100%) 0 0)}.towerw .bfl{clip-path:inset(var(--t,100%) 0 0 0)}
.chg .bfl{animation:photo 2.2s linear infinite}@keyframes photo{from{background-position:150% 0}to{background-position:-50% 0}}
.carpic{position:relative;display:inline-block;max-width:88%;z-index:1}.carpic img{max-width:100%!important}
.csoc,.cplug{position:absolute;display:flex;white-space:nowrap;align-items:center;gap:7px;background:rgba(14,18,26,.84);color:#fff;border-radius:999px;padding:5px 12px;font-weight:700;border:1px solid rgba(255,255,255,.2);z-index:3;box-shadow:0 4px 14px #0006}
.csoc{left:8px;bottom:8px;font-size:17px}.cplug{right:8px;top:8px;font-size:13px;border-color:#ffa726}.cplug[hidden]{display:none}.cplug svg{width:17px;height:17px;color:#ffa726}
.cplug.chg{border-color:#4ade80}.cplug.chg svg{color:#4ade80;animation:blink 1.2s ease-in-out infinite}
.cbat{position:relative;width:28px;height:14px;border:2px solid #fff;border-radius:4px;display:inline-block}.cbat:after{content:"";position:absolute;right:-5px;top:2px;width:3px;height:6px;background:#fff;border-radius:0 2px 2px 0}
.cbat i{position:absolute;left:1px;top:1px;bottom:1px;width:calc((100% - 2px) * var(--p,0) / 100);background:var(--lc,#4ade80);border-radius:1px;transition:width 1s}
.carbox img{max-width:88%;max-height:230px;object-fit:contain;filter:drop-shadow(0 18px 18px #0006);position:relative;z-index:1}
.carbox.plug img{filter:drop-shadow(0 8px 22px #ffa726cc) drop-shadow(0 0 6px #ffa72688)}
.carbox.chg img{animation:carpulse2 2.2s ease-in-out infinite}@keyframes carpulse2{0%,100%{filter:drop-shadow(0 8px 18px #4ade8099) drop-shadow(0 0 4px #4ade8066)}50%{filter:drop-shadow(0 10px 32px #4ade80ee) drop-shadow(0 0 14px #4ade80cc)}}
.bimg.plain img{filter:drop-shadow(0 14px 14px #0006);opacity:1}.bimg.plain .bfl,.bimg.plain .bimk{display:none}
.plug .bimg.plain img{filter:drop-shadow(0 8px 20px #ffa726cc)}
.chg .bimg.plain img{animation:carpulse 2.2s ease-in-out infinite}@keyframes carpulse{0%,100%{filter:drop-shadow(0 8px 16px #4ade8099)}50%{filter:drop-shadow(0 10px 30px #4ade80ee) drop-shadow(0 0 12px #4ade80cc)}}
.bbar{position:relative;width:100%;height:12px;border-radius:6px;background:var(--surface3);margin:12px auto 4px;max-width:380px;overflow:hidden}
.bbar i{position:absolute;left:0;top:0;bottom:0;width:0;background:var(--bc);border-radius:6px;transition:width 1s}
.chg .bbar i{background-image:repeating-linear-gradient(115deg,#ffffff45 0 9px,transparent 9px 18px);background-size:36px 100%;animation:stripes .8s linear infinite}
.bbar u{position:absolute;top:0;bottom:0;width:3px}
.bimk{position:absolute;inset:0;pointer-events:none}.bimk i{position:absolute;opacity:.9}
.battmeta{display:flex;flex-direction:column;align-items:center;text-align:center;font-size:13px;gap:2px}
.battmeta b{font-size:15px}.bbig{font-size:36px;font-weight:700;line-height:1.1;color:var(--bc);letter-spacing:-.02em}

.evfirst{margin-top:6px;padding:4px 14px;border-radius:16px;background:var(--surface2)}.evfirst .row>span:first-child{display:flex;flex-direction:column;gap:2px;max-width:80%}
.evnote{display:flex;gap:10px;align-items:center;padding:8px 0 10px;font-size:13px}.evnote .ic{color:var(--o)}
.sumchips{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.sumchips .chip{color:var(--text);font-weight:500;font-size:13px;padding:6px 12px}.sumchips .chip.best{background:color-mix(in srgb,var(--o) 12%,transparent)}
.bud{margin:0 0 12px;padding:10px 12px;border-radius:14px;background:var(--surface2)}.bud.short{box-shadow:inset 3px 0 0 var(--bad)}
.budh{display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px}.bud.short .budh span{color:var(--bad);font-weight:600}
.budbar{display:flex;height:10px;border-radius:5px;overflow:hidden;background:var(--surface3)}.budbar i{display:block;height:100%}.budbar i.sh{background:repeating-linear-gradient(45deg,var(--bad) 0 4px,transparent 4px 8px)}
.budl{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:var(--muted);margin-top:6px}.budl i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px}
.planhead{font-size:15px;font-weight:600;margin:-2px 0 12px}
details.more.slots{box-shadow:none;border:0;background:var(--surface2);border-radius:16px;margin-top:12px}details.more.slots>summary{padding:12px 14px}
.sch .sl{font-size:11px;fill:currentColor;opacity:.75}.sch .sg{transform-box:fill-box;transform-origin:left center}.schread{font-size:12.5px;color:var(--muted);min-height:18px;margin:2px 0 6px}
.sch #sch-cur{will-change:transform}
.sch.intro .sg{animation:schx .5s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i) * 40ms)}
.sch.intro .socl{stroke-dasharray:1;stroke-dashoffset:1;animation:schd 1.1s .3s cubic-bezier(.2,.8,.2,1) forwards}
.sch.intro .area{animation:schf .8s .6s ease-out both}.sch.intro .nowl{animation:schf .5s .9s ease-out both}
.score .sc-row{display:grid;grid-template-columns:minmax(120px,1.4fr) 2fr auto 52px;gap:10px;align-items:center;padding:6px 0;font-size:13px}.score .sc-bars{position:relative;height:12px;border-radius:6px;background:rgba(128,128,128,.12);overflow:hidden}.score .sc-bars i{position:absolute;left:0;top:0;height:6px;border-radius:3px;transform-origin:left;animation:schx .5s cubic-bezier(.2,0,0,1) both}.score .sc-bars i.prev{top:6px;background:currentColor;opacity:.3}.score .sc-d{font-size:12px;text-align:right;font-variant-numeric:tabular-nums}
.pscale{display:inline-flex;align-items:center;gap:6px}.pscale i{width:54px;height:8px;border-radius:4px;background:linear-gradient(90deg,#22C55E,#FACC15,#EF4444)}
.clk svg{width:100%;max-width:340px;display:block;margin:0 auto}.clk .ck-t{font-size:34px;font-weight:600;fill:currentColor;font-variant-numeric:tabular-nums}.clk .ax{font-size:12px}
.clk #clk-hand{transition:transform .35s cubic-bezier(.2,0,0,1),opacity .2s ease-out;will-change:transform}.clk .cw{opacity:.9}
@keyframes schx{from{transform:scaleX(0)}}@keyframes schd{to{stroke-dashoffset:0}}@keyframes schf{from{opacity:0}}
@media(prefers-reduced-motion:reduce){.score .sc-bars i{animation:none}.clk #clk-hand{transition:none}.sch.intro .sg,.sch.intro .socl,.sch.intro .area,.sch.intro .nowl{animation:none;stroke-dashoffset:0}}
.tblwrap{overflow:auto;max-height:360px;padding:0 10px 10px}.ptbl{width:100%;border-collapse:collapse;font-size:12.5px}
.ptbl th{position:sticky;top:0;background:var(--surface2);text-align:left;color:var(--muted);font-weight:600;padding:6px}.ptbl td{padding:5px 6px;border-top:1px solid var(--line)}.ptbl tr.act td{font-weight:600}
/* ---- v0.18: organisation ---- */
.subnav{display:flex;gap:4px;max-width:1360px;margin:0 auto 16px;padding:4px;background:var(--nav);border-radius:var(--r-pill);width:fit-content;max-width:100%;overflow-x:auto;scrollbar-width:none}
.subnav button{background:transparent;color:var(--muted);padding:8px 16px;min-height:38px;white-space:nowrap}.subnav button:hover{color:var(--text);filter:none}
.subnav button.on{background:var(--surface);color:var(--text);box-shadow:var(--shadow)}.subnav .cnt{display:inline-block;min-width:18px;padding:0 5px;border-radius:9px;background:var(--o);color:var(--text-primary-color);font-size:11px;line-height:18px;margin-left:4px}
details.more{padding:0}details.more>summary{list-style:none;cursor:pointer;display:flex;gap:12px;align-items:baseline;flex-wrap:wrap;padding:18px 20px}details.more>summary::-webkit-details-marker{display:none}
details.more>summary:before{content:"▸";color:var(--o);transition:transform .2s}details.more[open]>summary:before{transform:rotate(90deg)}
details.more .inner{padding:0 20px 20px}.card.flat{box-shadow:none;background:var(--surface2);border:0}
.solrow{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:24px;align-items:center}@media (max-width:720px){.solrow{grid-template-columns:1fr}}
.estore.one{grid-template-columns:1fr}
#gear.on{color:var(--o);border-color:var(--o)}
.drawer{position:fixed;inset:0;z-index:30}.drawer[hidden]{display:none}.dback{position:absolute;inset:0;background:#0006;-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}
.drawer aside{position:absolute;top:0;right:0;bottom:0;width:min(420px,100%);background:var(--surface);box-shadow:-10px 0 40px #0004;padding:18px 20px;overflow:auto;animation:slin .2s ease-out}
@keyframes slin{from{transform:translateX(40px);opacity:0}}
.dhead{display:flex;justify-content:space-between;align-items:center}.dhead h2 .ic{color:var(--o)}
.ditem{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--line);font-size:13.5px;flex-wrap:wrap}.ditem .ic{width:18px;height:18px;flex:none}
.ditem.warn .ic{color:var(--warn)}.ditem.ok .ic{color:var(--good)}.ditem .dt{flex:1;min-width:200px}
.dchips{display:flex;flex-wrap:wrap;gap:8px}.dchips .chip{border:1px solid var(--line);cursor:pointer;min-height:34px;font:500 13px var(--ff);color:var(--muted);background:var(--surface2)}.dchips .chip.on{color:var(--text);border-color:color-mix(in srgb,var(--o) 50%,var(--line))}
/* ---- v0.16: assistant options ---- */
.pcats{flex-wrap:wrap;align-self:flex-start}.pcats button{padding:6px 12px;min-height:32px;font-size:13px}
.chipw{display:inline-flex;align-items:center;flex:none}.chipw .x{min-height:28px;padding:2px 6px;margin-left:-4px}
.mwrap{display:flex;flex-direction:column;gap:3px}.mwrap.me{align-items:flex-end}.mwrap.ai{align-items:flex-start}
.macts{display:flex;gap:2px;align-items:center;opacity:.75}.macts button{min-height:26px;padding:3px 8px;font-size:12px}.macts .muted{font-size:11.5px;margin-left:6px}
.msg code{font-family:ui-monospace,monospace;font-size:13px;background:color-mix(in srgb,var(--text) 10%,transparent);padding:1px 5px;border-radius:6px}
.chatf .mic,.chatf .star{background:var(--surface2);color:var(--text)}.chatf .mic.on{background:var(--bad);color:#fff;animation:blink 1.2s infinite}
textarea{font:500 14px/1.45 var(--ff);color:var(--text);background:var(--surface2);border:1px solid var(--line);border-radius:14px;padding:10px 12px;width:100%;resize:vertical}
.row.col{flex-direction:column;align-items:stretch}.rowend{display:flex;justify-content:space-between;align-items:center}
.chatf input{min-width:0}
@media (max-width:720px){.chtools{flex-wrap:wrap;justify-content:flex-end}.chead:has(.chtools){flex-wrap:wrap}.chatf{gap:6px}.chatf button{width:44px;height:44px}.chatf input{min-height:44px;padding:10px 14px}}

/* ---- v0.15: advice, sankey, plans, settings, chat ---- */
.tips{display:flex;flex-direction:column;gap:10px}
.tip-row{display:flex;gap:12px;align-items:flex-start;padding:12px 14px;border-radius:16px;background:var(--surface2)}
.tip-row b{display:block;font-weight:600;font-size:14px;line-height:1.4}.tip-row span{font-size:12.5px;color:var(--muted)}
.tic{width:34px;height:34px;border-radius:12px;display:grid;place-items:center;flex:none;background:color-mix(in srgb,var(--muted) 16%,transparent);color:var(--muted)}.tic .ic{width:18px;height:18px}
.tip-row.act .tic{background:color-mix(in srgb,var(--o) 16%,transparent);color:var(--o)}.tip-row.warn .tic{background:color-mix(in srgb,var(--warn) 18%,transparent);color:var(--warn)}
.tip-row.warn{box-shadow:inset 3px 0 0 var(--warn)}.tip-row.act{box-shadow:inset 3px 0 0 var(--o)}
.sankey{width:100%;display:block}.rib path{opacity:.5;transition:opacity .2s}.rib.hi path{opacity:.9}.rib.dim path{opacity:.12}.rib.dim .skv{opacity:0}
.sknode{cursor:default}.sk1{font:650 13.5px var(--ff);fill:var(--text)}.sk2{font:500 12px var(--ff);fill:var(--muted)}.skv{font:700 11.5px var(--ff);fill:var(--text);pointer-events:none;paint-order:stroke;stroke:var(--surface);stroke-width:3px;stroke-opacity:.7}
.skstats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-top:12px}.skstats div{background:var(--surface2);border-radius:14px;padding:10px 12px;display:flex;flex-direction:column}.skstats b{font-size:18px}.skstats span{font-size:12px;color:var(--muted)}
.skfoot{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:13px;color:var(--muted);margin-top:8px}.skfoot b{color:var(--text)}
.pc{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) auto;gap:16px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line)}.pc:last-of-type{border-bottom:0}
.pc.cur .pcn b{color:var(--text)}.pcn{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;min-width:0}.pcn .muted{flex-basis:100%;font-size:12.5px}
.pcb{height:12px;background:var(--surface2);border-radius:6px;overflow:hidden}.pcb i{display:block;height:100%;border-radius:6px}
.pcv{display:flex;flex-direction:column;align-items:flex-end;min-width:110px}.pcv b{font-size:18px}.pcv .ok,.pcv .bad{font-size:12.5px;font-weight:600}
@media (max-width:720px){.pc{grid-template-columns:1fr auto}.pcb{grid-column:1/-1;grid-row:2}}
.sethead{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap}.sethead h2{margin-bottom:4px}
.jump{flex-wrap:wrap}
.devs{display:flex;flex-direction:column}
.dev{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto auto;gap:14px;align-items:center;padding:12px 4px;border-bottom:1px solid var(--line)}.dev:last-child{border-bottom:0}
.dst{width:10px;height:10px;border-radius:50%;background:var(--muted)}.dst.on{background:var(--good)}.dst.part{background:var(--warn)}.dst.off{background:var(--bad)}
.dn,.dm{display:flex;flex-direction:column;min-width:0}.dn b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dm{align-items:flex-end;font-size:13px}
.dw{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--muted)}
a.lnk{color:var(--o-deep);font-weight:600;text-decoration:none;display:inline-flex;align-items:center;gap:4px}a.lnk .ic{width:18px;height:18px}
:host([data-theme=dark]) a.lnk{color:var(--o)}
@media (max-width:720px){.dev{grid-template-columns:auto minmax(0,1fr) auto;row-gap:6px}.dm{grid-column:2;align-items:flex-start}.dw{grid-column:2/4}}
.plan{padding:14px 16px;border-radius:20px;background:var(--surface2);margin-bottom:12px}
.planh{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:10px}.pname{font-weight:700;font-size:15px;flex:1;max-width:340px;background:var(--surface)}
.pgrid{display:flex;flex-wrap:wrap;gap:10px 22px;margin-bottom:6px}.pgrid label{display:flex;align-items:center;gap:8px;font-size:13.5px}
.plan input[type=number]{width:84px;background:var(--surface);min-height:36px;padding:6px 10px}.plan select{background:var(--surface);min-height:36px;padding:6px 10px}
.bands h3{margin:12px 0 6px}.band{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0}.band input[type=number]{width:64px}
.chat{display:flex;flex-direction:column;gap:12px}.chat h2 .ic{color:var(--o)}
.chtools{display:flex;gap:8px;align-items:center}.chtools select{min-height:36px;padding:6px 10px;max-width:220px}
.msgs{display:flex;flex-direction:column;gap:10px;max-height:420px;min-height:160px;overflow:auto;padding:4px 2px;scroll-behavior:smooth}
.msg{max-width:78%;padding:11px 15px;border-radius:20px;font-size:14.5px;line-height:1.45;white-space:normal;word-wrap:break-word}
.msg.me{align-self:flex-end;background:var(--o-deep);color:var(--text-primary-color);border-bottom-right-radius:6px}
.msg.ai{align-self:flex-start;background:var(--surface2);border-bottom-left-radius:6px}.msg.err{box-shadow:inset 3px 0 0 var(--bad)}
.typing{display:flex;gap:5px;padding:14px 16px}.typing i{width:7px;height:7px;border-radius:50%;background:var(--muted);animation:blink 1.2s infinite}.typing i:nth-child(2){animation-delay:.2s}.typing i:nth-child(3){animation-delay:.4s}
.empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;margin:auto;max-width:460px;padding:20px;color:var(--muted);font-size:13.5px}.empty .ic{width:30px;height:30px;color:var(--o)}.empty b{color:var(--text);font-size:15px}
.qp{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}.qp .chip{border:1px solid var(--line);cursor:pointer;white-space:nowrap;min-height:34px;font:500 13px var(--ff);color:var(--text);background:var(--surface2);padding:7px 14px}.qp .chip:hover{background:var(--surface3);filter:none}
.chatf{display:flex;gap:8px}.chatf input{flex:1;min-height:48px;border-radius:24px;padding:12px 18px;font-size:15px}
.chatf button{width:48px;height:48px;padding:0;display:grid;place-items:center;flex:none}
@media (max-width:720px){.msg{max-width:90%}.chtools select{max-width:150px}}

@media (prefers-reduced-motion:reduce){*,*:before,*:after{animation-duration:.001s!important;animation-iteration-count:1!important;transition-duration:.001s!important}}

/* home pulse orb + house chips */
.orb{--oc:#F59E0B;--ob:4s;flex:none;width:52px;height:52px;border-radius:50%;background:radial-gradient(circle at 34% 30%,#fff9,transparent 38%),radial-gradient(circle,color-mix(in srgb,var(--oc) 85%,#fff) 0,var(--oc) 70%);box-shadow:0 0 0 0 color-mix(in srgb,var(--oc) 45%,transparent);animation:orbbeat var(--ob) ease-in-out infinite}
.orb.warn{outline:2px solid var(--warn);outline-offset:3px}
@keyframes orbbeat{0%,100%{transform:scale(1);box-shadow:0 0 0 0 color-mix(in srgb,var(--oc) 45%,transparent)}50%{transform:scale(1.06);box-shadow:0 0 0 12px transparent}}
@media (prefers-reduced-motion:reduce){.orb{animation:none}}
.ochips{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.ochips:empty{display:none}
.hchip{font-size:12px;padding:2px 9px;border-radius:99px;background:var(--surface2);border:1px solid var(--line)}
.hchip.warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 40%,transparent)}.hchip.bad{color:#fff;background:var(--bad);border-color:var(--bad)}.hchip.ok{color:var(--good)}
.row.warn b{color:var(--warn)}
.lrow{display:grid;grid-template-columns:minmax(80px,1fr) 2fr 64px;gap:8px;align-items:center;padding:5px 0;font-size:13px}.lrow i{display:block;height:8px;border-radius:4px;background:var(--o)}.lrow b{text-align:right}
`;
if (!customElements.get("hearth-studio")) customElements.define("hearth-studio", HearthStudio); // a second load of this module must not throw
