/* AmpX energy flow card — live solar / grid / battery / car flow around the home.
 *
 *   type: custom:ampx-flow-card
 *   # everything below is optional; by default it reads AmpX's own sensor mapping
 *   title: Energy flow
 *   ev_power: sensor.ev_charger_power
 *   pv: sensor.x  grid: sensor.x  battery: sensor.x  load: sensor.x  soc: sensor.x  ev_soc: sensor.x
 *   grid_invert: false   battery_invert: true     # battery +charging, grid +import after inversion
 *   theme: auto | light | dark
 *   style: neural | classic        # neural is the particle ring; classic is the plain diagram
 *
 * Soft surfaces, Inter Tight, no frame of its own, so it sits cleanly inside the Hearth panel.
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
      this._cfg = { title: "Energy flow", theme: "auto", style: "halo", ...(config || {}) };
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

    /* ---- Neural shell: the flow as a living particle ring, drawn on a canvas -------------------------------
     * Each input is a bundle of curved filaments with glowing comets travelling along them (linear, they loop).
     * The ring is the home: its particles light up on the side facing whatever is feeding or taking power,
     * and a wave runs round it faster the more the house uses. Every number is eased toward its target, so
     * a change of power retargets smoothly instead of jumping. Reduced motion draws one still frame. */
    _nInit() {
      const cv = this.shadowRoot.querySelector("canvas.neural");
      if (!cv) { this._cv = null; return; }
      this._cv = cv;
      this._ctx = cv.getContext ? cv.getContext("2d") : null;
      if (!this._ctx) return;
      const W = 600, H = 440, dpr = Math.min((typeof devicePixelRatio === "number" && devicePixelRatio) || 1, 2);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      this._dpr = dpr;
      const low = (typeof navigator !== "undefined" && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (typeof innerWidth === "number" && innerWidth < 700);
      const n = low ? 640 : 1300, parts = [];
      for (let i = 0; i < n; i++) parts.push({ u: Math.random() * 6.2832, v: Math.random() * 6.2832, sz: 0.9 + Math.random() * 1.5, k: 0.6 + Math.random() * 0.8 });
      const ns = this._ns || (this._ns = { cur: null, last: 0, burst: [0, 0, 0, 0], prev: new Map(), cost: 0, frames: 0 });
      ns.bg = null; ns.pp = null; ns.narrow = null; ns.cur = ns.cur || null;
      ns.parts = parts; ns.use = n;
      // colours come from the card, so the picture follows the theme (and the Hearth palette when embedded)
      this._nColors(ns);
      this._reduce = !!(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
      this._nRun();
    }
    /* Text and glow colours follow the card's palette. Read again every second, because Hearth can switch
     * Dark/Light without any data change, and the canvas would keep the old ink (white on white). */
    _nColors(ns) {
      const cs = typeof getComputedStyle === "function" && this._cv ? getComputedStyle(this._cv) : null, tok = (k, d) => (cs && cs.getPropertyValue(k).trim()) || d;
      let dk = this._dark();
      if (this._cfg.embedded && cs) { // inside Hearth the panel's own theme decides, not Home Assistant's
        const m = /^#([0-9a-f]{6})/i.exec(tok("--tx", "")) ; // light ink = dark surface
        if (m) { const n = parseInt(m[1], 16); dk = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 140; }
      }
      ns.dark = dk; ns.ink = tok("--tx", dk ? "#ECEEF2" : "#1E2229"); ns.mu = tok("--mu", dk ? "#99A0AD" : "#6B7280");
      ns.colAt = typeof performance !== "undefined" ? performance.now() : 0;
    }
    _nRun() {
      if (!this._ctx || this._raf) return;
      if (this._reduce) { this._nFrame(performance.now(), true); return; } // one still frame
      if (this._off) return;
      const tick = ts => { this._raf = requestAnimationFrame(tick); if (this._ns && ts - (this._ns.colAt || 0) > 1000) this._nColors(this._ns); this._nFrame(ts); };
      this._raf = requestAnimationFrame(tick);
    }
    _nStop() { if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; } if (this._ns) this._ns.last = 0; }

    /* ---- Orbs: five glowing nodes joined by pipes, with water-drop particles that carry the real power ------
     * Solar top, grid left, battery bottom, home right, car above home. Every pipe meets at a bus in the middle.
     * A pipe's droplets follow its eased power: bigger, brighter, faster and closer together as kW rises, none at
     * zero, and they turn round when the flow does. The glow and the sparks round each orb follow its power too. */
    _oFrame(ts, still) {
      const ctx = this._ctx, ns = this._ns, tg = this._nt, cv = this._cv;
      if (!ctx || !ns || !tg || !cv) return;
      const t = ts / 1000, dt = ns.last ? Math.min((ts - ns.last) / 1000, 0.1) : 0.016;
      if (!still && ns.last && ts - ns.last < 14) return;
      ns.last = ts;
      const dpr = this._dpr, dk = ns.dark !== false, ink = ns.ink || "#ECEEF2", mu = ns.mu || "#99A0AD";
      const K = dk ? { sun: [255, 214, 130], imp: [255, 148, 168], exp: [120, 232, 200], idle: [168, 182, 204], bat: [96, 226, 222], car: [172, 160, 255], home: [128, 190, 255] }
        : { sun: [236, 170, 50], imp: [228, 96, 122], exp: [36, 176, 150], idle: [134, 148, 170], bat: [20, 172, 182], car: [118, 108, 240], home: [64, 134, 240] };

      // layout follows the width it is shown at: wide for panels, tall for phones
      const narrow = (cv.clientWidth || 700) < 520;
      if (ns.narrow !== narrow || !ns.pp) {
        ns.narrow = narrow;
        const W = narrow ? 420 : 760, H = narrow ? 660 : 620, R = narrow ? 41 : 60, mx = W / 2, my = narrow ? 332 : 310, gx = narrow ? 56 : 96, ty = narrow ? 86 : 92, hc = narrow ? 24 : 33;
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.aspectRatio = `${W}/${H}`;
        ns.L = { W, H, R, hc, bus: [mx, my], pv: [mx, ty], grid: [gx, my], batt: [mx, H - ty], home: [W - gx, my], ev: [W - gx, ty] };
        ns.pp = [[], [], [], [], []]; ns.acc = [0, 0, 0, 0, 0]; ns.pd = [0, 0, 0, 0, 0]; ns.hd = [1, 1, 1, 1, 1];
        ns.hp = Array.from({ length: 34 }, () => ({ a: Math.random() * 6.2832, r: Math.random(), w: (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random()), sz: 0.8 + Math.random() * 1.2 }));
        ns.np = [0, 1, 2, 3, 4].map(() => ({
          rim: Array.from({ length: narrow ? 34 : 49 }, () => ({ a: Math.random() * 6.2832, r: Math.random(), w: 0.6 + Math.random() * 0.8, sz: 0.8 + Math.random() * 1.3 })),
          in: Array.from({ length: narrow ? 29 : 42 }, () => ({ a: Math.random() * 6.2832, r: Math.random(), w: (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.8), sz: 0.8 + Math.random() * 1.4 })),
        }));
      }
      const { W, H, R, bus } = ns.L, fs = narrow ? 0.78 : 1, hc = ns.L.hc, hOut = hc + (narrow ? 20 : 26);

      const goal = { pv: tg.f.pv, grid: tg.f.grid, batt: tg.f.batt, ev: tg.f.ev, home: tg.f.home, hv: tg.f.home + tg.f.ev, soc: tg.soc ?? 0, es: tg.evSoc ?? 0 };
      if (!ns.cur) ns.cur = { ...goal };
      const k = still ? 1 : 1 - Math.exp(-dt * 2.6), cur = ns.cur;
      for (const key in goal) cur[key] += (goal[key] - cur[key]) * k;

      const gcol = cur.grid > 0.05 ? K.imp : cur.grid < -0.05 ? K.exp : K.idle;
      // intensity = live kW over each component's capacity (card options max_pv, max_grid, max_battery, max_ev, max_home)
      const cap = (v, d) => (Number.isFinite(+v) && +v > 0 ? +v : d), c = this._cfg;
      const CAP = { pv: cap(c.max_pv, 9.8), grid: cap(c.max_grid, 16), batt: cap(c.max_battery, 9.2), ev: cap(c.max_ev, 7.2), home: cap(c.max_home, 16) };
      const ap = (kw, id) => Math.min(Math.abs(kw) / CAP[id], 1);
      const N = [
        { id: "pv", name: "SOLAR", kw: cur.pv, col: K.sun, val: fmt(cur.pv), sub: tg.pvToday !== null ? `${tg.pvToday.toFixed(1)} kWh today` : "" },
        { id: "grid", name: "GRID", kw: cur.grid, col: gcol, val: fmt(cur.grid), sub: cur.grid > 0.05 ? "IMPORT" : cur.grid < -0.05 ? "EXPORT" : "IDLE" },
        { id: "batt", name: tg.bName.toUpperCase(), kw: cur.batt, col: K.bat, val: fmt(cur.batt), arc: tg.soc !== null ? cur.soc : null,
          sub: (tg.soc !== null ? `${Math.round(cur.soc)}% \u00b7 ` : "") + (cur.batt > 0.05 ? "charging" : cur.batt < -0.05 ? "supplying" : "standby") },
        { id: "home", name: "HOME", kw: cur.hv, col: K.home, val: fmt(cur.home), sub: cur.pv > 0.05 ? `${Math.min(100, Math.round((cur.pv / Math.max(cur.hv, 0.01)) * 100))}% solar` : "" },
        { id: "ev", name: tg.eName.toUpperCase(), kw: cur.ev, col: K.car, val: fmt(cur.ev), arc: tg.evSoc !== null ? cur.es : null,
          sub: (tg.evSoc !== null ? `${Math.round(cur.es)}% \u00b7 ` : "") + (cur.ev >= 0.05 ? "charging" : "idle") },
      ];
      const pos = { pv: ns.L.pv, grid: ns.L.grid, batt: ns.L.batt, home: ns.L.home, ev: ns.L.ev };
      N.forEach(n => { n.c = pos[n.id]; n.a = ap(n.kw, n.id); });
      // pipes: from, to, power, direction (1 = from to to) and colour. All meet at the bus, car hangs off the home.
      const seg = (A, B, ra, rb) => { const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l; return [[A[0] + ux * ra, A[1] + uy * ra], [B[0] - ux * rb, B[1] - uy * rb]]; };
      const gap = 8;
      // a pipe turns round only once power clearly passes the other way, so noise around zero cannot keep resetting it
      const sticky = (i, kw, want) => { if (Math.abs(kw) >= 0.1) ns.hd[i] = want; return ns.hd[i]; };
      const P = [
        { s: seg(pos.pv, bus, R + gap, hOut), kw: Math.abs(cur.pv), cap: CAP.pv, dir: 1, col: K.sun },
        { s: seg(pos.grid, bus, R + gap, hOut), kw: Math.abs(cur.grid), cap: CAP.grid, dir: sticky(1, cur.grid, cur.grid >= 0 ? 1 : -1), col: gcol },
        { s: seg(pos.batt, bus, R + gap, hOut), kw: Math.abs(cur.batt), cap: CAP.batt, dir: sticky(2, cur.batt, cur.batt <= 0 ? 1 : -1), col: K.bat },
        { s: seg(bus, pos.home, hOut, R + gap), kw: cur.hv, cap: CAP.home, dir: 1, col: K.home },
        { s: seg(pos.home, pos.ev, R + gap, R + gap), kw: Math.abs(cur.ev), cap: CAP.ev, dir: 1, col: K.car },
      ];

      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "source-over"; ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round"; ctx.textAlign = "center";
      const add = dk ? "lighter" : "source-over", rgb = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;
      const mono = "ui-monospace,'IBM Plex Mono',SFMono-Regular,Menlo,monospace";

      // pipes and the micro-droplets inside them. f is the flow intensity: live kW over the component's capacity.
      P.forEach((p, i) => {
        const [A, B] = p.s, dx = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dx, dy) || 1, f = Math.min(p.kw / p.cap, 1), on = p.kw >= 0.02 && f >= 0.004;
        // no pipe is drawn: only the particles show the path, and only while power flows
        // density is mostly a count: spacing shrinks from about 66 px to 6 px as the intensity goes 0 to 100%; speed and size barely move
        const arr = ns.pp[i], sp = 10 + 50 * f, spacing = (6 + 60 * (1 - f) * (1 - f)) / 1.3;
        const mk = u => ({ s: u, k: 0.7 + Math.random() * 0.6, w: Math.random() - 0.5, v: 0.8 + Math.random() * 0.4 });
        if (!on || ns.pd[i] !== p.dir) { // switched on or turned round: start with the water already along the pipe
          arr.length = 0; ns.acc[i] = 0; ns.pd[i] = p.dir; if (!on) return;
          for (let d = Math.random() * spacing; d < len; d += spacing * (0.7 + Math.random() * 0.6)) arr.push(mk(d / len));
        }
        if (still) { arr.length = 0; for (let d = spacing * 0.5; d < len; d += spacing) arr.push({ s: d / len, k: 1, w: (d * 7.3 % 1) - 0.5, v: 1 }); }
        else {
          ns.acc[i] += sp / spacing * dt;
          while (ns.acc[i] >= 1) { ns.acc[i] -= 1; arr.push(mk(0)); }
          if (arr.length > 145) arr.splice(0, arr.length - 145);
          for (const q of arr) q.s += sp * q.v / len * dt;
          for (let j = arr.length - 1; j >= 0; j--) if (arr[j].s > 1) arr.splice(j, 1);
        }
        const ang = Math.atan2(dy, dx) + (p.dir < 0 ? Math.PI : 0), ca = Math.cos(ang), sa = Math.sin(ang), nx = -dy / len, ny = dx / len;
        ctx.globalCompositeOperation = add; ctx.lineCap = "round";
        for (const q of arr) {
          const u = p.dir > 0 ? q.s : 1 - q.s, wob = q.w * (5 + 7 * f) + Math.sin(t * 1.3 + q.k * 11) * 0.9;
          const x = A[0] + dx * u + nx * wob, y = A[1] + dy * u + ny * wob;
          const fade = Math.min(q.s / 0.08, (1 - q.s) / 0.08, 1), rad = (0.55 + 0.6 * f) * q.k, al = fade * (0.75 + 0.25 * f); // always tiny
          ctx.fillStyle = rgb(p.col, al * (dk ? 0.2 : 0.12)); ctx.beginPath(); ctx.arc(x, y, rad * 3.2, 0, 6.2832); ctx.fill();
          ctx.fillStyle = rgb(p.col, al); ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.2832); ctx.fill();
        }
        ctx.globalCompositeOperation = "source-over";
      });
      // the controller: a living core whose two rings show how supply is split and where it is going
      {
        const [hx, hy] = bus, load = Math.min(cur.hv / 6, 1), sw = still ? 0 : t;
        const sup = [[cur.pv, K.sun], [Math.max(cur.grid, 0), K.imp], [Math.max(-cur.batt, 0), K.bat]];
        const dem = [[cur.home, K.home], [cur.ev, K.car], [Math.max(-cur.grid, 0), K.exp], [Math.max(cur.batt, 0), K.bat]];
        const tot = dem.reduce((q, d) => q + d[0], 0), pulse = 1 + (still ? 0 : 0.05 * Math.sin(sw * (1.6 + load * 3)));
        const cR = hc * pulse;
        let g = ctx.createRadialGradient(hx, hy, hc * 0.5, hx, hy, hOut * 1.5);
        g.addColorStop(0, rgb(K.home, dk ? 0.16 + load * 0.2 : 0.1 + load * 0.12)); g.addColorStop(1, rgb(K.home, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hx, hy, hOut * 1.5, 0, 6.2832); ctx.fill();
        g = ctx.createRadialGradient(hx - cR * 0.3, hy - cR * 0.35, cR * 0.1, hx, hy, cR);
        g.addColorStop(0, dk ? "rgba(225,240,255,.34)" : "rgba(255,255,255,.95)"); g.addColorStop(1, rgb(K.home, dk ? 0.12 : 0.16));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hx, hy, cR, 0, 6.2832); ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.arc(hx, hy, cR - 1, 0, 6.2832); ctx.clip(); ctx.globalCompositeOperation = add;
        for (const p of ns.hp) { // thinking sparks, tinted by the side of the core they are on
          const an = p.a + sw * p.w * (0.3 + load * 1.4), rr = cR * (0.15 + 0.8 * p.r), q = Math.round(((an % 6.2832) + 6.2832) % 6.2832 / 1.5708) % 4;
          ctx.fillStyle = rgb([K.home, K.batt, K.sun, K.imp][q] || K.home, (0.3 + 0.4 * load) * (dk ? 1 : 0.8));
          ctx.beginPath(); ctx.arc(hx + rr * Math.cos(an), hy + rr * Math.sin(an), p.sz, 0, 6.2832); ctx.fill();
        }
        ctx.restore(); ctx.globalCompositeOperation = "source-over";
        const ring = (items, rad, wid, dir) => { // rings of tiny particles: arcs sized by each share of the total, turning slowly
          const sum = items.reduce((q, d) => q + d[0], 0), step = (narrow ? 3 : 3.4) / 1.3, dr = wid * 0.3;
          const dots = (a0, a1, col, al) => { for (let a = a0, n = 0; a < a1; a += step / rad, n++) { const tw = still ? 1 : 0.65 + 0.35 * Math.sin(sw * 3 + n * 1.7 + rad); ctx.fillStyle = rgb(col, al * tw); ctx.beginPath(); ctx.arc(hx + rad * Math.cos(a), hy + rad * Math.sin(a), dr * (0.8 + 0.4 * tw), 0, 6.2832); ctx.fill(); } };
          if (sum < 0.05) { dots(0, 6.2832, dk ? [160, 170, 190] : [90, 100, 120], 0.35); return; }
          const act = items.filter(d => d[0] >= 0.05), gapA = act.length > 1 ? 0.14 : 0;
          let a0 = dir * sw * (0.25 + load * 0.5) - Math.PI / 2;
          for (const [kw, col] of act) { const span = kw / sum * (6.2832 - gapA * act.length); dots(a0, a0 + span, col, 0.95); a0 += span + gapA; }
        };
        ring(dem, hc + (narrow ? 6 : 8), narrow ? 3 : 4, -1);
        ring(sup, hc + (narrow ? 13 : 17), narrow ? 3 : 4, 1);
        ctx.fillStyle = mu; ctx.font = `700 ${Math.round(8 * fs + 1)}px ${mono}`; ctx.fillText("AmpX", hx, hy - 7 * fs);
        ctx.fillStyle = ink; ctx.font = `700 ${Math.round(12 * fs + 1)}px ${mono}`; ctx.fillText(fmt(tot), hx, hy + 8 * fs);
      }

      // the orbs
      N.forEach((n, i) => {
        const [x, y] = n.c, a = n.a, col = n.col;
        ctx.globalCompositeOperation = "source-over";
        let g = ctx.createRadialGradient(x, y, R * 0.7, x, y, R * (1.5 + a * 0.45));
        g.addColorStop(0, rgb(col, dk ? 0.1 + a * 0.3 : 0.06 + a * 0.2)); g.addColorStop(1, rgb(col, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R * (1.5 + a * 0.45), 0, 6.2832); ctx.fill();
        g = ctx.createRadialGradient(x - R * 0.25, y - R * 0.3, R * 0.1, x, y, R);
        g.addColorStop(0, rgb(col, dk ? 0.34 + a * 0.18 : 0.2 + a * 0.1)); g.addColorStop(1, rgb(col, dk ? 0.14 : 0.1));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, 6.2832); ctx.fill();
        const sw = still ? 0 : t, np = ns.np[i], spin = 0.12 + a * 0.9;
        ctx.save(); ctx.beginPath(); ctx.arc(x, y, R - 2, 0, 6.2832); ctx.clip(); ctx.globalCompositeOperation = add; // swirling plasma inside
        for (const p of np.in) {
          const an = p.a + sw * p.w * spin, rr = R * (0.2 + 0.75 * p.r);
          ctx.fillStyle = rgb(col, (0.2 + 0.45 * a) * (dk ? 1 : 0.8)); ctx.beginPath(); ctx.arc(x + rr * Math.cos(an), y + rr * Math.sin(an), p.sz * (0.8 + a * 0.6), 0, 6.2832); ctx.fill();
        }
        ctx.restore();
        ctx.globalCompositeOperation = add;
        for (const p of np.rim) { // sparks lifting off the edge
          const an = p.a + sw * p.w * (0.15 + a * 1.1), rr = R + 4 + p.r * 10 * (1 + a * 0.7);
          ctx.fillStyle = rgb(col, (0.25 + 0.6 * a) * (1 - p.r * 0.6)); ctx.beginPath(); ctx.arc(x + rr * Math.cos(an), y + rr * Math.sin(an), p.sz * (0.7 + a * 0.9), 0, 6.2832); ctx.fill();
        }
        if (n.id === "pv" && a > 0.02) { // sun rays
          ctx.lineWidth = 2.4; ctx.strokeStyle = rgb(col, 0.35 + a * 0.4);
          for (let q = 0; q < 16; q++) { const an = q / 16 * 6.2832 + sw * 0.1, l = 6 + 18 * a * (0.6 + 0.4 * Math.sin(sw * 2 + q * 1.7)); ctx.beginPath(); ctx.moveTo(x + (R + 14) * Math.cos(an), y + (R + 14) * Math.sin(an)); ctx.lineTo(x + (R + 14 + l) * Math.cos(an), y + (R + 14 + l) * Math.sin(an)); ctx.stroke(); }
        }
        ctx.globalCompositeOperation = "source-over";
        if (n.arc !== null && n.arc !== undefined) { // charge round the orb
          ctx.lineWidth = 4; ctx.strokeStyle = dk ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.1)"; ctx.beginPath(); ctx.arc(x, y, R + 9, 0, 6.2832); ctx.stroke();
          ctx.strokeStyle = rgb(col, 0.95); ctx.beginPath(); ctx.arc(x, y, R + 9, -Math.PI / 2, -Math.PI / 2 + 6.2832 * Math.max(0, Math.min(n.arc, 100)) / 100); ctx.stroke();
        }
        ctx.fillStyle = rgb(col, 1); ctx.font = `700 ${Math.round(11 * fs)}px ${mono}`; ctx.fillText(n.name, x, y - R * 0.44);
        ctx.fillStyle = ink; ctx.font = `700 ${Math.round(26 * fs)}px ${mono}`; ctx.fillText(n.val, x, y + 8 * fs);
        ctx.fillStyle = mu; ctx.font = `${Math.round(11 * fs)}px ${mono}`; ctx.fillText(n.sub, x, y + R * 0.52);
      });
    }

    _nFrame(ts, still) {
      if (this._cfg.style !== "shell") return this._oFrame(ts, still);
      const ctx = this._ctx, ns = this._ns, tg = this._nt;
      if (!ctx || !ns || !tg) return;
      const t0 = performance.now(), t = ts / 1000, dt = ns.last ? Math.min((ts - ns.last) / 1000, 0.1) : 0.016;
      if (!still && ns.last && ts - ns.last < 24) return; // about 40 frames a second is plenty and kinder to a wall tablet
      ns.last = ts;
      const goal = { pv: tg.f.pv, grid: tg.f.grid, batt: tg.f.batt, ev: tg.f.ev, home: tg.f.home, hv: tg.f.home + tg.f.ev, soc: tg.soc ?? 0, es: tg.evSoc ?? 0 };
      if (!ns.cur) ns.cur = { ...goal };
      const k = still ? 1 : 1 - Math.exp(-dt * 2.6), cur = ns.cur;
      for (const key in goal) cur[key] += (goal[key] - cur[key]) * k;

      const dk = ns.dark !== false, ink = ns.ink || "#ECEEF2", mu = ns.mu || "#99A0AD";
      // light themes draw with ordinary blending and deeper colours, dark themes add light onto the dark
      const K = dk ? { sun: [233, 162, 59], imp: [224, 103, 90], exp: [79, 163, 107], idle: [140, 147, 160], bat: [63, 167, 122], car: [155, 107, 214], ring: [91, 141, 239] }
        : { sun: [214, 134, 18], imp: [205, 72, 58], exp: [38, 138, 80], idle: [120, 128, 142], bat: [28, 140, 98], car: [124, 76, 196], ring: [52, 98, 214] };
      const W = 600, H = 440, CX = 300, CY = 222, R = 96, r = 28, th = 0.55, cT = Math.cos(th), sT = Math.sin(th);
      const SRC = [
        { ang: -Math.PI / 2, node: [300, 52], col: K.sun, kw: cur.pv, dir: 1, name: "SOLAR", val: cur.pv },
        { ang: Math.PI, node: [64, 222], col: cur.grid > 0.05 ? K.imp : cur.grid < -0.05 ? K.exp : K.idle, kw: cur.grid, dir: cur.grid >= 0 ? 1 : -1, name: "GRID", val: cur.grid, tag: cur.grid > 0.05 ? "IMPORT" : cur.grid < -0.05 ? "EXPORT" : "" },
        { ang: 0, node: [536, 222], col: K.bat, kw: cur.batt, dir: cur.batt <= 0 ? 1 : -1, name: tg.bName.toUpperCase(), val: cur.batt, arc: tg.soc !== null ? cur.soc : null },
        { ang: Math.PI / 2, node: [300, 396], col: K.car, kw: cur.ev, dir: -1, name: tg.eName.toUpperCase(), val: cur.ev, arc: tg.evSoc !== null ? cur.es : null },
      ];
      const load0 = Math.min(cur.hv / 6, 1);
      const act = SRC.map(sc => Math.min(Math.abs(sc.kw) / 5, 1));
      const proj = (u, v) => {
        const rr = R + r * Math.cos(v), x = rr * Math.cos(u), y0 = rr * Math.sin(u), z0 = r * Math.sin(v);
        const y = y0 * cT - z0 * sT, z = y0 * sT + z0 * cT, f = 600 / (600 - z);
        return [CX + x * f, CY + y * f, z, f];
      };

      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "source-over"; ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
      ctx.lineCap = "round";
      for (let i = 0; i < 4; i++) ns.burst[i] *= Math.exp(-dt * 3);

      // filaments and comets
      ctx.globalCompositeOperation = dk ? "lighter" : "source-over";
      const hz = ctx.createRadialGradient(CX, CY, 20, CX, CY, 170); // soft bloom round the ring
      if (dk) { hz.addColorStop(0, `rgba(91,141,239,${(0.04 + load0 * 0.05).toFixed(3)})`); hz.addColorStop(1, "rgba(91,141,239,0)"); ctx.fillStyle = hz; ctx.fillRect(0, 0, W, H); }
      SRC.forEach((sc, i) => {
        const [nx, ny] = sc.node, [ex, ey] = proj(sc.ang, 0), dx = ex - nx, dy = ey - ny, len = Math.hypot(dx, dy) || 1, px = -dy / len, py = dx / len;
        const [cr, cg, cb] = sc.col, a = act[i];
        for (let fi = 0; fi < 2; fi++) {
          const off = (fi - 0.5) * 30, sway = Math.sin(t * 0.6 + fi * 2 + i) * 6;
          const c1x = nx + dx * 0.33 + px * (off + sway), c1y = ny + dy * 0.33 + py * (off + sway);
          const c2x = nx + dx * 0.68 + px * off * 0.45, c2y = ny + dy * 0.68 + py * off * 0.45;
          const B = s => { const q = 1 - s; return [q * q * q * nx + 3 * q * q * s * c1x + 3 * q * s * s * c2x + s * s * s * ex, q * q * q * ny + 3 * q * q * s * c1y + 3 * q * s * s * c2y + s * s * s * ey]; };
          ctx.beginPath(); ctx.moveTo(nx, ny); ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
          ctx.strokeStyle = `rgba(${cr},${cg},${cb},${(dk ? 0.12 + a * 0.28 : 0.14 + a * 0.3).toFixed(3)})`; ctx.lineWidth = 0.9; ctx.stroke();
          const m = a > 0.02 ? 1 + Math.ceil(a * 2) : 0, speed = 0.16 + a * 0.5;
          for (let j = 0; j < m; j++) {
            const raw = ((t * speed + j / m + fi * 0.29 + i * 0.13) % 1 + 1) % 1, key = `${i}.${fi}.${j}`, pv = ns.prev.get(key);
            if (pv !== undefined && raw < pv - 0.5) ns.burst[i] = Math.min(1, ns.burst[i] + 0.4);
            ns.prev.set(key, raw);
            const fade = Math.min(raw / 0.1, 1, (1 - raw) / 0.1), pos = sc.dir > 0 ? raw : 1 - raw;
            for (let q = 4; q >= 0; q--) { // short tail, fainter and smaller with distance
              const ps = pos - q * 0.018 * (sc.dir > 0 ? 1 : -1);
              if (ps < 0 || ps > 1) continue;
              const [x, y] = B(ps), al = fade * (1 - q / 5) * (q ? 0.35 : 0.95);
              ctx.fillStyle = `rgba(${cr},${cg},${cb},${al.toFixed(3)})`;
              ctx.beginPath(); ctx.arc(x, y, (q ? 1.6 : 2.4) * (1 - q * 0.08), 0, 6.2832); ctx.fill();
            }
            const [hx, hy] = B(pos), gr = ctx.createRadialGradient(hx, hy, 0, hx, hy, 11);
            gr.addColorStop(0, `rgba(${cr},${cg},${cb},${(fade * (dk ? 0.5 : 0.22)).toFixed(3)})`); gr.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
            ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(hx, hy, 11, 0, 6.2832); ctx.fill();
          }
        }
      });

      // the ring: its particles take the colour of whatever is feeding or taking power on their side
      const load = Math.min(cur.hv / 6, 1), spd = 1.2 + load * 3.2, n = Math.min(ns.use, ns.parts.length);
      for (let pi = 0; pi < n; pi++) {
        const p = ns.parts[pi], u = p.u + t * 0.05, v = p.v + t * 0.35 * p.k;
        const [sx, sy, z, f] = proj(u, v), depth = Math.max(0, Math.min((z + R + r) / (2 * (R + r)), 1));
        let rr = 0, gg = 0, bb = 0, tot = 0;
        for (let i = 0; i < 4; i++) {
          const c = Math.cos(u - SRC[i].ang), w = (act[i] + ns.burst[i] * 0.9) * (c > 0 ? c * c * c : 0);
          if (w > 0) { rr += SRC[i].col[0] * w; gg += SRC[i].col[1] * w; bb += SRC[i].col[2] * w; tot += w; }
        }
        const mix = Math.min(tot * 1.3, 1), wave = 0.5 + 0.5 * Math.sin(u * 3 - t * spd), base = 0.34 + 0.5 * depth + 0.35 * wave * (0.35 + load);
        const inv = tot > 0 ? 1 / tot : 0;
        const cr = K.ring[0] * (1 - mix) + rr * inv * mix, cg = K.ring[1] * (1 - mix) + gg * inv * mix, cb = K.ring[2] * (1 - mix) + bb * inv * mix;
        const al = Math.min(base * (0.75 + mix * 0.7) * (dk ? 1 : 0.95), 1), sz = p.sz * f * (0.85 + 0.6 * al);
        ctx.fillStyle = `rgba(${cr | 0},${cg | 0},${cb | 0},${al.toFixed(2)})`;
        if (sz < 1.7) ctx.fillRect(sx - sz / 2, sy - sz / 2, sz * 1.3, sz * 1.3); else { ctx.beginPath(); ctx.arc(sx, sy, sz / 2, 0, 6.2832); ctx.fill(); }
      }

      // readouts, drawn solid on top
      ctx.globalCompositeOperation = "source-over";
      ctx.textAlign = "center";
      const mono = "ui-monospace,'IBM Plex Mono',SFMono-Regular,Menlo,monospace";
      SRC.forEach((sc, i) => {
        const [x, y] = sc.node, [cr, cg, cb] = sc.col, col = `rgb(${cr},${cg},${cb})`, a = act[i];
        const gl = ctx.createRadialGradient(x, y, 0, x, y, 26);
        gl.addColorStop(0, `rgba(${cr},${cg},${cb},${(dk ? 0.22 + a * 0.25 : 0.12 + a * 0.16).toFixed(2)})`); gl.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, 26, 0, 6.2832); ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = `rgba(${cr},${cg},${cb},.9)`; ctx.beginPath(); ctx.arc(x, y, 8, 0, 6.2832); ctx.stroke();
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 3.2 + a * 1.6 + (still ? 0 : Math.sin(t * 2.2 + i) * 0.5), 0, 6.2832); ctx.fill();
        if (sc.arc !== null && sc.arc !== undefined) { // charge as an arc round the node
          ctx.lineWidth = 3; ctx.strokeStyle = dk ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.1)"; ctx.beginPath(); ctx.arc(x, y, 14, 0, 6.2832); ctx.stroke();
          ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, y, 14, -Math.PI / 2, -Math.PI / 2 + 6.2832 * Math.max(0, Math.min(sc.arc, 100)) / 100); ctx.stroke();
        }
        const live = sc.arc !== null && sc.arc !== undefined && Math.abs(sc.val) < 0.05;
        ctx.font = `600 19px ${mono}`; ctx.fillStyle = ink; ctx.fillText(live ? `${Math.round(sc.arc)}%` : fmt(sc.val), x, y - 25);
        ctx.font = `600 12px ${mono}`; ctx.fillStyle = col; ctx.fillText(sc.name + (sc.tag ? ` \u00b7 ${sc.tag}` : ""), x, y + 34);
      });
      ctx.font = `700 30px ${mono}`; ctx.fillStyle = ink; ctx.fillText(fmt(cur.home), CX, CY + 10);
      ctx.font = `600 12px ${mono}`; ctx.fillStyle = mu; ctx.fillText("HOME", CX, CY - 22);

      // slow machines shed particles rather than stutter
      ns.cost = ns.cost * 0.95 + (performance.now() - t0) * 0.05;
      if (!still && ++ns.frames % 90 === 0 && ns.cost > 14 && ns.use > 220) ns.use = Math.max(220, Math.round(ns.use * 0.75));
    }

    connectedCallback() {
      // a wall tablet should not animate what nobody can see: pause when off screen or the tab is hidden
      if (this._io || typeof IntersectionObserver === "undefined") return;
      this._vis = true;
      this._io = new IntersectionObserver(es => { this._vis = es[es.length - 1].isIntersecting; this._pause(); });
      this._io.observe(this);
      this._onVis = () => this._pause();
      document.addEventListener("visibilitychange", this._onVis);
    }
    disconnectedCallback() {
      this._nStop();
      if (this._io) { this._io.disconnect(); this._io = null; }
      if (this._onVis) document.removeEventListener("visibilitychange", this._onVis);
    }
    _pause() {
      const svg = this.shadowRoot && this.shadowRoot.querySelector("svg.fl"), off = !this._vis || document.hidden;
      const card = this.shadowRoot && this.shadowRoot.querySelector("ha-card");
      if (card) card.classList.toggle("paused", off);
      if (svg && svg.pauseAnimations) { if (off) svg.pauseAnimations(); else svg.unpauseAnimations(); }
      this._off = off;
      if (off) this._nStop(); else if (this._cv) this._nRun();
    }

    /* ---- Halo: a glowing ring per source, joined to the home by fine parallel lines with pulses of light -------
     * Ring fill is the battery's charge, or how hard a source is working. Pulses run along the lines in the
     * direction power moves; faster, brighter and more of them as kW rises, none at rest. Only transform and
     * opacity animate (the glow breathes, the outer ring turns); the pulses are SVG motion, stopped when the card
     * is hidden and under reduced motion. The picture is rebuilt only when the shape of the flow changes. */
    _haloPaint(c) {
      const { f, soc, txt, gridCol, bName, eName, homeKw, a, band, emb, dark, gauge, bStatus, eStatus, evSoc } = c;
      const W = 600, H = 456, C = [300, 230], R = 70, RS = 36;
      const P = { solar: [300, 78], grid: [84, 230], batt: [516, 230], car: [300, 382] };
      const ph = period => `-${((Date.now() / 1000) % period).toFixed(2)}s`;
      const hex = { solar: COL.solar, grid: gridCol, batt: COL.batt, car: COL.car, home: COL.home };
      const pct = { solar: a(f.pv) * 100, grid: a(f.grid) * 100, batt: Math.max(0, Math.min(soc ?? 0, 100)), car: a(f.ev) * 100, home: a(homeKw) * 100 };
      const kwOf = { solar: f.pv, grid: f.grid, batt: f.batt, car: f.ev, home: homeKw };
      const grad = k => `<linearGradient id="hg-${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hex[k]}"/><stop offset="1" stop-color="color-mix(in srgb, ${hex[k]} 55%, #fff)"/></linearGradient>`;
      const link = (from, rFrom, to, rTo, kw, color, key) => {
        const dx = to[0] - from[0], dy = to[1] - from[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, px = -uy, py = ux;
        const on = Math.abs(kw) >= 0.05, b = band(kw), dur = [3.4, 2.8, 2.1, 1.6, 1.2][b], n = Math.abs(kw) >= 2 ? 4 : Math.abs(kw) >= 0.5 ? 3 : 2;
        const pt = (u, o) => `${(from[0] + ux * u + px * o).toFixed(1)} ${(from[1] + uy * u + py * o).toFixed(1)}`;
        const u0 = rFrom + 7, u1 = len - rTo - 7;
        const hair = [-6, 0, 6].map(o => `<path d="M${pt(u0 + Math.abs(o), o)} L${pt(u1 - Math.abs(o), o)}" class="hl ${on ? "on" : ""} ${o === 0 ? "mid" : ""}" style="--lc:${color}"/>`).join("");
        const d = `M${pt(u0, 0)} L${pt(u1, 0)}`;
        const comet = (i, r, o) => {
          const t = `dur="${dur}s" begin="-${(i * dur / n).toFixed(2)}s" repeatCount="indefinite"`;
          return `<circle r="${r}" fill="${color}" opacity="0"><animateMotion ${t} path="${d}"/><animate attributeName="opacity" ${t} values="0;${o};${o};0" keyTimes="0;.16;.84;1"/></circle>`;
        };
        const dots = on ? Array.from({ length: n }, (_, i) => comet(i, 7, 0.16) + comet(i, 2.8 + Math.min(Math.abs(kw), 6) * 0.25, 0.95)).join("") : "";
        return `<g data-link="${esc(key)}">${hair}${dots}</g>`;
      };
      const lines =
        link(P.solar, RS, C, R, f.pv, COL.solar, "solar") +
        (f.grid >= 0 ? link(P.grid, RS, C, R, f.grid, gridCol, "grid") : link(C, R, P.grid, RS, -f.grid, gridCol, "grid")) +
        (f.batt <= 0 ? link(P.batt, RS, C, R, -f.batt, COL.batt, "battery") : link(C, R, P.batt, RS, f.batt, COL.batt, "battery")) +
        link(C, R, P.car, RS, f.ev, COL.car, "car");
      const ring = (key, [x, y], r, ic, label, labelAt) => {
        const act = Math.min(Math.abs(kwOf[key]) / 6, 1), big = key === "home", bp = (6 - act * 3.2).toFixed(2);
        const [v, sub] = txt[key], ly = labelAt === "above" ? y - r - 24 : y + r + 17;
        const sw = big ? 9 : 7, iy = big ? y - 34 : y - 25, isz = big ? 24 : 18;
        const arc = cls => `<circle cx="${x}" cy="${y}" r="${r}" pathLength="100" class="${cls}" data-ring="${key}" style="--p:${pct[key].toFixed(1)};stroke-width:${cls === "rgg" ? sw + 6 : sw}"/>`;
        return `<g class="hn" style="--nc:${hex[key]};--bp:${bp}s;--bd:${ph(Number(bp))};--ga:${(0.2 + act * 0.35).toFixed(2)}">
          <circle cx="${x}" cy="${y}" r="${r}" class="rt" style="stroke-width:${sw}"/>
          ${arc("rgg")}${arc("rg")}
          <svg x="${x - isz / 2}" y="${iy}" width="${isz}" height="${isz}" viewBox="0 0 24 24" class="ic"><path d="${ICON[ic]}"/></svg>
          <text x="${x}" y="${y + (big ? 14 : 9)}" class="val ${big ? "big" : ""}" data-v="${key}">${esc(v)}</text>
          ${big ? `<text x="${x}" y="${y + 31}" class="sub" data-s="${key}">${esc(sub)}</text>` : ""}
          ${label ? `<text x="${x}" y="${ly}" class="lab">${esc(label)}</text>` : ""}
          ${big ? "" : `<text x="${x}" y="${ly + 13}" class="sub" data-s="${key}">${esc(sub)}</text>`}</g>`;
      };
      const rotS = 90;
      const scene = `<defs>${["solar", "grid", "batt", "car", "home"].map(grad).join("")}</defs>
        <g class="orbit" style="--ob:${ph(rotS)}"><circle cx="${C[0]}" cy="${C[1]}" r="${R + 22}" class="hr"/><circle cx="${C[0]}" cy="${C[1]}" r="${R + 34}" class="hr dash"/></g>
        ${lines}${ring("solar", P.solar, RS, "sun", "Solar", "above")}${ring("grid", P.grid, RS, "grid", "Grid", "below")}${ring("batt", P.batt, RS, "batt", bName, "below")}${ring("car", P.car, RS, "car", eName, "below")}${ring("home", C, R, "home", "", "below")}`;
      const sideOn = this._cfg.side === true;
      const side = sideOn ? `<div class="side">${gauge(bName, soc, this._opt("battery_kwh"), COL.batt, bStatus)}${gauge(eName, evSoc, this._opt("ev_kwh"), COL.car, eStatus)}</div>` : "";
      this.shadowRoot.innerHTML = `<style>${CSS}</style>
        <ha-card class="${emb ? "emb" : dark ? "dark" : "light"}">
          ${this._cfg.title && !emb ? `<div class="hd"><span>${esc(this._cfg.title)}</span><span class="live"><i></i>Live</span></div>` : ""}
          <div class="wrap${sideOn ? "" : (this._cfg.slot ? " slotted" : " solo")}"><svg class="fl hlo" viewBox="0 0 ${W} ${H}" role="img" aria-label="Live energy flow: solar ${esc(fmt(f.pv))}, grid ${esc(fmt(f.grid))}, battery ${soc !== null ? Math.round(soc) + "%" : esc(fmt(f.batt))}, home ${esc(fmt(homeKw))}">${scene}</svg>${side}</div>
        </ha-card>`;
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

      const bName = this._cfg.battery_name || names.battery || "Battery", eName = this._cfg.ev_name || names.ev || "Car";
      const gridCol = f.grid > 0.05 ? COL.imp : f.grid < -0.05 ? COL.exp : COL.grid;
      const homeKw = f.home + f.ev, a = kw => Math.min(Math.abs(kw) / 6, 1);
      const txt = {
        solar: [fmt(f.pv), pvToday !== null ? `${pvToday.toFixed(1)} kWh today` : ""],
        grid: [fmt(f.grid), f.grid > 0.05 ? "importing" : f.grid < -0.05 ? "exporting" : "idle"],
        batt: [soc !== null ? `${Math.round(soc)}%` : fmt(f.batt), f.batt > 0.05 ? `charging ${fmt(f.batt)}` : f.batt < -0.05 ? `giving ${fmt(f.batt)}` : "standby"],
        car: [f.ev >= 0.05 ? fmt(f.ev) : evSoc !== null ? `${Math.round(evSoc)}%` : "—", f.ev >= 0.05 ? (evSoc !== null ? `charging · ${Math.round(evSoc)}%` : "charging") : "not charging"],
        home: [fmt(f.home), f.pv > 0.05 ? `${Math.min(100, Math.round((f.pv / Math.max(homeKw, 0.01)) * 100))}% solar` : ""],
      };
      const bStatus = f.batt > 0.05 ? `charging ${fmt(f.batt)}` : f.batt < -0.05 ? `supplying ${fmt(f.batt)}` : "standby";
      const eStatus = f.ev >= 0.05 ? `charging ${fmt(f.ev)}` : "not charging";
      const lvl = Math.max(0, Math.min(soc ?? 0, 100)) * 96 / 100; // liquid height in the battery disc (2 x r)

      const halo = this._cfg.style === "halo", neural = this._cfg.style !== "classic" && !halo, orbs = neural && this._cfg.style !== "shell";
      this._nt = { f, soc, evSoc, pvToday, bName, eName };
      if (this._ns && this._reduce && this._ctx) this._nFrame(performance.now(), true);
      // The picture is built once and then only its numbers and the liquid level move, so nothing restarts.
      // It is rebuilt when the shape of the flow changes: a link switches on, off or turns round, or power moves a band.
      const lv = kw => (Math.abs(kw) < 0.05 ? 0 : kw < 0 ? -1 : 1), band = kw => [0.05, 0.5, 2, 4].filter(c => Math.abs(kw) >= c).length;
      const shape = JSON.stringify([this._cfg.style, neural, dark, !!this._cfg.embedded, this._cfg.side, this._cfg.slot, this._cfg.title, bName, eName, soc !== null, evSoc !== null,
        ...(neural ? [] : [[f.pv, f.grid, f.batt, f.ev, homeKw].map(k => [lv(k), band(k)]), gridCol])]);
      const root = this.shadowRoot;
      if (shape === this._shape && root.querySelector(neural ? "canvas.neural" : "svg.fl")) {
        for (const [k, [v, sub]] of Object.entries(txt)) {
          const tv = root.querySelector(`[data-v="${k}"]`), ts = root.querySelector(`[data-s="${k}"]`);
          if (tv && tv.textContent !== v) tv.textContent = v;
          if (ts && ts.textContent !== sub) ts.textContent = sub;
        }
        if (neural && this._cv) this._cv.setAttribute("aria-label", `Live energy flow: solar ${fmt(f.pv)}, grid ${fmt(f.grid)}, battery ${soc !== null ? Math.round(soc) + "%" : fmt(f.batt)}, home ${fmt(f.home)}`);
        if (halo) {
          const rp = { solar: a(f.pv) * 100, grid: a(f.grid) * 100, batt: Math.max(0, Math.min(soc ?? 0, 100)), car: a(f.ev) * 100, home: a(homeKw) * 100 };
          root.querySelectorAll("[data-ring]").forEach(el => { const v = rp[el.dataset.ring]; if (v !== undefined) el.style.setProperty("--p", v.toFixed(1)); });
        }
        const bn = root.querySelector('[data-k="batt"]');
        if (bn) bn.style.setProperty("--lv", lvl.toFixed(1));
        root.querySelectorAll(".soc").forEach((el, i) => {
          const pct = i === 0 ? soc : evSoc, st = i === 0 ? bStatus : eStatus, kwh = this._opt(i === 0 ? "battery_kwh" : "ev_kwh"), p = pct === null ? 0 : Math.max(0, Math.min(pct, 100));
          el.querySelector(".socs").textContent = st;
          el.querySelector(".socv").innerHTML = `${pct === null ? "—" : Math.round(pct)}<small>%</small>${kwh ? `<em>${(p / 100 * kwh).toFixed(1)} / ${Math.round(kwh)} kWh</em>` : ""}`;
          el.querySelector(".cell b").style.width = `${p}%`;
        });
        return;
      }
      this._shape = shape;
      const gauge0 = null; // (side panel markup is built below for both pictures)
      void gauge0;
      if (neural) {
        this._nStop();
        const bS = f.batt > 0.05 ? `charging ${fmt(f.batt)}` : f.batt < -0.05 ? `supplying ${fmt(f.batt)}` : "standby";
        const eS = f.ev >= 0.05 ? `charging ${fmt(f.ev)}` : "not charging";
        const gg = (name, pct, kwh, color, status) => {
          const p = pct === null ? 0 : Math.max(0, Math.min(pct, 100));
          return `<div class="soc" style="--sc:${color}"><div class="soch"><span class="dot"></span><span class="socn">${esc(name)}</span><span class="socs">${esc(status)}</span></div>
            <div class="socv">${pct === null ? "—" : Math.round(pct)}<small>%</small>${kwh ? `<em>${(p / 100 * kwh).toFixed(1)} / ${Math.round(kwh)} kWh</em>` : ""}</div>
            <div class="cell"><b style="width:${p}%"></b>${[25, 50, 75].map(t2 => `<i style="left:${t2}%"></i>`).join("")}</div></div>`;
        };
        const sideOff = this._cfg.side === false || (orbs && this._cfg.side !== true), sideN = sideOff ? "" : `<div class="side">${gg(bName, soc, this._opt("battery_kwh"), COL.batt, bS)}${gg(eName, evSoc, this._opt("ev_kwh"), COL.car, eS)}</div>`;
        const embN = !!this._cfg.embedded;
        root.innerHTML = `<style>${CSS}</style>
          <ha-card class="${embN ? "emb" : dark ? "dark" : "light"}${orbs ? " orbs" : ""}">
            ${this._cfg.title && !embN ? `<div class="hd"><span>${esc(this._cfg.title)}</span><span class="live"><i></i>Live</span></div>` : ""}
            <div class="wrap${sideOff ? (this._cfg.slot ? " slotted" : " solo") : ""}"><canvas class="fl neural${orbs ? " orbs" : ""}" role="img" aria-label="Live energy flow"></canvas>${sideN}${this._cfg.slot ? '<slot name="side"></slot>' : ""}</div>
          </ha-card>`;
        this._nInit();
        this._pause();
        return;
      }

      // star layout around the home; particles travel in the direction energy moves
      const W = 600, H = 440, C = [300, 222], P = { solar: [300, 80], grid: [84, 222], batt: [516, 222], car: [300, 364] };
      const ph = period => `-${((Date.now() / 1000) % period).toFixed(2)}s`; // a rebuild carries on where the motion was
      const link = (from, to, kw, color, key) => {
        const a2 = Math.abs(kw), on = a2 >= 0.05, [x1, y1] = from, [x2, y2] = to;
        const d = `M${x1} ${y1} L${x2} ${y2}`, dur = [3.6, 3.0, 2.3, 1.7, 1.2][band(kw)];
        const n = a2 >= 2 ? 5 : a2 >= 0.5 ? 4 : 3, r0 = 3.6 + Math.min(a2, 6) * 0.45;
        // each particle leaves its source faded, swells along the way and sinks into the target
        const grain = (i, r, o) => {
          const t = `dur="${dur}s" begin="-${(i * dur / n).toFixed(2)}s" repeatCount="indefinite"`;
          return `<circle r="${r.toFixed(1)}" fill="${color}" opacity="0"><animateMotion ${t} path="${d}"/><animate attributeName="opacity" ${t} values="0;${o};${o};0" keyTimes="0;.14;.86;1"/><animate attributeName="r" ${t} values="${(r * 0.6).toFixed(1)};${(r * 1.15).toFixed(1)};${(r * 0.6).toFixed(1)}" keyTimes="0;.5;1"/></circle>`;
        };
        const dots = on ? Array.from({ length: n }, (_, i) => grain(i, r0 * 2.4, 0.16) + grain(i, r0, 1)).join("") : "";
        const dash = on ? `<path d="${d}" class="fd" style="--lc:${color};--fp:${(1.5 - band(kw) * 0.25).toFixed(2)}s"/>` : "";
        return `<path d="${d}" class="ln ${on ? "on" : ""}" style="--lc:${color}"/>${dash}${dots}<title>${esc(key)}</title>`;
      };
      // every node breathes; the busier it is, the faster and deeper, and the home beats like a heart
      const node = (key, [x, y], ic, color, label, big, labelAt, o = {}) => {
        const r = big ? 58 : 48, ly = labelAt === "above" ? y - r - 9 : y + r + 18, act = Math.min(Math.max(o.act || 0, 0), 1);
        const bp = (o.beat ? 1.7 - act * 0.8 : 5.5 - act * 3.2).toFixed(2), amp = (1.04 + act * 0.07).toFixed(3);
        const halo = `<circle cx="${x}" cy="${y}" r="${r + 7}" class="halo ${o.beat ? "beat" : ""}"/>`;
        const rip = `class="rip ${o.ripple === "in" ? "in" : ""}"`;
        const ripple = o.ripple ? `<circle cx="${x}" cy="${y}" r="${r}" ${rip}/><circle cx="${x}" cy="${y}" r="${r}" ${rip} style="animation-delay:-1.2s"/>` : "";
        const [v, sub] = txt[key];
        return `<g class="nd" data-k="${key}" style="--nc:${color};--bp:${bp}s;--bd:${ph(Number(bp))};--ba:${amp};--op:${(0.1 + act * 0.2).toFixed(2)};--lv:${lvl.toFixed(1)}">${halo}${ripple}<circle cx="${x}" cy="${y}" r="${r}" class="disc"/>
          ${o.fx || ""}<circle cx="${x}" cy="${y}" r="${r}" class="ring"/>
          <svg x="${x - 11}" y="${y - r + 12}" width="22" height="22" viewBox="0 0 24 24" class="ic"><path d="${ICON[ic]}"/></svg>
          <text x="${x}" y="${y + 6}" class="val" data-v="${key}">${esc(v)}</text>
          <text x="${x}" y="${y + 22}" class="sub" data-s="${key}">${esc(sub)}</text>
          ${label ? `<text x="${x}" y="${ly}" class="lab">${esc(label)}</text>` : ""}</g>`;
      };
      // a ring of rays round the sun that turns and twinkles, faster the more it makes
      const rays = (x, y, kw) => {
        const sp = kw >= 0.05 ? Math.max(14, 70 - kw * 8) : 120;
        return `<g class="rays" style="--sp:${sp.toFixed(0)}s;--sd:${ph(sp)}">${Array.from({ length: 12 }, (_, i) => {
          const an = i * Math.PI / 6, c = Math.cos(an), sn = Math.sin(an);
          return `<line x1="${(x + c * 51).toFixed(1)}" y1="${(y + sn * 51).toFixed(1)}" x2="${(x + c * (i % 2 ? 55 : 58)).toFixed(1)}" y2="${(y + sn * (i % 2 ? 55 : 58)).toFixed(1)}" style="animation-delay:-${(i * 0.37).toFixed(2)}s"/>`;
        }).join("")}</g>`;
      };
      // charge level as a liquid in two rippling layers; bubbles rise while it charges
      const liquid = (x, y, r, kw) => {
        if (soc === null) return "";
        const wp = Math.max(1.8, 7 - Math.min(Math.abs(kw), 6) * 0.8), w = `q${r / 2} -6 ${r} 0 t${r} 0 t${r} 0 t${r} 0`, bot = y + r;
        const wave = (cls, dy, o) => `<path class="${cls}" style="--wd:${ph(wp)};opacity:${o}" d="M${x - 2 * r} ${bot + dy} ${w} L${x + 2 * r} ${bot + 2 * r} L${x - 2 * r} ${bot + 2 * r}Z"/>`;
        const bubbles = kw > 0.05 ? [-18, 4, 20].map((dx, i) => `<circle class="bub" cx="${x + dx}" cy="${bot - 3}" r="${(2 + i * 0.5).toFixed(1)}" style="animation-delay:-${(i * 0.9).toFixed(1)}s;animation-duration:${(2.6 - Math.min(kw, 4) * 0.3).toFixed(1)}s"/>`).join("") : "";
        return `<clipPath id="cb"><circle cx="${x}" cy="${y}" r="${r - 1}"/></clipPath><g clip-path="url(#cb)"><g class="lvl" style="--wp:${wp.toFixed(1)}s">${wave("wv", 0, 0.3)}${wave("wv2", 3, 0.16)}${bubbles}</g></g>`;
      };

      const lines =
        link(P.solar, C, f.pv, COL.solar, "solar") +
        (f.grid >= 0 ? link(P.grid, C, f.grid, gridCol, "grid") : link(C, P.grid, -f.grid, gridCol, "grid")) +
        (f.batt <= 0 ? link(P.batt, C, -f.batt, COL.batt, "battery") : link(C, P.batt, f.batt, COL.batt, "battery")) +
        link(C, P.car, f.ev, COL.car, "car");
      const nodes =
        node("solar", P.solar, "sun", COL.solar, "Solar", false, "above", { act: a(f.pv), fx: rays(...P.solar, f.pv) }) +
        node("grid", P.grid, "grid", gridCol, "Grid", false, "below", { act: a(f.grid), ripple: Math.abs(f.grid) >= 0.5 ? (f.grid > 0 ? "in" : "out") : false }) +
        node("batt", P.batt, "batt", COL.batt, bName, false, "below", { act: a(f.batt), fx: liquid(...P.batt, 48, f.batt) }) +
        node("car", P.car, "car", COL.car, eName, false, "below", { act: a(f.ev), ripple: f.ev >= 0.5 ? "in" : false }) +
        node("home", C, "home", COL.home, "", true, "below", { act: a(homeKw), beat: true });

      // side panel: charge of the home battery and the car, each in its own colour
      const gauge = (name, pct, kwh, color, status) => {
        const p = pct === null ? 0 : Math.max(0, Math.min(pct, 100));
        return `<div class="soc" style="--sc:${color}"><div class="soch"><span class="dot"></span><span class="socn">${esc(name)}</span><span class="socs">${esc(status)}</span></div>
          <div class="socv">${pct === null ? "—" : Math.round(pct)}<small>%</small>${kwh ? `<em>${(p / 100 * kwh).toFixed(1)} / ${Math.round(kwh)} kWh</em>` : ""}</div>
          <div class="cell"><b style="width:${p}%"></b>${[25, 50, 75].map(t => `<i style="left:${t}%"></i>`).join("")}</div></div>`;
      };
      const side = this._cfg.side === false ? "" : `<div class="side">${gauge(bName, soc, this._opt("battery_kwh"), COL.batt, bStatus)}${gauge(eName, evSoc, this._opt("ev_kwh"), COL.car, eStatus)}</div>`;
      const emb = !!this._cfg.embedded;
      if (halo) { this._haloPaint({ f, soc, txt, gridCol, bName, eName, homeKw, a, band, emb, dark, gauge, bStatus, eStatus, evSoc }); this._pause(); return; }
      root.innerHTML = `<style>${CSS}</style>
        <ha-card class="${emb ? "emb" : dark ? "dark" : "light"}">
          ${this._cfg.title && !emb ? `<div class="hd"><span>${esc(this._cfg.title)}</span><span class="live"><i></i>Live</span></div>` : ""}
          <div class="wrap${this._cfg.side === false ? (this._cfg.slot ? " slotted" : " solo") : ""}"><svg class="fl" viewBox="0 0 ${W} ${H}" role="img" aria-label="Live energy flow">${lines}${nodes}</svg>${side}${this._cfg.slot ? '<slot name="side"></slot>' : ""}</div>
        </ha-card>`;
      this._pause();
    }
  }

  const CSS = `
:host{display:block}
ha-card{display:block}
ha-card{--bg:#E9ECF1;--surf:#EEF1F5;--hi:#FFFFFF;--lo:#C9CED8;--tx:#1E2229;--mu:#6B7280;--track:#D6DAE2;
  background:var(--bg);color:var(--tx);border:none;border-radius:28px;padding:20px 22px 18px;
  box-shadow:9px 9px 22px var(--lo),-9px -9px 22px var(--hi);font-family:"Inter Tight","Inter",system-ui,sans-serif;overflow:hidden}
ha-card.dark{--bg:#1C1F26;--surf:#20242C;--hi:#262B34;--lo:#121419;--tx:#ECEEF2;--mu:#99A0AD;--track:#2C313B}
/* inside Hearth: its own palette and light reach us as inherited custom properties */
ha-card.emb{--bg:transparent;--surf:var(--high,#EEF1F5);--hi:var(--lift,#fff);--lo:var(--drop,#C9CED8);--tx:var(--ink,#1E2229);--mu:var(--muted,#6B7280);--track:var(--low,#D6DAE2);
  background:var(--convex,#E9ECF1);border:1px solid var(--edge,transparent);box-shadow:var(--raised,none);border-radius:26px;padding:12px 18px 16px}
.hd{display:flex;justify-content:space-between;align-items:center;font-size:17px;font-weight:600;letter-spacing:-.01em;margin-bottom:4px}
.live{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:500;color:var(--mu)}
.live i{width:7px;height:7px;border-radius:50%;background:#3FA77A;animation:bl 1.6s ease-in-out infinite}
@keyframes bl{50%{opacity:.3}}
.fl{width:100%;height:auto;display:block}
.fl.neural.orbs{aspect-ratio:760/620;max-width:none;width:100%;border-radius:0;background:transparent;box-shadow:none}
ha-card.orbs:not(.emb){padding:10px 12px 12px}
ha-card.orbs .hd{margin:2px 6px 0}
ha-card.emb .fl.neural.orbs{max-height:none}
.fl.neural{aspect-ratio:600/440;max-width:480px;margin:0 auto;border-radius:22px;background:var(--surf);box-shadow:inset 3px 3px 8px var(--lo),inset -3px -3px 8px var(--hi)}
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
.lvl{transform:translateY(calc(var(--lv,0) * -1px));transition:transform 1.6s cubic-bezier(.3,.7,.2,1)}
.wv,.wv2{fill:var(--nc);animation:wvm var(--wp,4s) linear infinite;animation-delay:var(--wd,0s)}
.wv2{animation-direction:reverse;animation-duration:calc(var(--wp,4s) * 1.35)}
@keyframes wvm{to{transform:translateX(-96px)}}
.bub{fill:#fff;opacity:0;animation:bu 2.4s ease-in infinite}
@keyframes bu{0%{transform:translateY(0);opacity:0}15%{opacity:.55}100%{transform:translateY(calc(var(--lv,0) * -1px + 6px));opacity:0}}
.rip.in{animation-name:rpi}
@keyframes rpi{0%{transform:scale(1.5);opacity:0}45%{opacity:.5}100%{transform:scale(1);opacity:0}}
.rays line{animation:tw 3.4s ease-in-out infinite}
@keyframes tw{0%,100%{opacity:.75}50%{opacity:.3}}

.fl.hlo{aspect-ratio:600/440;max-width:520px;margin:0 auto}
.rt{fill:none;stroke:var(--track)}
.rg,.rgg{fill:none;stroke-linecap:round;stroke-dasharray:calc(var(--p,0) * 1) 100;transform:rotate(-90deg);transform-box:fill-box;transform-origin:center;transition:stroke-dasharray .8s ease-out}
.rg{stroke:var(--nc)}
.rgg{stroke:var(--nc);filter:blur(7px);opacity:var(--ga,.3);animation:hgl var(--bp,5s) ease-in-out infinite;animation-delay:var(--bd,0s)}
@keyframes hgl{0%,100%{opacity:calc(var(--ga,.3) * .55)}50%{opacity:var(--ga,.3)}}
.hr{fill:none;stroke:color-mix(in srgb,var(--tx) 14%,transparent);stroke-width:1}
.hr.dash{stroke-dasharray:2 7;stroke-linecap:round}
.orbit{transform-box:fill-box;transform-origin:center;animation:orb 90s linear infinite;animation-delay:var(--ob,0s)}
@keyframes orb{to{transform:rotate(360deg)}}
.hl{fill:none;stroke:var(--track);stroke-width:1.4;stroke-linecap:round}
.hl.mid{stroke-width:2}
.hl.on{stroke:color-mix(in srgb,var(--lc) 55%,var(--track))}
.val.big{font-size:22px}
.hlo .val{font-size:14px}
.paused *{animation-play-state:paused!important}
.fd{filter:drop-shadow(0 0 3px var(--lc))}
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
@media (prefers-reduced-motion:reduce){animateMotion{display:none}.rgg,.orbit{animation:none}.rg,.rgg{transition:none}.halo,.rip,.rays,.rays line,.wv,.wv2,.bub,.fd{animation:none}.bub{display:none}.rip{display:none}}`;

  customElements.define("ampx-flow-card", AmpxFlowCard);

  /* Hearth bridge: put the flow at the top of the Energy tab.
   * home draws #energy-body with setHTML on each refresh; the flow lives in its own slot just above it,
   * so home never overwrites it. Turn off with `energy_page: {flow: false}`; entity overrides go in
   * `energy_page.flow: {...}` with the same keys as the card. */
  const mountInHome = home => {
    const flow = (home.config && (home.config.energy_page || home.config.energy) || {}).flow;
    const root = home.shadowRoot, body = root && root.querySelector("#energy-body");
    if (flow === false || !body || !home._hass) return;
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
    const evkw = typeof home.tcfg === "function" ? (home.tcfg("charge") || {}).ev_kw : null;
    const saved = Object.assign({}, (home.uiPrefs || {}).flow || {});
    delete saved.hide;
    ["grid_invert", "battery_invert"].forEach(k => { if (k in saved) saved[k] = !!Number(saved[k]); });
    const cfg = { ...(evkw ? { ev_power: evkw } : {}), ...(flow && typeof flow === "object" ? flow : {}), ...saved, embedded: true, ...(home.localName === "ampx-home" ? { side: false, slot: true } : {}) };
    const sig = JSON.stringify(cfg), card = slot.querySelector("ampx-flow-card");
    if (slot.__cfg !== sig) { card.setConfig(cfg); slot.__cfg = sig; }
    slot.hidden = !!home._eview && home._eview !== "today"; // Today only; other Energy views have their own content
    card.hass = home._hass;
    if (typeof home.placeNow === "function") home.placeNow();
  };
  /* Home screen: one energy chip in front of home's own chips (leaf = solar or self-powered,
   * battery = running on the battery, plug = importing; amber in the cheap window, orange otherwise).
   * Turn off with `energy_page: {status: false}`. */
  const statusChip = home => {
    const ep = home.config && (home.config.energy_page || home.config.energy) || {};
    const summary = home.shadowRoot && home.shadowRoot.querySelector("#summary");
    if (ep.status === false || !summary || !home._hass) return;
    const old = summary.querySelector(".ampx-eco");
    if (!summary.querySelector(".state-chip:not(.ampx-eco)")) { if (old) old.remove(); return; } // an event text is showing
    if (!home.__ampxProbe) {
      home.__ampxProbe = document.createElement("ampx-flow-card");
      home.__ampxProbe.setConfig({ ...(ep.flow && typeof ep.flow === "object" ? ep.flow : {}), embedded: true });
    }
    const probe = home.__ampxProbe;
    probe.hass = home._hass;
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
      try { after(this); } catch (err) { console.warn(`AmpX in Hearth (${name}):`, err); }
      return out;
    };
  };
  for (const tag of ["ampx-home"])
    customElements.whenDefined(tag).then(() => {
      const proto = customElements.get(tag).prototype;
      if (proto.__ampxFlow) return;
      proto.__ampxFlow = true;
      wrap(proto, "renderEnergy", mountInHome);
      wrap(proto, "renderStage", statusChip);
    });
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "ampx-flow-card", name: "AmpX energy flow", description: "Live solar, grid, battery and car flow around the home (works with AmpX or any power sensors).", preview: true });
})();
