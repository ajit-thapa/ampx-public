/* AmpX energy flow card — live solar / grid / battery / car flow around the home.
 *
 *   type: custom:ampx-flow-card
 *   # everything below is optional; by default it reads AmpX's own sensor mapping
 *   title: Energy flow
 *   ev_power: sensor.ev_charger_power
 *   pv: sensor.x  grid: sensor.x  battery: sensor.x  load: sensor.x  soc: sensor.x  ev_soc: sensor.x
 *   grid_invert: false   battery_invert: true     # battery +charging, grid +import after inversion
 *   theme: auto | light | dark
 *
 * Built to sit next to the aura-domu card: soft surfaces, Inter Tight, no frame of its own.
 */
(() => {
  if (customElements.get("ampx-flow-card")) return;

  const ICON = {
    sun: "M12 4V2M12 22v-2M4.9 4.9 3.5 3.5M20.5 20.5l-1.4-1.4M4 12H2M22 12h-2M4.9 19.1l-1.4 1.4M20.5 3.5l-1.4 1.4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z",
    grid: "M8 2 5 22M16 2l3 20M6.5 9h11M5.6 15h12.8M8 2h8M12 2v20",
    home: "M3 11 12 3l9 8M5 10v10h14V10M10 20v-6h4v6",
    batt: "M7 4h10a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM10 2h4M13 8l-3 5h4l-3 5",
    leaf: "M5 20c-.6-8.8 4.6-15 15-16 .3 10.2-5.6 15.8-15 16Zm0 0 8-8",
    plug: "M9 2v5M15 2v5M6.5 7h11v4a5.5 5.5 0 0 1-11 0V7ZM12 16.5V22",
    car: "M3 16v-3l2-5a2 2 0 0 1 1.9-1.3h10.2A2 2 0 0 1 19 8l2 5v3M3 16h18v2a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H6v1a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2ZM6.5 13h.01M17.5 13h.01",
  };
  const COL = { solar: "#E9A23B", grid: "#8C93A0", imp: "#E0675A", exp: "#4FA36B", home: "#5B8DEF", batt: "#3FA77A", car: "#9B6BD6" };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fmt = kw => (Math.abs(kw) >= 1 ? `${Math.abs(kw).toFixed(Math.abs(kw) >= 10 ? 0 : 1)} kW` : `${Math.round(Math.abs(kw) * 1000)} W`);

  class AmpxFlowCard extends HTMLElement {
    setConfig(config) {
      this._cfg = { title: "Energy flow", theme: "auto", ...(config || {}) };
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      this._sig = null;
    }
    static getStubConfig() { return { title: "Energy flow" }; }
    getCardSize() { return 6; }
    getGridOptions() { return { columns: 12, rows: 6, min_rows: 5 }; }

    set hass(hass) {
      this._hass = hass;
      if (!this._map && !this._loading) this._loadMap();
      const now = Date.now();
      if (this._last && now - this._last < 1000) { clearTimeout(this._t); this._t = setTimeout(() => this._paint(), 1000); return; }
      this._last = now;
      this._paint();
    }

    async _loadMap() {
      this._loading = true;
      try {
        const d = await this._hass.callWS({ type: "ampx/overview" });
        const s = d.studio || {}, p = d.profile || {};
        this._map = { pv: s.pv, grid: s.grid, battery: s.battery, load: p.load, soc: s.soc, ev_soc: s.ev_soc,
          ev_power: [s.ev, (p.charger || {}).power].find(id => id && !/placeholder/.test(id)) || null, // power only, never the kWh counter
          grid_invert: !!s.grid_invert, battery_invert: !!s.battery_invert,
          names: p.names || {}, pv_today: (p.day || {}).pv, solar_fc: (p.solar || {}).today,
          battery_kwh: (p.battery || {}).capacity, ev_kwh: (p.ev || {}).capacity };
      } catch (e) {
        this._map = {}; // AmpX not installed: config must name the entities
      }
      this._loading = false;
      this._paint();
    }

    _opt(k) { return this._cfg[k] !== undefined ? this._cfg[k] : (this._map || {})[k]; }
    _kw(id, inv) {
      const st = id && this._hass.states[id];
      if (!st) return null;
      let v = parseFloat(st.state);
      if (!Number.isFinite(v)) return null;
      const u = String(st.attributes.unit_of_measurement || "kW");
      if (/h$/i.test(u)) return null; // energy counter, not power
      if (u === "W") v /= 1000; else if (u === "MW") v *= 1000;
      return inv ? -v : v;
    }
    /** One-line energy status for an at-a-glance chip: what is running the house right now. */
    status() {
      const f = this._flows(), soc = this._num(this._opt("soc")), use = f.home + f.ev;
      const period = (this._hass.states["sensor.ampx_tariff_period"] || {}).state, rate = this._num("sensor.ampx_import_rate");
      if (f.grid > 0.15) {
        const cheap = period === "shoulder";
        return { icon: "plug", color: cheap ? "#C9932B" : COL.imp, kind: cheap ? "grid-cheap" : "grid",
          text: `Grid ${fmt(f.grid)}${rate !== null ? ` · ${Math.round(rate)}c${cheap ? " cheap" : ""}` : ""}` };
      }
      if (f.pv > 0.05 && f.pv >= use - 0.05)
        return { icon: "leaf", color: COL.batt, kind: "solar", text: f.grid < -0.15 ? `Solar · exporting ${fmt(f.grid)}` : "Solar powered" };
      if (f.batt < -0.05)
        return { icon: "batt", color: "#2F9C8F", kind: "battery", text: `On battery${soc !== null ? ` · ${Math.round(soc)}%` : ""}` };
      return { icon: "leaf", color: COL.batt, kind: "self", text: "Self-powered" };
    }
    _num(id) { const st = id && this._hass.states[id]; const v = st ? parseFloat(st.state) : NaN; return Number.isFinite(v) ? v : null; }

    _flows() {
      const pv = Math.max(this._kw(this._opt("pv")) ?? 0, 0);
      const grid = this._kw(this._opt("grid"), this._opt("grid_invert")) ?? 0;   // + import
      const batt = this._kw(this._opt("battery"), this._opt("battery_invert")) ?? 0; // + charging
      const ev = Math.max(this._kw(this._opt("ev_power")) ?? 0, 0);
      const loadSensor = this._kw(this._opt("load"));
      const load = Math.max(loadSensor ?? (pv + grid - batt), 0);
      // a house-load sensor that already leaves the car out (house_load_excl_ev) is the home as it stands; any other load includes the car
      const exclEv = loadSensor !== null && /excl|without|ex_?ev|no_?ev/i.test(String(this._opt("load") || ""));
      return { pv, grid, batt, ev, home: exclEv ? load : Math.max(load - ev, 0) };
    }

    _dark() {
      const t = this._cfg.theme;
      if (t === "dark") return true;
      if (t === "light") return false;
      return !!(this._hass.themes && this._hass.themes.darkMode);
    }

    _paint() {
      if (!this._hass || !this.shadowRoot) return;
      const f = this._flows(), soc = this._num(this._opt("soc")), evSoc = this._num(this._opt("ev_soc"));
      const pvToday = this._num(this._opt("pv_today"));
      const names = (this._map || {}).names || {};
      const dark = this._dark();
      const sig = JSON.stringify([f, soc, evSoc, pvToday, dark, !!this._cfg.embedded]);
      if (sig === this._sig) return;
      this._sig = sig;

      // star layout around the home; dots travel in the direction energy moves
      const W = 600, H = 440, C = [300, 222], P = { solar: [300, 80], grid: [84, 222], batt: [516, 222], car: [300, 364] };
      const ph = period => `-${((Date.now() / 1000) % period).toFixed(2)}s`; // a repaint carries on where the motion was
      const link = (from, to, kw, color, key) => {
        const a = Math.abs(kw), on = a >= 0.05, [x1, y1] = from, [x2, y2] = to;
        const d = `M${x1} ${y1} L${x2} ${y2}`, dur = Math.max(0.6, 3.2 - Math.min(a, 8) * 0.32).toFixed(2);
        const n = a >= 2 ? 5 : a >= 0.5 ? 4 : 3, r0 = 3.6 + Math.min(a, 6) * 0.45;
        const mv = i => `<animateMotion dur="${dur}s" begin="-${(i * dur / n).toFixed(2)}s" repeatCount="indefinite" path="${d}"/>`;
        const dots = on ? Array.from({ length: n }, (_, i) =>
          `<circle r="${(r0 * 2.4).toFixed(1)}" fill="${color}" opacity=".16">${mv(i)}</circle><circle r="${r0.toFixed(1)}" fill="${color}">${mv(i)}</circle>`).join("") : "";
        const dash = on ? `<path d="${d}" class="fd" style="--lc:${color};--fp:${(1.4 - Math.min(a, 8) * 0.12).toFixed(2)}s"/>` : "";
        return `<path d="${d}" class="ln ${on ? "on" : ""}" style="--lc:${color}"/>${dash}${dots}<title>${esc(key)}</title>`;
      };
      // every node breathes; the busier it is, the faster and deeper, and the home beats like a heart
      const node = ([x, y], ic, color, label, value, sub, big, labelAt = "below", o = {}) => {
        const r = big ? 58 : 48, ly = labelAt === "above" ? y - r - 9 : y + r + 18, act = Math.min(Math.max(o.act || 0, 0), 1);
        const bp = (o.beat ? 1.7 - act * 0.8 : 5.5 - act * 3.2).toFixed(2), amp = (1.04 + act * 0.07).toFixed(3);
        const halo = `<circle cx="${x}" cy="${y}" r="${r + 7}" class="halo ${o.beat ? "beat" : ""}"/>`;
        const ripple = o.ripple ? `<circle cx="${x}" cy="${y}" r="${r}" class="rip"/><circle cx="${x}" cy="${y}" r="${r}" class="rip" style="animation-delay:-1.2s"/>` : "";
        return `<g class="nd" style="--nc:${color};--bp:${bp}s;--bd:${ph(Number(bp))};--ba:${amp};--op:${(0.1 + act * 0.2).toFixed(2)}">${halo}${ripple}<circle cx="${x}" cy="${y}" r="${r}" class="disc"/>
          ${o.fx || ""}<circle cx="${x}" cy="${y}" r="${r}" class="ring"/>
          <svg x="${x - 11}" y="${y - r + 12}" width="22" height="22" viewBox="0 0 24 24" class="ic"><path d="${ICON[ic]}"/></svg>
          <text x="${x}" y="${y + 6}" class="val">${esc(value)}</text>
          <text x="${x}" y="${y + 22}" class="sub">${esc(sub)}</text>
          ${label ? `<text x="${x}" y="${ly}" class="lab">${esc(label)}</text>` : ""}</g>`;
      };
      // a slowly turning ring of rays round the sun, faster the more it makes
      const rays = (x, y, kw) => {
        const sp = kw >= 0.05 ? Math.max(14, 70 - kw * 8) : 120;
        return `<g class="rays" style="--sp:${sp.toFixed(0)}s;--sd:${ph(sp)}">${Array.from({ length: 12 }, (_, i) => {
          const a = i * Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
          return `<line x1="${(x + c * 51).toFixed(1)}" y1="${(y + s * 51).toFixed(1)}" x2="${(x + c * (i % 2 ? 55 : 58)).toFixed(1)}" y2="${(y + s * (i % 2 ? 55 : 58)).toFixed(1)}"/>`;
        }).join("")}</g>`;
      };
      // charge level as a liquid that ripples; it sloshes faster while charging or giving
      const liquid = (x, y, r, pct, kw) => {
        if (pct === null) return "";
        const top = y + r - 2 * r * Math.max(0, Math.min(pct, 100)) / 100, wp = Math.max(1.6, 6 - Math.min(Math.abs(kw), 6) * 0.7);
        return `<clipPath id="cb"><circle cx="${x}" cy="${y}" r="${r - 1}"/></clipPath><g clip-path="url(#cb)"><g class="wv" style="--wp:${wp.toFixed(1)}s;--wd:${ph(wp)}">
          <path d="M${x - 2 * r} ${top.toFixed(1)} q${r / 2} -7 ${r} 0 t${r} 0 t${r} 0 t${r} 0 L${x + 2 * r} ${y + r} L${x - 2 * r} ${y + r}Z"/></g></g>`;
      };

      const bName = this._cfg.battery_name || names.battery || "Battery", eName = this._cfg.ev_name || names.ev || "Car";
      const gridCol = f.grid > 0.05 ? COL.imp : f.grid < -0.05 ? COL.exp : COL.grid;
      const lines =
        link(P.solar, C, f.pv, COL.solar, "solar") +
        (f.grid >= 0 ? link(P.grid, C, f.grid, gridCol, "grid") : link(C, P.grid, -f.grid, gridCol, "grid")) +
        (f.batt <= 0 ? link(P.batt, C, -f.batt, COL.batt, "battery") : link(C, P.batt, f.batt, COL.batt, "battery")) +
        link(C, P.car, f.ev, COL.car, "car");
      const homeKw = f.home + f.ev, a = kw => Math.min(Math.abs(kw) / 6, 1);
      const nodes =
        node(P.solar, "sun", COL.solar, "Solar", fmt(f.pv), pvToday !== null ? `${pvToday.toFixed(1)} kWh today` : "", false, "above", { act: a(f.pv), fx: rays(...P.solar, f.pv) }) +
        node(P.grid, "grid", gridCol, "Grid", fmt(f.grid), f.grid > 0.05 ? "importing" : f.grid < -0.05 ? "exporting" : "idle", false, "below", { act: a(f.grid), ripple: Math.abs(f.grid) >= 0.5 }) +
        node(P.batt, "batt", COL.batt, bName, soc !== null ? `${Math.round(soc)}%` : fmt(f.batt),
          f.batt > 0.05 ? `charging ${fmt(f.batt)}` : f.batt < -0.05 ? `giving ${fmt(f.batt)}` : "standby", false, "below", { act: a(f.batt), fx: liquid(...P.batt, 48, soc, f.batt) }) +
        node(P.car, "car", COL.car, eName, f.ev >= 0.05 ? fmt(f.ev) : evSoc !== null ? `${Math.round(evSoc)}%` : "—",
          f.ev >= 0.05 ? (evSoc !== null ? `charging · ${Math.round(evSoc)}%` : "charging") : "not charging", false, "below", { act: a(f.ev), ripple: f.ev >= 0.5 }) +
        node(C, "home", COL.home, "", fmt(f.home), f.pv > 0.05 ? `${Math.min(100, Math.round((f.pv / Math.max(f.home + f.ev, 0.01)) * 100))}% solar` : "", true, "below", { act: a(homeKw), beat: true });

      // side panel: charge of the home battery and the car, each in its own colour
      const gauge = (name, pct, kwh, color, status) => {
        const p = pct === null ? 0 : Math.max(0, Math.min(pct, 100));
        return `<div class="soc" style="--sc:${color}"><div class="soch"><span class="dot"></span><span class="socn">${esc(name)}</span><span class="socs">${esc(status)}</span></div>
          <div class="socv">${pct === null ? "—" : Math.round(pct)}<small>%</small>${kwh ? `<em>${(p / 100 * kwh).toFixed(1)} / ${Math.round(kwh)} kWh</em>` : ""}</div>
          <div class="cell"><b style="width:${p}%"></b>${[25, 50, 75].map(t => `<i style="left:${t}%"></i>`).join("")}</div></div>`;
      };
      const bStatus = f.batt > 0.05 ? `charging ${fmt(f.batt)}` : f.batt < -0.05 ? `supplying ${fmt(f.batt)}` : "standby";
      const eStatus = f.ev >= 0.05 ? `charging ${fmt(f.ev)}` : "not charging";
      const side = this._cfg.side === false ? "" : `<div class="side">${gauge(bName, soc, this._opt("battery_kwh"), COL.batt, bStatus)}${gauge(eName, evSoc, this._opt("ev_kwh"), COL.car, eStatus)}</div>`;
      const emb = !!this._cfg.embedded;
      this.shadowRoot.innerHTML = `<style>${CSS}</style>
        <ha-card class="${emb ? "emb" : dark ? "dark" : "light"}">
          ${this._cfg.title && !emb ? `<div class="hd"><span>${esc(this._cfg.title)}</span><span class="live"><i></i>Live</span></div>` : ""}
          <div class="wrap${this._cfg.side === false ? (this._cfg.slot ? " slotted" : " solo") : ""}"><svg class="fl" viewBox="0 0 ${W} ${H}" role="img" aria-label="Live energy flow">${lines}${nodes}</svg>${side}${this._cfg.slot ? '<slot name="side"></slot>' : ""}</div>
        </ha-card>`;
    }
  }

  const CSS = `
:host{display:block}
ha-card{display:block}
ha-card{--bg:#E9ECF1;--surf:#EEF1F5;--hi:#FFFFFF;--lo:#C9CED8;--tx:#1E2229;--mu:#6B7280;--track:#D6DAE2;
  background:var(--bg);color:var(--tx);border:none;border-radius:28px;padding:20px 22px 18px;
  box-shadow:9px 9px 22px var(--lo),-9px -9px 22px var(--hi);font-family:"Inter Tight","Inter",system-ui,sans-serif;overflow:hidden}
ha-card.dark{--bg:#1C1F26;--surf:#20242C;--hi:#262B34;--lo:#121419;--tx:#ECEEF2;--mu:#99A0AD;--track:#2C313B}
/* inside aura-domu: its own palette and light reach us as inherited custom properties */
ha-card.emb{--bg:transparent;--surf:var(--high,#EEF1F5);--hi:var(--lift,#fff);--lo:var(--drop,#C9CED8);--tx:var(--ink,#1E2229);--mu:var(--muted,#6B7280);--track:var(--low,#D6DAE2);
  background:var(--convex,#E9ECF1);border:1px solid var(--edge,transparent);box-shadow:var(--raised,none);border-radius:26px;padding:12px 18px 16px}
.hd{display:flex;justify-content:space-between;align-items:center;font-size:17px;font-weight:600;letter-spacing:-.01em;margin-bottom:4px}
.live{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:500;color:var(--mu)}
.live i{width:7px;height:7px;border-radius:50%;background:#3FA77A;animation:bl 1.6s ease-in-out infinite}
@keyframes bl{50%{opacity:.3}}
.fl{width:100%;height:auto;display:block}
ha-card.emb .fl{max-height:440px;margin:0 auto}
.ln{fill:none;stroke:var(--track);stroke-width:4;stroke-linecap:round}
.ln.on{stroke:color-mix(in srgb,var(--lc) 45%,var(--track))}
.disc{fill:var(--surf);filter:drop-shadow(5px 5px 9px var(--lo)) drop-shadow(-5px -5px 9px var(--hi))}
.halo{fill:var(--nc);opacity:.1;transform-box:fill-box;transform-origin:center;animation:br var(--bp,5s) ease-in-out infinite;animation-delay:var(--bd,0s)}
.halo.beat{animation-name:hb}
@keyframes br{0%,100%{transform:scale(1);opacity:var(--op,.1)}50%{transform:scale(var(--ba,1.05));opacity:calc(var(--op,.1) + .14)}}
@keyframes hb{0%,100%{transform:scale(1);opacity:var(--op,.1)}12%{transform:scale(var(--ba,1.08));opacity:calc(var(--op,.1) + .2)}26%{transform:scale(1.01)}40%{transform:scale(calc(var(--ba,1.08) - .02));opacity:calc(var(--op,.1) + .12)}62%{transform:scale(1)}}
.rip{fill:none;stroke:var(--nc);stroke-width:2;opacity:0;transform-box:fill-box;transform-origin:center;animation:rp 2.4s ease-out infinite}
@keyframes rp{0%{transform:scale(1);opacity:.5}100%{transform:scale(1.5);opacity:0}}
.rays line{stroke:var(--nc);stroke-width:2.4;stroke-linecap:round;opacity:.7}
.rays{transform-box:fill-box;transform-origin:center;animation:sp var(--sp,90s) linear infinite;animation-delay:var(--sd,0s)}
@keyframes sp{to{transform:rotate(360deg)}}
.wv path{fill:var(--nc);opacity:.3;animation:wvm var(--wp,4s) linear infinite;animation-delay:var(--wd,0s)}
@keyframes wvm{to{transform:translateX(-96px)}}
.fd{fill:none;stroke:var(--lc);stroke-width:3;stroke-linecap:round;stroke-dasharray:3 13;opacity:.55;animation:fdm var(--fp,1.2s) linear infinite}
@keyframes fdm{to{stroke-dashoffset:-16}}
.ring{fill:none;stroke:color-mix(in srgb,var(--nc) 70%,transparent);stroke-width:2.2}
.ic{fill:none;stroke:var(--nc);stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.val{font-size:16px;font-weight:650;fill:var(--tx);text-anchor:middle;letter-spacing:-.02em}
.sub{font-size:10px;fill:var(--mu);text-anchor:middle}
.lab{font-size:12.5px;font-weight:600;fill:var(--mu);text-anchor:middle}
ha-card{container-type:inline-size}
.wrap{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(210px,1fr);gap:18px;align-items:center}
.wrap.solo{grid-template-columns:1fr}
.wrap.slotted{grid-template-columns:minmax(0,1.35fr) minmax(260px,1fr);align-items:stretch;gap:8px}
@container (max-width:720px){.wrap.slotted{grid-template-columns:1fr}}
.side{display:flex;flex-direction:column;gap:14px}
.soc{padding:14px 16px;border-radius:20px;background:var(--surf);box-shadow:4px 4px 10px var(--lo),-4px -4px 10px var(--hi)}
.soch{display:flex;align-items:center;gap:8px;font-size:12.5px}
.dot{width:9px;height:9px;border-radius:50%;background:var(--sc);flex:none}
.socn{font-weight:600;color:var(--tx)}.socs{margin-left:auto;color:var(--mu);font-size:11.5px;white-space:nowrap}
.socv{font-size:34px;font-weight:600;letter-spacing:-.03em;line-height:1.1;margin:6px 0 10px;color:var(--tx)}
.socv small{font-size:16px;color:var(--mu);margin-left:2px}.socv em{display:block;font-style:normal;font-size:11.5px;font-weight:400;letter-spacing:0;color:var(--mu)}
.cell{position:relative;height:14px;border-radius:8px;background:var(--track);overflow:hidden;box-shadow:inset 2px 2px 5px var(--lo)}
.cell b{display:block;height:100%;border-radius:8px;background:linear-gradient(90deg,color-mix(in srgb,var(--sc) 75%,#000 0%),color-mix(in srgb,var(--sc) 55%,#fff));transition:width .8s}
.cell i{position:absolute;top:3px;bottom:3px;width:1px;background:color-mix(in srgb,var(--tx) 14%,transparent)}
@container (max-width:640px){.wrap{grid-template-columns:1fr}.side{flex-direction:row}.soc{flex:1;min-width:0;padding:12px}.socv{font-size:28px}.soch{flex-wrap:wrap}.socs{margin-left:0;width:100%;white-space:normal}}
@media (prefers-reduced-motion:reduce){animateMotion{display:none}.halo,.rip,.rays,.wv path,.fd{animation:none}.rip{display:none}}`;

  customElements.define("ampx-flow-card", AmpxFlowCard);

  /* aura-domu bridge: put the flow at the top of aura's Energy tab.
   * aura draws #energy-body with setHTML on each refresh; the flow lives in its own slot just above it,
   * so aura never overwrites it. Turn off with `energy_page: {flow: false}`; entity overrides go in
   * `energy_page.flow: {...}` with the same keys as the card. */
  const mountInAura = aura => {
    const flow = (aura.config && (aura.config.energy_page || aura.config.energy) || {}).flow;
    const root = aura.shadowRoot, body = root && root.querySelector("#energy-body");
    if (flow === false || !body || !aura._hass) return;
    let slot = root.querySelector("#ampx-flow-slot");
    if (!slot) {
      slot = document.createElement("section");
      slot.id = "ampx-flow-slot";
      slot.className = "block";
      slot.innerHTML = `<div class="block-head"><h2><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>Energy flow</h2><span class="count">live</span></div>`;
      const card = document.createElement("ampx-flow-card");
      card.setConfig({ embedded: true });
      slot.appendChild(card);
      body.parentNode.insertBefore(slot, body);
    }
    /* per-house overrides from the gear (AmpX ui prefs, tile "flow") win over the card config and AmpX defaults */
    const evkw = typeof aura.tcfg === "function" ? (aura.tcfg("charge") || {}).ev_kw : null;
    const saved = Object.assign({}, (aura.uiPrefs || {}).flow || {});
    delete saved.hide;
    ["grid_invert", "battery_invert"].forEach(k => { if (k in saved) saved[k] = !!Number(saved[k]); });
    const cfg = { ...(evkw ? { ev_power: evkw } : {}), ...(flow && typeof flow === "object" ? flow : {}), ...saved, embedded: true, ...(aura.localName === "ampx-home" ? { side: false, slot: true } : {}) };
    const sig = JSON.stringify(cfg), card = slot.querySelector("ampx-flow-card");
    if (slot.__cfg !== sig) { card.setConfig(cfg); slot.__cfg = sig; }
    slot.hidden = !!aura._eview && aura._eview !== "today"; // Today only; other Energy views have their own content
    card.hass = aura._hass;
    if (typeof aura.placeNow === "function") aura.placeNow();
  };
  /* Home screen: one energy chip in front of aura's own chips (leaf = solar or self-powered,
   * battery = running on the battery, plug = importing; amber in the cheap window, orange otherwise).
   * Turn off with `energy_page: {status: false}`. */
  const statusChip = aura => {
    const ep = aura.config && (aura.config.energy_page || aura.config.energy) || {};
    const summary = aura.shadowRoot && aura.shadowRoot.querySelector("#summary");
    if (ep.status === false || !summary || !aura._hass) return;
    const old = summary.querySelector(".ampx-eco");
    if (!summary.querySelector(".state-chip:not(.ampx-eco)")) { if (old) old.remove(); return; } // an event text is showing
    if (!aura.__ampxProbe) {
      aura.__ampxProbe = document.createElement("ampx-flow-card");
      aura.__ampxProbe.setConfig({ ...(ep.flow && typeof ep.flow === "object" ? ep.flow : {}), embedded: true });
    }
    const probe = aura.__ampxProbe;
    probe.hass = aura._hass;
    if (!probe._map) return; // AmpX mapping still loading
    const st = probe.status(), chip = old || document.createElement("span");
    chip.className = "state-chip ampx-eco";
    chip.title = "Home energy (AmpX)";
    chip.dataset.kind = st.kind;
    chip.style.cssText = `color:${st.color};box-shadow:inset 0 0 0 1px color-mix(in srgb,${st.color} 45%,transparent),var(--raised-xs,none);font-weight:600`;
    chip.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="${st.color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="color:${st.color}"><path d="${ICON[st.icon]}"/></svg>${esc(st.text)}`;
    if (!old) summary.insertBefore(chip, summary.firstChild);
  };
  const wrap = (proto, name, after) => {
    const original = proto[name];
    if (typeof original !== "function") return;
    proto[name] = function (...args) {
      const out = original.apply(this, args);
      try { after(this); } catch (err) { console.warn(`AmpX in aura-domu (${name}):`, err); }
      return out;
    };
  };
  for (const tag of ["aura-domu", "ampx-home"]) // the original card and AmpX's own version of it
    customElements.whenDefined(tag).then(() => {
      const proto = customElements.get(tag).prototype;
      if (proto.__ampxFlow) return;
      proto.__ampxFlow = true;
      wrap(proto, "renderEnergy", mountInAura);
      wrap(proto, "renderStage", statusChip);
    });
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "ampx-flow-card", name: "AmpX energy flow", description: "Live solar, grid, battery and car flow around the home (works with AmpX or any power sensors).", preview: true });
})();
