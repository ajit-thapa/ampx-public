/* Hearth analysis card: daily bars, SoC, Sankey, power chart, savings, prices, battery and plan.
 * Data: websocket `hearth/analysis` (recorder statistics + tariff) and `hearth/overview` (live + plan).
 * Standalone:  type: custom:hearth-analysis   (view: overview | analysis | savings | battery)
 * The Hearth panel shows it under Energy > Analysis. */
(() => {
  if (customElements.get("hearth-analysis")) return;
  const C = { gas: "#F59E0B", pv: "#14B8A6", battery: "#60A5FA", grid: "#EC4899", load: "#8B5CF6", soc: "#22C55E", sell: "#22D3EE", neg: "#EF4444" };
  const VIEWS = [["overview", "Overview"], ["analysis", "Analysis"], ["savings", "Savings"], ["battery", "Battery"], ["trends", "Trends"]];
  const PERIODS = [["day", "Day"], ["week", "Week"], ["month", "Month"], ["year", "Year"], ["total", "Total"]];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const n = (v, d = 2) => (v == null || isNaN(v) ? "--" : Number(v).toFixed(d));
  const money = v => (v == null ? "--" : `${v < 0 ? "-" : ""}$${Math.abs(v).toFixed(2)}`);
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const addDays = (s, k) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + k); return iso(d); };
  const shift = (s, period, k) => {
    const d = new Date(`${s}T12:00:00`);
    if (period === "day") d.setDate(d.getDate() + k);
    else if (period === "week") d.setDate(d.getDate() + 7 * k);
    else if (period === "month") d.setMonth(d.getMonth() + k, 1);
    else d.setFullYear(d.getFullYear() + k, 0, 1);
    return iso(d);
  };
  const label = (s, period) => {
    const d = new Date(`${s}T12:00:00`);
    if (period === "day") return d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
    if (period === "week") return `${d.toLocaleDateString(undefined, { day: "numeric", month: "short" })} week`;
    if (period === "month") return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    if (period === "year") return String(d.getFullYear());
    return "All time";
  };

  /* ---- tiny SVG charts ---------------------------------------------------- */
  let W = 480; // drawing width = real pixel width of the chart, so text and heights stay true size
  function lineChart(series, { h = 200, min, max, xLabels = [], zero = false, step = false, fmt = v => v } = {}) {
    const all = series.flatMap(s => s.data.filter(v => v != null));
    if (!all.length) return `<p class="empty">No data for this period yet.</p>`;
    const lo = min ?? Math.min(0, ...all), hi = max ?? Math.max(...all, lo + 1);
    const len = Math.max(...series.map(s => s.data.length), 2);
    const pl = 44, pr = 10, pt = 10, pb = 24, iw = W - pl - pr, ih = h - pt - pb;
    const X = i => pl + (i / (len - 1)) * iw, Y = v => pt + ih - ((v - lo) / (hi - lo || 1)) * ih;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => lo + f * (hi - lo));
    let out = ticks.map(t => `<line x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}" class="grid"/><text x="${pl - 4}" y="${Y(t) + 3}" class="ax" text-anchor="end">${esc(fmt(t))}</text>`).join("");
    if (zero && lo < 0) out += `<line x1="${pl}" x2="${W - pr}" y1="${Y(0)}" y2="${Y(0)}" class="zero"/>`;
    for (const s of series) {
      const base = Y(Math.max(lo, Math.min(0, hi))), segs = [];
      let seg = null;
      s.data.forEach((v, i) => {
        if (v == null) { seg = null; return; }
        if (!seg) { seg = { x0: X(i), d: `M${X(i)},${Y(v)}`, x1: X(i) }; segs.push(seg); }
        else seg.d += step ? `H${X(i)}V${Y(v)}` : `L${X(i)},${Y(v)}`;
        seg.x1 = X(i);
      });
      if (step && segs.length) { const l = segs.at(-1); l.d += `H${X(len - 1)}`; l.x1 = X(len - 1); }
      for (const g of segs) {
        if (s.fill) out += `<path d="${g.d}V${base}H${g.x0}Z" fill="${s.color}" opacity=".2"/>`;
        out += `<path d="${g.d}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round"/>`;
      }
    }
    const lab = xLabels.map(([i, t]) => `<text x="${X(i)}" y="${h - 4}" class="ax" text-anchor="${i === 0 ? "start" : i >= len - 1 ? "end" : "middle"}">${esc(t)}</text>`).join("");
    return `<svg viewBox="0 0 ${W} ${h}" class="chart" role="img">${out}${lab}</svg>`;
  }
  function bars(values, labels, { h = 120, color = "#8a8f98", hi = -1, hiColor = C.load, fmt = v => n(v, 1), w = W } = {}) {
    const max = Math.max(...values.map(v => v || 0), 0.1), bw = w / values.length;
    const body = values.map((v, i) => {
      const bh = ((v || 0) / max) * (h - 34), x = i * bw + bw * 0.3;
      return `<rect x="${x}" y="${h - 18 - bh}" width="${bw * 0.4}" height="${Math.max(bh, 1)}" rx="4" fill="${i === hi ? hiColor : color}"><title>${esc(labels[i])}: ${fmt(v)}</title></rect>
        <text x="${x + bw * 0.2}" y="${h - 4}" class="ax" text-anchor="middle">${esc(labels[i])}</text>`;
    }).join("");
    return `<svg viewBox="0 0 ${w} ${h}" class="chart">${body}</svg>`;
  }
  /* Stacked monthly bars with an optional total line. Layout idea: jzhobes/home-energy-dashboard (ISC). */
  function stackedBars(labels, stacks, { h = 220, line, fmt = v => n(v, 0) } = {}) {
    const tot = labels.map((_, i) => stacks.reduce((a, s) => a + Math.max(s.data[i] || 0, 0), 0));
    const max = Math.max(...tot, ...(line?.data || []).map(v => v || 0), 0);
    if (!(max > 0)) return `<p class="empty">No data for this year yet.</p>`;
    const pl = 44, pr = 10, pt = 10, pb = 24, iw = W - pl - pr, ih = h - pt - pb, bw = iw / labels.length;
    const Y = v => pt + ih - (v / max) * ih;
    let out = [0, 0.25, 0.5, 0.75, 1].map(f => `<line x1="${pl}" x2="${W - pr}" y1="${Y(f * max)}" y2="${Y(f * max)}" class="grid"/><text x="${pl - 4}" y="${Y(f * max) + 3}" class="ax" text-anchor="end">${esc(fmt(f * max))}</text>`).join("");
    labels.forEach((l, i) => {
      let base = 0;
      const x = pl + i * bw + bw * 0.2;
      for (const s of stacks) {
        const v = Math.max(s.data[i] || 0, 0);
        if (!v) continue;
        out += `<rect x="${x}" y="${Y(base + v)}" width="${bw * 0.6}" height="${Math.max((v / max) * ih, 0.5)}" fill="${s.color}" opacity=".9"><title>${esc(l)} ${esc(s.name)}: ${esc(fmt(v))}</title></rect>`;
        base += v;
      }
      out += `<text x="${pl + i * bw + bw / 2}" y="${h - 6}" class="ax" text-anchor="middle">${esc(l)}</text>`;
    });
    if (line) {
      const pts = line.data.map((v, i) => (v == null ? null : [pl + i * bw + bw / 2, Y(v)])).filter(Boolean);
      if (pts.length > 1) out += `<path d="M${pts.map(p => p.join(",")).join("L")}" fill="none" stroke="${line.color}" stroke-width="2" stroke-dasharray="${line.dash || ""}" stroke-linejoin="round"/>`;
      out += pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="2.5" fill="${line.color}"/>`).join("");
    }
    return `<svg viewBox="0 0 ${W} ${h}" class="chart" role="img">${out}</svg>`;
  }
  const legendOf = items => `<div class="legend">${items.map(([c, l]) => `<span class="leg"><i style="background:${c}"></i>${esc(l)}</span>`).join("")}</div>`;
  function sankey(flows, totals) {
    const src = [["pv", "Solar", C.pv, totals.pv], ["battery", "Battery discharge", C.battery, totals.discharge], ["grid", "Grid import", C.grid, totals.import]];
    const dst = [["grid", "Grid export", C.grid, totals.export], ["load", "Load", C.load, totals.load], ["battery", "Battery charge", C.battery, totals.charge]];
    const sum = Math.max(src.reduce((a, s) => a + s[3], 0), dst.reduce((a, s) => a + s[3], 0), 0.01);
    const H = W < 420 ? 340 : 360, gap = 10, colW = W < 420 ? 120 : 150, inner = H - gap * 2, scale = v => (v / sum) * inner;
    const place = list => { let y = 0; return list.map(([k, name, col, v]) => { const hgt = Math.max(scale(v), 34); const r = { k, name, col, v, y, h: Math.max(hgt, 48), off: 0 }; y += r.h + gap; return r; }); };
    const L = place(src), R = place(dst);
    const fit = (arr) => { const tot = arr.at(-1).y + arr.at(-1).h; const f = H / tot; arr.forEach(r => { r.y *= f; r.h *= f; }); };
    fit(L); fit(R);
    let links = "";
    for (const [key, v] of Object.entries(flows || {})) {
      const [s, d] = key.split(">"), a = L.find(r => r.k === s), b = R.find(r => r.k === d);
      if (!a || !b || v <= 0) continue;
      const th = Math.max((v / Math.max(a.v, 0.01)) * a.h * 0.98, 1.5), th2 = Math.max((v / Math.max(b.v, 0.01)) * b.h * 0.98, 1.5);
      const y1 = a.y + a.off, y2 = b.y + b.off; a.off += th; b.off += th2;
      const x1 = colW, x2 = W - colW, mx = (x1 + x2) / 2;
      links += `<path d="M${x1},${y1}C${mx},${y1} ${mx},${y2} ${x2},${y2}V${y2 + th2}C${mx},${y2 + th2} ${mx},${y1 + th} ${x1},${y1 + th}Z" fill="url(#g-${s}-${d})" opacity=".55"><title>${esc(a.name)} → ${esc(b.name)}: ${n(v)} kWh</title></path>`;
    }
    const grads = Object.keys(flows || {}).map(k => { const [s, d] = k.split(">"); const a = L.find(r => r.k === s), b = R.find(r => r.k === d); return a && b ? `<linearGradient id="g-${s}-${d}"><stop offset="0" stop-color="${a.col}"/><stop offset="1" stop-color="${b.col}"/></linearGradient>` : ""; }).join("");
    const node = (r, x, anchor) => `<rect x="${x}" y="${r.y}" width="${colW}" height="${r.h}" rx="10" fill="${r.v > 0 ? r.col : "#9ca3af"}" opacity="${r.v > 0 ? 0.9 : 0.5}"/>
      <text x="${anchor === "start" ? x + 10 : x + colW - 10}" y="${r.y + 18}" class="sk-l" text-anchor="${anchor}">${esc(r.name)}</text>
      <text x="${anchor === "start" ? x + 10 : x + colW - 10}" y="${r.y + 36}" class="sk-v" text-anchor="${anchor}">${n(r.v)} kWh</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="chart sankey"><defs>${grads}</defs>${links}${L.map(r => node(r, 0, "start")).join("")}${R.map(r => node(r, W - colW, "end")).join("")}</svg>`;
  }
  const hourTicks = len => [0, 4, 8, 12, 16, 20].map(hh => [Math.round((hh / 24) * (len - 1)), `${String(hh).padStart(2, "0")}:00`]).concat([[len - 1, "23:59"]]);

  class HearthAnalysis extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this.state = { view: "overview", period: "day", date: iso(new Date()), year: new Date().getFullYear(), hidden: {} };
      this.cache = {};
    }
    setConfig(config) {
      this.config = config || {};
      if (this.config.view) this.state.view = this.config.view;
      this.render();
    }
    set hass(hass) {
      const first = !this._hass;
      this._hass = hass;
      if (first || Date.now() - (this._at || 0) > 120000) this.load();
    }
    getCardSize() { return 8; }

    async ws(msg) {
      const key = JSON.stringify(msg), hit = this.cache[key];
      if (hit && Date.now() - hit.at < 120000) return hit.data;
      const data = await this._hass.callWS(msg);
      this.cache[key] = { at: Date.now(), data };
      return data;
    }
    async load() {
      if (!this._hass) return;
      this._at = Date.now();
      const { view, period, date } = this.state, today = iso(new Date());
      try {
        const jobs = { over: this.ws({ type: "hearth/overview" }).catch(() => null) };
        if (view === "overview") jobs.week = this.ws({ type: "hearth/analysis", period: "week", date: today }), jobs.last = this.ws({ type: "hearth/analysis", period: "week", date: addDays(today, -7) }), jobs.day = this.ws({ type: "hearth/analysis", period: "day", date: today }), jobs.year = this.ws({ type: "hearth/analysis", period: "total", date: today });
        if (view === "trends") jobs.main = this.ws({ type: "hearth/analysis", period: "year", date: `${this.state.year}-06-15` }), jobs.bills = this.ws({ type: "hearth/bills", year: this.state.year }).catch(() => null);
        if (view === "analysis") jobs.main = this.ws({ type: "hearth/analysis", period, date });
        if (view === "savings") jobs.main = this.ws({ type: "hearth/analysis", period, date }), jobs.strip = this.ws({ type: "hearth/analysis", period: "week", date }), jobs.price = this.ws({ type: "hearth/analysis", period: "day", date });
        const keys = Object.keys(jobs), vals = await Promise.all(Object.values(jobs));
        this.data = Object.fromEntries(keys.map((k, i) => [k, vals[i]]));
        this.err = null;
      } catch (e) { this.err = e.message || String(e); }
      this.render();
    }

    /* ---- views ---------------------------------------------------------- */
    overview() {
      const { week, last, day, year, over } = this.data || {};
      if (!week) return "";
      const days = [...(last?.buckets || []), ...(week.buckets || [])].slice(-7), half = W >= 500 ? Math.round((W - 12) / 2) - 28 : W - 28;
      const lbl = days.map(b => String(Number(b.key.slice(8))));
      const tile = (title, v, unit, chart) => `<div class="tile"><div class="t-head">${esc(title)}<span>Today</span></div><div class="big">${v}<small> ${unit}</small></div>${chart}</div>`;
      const t = day?.total || {}, s = day?.series || [], soc = s.map(r => r.soc);
      const nowSoc = over?.energy?.battery_soc ?? soc.filter(v => v != null).at(-1);
      const charging = s.map(r => (r.battery < 0 ? r.soc : null)), dis = s.map(r => (r.battery >= 0 ? r.soc : null));
      const pv = year?.total?.pv || 0, co2 = pv * 0.66, fuel = 0; // NSW grid ~0.66 kg CO2/kWh
      return `<div class="grid2">
        ${tile("Daily production", n(t.pv), "kWh", bars(days.map(b => b.pv), lbl, { hi: lbl.length - 1, hiColor: C.load, w: half }))}
        ${tile("Daily consumption", n(t.load), "kWh", bars(days.map(b => b.load), lbl, { hi: lbl.length - 1, hiColor: C.pv, w: half }))}
      </div>
      <div class="tile"><div class="t-head">Battery SoC<span><i style="background:${C.soc}"></i>Charging <i style="background:${C.battery}"></i>Discharging</span></div>
        <div class="big">${n(nowSoc, 0)}<small> %</small></div>
        ${lineChart([{ data: charging, color: C.soc, fill: true }, { data: dis, color: C.battery, fill: true }], { min: 0, max: 100, h: 150, xLabels: hourTicks(soc.length), fmt: v => `${Math.round(v)}` })}</div>
      <div class="grid2">
        <div class="tile"><div class="t-head">Total savings</div><div class="big">${money(year?.total?.savings)}</div><div class="sub">since records began · today ${money(t.savings)}</div></div>
        <div class="tile"><div class="t-head">Impact</div><div class="impact"><div><b>${n(co2 / 1000, 2)}</b><span>t CO₂ avoided</span></div><div><b>${Math.round(co2 / 21.8)}</b><span>tree-years</span></div><div><b>${n(pv, 0)}</b><span>kWh solar</span></div></div></div>
      </div>`;
    }
    nav() {
      const { period, date } = this.state;
      return `<div class="pills">${PERIODS.map(([k, l]) => `<button data-period="${k}" class="${k === period ? "on" : ""}">${l}</button>`).join("")}</div>
        ${period === "total" ? "" : `<div class="datebar"><button data-step="-1">←</button><b>${esc(label(date, period))}${date === iso(new Date()) && period === "day" ? " (Today)" : ""}</b><button data-step="1" ${shift(date, period, 1) > iso(new Date()) ? "disabled" : ""}>→</button></div>`}`;
    }
    analysis() {
      const m = this.data?.main;
      if (!m) return this.nav();
      const t = m.total, h = this.state.hidden;
      let chart;
      if (m.series) {
        const s = m.series, ser = [["pv", "Solar"], ["battery", "Battery"], ["grid", "Grid"], ["load", "Load"]].filter(([k]) => !h[k]).map(([k]) => ({ data: s.map(r => r[k]), color: C[k], fill: k !== "load" }));
        const lim = Math.max(2, ...s.flatMap(r => [r.pv, r.load, Math.abs(r.grid), Math.abs(r.battery)]));
        chart = `<h3>Power (kW)</h3>${lineChart(ser, { min: -Math.ceil(lim), max: Math.ceil(lim), zero: true, xLabels: hourTicks(s.length), fmt: v => n(v, 0) })}
          <h3>Battery SoC (%)</h3>${lineChart([{ data: s.map(r => r.soc), color: C.soc }], { min: 0, max: 100, h: 140, xLabels: hourTicks(s.length), fmt: v => Math.round(v) })}`;
      } else {
        const b = m.buckets, lbl = b.map(x => (m.period === "year" ? new Date(`${x.key}-15`).toLocaleDateString(undefined, { month: "short" }) : x.key.length === 10 ? String(Number(x.key.slice(8))) : x.key));
        const every = Math.ceil(b.length / 8);
        const ser = [["pv", "pv"], ["load", "load"], ["import", "grid"], ["charge", "battery"]].filter(([, c]) => !h[c]).map(([k, c]) => ({ data: b.map(x => x[k]), color: C[c], fill: c === "pv" }));
        chart = `<h3>Energy (kWh)</h3>${lineChart(ser, { min: 0, xLabels: lbl.map((l, i) => [i, l]).filter((_, i) => i % every === 0), fmt: v => n(v, 0) })}`;
      }
      const legend = [["pv", "Solar"], ["battery", "Battery"], ["grid", "Grid"], ["load", "Load"]].map(([k, l]) => `<button data-toggle="${k}" class="leg ${h[k] ? "off" : ""}"><i style="background:${C[k]}"></i>${l}</button>`).join("");
      return `${this.nav()}${sankey(t.flows, t)}<h3>Statistics</h3><div class="legend">${legend}</div>${chart}`;
    }
    savings() {
      const { main, strip, price } = this.data || {};
      if (!main) return this.nav();
      const t = main.total, today = iso(new Date());
      const days = (strip?.buckets || []).reduce((a, b) => ({ ...a, [b.key]: b.savings }), {});
      const mon = addDays(this.state.date, -((new Date(`${this.state.date}T12:00:00`).getDay() + 6) % 7));
      const cal = [...Array(7)].map((_, i) => {
        const d = addDays(mon, i), v = days[d], dd = new Date(`${d}T12:00:00`);
        return `<button data-date="${d}" class="day ${d === this.state.date ? "on" : ""}" ${d > today ? "disabled" : ""}><span>${"MTWTFSS"[i]}</span><b>${dd.getDate()}</b><em style="color:${v == null ? "inherit" : v < 0 ? C.neg : C.soc}">${v == null ? "--" : n(v)}</em></button>`;
      }).join("");
      const cum = main.cumulative;
      const chart = cum ? lineChart([{ data: cum.map(p => p.v), color: "#bae6fd", fill: true }], { zero: true, xLabels: hourTicks(cum.length), fmt: v => `${n(v, 1)}$` })
        : lineChart([{ data: main.buckets.map(b => b.savings), color: "#bae6fd", fill: true }], { zero: true, fmt: v => `${n(v, 0)}$` });
      const pr = price?.prices || [], cur = new Date().getHours();
      const pchart = lineChart([{ data: [...pr.map(p => p.import / 100), pr.at(-1)?.import / 100], color: C.grid }, { data: [...pr.map(p => p.feed_in / 100), pr.at(-1)?.feed_in / 100], color: C.sell }], { min: 0, step: true, xLabels: [0, 4, 8, 12, 16, 20, 24].map(hh => [hh, String(hh)]), fmt: v => `${n(v, 2)}` });
      const now = pr.find(p => p.hour === cur) || {};
      return `<div class="strip">${cal}</div>${this.nav()}
        <div class="sum"><div class="c1">Total savings<b>${money(t.savings)}</b></div><span>=</span><div class="c2">Energy savings<b>${money(t.energy_savings)}</b></div><span>+</span><div class="c3">Feed-in income<b>${money(t.feed_in)}</b></div></div>
        <h3>Analysis</h3>${chart}
        <div class="rows"><div>Total savings<b>${money(t.savings)}</b></div><div><i style="background:#bae6fd"></i>Energy savings<b>${money(t.energy_savings)}</b></div><div><i style="background:${C.battery}"></i>Feed-in income<b>${money(t.feed_in)}</b></div></div>
        <p class="note">Estimates against a house with no solar or battery, at your Hearth tariff. Not your bill.</p>
        <h3>Electricity price ($/kWh)</h3>${pchart}
        <div class="rows"><div><i style="background:${C.sell}"></i>Selling price now<b>${n((now.feed_in ?? 0) / 100, 4)} $/kWh</b></div><div><i style="background:${C.grid}"></i>Buying price now<b>${n((now.import ?? 0) / 100, 4)} $/kWh</b></div></div>`;
    }
    trends() {
      const m = this.data?.main, bills = this.data?.bills?.sensors || [], y = this.state.year;
      const bar = `<div class="datebar"><button data-year="-1">←</button><b>${y}</b><button data-year="1" ${y >= new Date().getFullYear() ? "disabled" : ""}>→</button></div>`;
      if (!m) return bar;
      const keys = [...Array(12)].map((_, i) => `${y}-${String(i + 1).padStart(2, "0")}`);
      const lbl = keys.map(k => new Date(`${k}-15T12:00:00`).toLocaleDateString(undefined, { month: "short" }));
      const by = Object.fromEntries((m.buckets || []).map(b => [b.key, b]));
      const f = k => keys.map(key => (by[key] ? by[key][k] : 0) || 0);
      const fl = k => keys.map(key => (by[key] ? by[key][k] || 0 : null)); // null = month not recorded: no line there
      const pv = f("pv"), load = f("load"), imp = f("import"), exp = f("export"), cost = f("import_cost");
      const self = pv.map((v, i) => Math.max(v - exp[i], 0));
      const sum = kind => what => keys.map((_, i) => bills.filter(b => b.kind === kind && b.what === what).reduce((a, b) => a + (b.months[i]?.v || 0), 0));
      const has = (kind, what) => bills.some(b => b.kind === kind && b.what === what);
      const billCost = has("elec", "cost") ? sum("elec")("cost") : null, gasCost = has("gas", "cost") ? sum("gas")("cost") : null, gasKwh = has("gas", "usage") ? sum("gas")("usage") : null;
      const elec = billCost || cost, spend = keys.map((_, i) => elec[i] + (gasCost ? gasCost[i] : 0));
      const spendStacks = [{ name: billCost ? "Electricity (bill)" : "Grid import (est.)", color: C.grid, data: elec }, ...(gasCost ? [{ name: "Gas", color: C.gas, data: gasCost }] : [])];
      const useStacks = [{ name: "Grid import", color: C.grid, data: imp }, { name: "Solar used at home", color: C.pv, data: self }, ...(gasKwh ? [{ name: "Gas", color: C.gas, data: gasKwh }] : [])];
      const totalUse = keys.map((_, i) => load[i] + (gasKwh ? gasKwh[i] : 0));
      const rate = keys.map((_, i) => (imp[i] > 0 ? cost[i] / imp[i] : null));
      const tot = a => a.reduce((x, v) => x + (v || 0), 0);
      const pct = tot(pv) > 0 ? (tot(self) / tot(pv)) * 100 : null, cover = tot(load) > 0 ? (tot(pv) / tot(load)) * 100 : null;
      const money0 = v => `$${Math.round(v)}`;
      const note = bills.length ? "" : `<p class="note">Add your electricity and gas bill sensors in Hearth options (Bills) to see real bills here. Until then spend is the estimated grid import cost.</p>`;
      const xl = lbl.map((l, i) => [i, l]).filter(([i]) => W >= 520 || i % 2 === 0);
      return `${bar}
        <div class="grid2">
          <div class="tile"><div class="t-head">Spend ${y}</div><div class="big">${money(tot(spend))}</div></div>
          <div class="tile"><div class="t-head">Solar used at home</div><div class="big">${pct == null ? "--" : n(pct, 0)}<small> %</small></div></div>
          <div class="tile"><div class="t-head">Solar vs consumption</div><div class="big">${cover == null ? "--" : n(cover, 0)}<small> %</small></div></div>
          <div class="tile"><div class="t-head">Gas ${y}</div><div class="big">${gasCost ? money(tot(gasCost)) : "--"}</div></div>
        </div>${note}
        <h3>Monthly spend ($)</h3>${legendOf([...spendStacks.map(s => [s.color, s.name]), ["#f4f4f5", "Total"]])}
        ${stackedBars(lbl, spendStacks, { line: { data: spend.map(v => (v > 0 ? v : null)), color: "#f4f4f5" }, fmt: money0 })}
        <h3>Energy use (kWh)</h3>${legendOf([...useStacks.map(s => [s.color, s.name]), ["#f4f4f5", "Total"]])}
        ${stackedBars(lbl, useStacks, { line: { data: totalUse.map(v => (v > 0 ? v : null)), color: "#f4f4f5", dash: "5 4" } })}
        <h3>Net zero: solar vs consumption (kWh)</h3>${legendOf([[C.pv, "Solar"], [C.load, "Consumption"]])}
        ${lineChart([{ data: fl("pv"), color: C.pv, fill: true }, { data: fl("load"), color: C.load }], { min: 0, xLabels: xl, fmt: v => n(v, 0) })}
        <h3>Solar utilisation (kWh)</h3>${legendOf([[C.pv, "Used at home"], [C.sell, "Exported"]])}
        ${stackedBars(lbl, [{ name: "Used at home", color: C.pv, data: self }, { name: "Exported", color: C.sell, data: exp }])}
        <h3>Effective grid price ($/kWh)</h3>
        ${lineChart([{ data: rate, color: C.neg }], { min: 0, xLabels: xl, fmt: v => n(v, 2) })}
        <p class="note">Solar, import and export come from your energy counters. Bills come from the sensors set under Bills in Hearth options; gas MJ is shown as kWh.</p>`;
    }
    battery() {
      const hass = this._hass, o = this.data?.over || {}, e = o.energy || {}, cfg = this.config.battery || {};
      const find = (key, re, dc) => {
        if (cfg[key]) return hass.states[cfg[key]];
        return Object.values(hass.states).find(s => s.entity_id.startsWith("sensor.") && re.test(s.entity_id) && (!dc || s.attributes.device_class === dc));
      };
      const st = {
        power: find("power", /battery_power/i),
        voltage: find("voltage", /(battery).*(battery.*volt|volt)/i, "voltage"),
        temp: find("temp", /(battery).*(cell.*temp|batt.*temp|temp)/i, "temperature"),
        left: find("remaining", /(battery).*(remain|stored|capacity)/i),
      };
      const v = s => (s && !["unknown", "unavailable"].includes(s.state) ? `${esc(s.state)}<small> ${esc(s.attributes.unit_of_measurement || "")}</small>` : "--");
      const soc = e.battery_soc, segs = 40, lit = Math.round(((soc || 0) / 100) * segs);
      const p = Number(st.power?.state), charging = (e.flows?.battery ?? p) > 0.05;
      const plan = o.plan, rows = plan?.rows || [];
      const blocks = []; for (const r of rows) { const last = blocks.at(-1); if (last && last.action === r.action) last.end = r.t; else blocks.push({ action: r.action, start: r.t, end: r.t, soc: r.soc }); }
      const tm = s => s.slice(11, 16), tmEnd = s => `${s.slice(11, 13)}:59`, color = a => (/charge|top/i.test(a) ? C.soc : /export|dis/i.test(a) ? C.battery : "#d4a017");
      const sched = blocks.slice(0, 8).map(b => `<div class="sched" style="border-color:${color(b.action)}"><b>${tm(b.start)} – ${tmEnd(b.end)}</b><span>${esc(b.action || "self-use")}</span><small>SoC at start ${n(b.soc, 0)}%</small></div>`).join("");
      return `<div class="tile"><div class="t-head"><span class="badge">Normal</span>${esc(this.config.battery_name || "Home ESS")}</div>
          <div class="soc"><span>${charging ? "⚡ Charging" : "Discharging"}</span><b>${n(soc, 0)}<small>%</small></b></div>
          <div class="segs">${[...Array(segs)].map((_, i) => `<i class="${i < lit ? "on" : ""}"></i>`).join("")}</div></div>
        <div class="grid2"><div class="tile"><div class="t-head">Battery power</div><div class="big">${v(st.power)}</div></div>
          <div class="tile"><div class="t-head">Voltage</div><div class="big">${v(st.voltage)}</div></div>
          <div class="tile"><div class="t-head">Cell temp</div><div class="big">${v(st.temp)}</div></div>
          <div class="tile"><div class="t-head">Remaining energy</div><div class="big">${v(st.left) !== "--" ? v(st.left) : e.battery_runtime?.hours != null ? `${n(e.battery_runtime.hours, 1)}<small> h left</small>` : "--"}</div></div></div>
        <h3>Plan for the next 48 hours</h3>
        ${plan ? `<p class="note">${esc(plan.summary || "")} · saves ${money(plan.saving)} vs doing nothing. The inverter runs its own schedule; Hearth follows it in face mode.</p>${sched}` : `<p class="empty">No plan yet.</p>`}`;
    }

    render() {
      if (!this.shadowRoot) return;
      const inner = Math.min(this.clientWidth || 480, 960) - (this.config?.embedded ? 0 : 32);
      W = Math.max(300, Math.round(inner));
      this._w = this.clientWidth;
      if (!this._ro && window.ResizeObserver) { this._ro = new ResizeObserver(() => { if (Math.abs((this.clientWidth || 0) - (this._w || 0)) > 40) this.render(); }); this._ro.observe(this); }
      const emb = this.config?.embedded, tabs = this.config?.view ? "" : `<div class="tabs">${VIEWS.map(([k, l]) => `<button data-view="${k}" class="${k === this.state.view ? "on" : ""}">${l}</button>`).join("")}</div>`;
      const body = this.err ? `<p class="empty">${esc(this.err)}</p>` : !this.data ? `<p class="empty">Loading…</p>` : this[this.state.view]();
      this.shadowRoot.innerHTML = `<style>
        :host{display:block;--bg:${emb ? "var(--surface,#1c1c1f)" : "var(--ha-card-background,var(--card-background-color,#1c1c1f))"};--fg:var(--ink,var(--primary-text-color,#f4f4f5));--mut:var(--muted,var(--secondary-text-color,#a1a1aa));--line:var(--line,rgba(127,127,127,.2));--acc:#3B82F6;color:var(--fg);font:14px/1.4 var(--font,system-ui,-apple-system,sans-serif)}
        .wrap{max-width:960px;margin:0 auto;${emb ? "" : "background:var(--bg);border-radius:16px;padding:20px;"}}
        button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
        .tabs,.pills{display:flex;gap:4px;background:rgba(127,127,127,.14);border-radius:999px;padding:4px;margin:0 0 20px}
        .tabs button,.pills button{flex:1;padding:9px 6px;border-radius:999px;color:var(--mut)}
        .tabs button.on,.pills button.on{background:rgba(127,127,127,.28);color:var(--fg);font-weight:600}
        .datebar{display:flex;justify-content:space-between;align-items:center;margin:8px 0 18px}.datebar button{font-size:20px;padding:2px 10px}.datebar button[disabled]{opacity:.3}
        .grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:16px;margin-bottom:16px}
        .tile{background:rgba(127,127,127,.1);border-radius:16px;padding:18px;margin-bottom:16px}.grid2 .tile{margin:0}
        .t-head{display:flex;justify-content:space-between;gap:8px;color:var(--mut);align-items:center}.t-head span{font-size:12px;display:flex;gap:6px;align-items:center}
        .big{font-size:22px;font-weight:700;margin:4px 0}.big small{font-size:14px;font-weight:500;color:var(--mut)}.sub,.note{color:var(--mut);font-size:12px}
        i{display:inline-block;width:10px;height:10px;border-radius:3px}
        .chart{width:100%;height:auto;display:block;max-width:100%}.grid{stroke:var(--line);stroke-dasharray:3 4}.zero{stroke:var(--mut);stroke-width:1}.ax{fill:var(--mut);font-size:14px}
        .sk-l{fill:#fff;font-size:14px}.sk-v{fill:#fff;font-size:17px;font-weight:700}
        h3{font-size:15px;margin:26px 0 12px}
        .legend{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px}.leg{border:1px solid var(--line);border-radius:8px;padding:4px 10px;display:flex;gap:6px;align-items:center}.leg.off{opacity:.35}
        .strip{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-bottom:18px}.day{display:flex;flex-direction:column;align-items:center;padding:6px 0;border-radius:12px}.day.on{background:rgba(127,127,127,.22)}.day span{color:var(--mut);font-size:12px}.day b{font-size:18px}.day em{font-style:normal;font-size:12px;font-weight:600}.day[disabled]{opacity:.4}
        .sum{display:flex;align-items:center;gap:6px;overflow-x:auto;margin-bottom:14px;gap:10px}.sum>div{flex:1;min-width:110px;border-radius:14px;padding:14px;font-size:12px;color:#e4e4e7}.sum b{display:block;font-size:20px;color:#fff}
        .c1{background:#41325f}.c2{background:#134e4a}.c3{background:#1e3a8a}.sum>span{color:var(--mut)}
        .rows>div{display:flex;align-items:center;gap:10px;padding:13px 0;border-bottom:1px solid var(--line)}.rows b{margin-left:auto}
        .impact{display:flex;justify-content:space-around;text-align:center;margin-top:12px}.impact b{display:block;font-size:20px}.impact span{font-size:11px;color:var(--mut)}
        .badge{background:#16a34a;color:#fff;border-radius:6px;padding:2px 8px;font-size:12px}
        .soc{display:flex;justify-content:space-between;align-items:center;margin-top:8px}.soc b{font-size:40px;color:${C.soc}}.soc small{font-size:18px}
        .segs{display:flex;gap:3px;margin-top:8px}.segs i{flex:1;height:22px;border-radius:3px;background:rgba(127,127,127,.3)}.segs i.on{background:${C.soc}}
        .sched{border-left:4px solid;background:rgba(127,127,127,.1);border-radius:12px;padding:12px 14px;margin-bottom:12px;display:grid;gap:2px}.sched span{text-transform:capitalize}.sched small{color:var(--mut)}
        .empty{color:var(--mut);text-align:center;padding:20px 0}
      </style><div class="wrap">${tabs}${body}</div>`;
      this.shadowRoot.querySelectorAll("[data-view]").forEach(b => b.onclick = () => { this.state.view = b.dataset.view; this.data = null; this.render(); this.load(); });
      this.shadowRoot.querySelectorAll("[data-period]").forEach(b => b.onclick = () => { this.state.period = b.dataset.period; this.load(); });
      this.shadowRoot.querySelectorAll("[data-step]").forEach(b => b.onclick = () => { this.state.date = shift(this.state.date, this.state.period, Number(b.dataset.step)); this.load(); });
      this.shadowRoot.querySelectorAll("[data-year]").forEach(b => b.onclick = () => { this.state.year += Number(b.dataset.year); this.load(); });
      this.shadowRoot.querySelectorAll("[data-date]").forEach(b => b.onclick = () => { this.state.date = b.dataset.date; this.state.period = "day"; this.load(); });
      this.shadowRoot.querySelectorAll("[data-toggle]").forEach(b => b.onclick = () => { this.state.hidden[b.dataset.toggle] = !this.state.hidden[b.dataset.toggle]; this.render(); });
    }
  }
  customElements.define("hearth-analysis", HearthAnalysis);
  // saved dashboards from before the rename still say custom:ampx-analysis
  if (!customElements.get("ampx-analysis")) customElements.define("ampx-analysis", class extends HearthAnalysis {});
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "hearth-analysis", name: "Hearth analysis", description: "Energy analysis, savings, prices, battery and plan from Hearth." });

})();
