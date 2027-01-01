/* Hearth — the home panel, with energy data built in.
 * Based on Aura domu v0.12.3, https://github.com/krystianokris/aura-domu, used under the MIT licence:
 *
 * MIT License
 *
 * Copyright (c) 2026 krystianokris
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
// Ships inside the Hearth integration and loads with its panel; no separate install.
// Energy has one row of views. The detail views are Hearth's Energy Studio, drawn in this panel's look.
// One row of views on the Energy page. Today is this panel's own; the rest are Energy Studio views shown inside it.
const ENERGY_VIEWS = [['today','Today'],['energy/plan','Plan'],['energy/history','History'],['energy/analysis','Analysis'],['devices/battery','Battery'],['devices/ev','Car'],['devices/charger','Charger']];
// one menu of five; Battery, Car and Charger sit one level down under Devices
const ENERGY_MENU = [['today','Today'],['energy/plan','Plan'],['energy/history','History'],['energy/analysis','Analysis'],['devices/battery','Devices','devices']];
const ENERGY_DEVICES = ENERGY_VIEWS.filter(x => x[0].startsWith('devices/'));
// Looks: Soft is the original raised-clay surface. The names under light and dark are what each one is called in that mode.
const LOOKS = [
  {id:'soft',name:'Soft',light:'Soft',dark:'Soft',note:'Raised clay surfaces. The earlier look.',sw:['#e8ebef','#f6f8fa','#9d4935','#15181e'],sd:['#15181e','#242932','#f6ab8e','#eef0f2']},
  {id:'liquid',name:'Liquid',light:'Liquid White',dark:'Liquid Glass',note:'Frosted glass over a soft colour wash.',sw:['#eef2f9','#ffffff','#2457d6','#0a1020'],sd:['#070b16','#1f3578','#a9d4ff','#4a2266']},
  {id:'aurora',name:'Aurora',light:'Aurora light',dark:'Aurora dark',note:'Glass over a violet, rose and mint mesh.',sw:['#f4eefe','#d9c6ff','#6234e0','#ffc4d8'],sd:['#0b0618','#4a2299','#dfcaff','#7e1c57']},
  {id:'flat',name:'Flat',light:'Paper',dark:'Midnight',note:'No blur, no shadow. Sharp contrast for sunlight and OLED.',sw:['#f4f5f7','#ffffff','#1b4fd1','#0d0f12'],sd:['#000000','#0e0f12','#ffb454','#f2f4f7']},
];
const HEARTH_CSS = `
.ax-mini{width:100%;height:44px;display:block;margin:6px 0 2px}
.card-body small svg{width:14px;height:14px;vertical-align:-2px;display:inline}
.ax-mrows{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:var(--muted);position:relative;z-index:1}.ax-mrows b{color:var(--ink);font-weight:500}
.ax-clip{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:clamp(22px,2.4vw,30px)!important}
.ax-advice-sec{margin-top:18px}.ax-advice-sec .ax-advice div{padding:10px 14px}
.ax-solar-card{padding:20px 22px;border-radius:30px;background:var(--convex);border:1px solid var(--edge);box-shadow:var(--raised)}
.ax-solar-top{display:flex;justify-content:space-between;align-items:flex-end;gap:12px}.ax-live-k{display:block;font-size:12px;color:var(--muted)}.ax-live-v{font-size:26px;font-weight:420;letter-spacing:-.05em}
.ax-verdict{font-size:12px;padding:5px 11px;border-radius:999px;background:var(--concave);box-shadow:var(--sunken-sm);color:var(--ink)}
.ax-solar{width:100%;height:auto;max-height:150px;display:block;margin:6px 0 4px}.ax-band{fill:#E9A23B;opacity:.14}.ax-line{fill:none;stroke:#E9A23B;stroke-width:2.2;vector-effect:non-scaling-stroke}
.ax-hours{position:relative;height:16px;margin:-4px 0 8px;font-size:11px;color:var(--muted)}.ax-hours span{position:absolute;transform:translateX(-50%)}
.ax-ax{font-size:13px;fill:var(--muted);text-anchor:middle}.ax-now{stroke:var(--accent);stroke-dasharray:3 3;vector-effect:non-scaling-stroke}.ax-live{fill:#E9A23B;stroke:var(--base);stroke-width:2}
.ax-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:6px}
.ax-stat{padding:12px 14px;border-radius:18px;background:var(--concave);box-shadow:var(--sunken-sm);display:flex;flex-direction:column;gap:2px}.ax-stat span{font-size:11.5px;color:var(--muted)}.ax-stat b{font-size:19px;font-weight:500;letter-spacing:-.03em}.ax-stat small{font-size:11px;color:var(--muted);display:flex;align-items:center;gap:6px}.ax-ic{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:7px;background:color-mix(in srgb,var(--t) 18%,transparent);color:var(--t)}.ax-ic svg{width:14px;height:14px}.ax-stat{border-left:3px solid var(--t)}
.ax-gear{position:absolute;top:12px;right:46px;width:28px;height:28px;border-radius:9px;display:grid;place-items:center;background:transparent;border:0;color:var(--muted);opacity:.55;cursor:pointer;z-index:3}.ax-gear:hover{opacity:1;background:color-mix(in srgb,var(--muted) 14%,transparent)}.ax-gear svg{width:16px;height:16px}.ax-tile .ax-gear{right:12px}
.ax-today-head{display:flex;justify-content:flex-end;margin:-38px 0 8px;height:30px;position:relative}.ax-today-head .ax-gear{position:static}
.ax-vibe-gear{display:inline-flex;align-items:center;gap:4px}.ax-vibe-gear svg{width:14px;height:14px}
.ax-sheet{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.42);display:grid;place-items:end center;animation:axfade .18s}@media(min-width:700px){.ax-sheet{place-items:center}}
.ax-panel{width:min(520px,100%);max-height:88vh;overflow:auto;background:var(--low,#fff);background-image:var(--convex);color:var(--ink);border-radius:20px 20px 0 0;padding:16px 18px 18px;box-shadow:0 20px 60px rgba(0,0,0,.35)}@media(min-width:700px){.ax-panel{border-radius:20px}}
.ax-panel header{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.ax-panel header b{display:flex;gap:8px;align-items:center;font-size:16px}.ax-panel header svg{width:18px;height:18px}.ax-panel header button{font-size:24px;background:none;border:0;color:inherit;cursor:pointer}
.ax-fields{display:grid;gap:10px}.ax-f{display:grid;grid-template-columns:1fr;gap:4px;font-size:12px}.ax-f span{color:var(--muted)}.ax-f input{font:inherit;font-size:14px;padding:9px 11px;border-radius:10px;border:1px solid color-mix(in srgb,var(--muted) 30%,transparent);background:color-mix(in srgb,var(--muted) 7%,transparent);color:var(--ink);width:100%;box-sizing:border-box}.ax-f em{font-style:normal;font-size:11px}
.ax-panel h4{margin:14px 0 6px;font-size:12px;color:var(--muted);font-weight:500}.ax-rows{display:flex;flex-wrap:wrap;gap:8px}.ax-r{display:flex;gap:6px;align-items:center;font-size:13px;padding:6px 10px;border-radius:99px;background:color-mix(in srgb,var(--muted) 10%,transparent)}
.ax-panel footer{display:flex;align-items:center;gap:10px;margin-top:16px}.ax-panel footer [data-save],.ax-panel footer [data-add]{margin-left:auto;padding:9px 18px;border-radius:10px;border:0;background:var(--ink);color:var(--low,#fff);font-weight:600;cursor:pointer}.ax-msg{font-size:12px;color:var(--muted)}.ax-note{font-size:11px;color:var(--muted);margin:10px 0 0}
@keyframes axfade{from{opacity:0}}
.ax-flowgrid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(280px,1fr);gap:16px;align-items:stretch}@media(max-width:900px){.ax-flowgrid{grid-template-columns:1fr}}
.ax-nowcol{display:flex;min-width:0}.ax-now{flex:1;display:flex;flex-direction:column;border-radius:18px;background:color-mix(in srgb,var(--muted) 6%,transparent);overflow:hidden}
.ax-row{border-bottom:1px solid color-mix(in srgb,var(--muted) 16%,transparent);flex:1;display:flex;flex-direction:column;justify-content:center}.ax-row:last-child{border-bottom:0}
.ax-row>summary{list-style:none;cursor:pointer;display:grid;grid-template-columns:30px 1fr auto;align-items:center;gap:4px 10px;padding:14px 18px}.ax-row>summary::-webkit-details-marker{display:none}
.ax-ri{width:30px;height:30px;border-radius:10px;display:grid;place-items:center;background:color-mix(in srgb,var(--axc,var(--muted)) 16%,transparent);color:var(--axc,var(--muted))}.ax-ri svg{width:16px;height:16px}
.ax-rn{font-size:13px;font-weight:500;color:var(--muted)}.ax-rv{font-size:24px;font-weight:600;display:inline-flex;align-items:baseline;gap:3px;justify-self:end}.ax-rv small{font-size:11px;opacity:.6;font-weight:500}
.ax-rh{grid-column:1/4;display:flex;flex-direction:column;gap:2px}.ax-rh .ax-chips{margin:2px 0 0}.ax-rh .ax-soc{margin:4px 0 2px}.ax-rh .ax-ribbon{margin:6px 0 0}.ax-rh .ax-ribbon i{height:10px}.ax-rh .ax-ticks{font-size:9.5px}
.ax-row[open]>summary{background:color-mix(in srgb,var(--muted) 6%,transparent)}.ax-ddb{padding:4px 18px 12px 18px}.ax-rf{display:flex;justify-content:flex-end}.ax-rf .ax-gear{position:static;opacity:.7}
.ax-row.active .ax-ri{background:var(--axc);color:#fff}.ax-row .ax-advice-line{margin-top:6px}
.ax-tile .tile-art{top:8px;bottom:auto;right:44px;width:118px;height:70px;opacity:.55;mask-image:linear-gradient(200deg,#000 30%,transparent 95%)}.ax-tile .label .tile-icon,.ax-tile .label svg{color:var(--symbol)}.ax-price{--axc:#E9A23B}.ax-battery{--axc:#3FA77A}.ax-car{--axc:#9B6BD6}.ax-tile .tile-art{color:var(--axc)}.ax-tile .label svg{color:var(--axc)}.ax-tile.ax-tile.active .tile-art{color:var(--axc);opacity:.9}
.ax-binchip{gap:4px}.ax-bin{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:7px;background:var(--b);color:#fff;margin-left:2px}.ax-bin svg{width:14px;height:14px;stroke:#fff}
.ax-mind{max-width:560px;display:flex;flex-direction:column;gap:12px}.ax-mind header{display:flex;align-items:center;gap:8px}.ax-mind header b{flex:1;display:flex;align-items:center;gap:10px;font-size:17px}.ax-mind header button{border:0;background:var(--convex);box-shadow:var(--raised-xs);border-radius:10px;width:32px;height:32px;color:inherit;cursor:pointer;display:grid;place-items:center;font-size:18px}.ax-mind header button svg{width:16px;height:16px}
.dm-orb{width:22px;height:22px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,var(--m) 60%,color-mix(in srgb,var(--m) 60%,#000));box-shadow:0 0 14px var(--m);animation:dm-breathe 3.2s ease-in-out infinite}@keyframes dm-breathe{50%{transform:scale(1.12);box-shadow:0 0 22px var(--m)}}@media(prefers-reduced-motion:reduce){.dm-orb,.dm-typing i{animation:none}}
.dm-src{font-size:10.5px;padding:3px 8px;border-radius:99px;background:color-mix(in srgb,var(--m) 15%,transparent);color:var(--m);font-weight:600;letter-spacing:.04em}
.dm-hero{display:flex;gap:14px;align-items:center;padding:14px;border-radius:18px;background:linear-gradient(135deg,color-mix(in srgb,var(--m) 16%,transparent),transparent 70%),var(--concave);box-shadow:var(--sunken-sm)}.dm-hero h3{margin:0;font-size:18px;font-weight:600;letter-spacing:-.02em}.dm-hero p{margin:4px 0 0;font-size:13px;line-height:1.45}
.dm-score{flex:none;width:64px;height:64px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(closest-side,var(--low,#fff) 80%,transparent 82%),conic-gradient(var(--m) calc(var(--s,70)*1%),color-mix(in srgb,var(--muted) 20%,transparent) 0);box-shadow:var(--raised-xs)}.dm-score b{font-size:22px;font-weight:600;line-height:1}.dm-score span{font-size:9px;color:var(--muted);text-align:center}
.aw{display:flex;gap:11px;align-items:flex-start;padding:13px 14px;border-radius:16px;background:var(--concave);box-shadow:var(--sunken-sm)}.aw i{width:10px;height:10px;margin-top:5px;border-radius:50%;background:var(--muted);flex:none}.aw.ok i{background:#1FA67A}.aw.bad i{background:#E26D5A}.aw b{display:block;font-size:14px;font-weight:600;line-height:1.4;overflow-wrap:anywhere}.aw span{display:block;margin-top:3px;font-size:12px;color:var(--muted);overflow-wrap:anywhere}.aw-ask{margin-top:12px;padding:13px 14px;border-radius:16px;border:1px solid #E9A23B}.aw-ask b{font-size:14px;font-weight:600}.aw-ask p{margin:4px 0 0;font-size:12.5px;line-height:1.5;color:var(--muted)}.aw-b{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.orb-fix{position:absolute;z-index:6;top:6px;right:6px;min-height:32px;padding:0 12px 0 26px;border:0;border-radius:99px;background:var(--convex);box-shadow:var(--raised-xs);color:var(--ink);font-family:inherit;font-size:12.5px;font-weight:600;line-height:1;cursor:pointer}.orb-fix[hidden]{display:none}.orb-fix::before{content:"";position:absolute;left:11px;top:50%;width:8px;height:8px;margin-top:-4px;border-radius:50%;background:#E9A23B}.orb-fix::after{content:"";position:absolute;inset:-6px}
.fx{display:grid;gap:10px;padding:14px;border-radius:18px;background:var(--concave);box-shadow:var(--sunken-sm)}.fx-h{display:flex;align-items:center;gap:8px}.fx-h i{width:9px;height:9px;border-radius:50%;background:#1FA67A;flex:none}.fx.warn .fx-h i,.fx.working .fx-h i{background:#E9A23B}.fx h4{margin:0;flex:1;font-size:14px;font-weight:600}.fx button{min-height:36px;padding:0 13px;border:0;border-radius:99px;background:var(--convex);box-shadow:var(--raised-xs);color:var(--ink);font-family:inherit;font-size:12.5px;font-weight:600;line-height:1;cursor:pointer}.fx button:disabled{opacity:.55;cursor:default}.fx .fx-go{background:#E9A23B;color:#1B1408;box-shadow:none}.fx-i{padding-top:10px;border-top:1px solid color-mix(in srgb,var(--ink) 10%,transparent)}.fx-i b{font-size:13px;font-weight:600;overflow-wrap:anywhere}.fx-i p,.fx-s,.fx-m{margin:3px 0 0;font-size:12.5px;line-height:1.45;color:var(--muted);overflow-wrap:anywhere}.fx-m{color:var(--ink)}.fx-b{display:flex;flex-wrap:wrap;gap:8px;margin-top:9px}.fx summary{cursor:pointer;font-size:12px;color:var(--muted);padding:6px 0}.fx ul{list-style:none;margin:4px 0 8px;padding:0;display:grid;gap:6px;font-size:12px}.fx li{display:grid;grid-template-columns:58px 1fr;gap:8px;overflow-wrap:anywhere}.fx time,.fx small{color:var(--muted);font-size:11.5px}
.dm-acts{display:grid;gap:8px}.dm-act{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:14px;background:var(--convex);box-shadow:var(--raised-xs)}.dm-act svg{width:16px;height:16px;color:var(--m);flex:none;margin-top:2px}.dm-act b{display:block;font-size:13px;font-weight:600}.dm-act span{font-size:11.5px;color:var(--muted)}
.dm-parts summary{cursor:pointer;font-size:12px;color:var(--muted);margin-bottom:8px}.dm-p{display:grid;grid-template-columns:72px 1fr;column-gap:10px;align-items:center;margin:6px 0;font-size:12px}.dm-pb{height:7px;border-radius:99px;background:var(--concave);box-shadow:var(--sunken-sm);overflow:hidden}.dm-pb i{display:block;height:100%;background:var(--m);border-radius:99px}.dm-p em{grid-column:2;font-style:normal;font-size:10.5px;color:var(--muted)}
.dm-chat{display:flex;flex-direction:column;gap:8px;max-height:36vh;overflow:auto}.dm-chat:empty{display:none}.dm-msg{max-width:85%;padding:9px 12px;border-radius:16px;font-size:13px;line-height:1.45;white-space:pre-wrap}.dm-msg.me{align-self:flex-end;background:var(--m);color:#fff;border-bottom-right-radius:5px}.dm-msg.ai{align-self:flex-start;background:var(--concave);box-shadow:var(--sunken-sm);border-bottom-left-radius:5px}
.dm-typing{display:flex;gap:4px}.dm-typing i{width:6px;height:6px;border-radius:50%;background:var(--muted);animation:dm-dot 1s infinite}.dm-typing i:nth-child(2){animation-delay:.15s}.dm-typing i:nth-child(3){animation-delay:.3s}@keyframes dm-dot{50%{opacity:.25;transform:translateY(-2px)}}
.dm-chips{display:flex;flex-wrap:wrap;gap:6px}.dm-chips button{border:0;padding:7px 11px;border-radius:99px;background:var(--convex);box-shadow:var(--raised-xs);color:inherit;font:inherit;font-size:12px;cursor:pointer}
.dm-ask{display:flex;gap:8px}.dm-ask input{flex:1;padding:11px 14px;border-radius:14px;border:0;background:var(--concave);box-shadow:var(--sunken-sm);color:inherit;font:inherit;font-size:14px;outline:none}.dm-ask button{width:44px;border:0;border-radius:14px;background:var(--m);color:#fff;cursor:pointer;display:grid;place-items:center}.dm-ask button svg{width:18px;height:18px}
.ax-ph{flex:none!important;font-size:12px;gap:3px!important;opacity:.85}.ax-bk{display:flex;gap:8px}.ax-bk button{flex:1;padding:9px;border:0;border-radius:12px;background:var(--convex);box-shadow:var(--raised-xs);color:inherit;font:inherit;font-size:12.5px;cursor:pointer}.ax-new{margin-top:12px;font-size:12px}.ax-new summary{cursor:pointer;color:var(--muted)}.ax-new ul{padding-left:18px;margin:8px 0 0;display:grid;gap:6px}
.ax-seg{display:flex;gap:4px;padding:3px;border-radius:12px;background:var(--concave);box-shadow:var(--sunken-sm)}.ax-seg button{border:0;background:transparent;padding:4px 10px;border-radius:9px;color:var(--muted);font:inherit;font-size:11.5px;cursor:pointer}.ax-seg button[aria-pressed=true]{background:var(--convex);box-shadow:var(--raised-xs);color:var(--ink);font-weight:600}
.ax-hub{max-width:min(900px,96vw);width:900px}.ax-hub header{display:flex;align-items:center;gap:10px}.ax-hub header b{flex:none}.ax-hs{flex:1;min-width:0;padding:8px 12px;border:0;border-radius:12px;background:var(--concave);box-shadow:var(--sunken-sm);color:inherit;font:inherit;font-size:13px;outline:none}
.ax-hub-body{display:grid;grid-template-columns:200px 1fr;gap:16px;max-height:62vh;min-height:300px}.ax-hub-nav{overflow:auto;display:grid;gap:4px;align-content:start}.ax-hub-nav button{text-align:left;border:0;padding:8px 11px;border-radius:11px;background:transparent;color:var(--muted);font:inherit;font-size:12.5px;cursor:pointer;display:flex;justify-content:space-between;gap:6px;align-items:center}.ax-hub-nav button em{font-style:normal;font-size:9.5px;opacity:.6}.ax-hub-nav button .ax-dot{width:7px;height:7px;border-radius:50%;background:var(--bad,#E26D5A);flex:none;margin-left:auto}.ax-hub-nav button[aria-pressed=true]{background:var(--convex);box-shadow:var(--raised-xs);color:var(--ink);font-weight:600}
.ax-hub-main{overflow:auto;padding-right:4px}.ax-hub-main h3{margin:0 0 10px;font-size:15px}.ax-hub .ax-fb{display:flex!important;flex-direction:row!important;align-items:center;justify-content:space-between;gap:12px}.ax-hub .ax-fb input{width:20px;height:20px;accent-color:var(--symbol)}
@media(max-width:700px){.ax-hub{width:auto}.ax-hub-body{grid-template-columns:1fr;max-height:70vh}.ax-hub-nav{grid-auto-flow:column;grid-auto-columns:max-content;overflow-x:auto}}
.ax-cw-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px}.ax-cw{padding:14px 16px;border-radius:20px;background:var(--convex);box-shadow:var(--raised-sm);display:flex;flex-direction:column;gap:6px;min-width:0}.ax-cw>svg{width:20px;height:20px;color:var(--muted)}.ax-cw-t{font-size:12px;color:var(--muted)}.ax-cw-v{font-size:26px;font-weight:600;letter-spacing:-.03em}.ax-cw .cv-ring{align-self:center;margin:4px 0}.ax-cw-l{display:flex;justify-content:space-between;gap:8px;font-size:11.5px;border-top:1px solid color-mix(in srgb,var(--muted) 15%,transparent);padding-top:5px}.ax-cw-l span{color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ax-builder{max-width:520px}.ax-tabs{display:flex;gap:6px;margin:4px 0 8px}.ax-tabs button{flex:1;padding:8px;border-radius:12px;border:0;background:var(--concave);box-shadow:var(--sunken-sm);color:inherit;font:inherit;font-size:12.5px;cursor:pointer}.ax-tabs button[aria-pressed=true]{background:var(--convex);box-shadow:var(--raised-xs);font-weight:600}
.ax-wl{display:grid;gap:6px}.ax-wi{display:flex;align-items:center;gap:6px;padding:7px 10px;border-radius:12px;background:var(--concave);box-shadow:var(--sunken-sm);font-size:12.5px}.ax-wi>label,.ax-wi>span{flex:1;display:flex;align-items:center;gap:8px;min-width:0}.ax-wi svg{width:15px;height:15px}.ax-wi button{border:0;background:var(--convex);box-shadow:var(--raised-xs);border-radius:8px;min-width:28px;height:26px;color:inherit;font:inherit;font-size:12px;cursor:pointer}.ax-wi button:disabled{opacity:.3}
.ax-f select{font:inherit;padding:7px 9px;border-radius:10px;border:0;background:var(--concave);box-shadow:var(--sunken-sm);color:inherit}.ax-f input[type=color]{width:48px;height:30px;padding:0;border:0;background:none}
.ax-al{position:relative}.ax-al-x{position:absolute;top:8px;right:8px;width:26px;height:26px;border:0;border-radius:8px;background:transparent;color:var(--muted);font-size:17px;cursor:pointer;opacity:.6}.ax-al-x:hover{opacity:1;background:color-mix(in srgb,var(--muted) 14%,transparent)}.ax-al>div{padding-right:22px}
.al{margin-bottom:18px;border-radius:22px;background:var(--convex);box-shadow:var(--raised-sm);padding:6px 20px;--ac:#3FA77A}.al.info{--ac:#C98A1B}.al.warn{--ac:#D2553F}.al>header{display:flex;align-items:center;gap:12px;min-height:48px}.al>header>i{width:10px;height:10px;border-radius:50%;background:var(--ac);flex:none}.al.warn>header>i{box-shadow:0 0 0 5px color-mix(in srgb,var(--ac) 20%,transparent)}.al h2{flex:1;margin:0;font-size:16px;font-weight:600;letter-spacing:-.01em}.al .ax-gear{position:static;flex:none}
.al-row{display:flex;gap:14px;padding:14px 0;border-top:1px solid color-mix(in srgb,var(--muted) 15%,transparent);--ac:#C98A1B}.al-row.warn{--ac:#D2553F}.al-ic{flex:none;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:color-mix(in srgb,var(--ac) 15%,transparent);color:var(--ac)}.al-ic svg{width:19px;height:19px}.al-t{flex:1;min-width:0}.al-t b{display:block;font-size:15px;font-weight:600;line-height:1.35}.al-t p{margin:3px 0 0;font-size:13.5px;line-height:1.45}.al-t small{display:block;margin-top:4px;font-size:12.5px;color:var(--muted)}.al-go{border:0;background:transparent;color:var(--accent);font:inherit;font-size:13.5px;font-weight:600;min-height:40px;padding:0 10px 0 0;cursor:pointer}.inner .al-row .ax-al-x{position:static;flex:none;margin:-8px -10px 0 0}.al-hide{border:0;background:transparent;color:var(--muted);font:inherit;font-size:13px;min-height:40px;padding:0 8px;cursor:pointer}.al-hide:hover{color:var(--ink)}.al summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:13.5px;color:var(--muted);border-top:1px solid color-mix(in srgb,var(--muted) 15%,transparent)}#energy-intro:empty{display:none}#energy-alerts{margin-top:18px}
.ax-al-sum{border-radius:18px;background:var(--convex);box-shadow:var(--raised-sm);padding:0}.ax-al-sum>summary{list-style:none;display:flex;align-items:center;gap:10px;padding:13px 16px;cursor:pointer;min-width:0}.ax-al-sum>summary::-webkit-details-marker{display:none}.ax-al-sum b{font-size:14px;font-weight:600;flex:none}.ax-al-peek{flex:1;min-width:0;font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ax-al-dot{width:9px;height:9px;border-radius:50%;flex:none;background:#E9A23B}.ax-al-dot.warn{background:#E26D5A;box-shadow:0 0 0 4px color-mix(in srgb,#E26D5A 20%,transparent)}.ax-al-sum[open]>summary{border-bottom:1px solid color-mix(in srgb,var(--muted) 14%,transparent)}.ax-al-sum .ax-al-list{padding:12px}.ax-al-sum .ax-al{box-shadow:none;background:var(--concave)}
.section-head .ax-gear,.block-head .ax-gear,.ax-al-sum>summary .ax-gear{position:static;flex:none}.block-head>.count{margin-left:auto}.ax-alerts .section-head{display:flex;align-items:center;justify-content:space-between}.ax-al-list{display:grid;gap:10px}.ax-al{display:flex;gap:12px;padding:13px 15px;border-radius:18px;background:var(--convex);box-shadow:var(--raised-sm);border-left:4px solid var(--ac)}.ax-al.warn{--ac:#E26D5A}.ax-al.info{--ac:#E9A23B}.ax-al-ic{flex:none;width:34px;height:34px;border-radius:11px;display:grid;place-items:center;background:color-mix(in srgb,var(--ac) 16%,transparent);color:var(--ac)}.ax-al-ic svg{width:18px;height:18px}.ax-al b{font-size:14px;font-weight:600}.ax-al p{margin:2px 0 0;font-size:12px;color:var(--muted)}.ax-al .ax-al-adv{color:var(--ink);display:flex;gap:6px;align-items:flex-start;margin-top:6px}.ax-al-adv svg{width:14px;height:14px;flex:none;margin-top:2px;color:var(--ac)}
/* --- type scale: a touch larger than before, so the small print is readable --- */
.ax-note,.cv-card>p,.cv-kpi small,.ax-al p,.cv-ic+p,.cv-key,.hb-l small,.rec span{font-size:12.5px}
.cv-kpi span,.ax-cw-t,.dm-act span{font-size:12.5px}
.ax-f span,.ax-r,.ax-wi,.ax-hub-nav button{font-size:13.5px}
.ax-al b{font-size:15px}
.cv-card h3{font-size:16px}
/* --- Hearth house style: one scale for icons, cards and numbers, taken from the weather screen --- */
svg.ic{width:var(--ic,16px);height:var(--ic,16px);flex:none}
.ax-gear,.ax-settings{color:var(--symbol)}
.ax-gear{width:32px;height:32px;border-radius:11px;opacity:.5;transition:opacity .15s,background .15s}
.ax-gear svg{width:17px;height:17px}
.ax-gear:hover,.ax-gear:focus-visible{opacity:1}
.ax-settings svg{width:18px;height:18px}
.cv-card,.ax-al,.ax-cw,.cv-kpi{background:var(--convex);box-shadow:var(--raised-sm);border-radius:22px}
.cv-card h3,.ax-al b,.cv-kpi span,.ax-cw-t{font-weight:500}
.cv-card h3{font-size:15px;letter-spacing:-.03em}
.cv-kpi b,.ax-cw-v,.cv-ring b,.dm-hero h3,.rec b,.dm-score b{font-weight:400;letter-spacing:-.045em;font-variant-numeric:tabular-nums}
.cv-kpi b{font-size:26px}
.ax-al b{font-size:14px;letter-spacing:-.02em}
.cv-hero{background:radial-gradient(120% 140% at 0% 0%,color-mix(in srgb,var(--symbol) 10%,transparent),transparent 58%),var(--convex);box-shadow:var(--raised-sm)}
.cv-hero-t h2{font-weight:400;letter-spacing:-.055em}
.cv-ins,.ax-al-sum{background:var(--convex);box-shadow:var(--raised-sm);border-radius:22px}
.cv-ic,.ax-al-ic,.ax-cw>svg{color:var(--symbol)}
.cv-ic,.ax-al-ic{background:color-mix(in srgb,var(--muted) 12%,transparent)}
.ax-al{border-left:0}
.ax-al.warn .ax-al-ic{color:#E26D5A;background:color-mix(in srgb,#E26D5A 14%,transparent)}
.ax-al.info .ax-al-ic{color:#E9A23B;background:color-mix(in srgb,#E9A23B 14%,transparent)}
.cv-svg .vl.strong,.cv-gauge .gv,.cm-v{font-weight:400;font-variant-numeric:tabular-nums}
.ax-hub-nav button[aria-pressed=true],.ax-tabs button[aria-pressed=true],.ax-seg button[aria-pressed=true]{font-weight:500}
.ax-panel h4{font-weight:500}
.bins-note{display:flex!important;gap:12px;align-items:flex-start}.bins-note p{font-size:13px!important;line-height:1.45}.bins-note b{display:block;font-size:13px;font-weight:500;color:var(--muted)}.bins-note p{margin:4px 0 0;font-size:14.5px;line-height:1.5}
.bins-orb{flex:none;width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#3FA77A 60%,#1d6b4c);box-shadow:0 0 12px #3FA77A66}
.ax-ver{text-align:center;padding:14px 0 6px;font-size:11px;color:var(--muted);opacity:.6}.ax-ver.stale{opacity:1}.ax-ver button{border:0;background:color-mix(in srgb,var(--symbol) 16%,transparent);color:var(--symbol);font:inherit;font-size:12px;padding:8px 16px;border-radius:99px;cursor:pointer}
.cv{display:grid;gap:16px}.cv-card{position:relative;padding:16px 18px;border-radius:22px;background:var(--convex);box-shadow:var(--raised-sm);min-width:0}.cv-card h3{margin:0;font-size:14.5px;font-weight:600;letter-spacing:-.01em}.cv-card>p,.cv-h p{margin:2px 0 12px;font-size:11.5px;color:var(--muted)}
.vh{padding:18px 20px}.vh-grid{display:grid;grid-template-columns:1fr 92px 1fr;grid-template-rows:1fr 1fr;align-items:center;gap:8px 10px;max-width:460px;margin:8px auto 0}
.vh-car{grid-column:2;grid-row:1/3;width:92px;height:auto;justify-self:center}
.vh-t{display:flex;flex-direction:column;gap:1px;padding:8px 12px;border-radius:14px;border:1px solid color-mix(in srgb,var(--c) 40%,transparent);background:color-mix(in srgb,var(--c) 9%,transparent)}.vh-t.r{align-items:flex-end;text-align:right}
.vh-t small{font-size:11px;color:var(--muted)}.vh-t b{font-size:22px;font-weight:600;color:var(--c);line-height:1.1;font-variant-numeric:tabular-nums}.vh-t span{font-size:11px;color:var(--muted)}
.vh-advice{margin:12px 0 0;font-size:13px;color:var(--ink)}.vh-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.vh-chip{display:inline-flex;align-items:center;gap:6px;font-size:12px;padding:4px 10px;border-radius:99px;background:color-mix(in srgb,var(--muted) 12%,transparent)}.vh-chip i{width:7px;height:7px;border-radius:50%;background:#1FA67A}.vh-chip[data-bad="1"]{background:color-mix(in srgb,#E26D5A 16%,transparent)}.vh-chip[data-bad="1"] i{background:#E26D5A}
.vh-age{font-size:11px;color:var(--muted)}.vh-age[data-old="1"]{color:#E9A800}.vh-age[data-old="2"]{color:#E26D5A}
@media(max-width:560px){.vh-grid{grid-template-columns:1fr 70px 1fr}.vh-car{width:70px}.vh-t b{font-size:19px}}
.cv-hero{display:grid;grid-template-columns:1fr auto;gap:16px;align-items:center;padding:20px 22px;overflow:hidden;background:radial-gradient(120% 140% at 0% 0%,color-mix(in srgb,#1FA67A 14%,transparent),transparent 55%),var(--convex)}
.cv-hero-l{display:flex;align-items:center;gap:18px;min-width:0}.cv-hero-l img{width:min(60%,360px);max-height:200px;object-fit:contain;filter:drop-shadow(0 16px 20px #0004)}.cv-carsvg{width:120px;height:120px;display:grid;place-items:center;border-radius:32px;background:var(--concave);box-shadow:var(--sunken-sm);color:var(--muted)}.cv-carsvg svg{width:60px;height:60px}
.cv-gauge2{width:172px;height:172px;flex:none}.cv-gauge2 .trk{fill:none;stroke:color-mix(in srgb,var(--muted) 16%,transparent);stroke-width:9;stroke-linecap:round}.cv-gauge2 .val{fill:none;stroke-width:9;stroke-linecap:round;transition:stroke-dasharray .7s cubic-bezier(.4,0,.2,1)}.cv-gauge2 .pct{fill:var(--ink);font-size:30px;font-weight:600;text-anchor:middle;letter-spacing:-.04em;font-variant-numeric:tabular-nums}.cv-gauge2 .pu{font-size:.46em;fill:var(--muted);font-weight:500}.cv-gauge2 .sub{fill:var(--muted);font-size:10.5px;text-anchor:middle;font-weight:500}.cv-gauge2 .sub2{fill:color-mix(in srgb,var(--muted) 85%,transparent);font-size:9.5px;text-anchor:middle}
.cv-hero-t h2{margin:8px 0 2px;font-size:clamp(26px,3.4vw,38px);font-weight:600;letter-spacing:-.03em}.cv-hero-t p{margin:0;color:var(--muted);font-size:12.5px}.cv-ready{margin-top:6px!important;display:flex;gap:6px;align-items:center;color:var(--symbol)!important;font-size:12.5px}.cv-ready svg{width:14px;height:14px}
.bt-n{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;font-size:13px;color:var(--muted)}.bt-n strong{font-size:22px;font-weight:600;letter-spacing:-.02em;color:var(--ink,inherit)}.bt-n span b{color:var(--ink,inherit)}.bt-all{margin-top:6px}.bt-all strong{font-size:38px}.bt-all em{margin-left:auto;font-style:normal;font-size:12px}.bt-bar{display:block;height:8px;border-radius:8px;background:#8883;overflow:hidden;margin-top:8px}.bt-bar b{display:block;height:100%;border-radius:8px}.bt-packs{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-top:16px}.bt-pack{padding:12px 14px;border-radius:16px;border:1px solid #8883;min-width:0}.bt-pack h4{margin:0 0 4px;font-size:13px;font-weight:600}.bt-pack .bt-bar{height:6px}.rv-row{display:grid;grid-template-columns:minmax(0,1fr) 62px 52px 40px;gap:10px;align-items:center;padding:12px 0;border-top:1px solid #8882;font-size:13.5px;font-variant-numeric:tabular-nums}.rv-row>span,.rv-row>em{text-align:right;font-style:normal}.rv-row>em{font-weight:600}.rv-row b{display:block;font-weight:600}.rv-row small{display:block;margin-top:2px;font-size:12px;color:var(--muted);line-height:1.4}.rv-h{border-top:0;padding:0 0 8px;font-size:12px;color:var(--muted)}.rv-h>em{font-weight:400}.ol-note{font-size:11px!important}.ol-setup{margin-top:12px;font-size:12px}.ol-setup summary{cursor:pointer;color:var(--muted);min-height:28px}.ol-setup label{display:grid;gap:4px;margin-top:10px;color:var(--muted)}.ol-set{font:inherit;font-size:16px;color:inherit;padding:8px 10px;border-radius:10px;border:1px solid #8884;background:transparent;min-width:0;width:100%;box-sizing:border-box}.ol-text{font-size:13px!important;color:inherit!important;line-height:1.45}.ol-chart{display:block;width:100%;height:72px;margin-top:12px}.ol-line{fill:none;stroke:#2E9E6B;stroke-width:2;vector-effect:non-scaling-stroke}.ol-ready{stroke:var(--muted);stroke-width:1;stroke-dasharray:3 3;vector-effect:non-scaling-stroke}.ol-grid{fill:#7A6FD0;opacity:.22}.ol-key{display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:4px}.care-top{display:flex;gap:16px;align-items:center}.care-top .cv-ring{flex:none}.care-sum{min-width:0}.care-sum b{font-size:15px}.care-sum p{margin:3px 0 0;font-size:11.5px;color:var(--muted)}.care-adv{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:8px}.care-adv li{display:flex;gap:9px;align-items:flex-start;font-size:12.5px;line-height:1.4}.care-adv li i{flex:none;width:8px;height:8px;border-radius:50%;margin-top:5px;background:var(--c)}.care-mini{display:flex;flex-wrap:wrap;gap:14px;margin-top:12px;font-size:11.5px;color:var(--muted)}.care-mini b{display:block;font-size:13px;color:var(--ink)}.care-ai{margin-top:12px}.care-ai button{font:inherit;font-size:12px;color:var(--ink);background:var(--convex);border:1px solid color-mix(in srgb,var(--muted) 30%,transparent);border-radius:10px;padding:6px 12px;cursor:pointer}.care-ai button:disabled{opacity:.6;cursor:default}.care-ai p{margin:8px 0 0;font-size:12.5px;line-height:1.45}.care-ai p[data-err="1"]{color:var(--muted)}.care-pick{margin-top:12px;display:flex;gap:8px;align-items:center;font-size:11.5px;color:var(--muted)}.care-pick select{font:inherit;color:var(--ink);background:var(--convex);border:1px solid color-mix(in srgb,var(--muted) 30%,transparent);border-radius:10px;padding:5px 8px;max-width:100%}
.cv-chip{display:inline-flex;align-items:center;gap:7px;padding:5px 11px;border-radius:99px;font-size:11.5px;font-weight:500;background:color-mix(in srgb,var(--c) 14%,transparent);color:var(--c)}.cv-chip i{width:7px;height:7px;border-radius:50%;background:currentColor}.cv-chip.live i{animation:cvpulse 1.4s infinite}@keyframes cvpulse{50%{opacity:.25}}
.cv-ring{border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--c) calc(var(--p)*1%),color-mix(in srgb,var(--muted) 18%,transparent) 0);box-shadow:var(--raised-sm);flex:none}.cv-ring.dn{background:conic-gradient(var(--c) calc(var(--p)*1%),var(--c2) 0)}.cv-ring>div{width:78%;height:78%;border-radius:50%;background:var(--convex);box-shadow:var(--sunken-sm);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}.cv-ring b{font-size:34px;font-weight:600;letter-spacing:-.04em;line-height:1}.cv-ring.dn b{font-size:24px}.cv-ring b small{font-size:.45em;font-weight:500;margin-left:1px;color:var(--muted)}.cv-ring span{font-size:11.5px;font-weight:500;margin-top:3px}.cv-ring em{font-style:normal;font-size:10.5px;color:var(--muted)}
.evt{display:flex;flex-direction:column;gap:12px}.evt-top{display:flex;align-items:center;gap:18px}.evt-dial{width:132px;height:132px;flex:none}.evt-track{fill:none;stroke:color-mix(in srgb,var(--muted) 18%,transparent);stroke-width:8}.evt-prog{fill:none;stroke:var(--ev,#2BB673);stroke-width:8;stroke-linecap:round;transition:stroke-dashoffset 1s ease}.evt-ticks line{stroke:var(--muted);stroke-width:1.5;opacity:.5}.evt-hand{stroke:var(--text,currentColor);stroke-width:3;stroke-linecap:round;transition:transform 1s ease}.evt-hub{fill:var(--ev,#2BB673)}.evt-dial.run .evt-prog{animation:evtglow 2s ease-in-out infinite}@keyframes evtglow{50%{stroke-opacity:.55}}.evt-dial:not(.run) .evt-hand{animation:evtsweep 6s linear infinite;transform-origin:60px 60px}@keyframes evtsweep{to{transform:rotate(360deg)}}.evt-info{display:flex;flex-direction:column;gap:4px;min-width:0}.evt-info>b{font-size:32px;font-weight:400;letter-spacing:-.04em;font-variant-numeric:tabular-nums}.evt-info>span{font-size:12px;color:var(--muted)}.evt-info p{margin:4px 0;font-size:15px}.evt-row{display:flex;gap:8px;flex-wrap:wrap}.evt-chip{padding:7px 13px;border-radius:99px;border:0;background:var(--convex);box-shadow:var(--raised-sm);color:inherit;font:inherit;font-size:13px;cursor:pointer}.evt-chip[aria-pressed=true]{box-shadow:var(--sunken-sm);color:var(--ev,#2BB673);font-weight:600}.evt-go{display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;border-radius:16px;border:0;background:var(--ev,#2BB673);color:#fff;font:inherit;font-weight:600;cursor:pointer}.evt-go svg{width:18px;height:18px}.evt-go.stop{background:#E5484D}.evt-go:disabled{opacity:.5}.evt-note{margin:0;font-size:12px;color:var(--muted)}@media(prefers-reduced-motion:reduce){.evt-dial *{animation:none!important;transition:none!important}}
.cv-ladder{grid-column:1/-1}.cv-track{position:relative;height:10px;border-radius:99px;background:var(--concave);box-shadow:var(--sunken-sm)}.cv-track i{position:absolute;inset:0 auto 0 0;border-radius:99px;background:linear-gradient(90deg,#EE8A2E,#E9B23B 30%,#1FA67A 60%)}.cv-track b{position:absolute;top:-3px;width:2px;height:16px;background:var(--ink);opacity:.45;border-radius:2px}.cv-lmarks{position:relative;height:16px;font-size:10.5px;color:var(--muted);margin-top:7px}.cv-lmarks span{position:absolute;transform:translateX(-50%);white-space:nowrap}
.cv-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}@media(max-width:820px){.cv-kpis{grid-template-columns:1fr 1fr}}.cv-kpi{padding:14px 16px 0;display:flex;flex-direction:column;overflow:hidden}.cv-kpi span{font-size:11.5px;color:var(--muted)}.cv-kpi b{font-size:24px;font-weight:600;letter-spacing:-.03em;color:var(--c);margin-top:2px}.cv-kpi small{font-size:11px;color:var(--muted);padding-bottom:12px}.cv-spark{display:block;width:calc(100% + 32px);margin:-6px -16px 0;height:38px}
.cv-h{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.cv-key{display:flex;gap:12px;font-size:11px;color:var(--muted);flex-wrap:wrap}.cv-key span{display:flex;align-items:center;gap:5px}.cv-key i{width:9px;height:9px;border-radius:3px}
.cv-svg{width:100%;height:auto;display:block}.cv-svg .g{stroke:color-mix(in srgb,var(--muted) 16%,transparent)}.cv-svg .a,.cv-gauge .a{font-size:10px;fill:var(--muted)}.cv-svg .s{font-size:12px;font-weight:600;fill:var(--ink)}
.cv-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}@media(max-width:900px){.cv-grid3{grid-template-columns:1fr}}
.cv-bars{display:grid;gap:12px}.cv-bars>div{display:grid;grid-template-columns:70px 1fr 54px;gap:10px;align-items:center;font-size:12px}.cv-bars b{text-align:right;font-weight:600}.cv-bt{height:14px;border-radius:99px;background:var(--concave);box-shadow:var(--sunken-sm);overflow:hidden}.cv-bt i{display:block;height:100%;border-radius:99px}
.cv-save{display:flex;align-items:center;gap:8px;margin-top:16px;padding:10px 12px;border-radius:14px;background:color-mix(in srgb,#1FA67A 12%,transparent);color:#1FA67A;font-size:12px}.cv-save svg{width:16px;height:16px}.cv-save b{font-weight:700}
.cv-donut-row{display:flex;align-items:center;gap:16px}.cv-legend{display:grid;gap:12px}.cv-legend div{display:grid;grid-template-columns:10px 1fr;column-gap:8px}.cv-legend i{width:10px;height:10px;border-radius:3px;margin-top:4px;grid-row:span 2}.cv-legend b{font-size:15px;font-weight:600}.cv-legend span{font-size:11px;color:var(--muted)}
.cv-foot{margin:10px 0 0;font-size:11px;color:var(--muted);line-height:1.4}.cv-gauge{width:100%;max-width:240px;display:block;margin:0 auto}.cv-gauge .gv{font-size:28px;font-weight:600;fill:var(--ink);letter-spacing:-.03em}.cv-mini{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px}.cv-mini div{padding:8px;border-radius:12px;background:var(--concave);box-shadow:var(--sunken-sm);text-align:center}.cv-mini span{display:block;font-size:10px;color:var(--muted)}.cv-mini b{font-size:13px;font-weight:600}
.cv-ins{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;padding:14px}.cv-ins>div{display:flex;align-items:center;gap:10px}.cv-ins p{margin:0;font-size:12.5px;line-height:1.35}.cv-ic{flex:none;width:32px;height:32px;border-radius:11px;display:grid;place-items:center;background:color-mix(in srgb,var(--c) 15%,transparent);color:var(--c)}.cv-ic svg{width:17px;height:17px}
@media(max-width:560px){.cv-hero{grid-template-columns:1fr}.cv-hero-r{justify-self:center}.cv-hero-l img{width:44%}}
.car-dash{display:grid;gap:14px}.car-hero{padding:18px 20px;border-radius:18px;background:#16283A;color:#fff}.car-hero h2{margin:0;font-size:clamp(19px,2.4vw,26px);font-weight:600;letter-spacing:-.02em}.car-hero p{margin:6px 0 0;font-size:12px;opacity:.7}
.car-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.car-kpi{padding:12px 14px;border-radius:14px;background:color-mix(in srgb,var(--muted) 9%,transparent);border-left:4px solid var(--c);display:flex;flex-direction:column;gap:2px}.car-kpi b{font-size:22px;font-weight:600;letter-spacing:-.02em}.car-kpi span{font-size:12.5px;font-weight:500}.car-kpi small{font-size:11px;color:var(--muted)}
.car-row{display:grid;grid-template-columns:1fr 1fr;gap:14px}.car-row.r2{grid-template-columns:1.6fr 1fr}@media(max-width:760px){.car-row,.car-row.r2{grid-template-columns:1fr}}
.car-card{padding:14px 16px;border-radius:16px;background:color-mix(in srgb,var(--muted) 7%,transparent);min-width:0}.car-card h3{margin:0;font-size:15px;font-weight:600}.car-card>p{margin:2px 0 10px;font-size:11.5px;color:var(--muted)}
.car-hbars{display:grid;gap:14px;margin-top:6px}.hb{display:grid;grid-template-columns:120px 1fr;gap:10px;align-items:center}.hb-l{text-align:right;display:flex;flex-direction:column}.hb-l b{font-size:12.5px;font-weight:500}.hb-l small{font-size:10.5px;color:var(--muted)}.hb-t{display:flex;align-items:center;gap:8px}.hb-t i{display:block;height:30px;border-radius:4px;min-width:4px}.hb-t span{font-weight:600;font-size:14px}
.rec{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid color-mix(in srgb,var(--muted) 18%,transparent)}.rec:last-child{border:0}.rec span{display:block;font-size:11.5px;color:var(--muted)}.rec small{font-size:12px}.rec b{font-size:20px;font-weight:600}
.car-svg{width:100%;height:auto;display:block}.car-svg .ax{font-size:10px;fill:var(--muted)}.car-svg .vl{font-size:9.5px;fill:var(--muted);font-weight:500}.car-svg .vl.strong{fill:var(--ink);font-size:11px;font-weight:600}.car-svg .base{stroke:color-mix(in srgb,var(--muted) 40%,transparent)}.car-svg .grid{stroke:color-mix(in srgb,var(--muted) 15%,transparent)}
.car-notes{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:12px}.car-notes li{position:relative;padding-left:16px;display:flex;flex-direction:column;gap:2px}.car-notes li::before{content:'';position:absolute;left:0;top:5px;width:8px;height:8px;border-radius:50%;background:#1FA67A}.car-notes b{font-size:12.5px;font-weight:600}.car-notes small{font-size:11.5px;color:var(--muted)}
.cm-key i{display:inline-block;width:10px;height:10px;border-radius:2px}
.car-months{display:grid;gap:10px}.cm{display:grid;grid-template-columns:40px 1fr auto;gap:10px;align-items:center;font-size:12px}.cm-l{color:var(--muted)}.cm-bars{display:grid;gap:3px}.cm-bars i,.cm-key i{display:block;height:6px;border-radius:4px}.cm .km,.cm-key .km{background:#6C8EBF}.cm .ev,.cm-key .ev{background:#3FA77A}.cm .pe,.cm-key .pe{background:#E26D5A}.cm-v{color:var(--muted);white-space:nowrap}.cm-key{display:flex;gap:14px;font-size:11px;color:var(--muted)}.cm-key span{display:flex;align-items:center;gap:5px}.cm-key i{width:14px}
#car-title{display:flex;align-items:center;gap:10px}#car-title .ax-gear{position:static}
.ax-today{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:12px}.ax-stat{position:relative;padding:10px 12px;border-radius:14px;background:color-mix(in srgb,var(--muted) 9%,transparent);display:flex;flex-direction:column;gap:2px;overflow:hidden}.ax-stat small{font-size:11px;color:var(--muted)}.ax-stat b{font-size:19px;font-weight:600}.ax-stat em{font-style:normal;font-size:11px;color:var(--muted)}.ax-stat i{position:absolute;left:0;bottom:0;height:3px;width:var(--p);background:var(--good)}
.ax-chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.ax-chip{font-size:11px;padding:3px 8px;border-radius:99px;background:color-mix(in srgb,var(--c,var(--muted)) 18%,transparent);color:var(--c,var(--ink))}
.ax-soc{position:relative;height:8px;border-radius:99px;background:color-mix(in srgb,var(--muted) 20%,transparent);margin:6px 0;width:100%}.ax-soc i{position:absolute;inset:0 auto 0 0;width:var(--p);border-radius:99px;background:#3FA77A}.ax-soc.ev i{background:#9B6BD6}.ax-soc b{position:absolute;top:-3px;width:2px;height:14px;background:var(--ink);opacity:.6}
.ax-big{display:flex;align-items:baseline;gap:4px}.ax-big small{font-size:.45em;opacity:.7}.ax-advice-line{margin:8px 0 0;font-size:12px;line-height:1.35;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--good) 10%,transparent)}
.ax-ribbon{display:grid;grid-template-columns:repeat(24,1fr);gap:2px;width:100%;margin:10px 0 2px}.ax-ribbon i{height:16px;border-radius:4px;opacity:.75}.ax-ribbon i.now{opacity:1;outline:2px solid var(--ink);outline-offset:1px}
.ax-ticks{display:flex;justify-content:space-between;width:100%;font-size:10px;color:var(--muted);margin-bottom:6px}
.ax-advice{display:grid;gap:8px}.ax-advice div{display:flex;gap:10px;align-items:center;padding:12px 16px;border-radius:18px;background:var(--convex);border:1px solid var(--edge);box-shadow:var(--raised-sm);font-size:13px}.ax-advice svg{width:17px;height:17px;flex:none}.ax-advice .good svg{color:var(--good)}.ax-advice .bad svg{color:var(--bad)}

:host{display:block;font:400 15.5px/1.5 'Inter Tight',system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;-webkit-tap-highlight-color:transparent}
*{box-sizing:border-box}
button,input,select{font:inherit;color:inherit}
button{cursor:pointer;border:0;background:none;padding:0;text-align:inherit}
button:focus-visible,input:focus-visible,select:focus-visible,a:focus-visible,summary:focus-visible,[role=button]:focus-visible,[tabindex]:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:8px}
button:disabled{opacity:.45;cursor:default}
h1,h2,h3,p{margin:0}
svg{display:block}
button svg{flex:none}
[hidden]{display:none!important}

/* ---------- material: one palette, one light ---------- */
.hearth{
  --base:#e8ebef;--high:#f6f8fa;--low:#e2e6eb;--edge:#ffffffb2;--glint:#ffffffba;--lift:#ffffffd9;--drop:#21314935;--inset:#26384e24;--tint:#f5cdb7;
  --ink:#20252a;--muted:#59636b;--symbol:#8e989b;--accent:#9d4935;--hot:#e68768;--wash:#fbe6dc;--aqua:#4f8a78;--good:#2f7f55;--warn:#a2670f;--bad:#b33c35;
  --convex:linear-gradient(145deg,var(--high),var(--low));--concave:linear-gradient(145deg,var(--low),var(--high));
  --raised:-7px -7px 15px var(--lift),8px 10px 18px var(--drop),inset 0 1px 0 var(--edge);
  --raised-sm:-4px -4px 9px var(--lift),5px 6px 12px var(--drop),inset 0 1px 0 var(--edge);
  --raised-xs:-2px -2px 5px var(--lift),3px 3px 6px var(--drop);
  --sunken:inset 6px 7px 14px var(--inset),inset -5px -5px 12px var(--lift);
  --sunken-sm:inset 3px 4px 8px var(--inset),inset -3px -3px 7px var(--lift);
  color-scheme:light;min-height:100vh;background:var(--base);color:var(--ink);padding:0 max(20px,calc((100% - 1192px)/2),env(safe-area-inset-right)) max(48px,calc(24px + env(safe-area-inset-bottom)));padding-left:max(20px,calc((100% - 1192px)/2),env(safe-area-inset-left));transition:background .4s,color .4s}
.hearth[data-theme=dark]{color-scheme:dark;
  --base:#15181e;--high:#242932;--low:#191d24;--edge:#ffffff13;--glint:#ffffff1c;--lift:#ffffff0c;--drop:#0009;--inset:#0008;--tint:#7d4638;
  --ink:#eef0f2;--muted:#a8b1b5;--symbol:#7b878d;--accent:#f6ab8e;--hot:#f29a7c;--wash:#412e2c;--aqua:#a1c6b8;--good:#6fcf9b;--warn:#e9b45a;--bad:#ff9a90}
/* ---------- looks: Soft is the default above; the others re-tint the same tokens and change the surface ---------- */
.hearth:is([data-look=liquid],[data-look=aurora],[data-look=flat]){background:var(--stage,var(--base));background-attachment:fixed;background-size:cover}
/* Liquid: Liquid White in light, Liquid Glass in dark. Frosted panels, one bright edge, light from the top left. */
.hearth[data-look=liquid]{
  --base:#eef2f9;--high:#ffffffc7;--low:#ffffff75;--edge:#ffffffe6;--glint:#fff;--lift:#ffffffd0;--drop:#3a52801f;--inset:#3a528018;--tint:#cfe0ff;
  --ink:#161e2d;--muted:#566176;--symbol:#7f8aa0;--accent:#2457d6;--hot:#5b8cff;--wash:#e3ecff;--aqua:#0f8f86;--good:#1f7a4d;--warn:#8f5605;--bad:#b3382f;
  --stage:radial-gradient(60% 50% at 12% 8%,#c9dcff,transparent 70%),radial-gradient(50% 45% at 92% 14%,#ffd9ec,transparent 70%),radial-gradient(55% 50% at 80% 96%,#cdf3ea,transparent 70%),linear-gradient(180deg,#f6f8fd,#e9eef8);
  --convex:linear-gradient(180deg,#ffffffa6,#fff0 42%),linear-gradient(150deg,#ffffffcf,#ffffff80);--concave:linear-gradient(150deg,#ffffff3d,#ffffff8c);
  --raised:0 14px 40px #3a52802b,0 2px 6px #3a52801a,inset 0 1px 0 #fff,inset 0 -1px 0 #ffffff80;
  --raised-sm:0 8px 24px #3a52801f,0 1px 3px #3a528014,inset 0 1px 0 #fff;--raised-xs:0 3px 10px #3a528018,inset 0 1px 0 #fff;
  --sunken:inset 0 2px 8px #3a528022,inset 0 0 0 1px #3a528010;--sunken-sm:inset 0 1px 5px #3a528022,inset 0 0 0 1px #3a52800d}
.hearth[data-look=liquid][data-theme=dark]{
  --base:#070b16;--high:#ffffff1f;--low:#ffffff0d;--edge:#ffffff38;--glint:#ffffff59;--lift:#ffffff1a;--drop:#0000008c;--inset:#00000066;--tint:#2a4a8a;
  --ink:#f3f6ff;--muted:#c9d1e6;--symbol:#8d97b2;--accent:#a9d4ff;--hot:#7db4ff;--wash:#1b2a4d;--aqua:#7fe0d0;--good:#74dba4;--warn:#f0c068;--bad:#ff9e94;
  --stage:radial-gradient(55% 45% at 14% 6%,#1f3578,transparent 70%),radial-gradient(50% 45% at 90% 12%,#4a2266,transparent 70%),radial-gradient(60% 55% at 78% 100%,#0e5a66,transparent 70%),linear-gradient(180deg,#0a1020,#05080f);
  --convex:linear-gradient(180deg,#ffffff2e,#fff0 45%),linear-gradient(150deg,#ffffff26,#ffffff0d);--concave:linear-gradient(150deg,#0000002e,#ffffff0a);
  --raised:0 18px 44px #00000066,inset 0 1px 0 #ffffff47,inset 0 -1px 0 #ffffff10,inset 1px 0 0 #ffffff14;
  --raised-sm:0 10px 28px #00000059,inset 0 1px 0 #ffffff40,inset 0 -1px 0 #ffffff0d;--raised-xs:0 4px 12px #0000004d,inset 0 1px 0 #ffffff38;
  --sunken:inset 0 2px 10px #00000080,inset 0 0 0 1px #ffffff0f;--sunken-sm:inset 0 1px 6px #00000073,inset 0 0 0 1px #ffffff0d}
/* Aurora: colour mesh behind tinted glass. */
.hearth[data-look=aurora]{
  --base:#f4eefe;--high:#ffffffc2;--low:#ffffff70;--edge:#ffffffe0;--glint:#fff;--lift:#ffffffcc;--drop:#5a35a826;--inset:#5a35a81c;--tint:#dccbff;
  --ink:#1d1530;--muted:#5a5070;--symbol:#85799f;--accent:#6234e0;--hot:#9a6bff;--wash:#ece1ff;--aqua:#0d8a80;--good:#1d7a4b;--warn:#8f5605;--bad:#b3322f;
  --stage:radial-gradient(55% 50% at 8% 6%,#d9c6ff,transparent 70%),radial-gradient(50% 45% at 95% 10%,#ffc4d8,transparent 70%),radial-gradient(55% 55% at 70% 100%,#b9ece0,transparent 70%),radial-gradient(40% 35% at 45% 52%,#ffe8c4a0,transparent 70%),linear-gradient(180deg,#f8f3ff,#efe9fb);
  --convex:linear-gradient(180deg,#ffffff9e,#fff0 42%),linear-gradient(150deg,#ffffffc4,#f4ecff80);--concave:linear-gradient(150deg,#ffffff38,#ffffff80);
  --raised:0 14px 40px #5a35a830,0 2px 6px #5a35a81a,inset 0 1px 0 #fff;--raised-sm:0 8px 24px #5a35a824,inset 0 1px 0 #fff;--raised-xs:0 3px 10px #5a35a81c,inset 0 1px 0 #fff;
  --sunken:inset 0 2px 8px #5a35a826,inset 0 0 0 1px #5a35a812;--sunken-sm:inset 0 1px 5px #5a35a826,inset 0 0 0 1px #5a35a80f}
.hearth[data-look=aurora][data-theme=dark]{
  --base:#0b0618;--high:#ffffff24;--low:#ffffff0f;--edge:#ffffff3d;--glint:#ffffff5c;--lift:#ffffff1a;--drop:#0000008c;--inset:#00000066;--tint:#4a2299;
  --ink:#f6f1ff;--muted:#e2daf5;--symbol:#9a8fba;--accent:#e6d4ff;--hot:#b78cff;--wash:#2a1752;--aqua:#7fe6d6;--good:#78e0a8;--warn:#f2c46e;--bad:#ff9fa0;
  --stage:radial-gradient(60% 50% at 10% 5%,#4a2299,transparent 70%),radial-gradient(50% 45% at 92% 10%,#7e1c57,transparent 70%),radial-gradient(60% 55% at 70% 100%,#0c6464,transparent 70%),linear-gradient(180deg,#120a26,#07040f);
  --convex:linear-gradient(180deg,#ffffff30,#fff0 45%),linear-gradient(150deg,#ffffff2b,#d9c6ff12);--concave:linear-gradient(150deg,#0000002e,#ffffff0a);
  --raised:0 18px 44px #00000066,inset 0 1px 0 #ffffff4d,inset 0 -1px 0 #ffffff10;--raised-sm:0 10px 28px #00000059,inset 0 1px 0 #ffffff42;--raised-xs:0 4px 12px #0000004d,inset 0 1px 0 #ffffff3a;
  --sunken:inset 0 2px 10px #00000080,inset 0 0 0 1px #ffffff0f;--sunken-sm:inset 0 1px 6px #00000073,inset 0 0 0 1px #ffffff0d}
/* Flat: Paper in light, Midnight in dark. No blur and no shadow; hairlines and strong contrast, for sunlit tablets and OLED. */
.hearth[data-look=flat]{
  --base:#f4f5f7;--high:#fff;--low:#eceef1;--edge:#d6dae0;--glint:#fff;--lift:#fff0;--drop:#0000;--inset:#0000;--tint:#dfe6f7;
  --ink:#0d0f12;--muted:#474f5c;--symbol:#6b7380;--accent:#1b4fd1;--hot:#1b4fd1;--wash:#e4ebfb;--aqua:#0b7a70;--good:#17703f;--warn:#8a5200;--bad:#b3261e;
  --stage:#f4f5f7;--convex:#fff;--concave:#eceef1;
  --raised:0 1px 2px #0d0f120d;--raised-sm:0 1px 2px #0d0f120d;--raised-xs:none;--sunken:inset 0 0 0 1px #d6dae0;--sunken-sm:inset 0 0 0 1px #d6dae0}
.hearth[data-look=flat][data-theme=dark]{
  --base:#000;--high:#0e0f12;--low:#08090b;--edge:#262a31;--glint:#ffffff1a;--lift:#0000;--drop:#0000;--inset:#0000;--tint:#3a2a12;
  --ink:#f2f4f7;--muted:#a4abb8;--symbol:#7d8593;--accent:#ffb454;--hot:#ffb454;--wash:#241a0a;--aqua:#7fd6c8;--good:#6fd69b;--warn:#f0bd5c;--bad:#ff9a90;
  --stage:#000;--convex:#0e0f12;--concave:#08090b;
  --raised:none;--raised-sm:none;--raised-xs:none;--sunken:inset 0 0 0 1px #262a31;--sunken-sm:inset 0 0 0 1px #262a31}
/* frosted surfaces: only the top-level panels blur, nested chips just tint */
.hearth:is([data-look=liquid],[data-look=aurora]) :is(.tile,.cv-card,.nav,.ax-menu,.top .theme,.state-chip,.entity){-webkit-backdrop-filter:blur(22px) saturate(1.5);backdrop-filter:blur(22px) saturate(1.5)}
.hearth:is([data-look=liquid],[data-look=aurora]) .ax-menu{background:color-mix(in srgb,var(--base) 80%,transparent)}
.hearth:is([data-look=liquid],[data-look=aurora]) .ax-sheet{-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
@media(prefers-reduced-transparency:reduce){.hearth:is([data-look=liquid],[data-look=aurora]){--stage:var(--base);--convex:color-mix(in srgb,var(--base) 90%,var(--ink) 7%);--concave:color-mix(in srgb,var(--base) 94%,var(--ink) 4%)}
  .hearth:is([data-look=liquid],[data-look=aurora]) :is(.tile,.cv-card,.nav,.ax-menu,.top .theme,.state-chip,.entity,.ax-sheet){-webkit-backdrop-filter:none;backdrop-filter:none}}
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.hearth:is([data-look=liquid],[data-look=aurora]){--convex:color-mix(in srgb,var(--base) 86%,var(--ink) 8%);--concave:color-mix(in srgb,var(--base) 92%,var(--ink) 5%)}}
.tile,.entity,.quiet,.theme,.state-chip,.preset,.round,.mini,.toggle,.activity button,.arrow,.label svg,.entity-icon{background:var(--convex);border:1px solid var(--edge)}
.tile{box-shadow:var(--raised)}
.entity,.activity button{box-shadow:var(--raised-sm)}
.quiet,.theme,.state-chip,.preset,.round,.mini,.toggle,.arrow,.label svg,.entity-icon{box-shadow:var(--raised-xs)}
.quiet:active,.theme:active,.preset:active,.round:active,.mini:active,.toggle:active,.arrow:active,.activity button:active{box-shadow:var(--sunken-sm)}
.preset[aria-pressed=true],.toggle[aria-pressed=true]{background:var(--concave);border-color:transparent;color:var(--accent);box-shadow:var(--sunken-sm),inset 0 0 0 1px color-mix(in srgb,var(--hot) 32%,transparent)}
.search,.filter{border:1px solid transparent;background:var(--concave);box-shadow:var(--sunken-sm);border-radius:14px;min-height:44px;padding:0 14px}

/* ---------- top ---------- */
.top{min-height:75px;display:flex;align-items:center;justify-content:space-between;gap:18px;margin-bottom:12px}
.brand{display:flex;align-items:center;gap:10px;white-space:nowrap;font-weight:600;letter-spacing:-.025em;font-size:18px}
.brand-mark{width:27px;height:27px;border:1px solid var(--symbol);border-radius:50%;position:relative;transform:rotate(-33deg)}
.brand-mark::before{content:'';position:absolute;inset:6px -3px;border:1px solid var(--symbol);border-radius:50%;transform:rotate(-12deg)}
.brand-mark::after{content:'';position:absolute;left:19px;top:5px;width:8px;height:8px;border-radius:50%;background:var(--hot);border:2px solid var(--base)}
.nav{display:flex;gap:4px;padding:4px;border-radius:999px;background:var(--low);box-shadow:var(--sunken-sm)}
.nav button{padding:8px 17px;border-radius:999px;color:var(--muted);min-height:38px;border:1px solid transparent;transition:color .2s,background .2s,box-shadow .2s}
.nav button:hover{color:var(--ink)}
.nav [aria-current=page]{color:var(--ink);background:var(--convex);border-color:var(--edge);box-shadow:var(--raised-xs)}
.top-right{display:flex;align-items:center;gap:12px}
.connection{color:var(--muted);white-space:nowrap;font-size:12px}
.led{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--hot);margin-right:6px}
.connection[data-offline] .led{background:var(--symbol)}
.theme{display:grid;place-items:center;width:42px;height:42px;border-radius:50%;color:var(--muted)}
.theme svg{width:17px;height:17px}
.quiet{border-radius:999px;padding:7px 13px;min-height:34px;font-size:12px;color:var(--ink);white-space:nowrap}
.quiet:hover,.theme:hover{color:var(--accent)}
.reset{color:var(--muted);padding:8px 12px;border-radius:999px}
.reset:hover{color:var(--ink)}

/* ---------- scene ---------- */
.stage{--signal:#a43e2c;--signal-glow:#f9bb952d;--orb-hue:30;--t-cheap:#2E9E6B;--t-mid:#98A2B5;--t-dear:#E5604D;--t-cheap-ink:#1B7A50;--t-mid-ink:#3F4B63;--t-dear-ink:#B23A2A;--orb-tempo:6s;position:relative;isolation:isolate;display:grid;grid-template-columns:.87fr 1.13fr;min-height:379px;border-radius:33px;overflow:hidden;background:var(--concave);box-shadow:inset 8px 10px 23px var(--inset),inset -8px -9px 22px var(--lift)}
.hearth[data-theme=dark] .stage{--signal:#ffd0b8;--signal-glow:#f9bb9526}
.stage[data-kind=laundry]{--signal:#227a63;--signal-glow:#7acdb73d}
.stage[data-kind=energy]{--signal:#925915;--signal-glow:#e7aa5343}
.stage[data-kind=alert]{--signal:#b33c35;--signal-glow:#ee6a6040}
.hearth[data-theme=dark] .stage[data-kind=laundry]{--signal:#b7efdc}
.hearth[data-theme=dark] .stage[data-kind=energy]{--signal:#fadcaa}
.hearth[data-theme=dark] .stage[data-kind=alert]{--signal:#ffb1a9}
.stage::before{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;background:radial-gradient(ellipse at 75% 53%,var(--signal-glow),transparent 54%)}
.stage-copy{position:relative;z-index:2;padding:34px 0 68px 41px;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;min-width:0}
.stage-copy.is-event{animation:rise .45s ease both}
.date{font-size:11px;color:var(--muted);letter-spacing:.12em;text-transform:uppercase;display:flex;align-items:center;gap:9px}
.date::before{content:'';width:21px;height:1px;background:var(--signal);box-shadow:0 0 12px var(--signal)}
.clock{font-size:clamp(60px,8.6vw,100px);font-weight:350;letter-spacing:-.045em;line-height:1.04;font-variant-numeric:tabular-nums;margin:5px 0 4px}
.orb-zone .clock{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:4;margin:0;pointer-events:none;font-size:clamp(25px,3.3vw,40px);font-weight:500;letter-spacing:-.03em;color:#1c2330;text-shadow:0 1px 0 #fff8;white-space:nowrap}

.orb-wx{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:clamp(115px,18vw,207px);aspect-ratio:1;container-type:size;z-index:4;pointer-events:none;transition:opacity .4s}.orb-wx[hidden]{display:none}.stage[data-awake=true] .orb-wx{opacity:0}
.orb-wx svg{position:absolute;left:50%;top:7%;width:28cqw;height:28cqw;transform:translateX(-50%);overflow:visible}.orb-wx b{position:absolute;left:50%;bottom:11%;transform:translateX(-50%);font-size:max(9px,11.5cqw);font-weight:600;letter-spacing:-.02em;color:#1c2330;opacity:.78;white-space:nowrap;font-variant-numeric:tabular-nums}
.orb-wx .wx-cloud{fill:#fff;stroke:#6b7588;stroke-width:1.4;stroke-linejoin:round}.orb-wx .wx-sun circle{fill:#F5B301;stroke:#D98F00;stroke-width:1}.orb-wx .wx-rays line{stroke:#F0A400;stroke-width:1.7;stroke-linecap:round}.orb-wx .wx-moon{fill:#C9CEF5;stroke:#7480CC;stroke-width:1.3;stroke-linejoin:round}
.orb-wx .wx-drop{stroke:#3C78D8;stroke-width:1.8;stroke-linecap:round}.orb-wx .wx-flake{fill:#fff;stroke:#7FB6EA;stroke-width:1}.orb-wx .wx-hail{fill:#DDEBFA;stroke:#7FB6EA;stroke-width:1}.orb-wx .wx-bolt{fill:#F5C400;stroke:#C99A00;stroke-width:1;stroke-linejoin:round}.orb-wx .wx-fog line{stroke:#8993A6;stroke-width:2;stroke-linecap:round}.orb-wx .wx-wind path{fill:none;stroke:#6b7588;stroke-width:2;stroke-linecap:round}
@media(prefers-reduced-motion:no-preference){.orb-wx .wx-rays{animation:wxspin 28s linear infinite}.orb-wx .wx-drop{animation:wxdrop 1.1s linear infinite}.orb-wx .wx-flake,.orb-wx .wx-hail{animation:wxdrop 2.2s ease-in infinite}.orb-wx .wx-bolt{animation:wxflash 3.2s ease-in-out infinite}.orb-wx .wx-wind{animation:wxsway 3.4s ease-in-out infinite}}
@keyframes wxspin{to{transform:rotate(360deg)}}@keyframes wxdrop{0%{transform:translateY(-2px);opacity:0}25%{opacity:1}100%{transform:translateY(2.5px);opacity:0}}@keyframes wxflash{0%,86%,100%{opacity:1}90%{opacity:.35}94%{opacity:1}}@keyframes wxsway{50%{transform:translateX(1.6px)}}
@media(min-width:731px){.stage[data-ring] .orb-wx{width:clamp(104px,12.5vw,148px)}}
.stage[data-tier=cheap] .orb-zone .clock,.stage[data-tier=cheap] .orb-zone .clock *{color:var(--t-cheap-ink)}.stage[data-tier=mid] .orb-zone .clock,.stage[data-tier=mid] .orb-zone .clock *{color:var(--t-mid-ink)}.stage[data-tier=dear] .orb-zone .clock,.stage[data-tier=dear] .orb-zone .clock *{color:var(--t-dear-ink)}.orb-zone .clock{transition:color .6s ease}.stage[data-awake=true] .orb-zone .clock{opacity:0}.hearth[data-theme=dark] .orb-zone .clock{color:#0b101a;text-shadow:0 1px 0 #fff5}
.headline{font-size:clamp(26px,3.8vw,46px);font-weight:480;letter-spacing:-.03em;line-height:1.1;max-width:17ch;overflow-wrap:anywhere}
.stage-copy:not(.is-event) .headline{font-size:clamp(22px,2.8vw,31px);letter-spacing:-.02em}
.stage-copy.is-event .headline{margin-top:12px}
#summary{display:flex;flex-wrap:wrap;gap:7px;margin-top:13px;color:var(--muted);min-height:1.45em}
.state-chip{display:inline-flex;align-items:center;gap:5px;border-radius:999px;padding:5px 9px;font-size:11px;color:var(--ink)}
.state-chip svg{width:13px;height:13px;color:var(--signal)}
.stage-foot{position:absolute;inset:auto 20px 0 41px;min-height:45px;display:flex;align-items:center;gap:10px;z-index:3;color:var(--muted);font-size:12px;border-top:1px solid color-mix(in srgb,var(--muted) 19%,transparent);pointer-events:none}
.stage-foot button{pointer-events:auto;margin-left:auto;min-height:31px;padding:5px 11px}
.weather{display:flex;align-items:center;gap:8px}
.weather svg{width:16px;height:16px;color:var(--signal)}
.weather:empty{display:none}
.orb-zone{position:relative;display:grid;place-items:center;min-height:377px;margin-right:10px;isolation:isolate}
.orbit{position:absolute;width:min(93%,424px);aspect-ratio:1;pointer-events:none;overflow:visible;color:var(--muted);opacity:.59;transform:rotate(-14deg);transition:transform .8s cubic-bezier(.2,.75,.2,1),opacity .55s}
.stage[data-awake=true] .orbit{transform:rotate(19deg) scale(1.07);opacity:.28}
.orbit .track{stroke-dasharray:3 5;opacity:.62}
.orbit .trace{stroke:var(--signal);stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset .9s .15s}
.stage[data-awake=true] .trace{stroke-dashoffset:0}
.orbit .point{fill:var(--hot);stroke:none;transform-origin:180px 180px;animation:orbit 28s linear infinite;filter:drop-shadow(0 0 4px var(--hot))}
.orbit .point.secondary{animation-direction:reverse;animation-duration:45s}
.ring-calibration{transform-origin:180px 180px;animation:orbit 88s linear infinite}
.room-signal{fill:var(--muted);stroke:none;opacity:.55;transition:fill .5s,opacity .5s}
.room-signal.active{fill:var(--hot);opacity:1;filter:drop-shadow(0 0 3px var(--hot))}
.orbit-halo{position:absolute;width:min(93%,424px);aspect-ratio:1;border-radius:50%;pointer-events:none;z-index:-1;background:radial-gradient(ellipse,hsl(var(--orb-hue) 78% 63% / .3) 0,transparent 64%);animation:halo var(--orb-tempo) ease-in-out infinite;transition:background 1.2s}
.orb-contact{position:absolute;left:50%;top:74%;width:clamp(66px,12vw,145px);height:21px;transform:translateX(-50%);background:radial-gradient(closest-side,var(--drop),transparent);filter:blur(4px);animation:contact var(--orb-tempo) ease-in-out infinite;pointer-events:none;transition:opacity .4s}
.stage[data-awake=true] .orb-contact{opacity:0;animation:none}
.orb{--orb-x:0;--orb-y:0;--orb-size:1;position:relative;z-index:2;width:clamp(115px,18vw,207px);aspect-ratio:1;border-radius:50%;
  background:radial-gradient(ellipse at 32% 21%,#fffffff5,transparent 30%),radial-gradient(ellipse at 71% 78%,hsl(var(--orb-hue) 80% 72% / .5),transparent 40%),radial-gradient(circle at 35% 28%,hsl(var(--orb-hue) 47% 96%),hsl(var(--orb-hue) 23% 85%) 46%,hsl(var(--orb-hue) 22% 63%) 90%);
  box-shadow:inset -13px -16px 30px #4b566348,inset 8px 11px 20px #fff9,inset 0 0 0 1px #fff8,0 23px 34px -22px var(--drop);
  transform:translate(var(--orb-x),var(--orb-y)) scale(var(--orb-size));transition:transform .9s cubic-bezier(.19,1,.22,1),filter .5s,background 1.2s;animation:float var(--orb-tempo) ease-in-out infinite}
.hearth[data-theme=dark] .orb{background:radial-gradient(ellipse at 34% 23%,#f7f8ffe8,transparent 28%),radial-gradient(ellipse at 73% 78%,hsl(var(--orb-hue) 75% 70% / .5),transparent 41%),radial-gradient(circle at 35% 29%,hsl(var(--orb-hue) 29% 83%),hsl(var(--orb-hue) 18% 49%) 54%,hsl(var(--orb-hue) 19% 28%) 88%);box-shadow:inset -13px -15px 30px #070c17a8,inset 9px 10px 15px #fff4,0 28px 38px -21px #000}
.orb::before,.orb::after{content:'';position:absolute;border-radius:50%;pointer-events:none;border:1px solid transparent}
.orb::before{inset:6% 10% 16% 6%;border-top-color:#fff9;border-left-color:#fff4;transform:rotate(-14deg)}
.orb::after{inset:8% 4% 2% 20%;border-bottom-color:#ffead777;border-right-color:#e8e5d850;transform:rotate(15deg)}
.orb:hover{--orb-size:1.05;filter:brightness(1.06)}
.stage[data-persona=thriving] .orb{animation:vb-glow 2.4s ease-in-out infinite}.stage[data-persona=happy] .orb{animation:vb-bob 3.4s ease-in-out infinite}
.stage[data-persona=tired] .orb{filter:saturate(.55) brightness(.92);animation:vb-sag 6.8s ease-in-out infinite}.stage[data-persona=worried] .orb{animation:vb-wobble 3s ease-in-out infinite}
@keyframes vb-glow{0%,100%{box-shadow:0 0 0 0 hsla(var(--orb-hue),90%,60%,.0)}50%{box-shadow:0 0 38px 8px hsla(var(--orb-hue),90%,60%,.45)}}
@keyframes vb-bob{0%,100%{translate:0 0}50%{translate:0 -5px}}@keyframes vb-sag{0%,100%{scale:1}50%{scale:.96 .93}}@keyframes vb-wobble{0%,100%{rotate:0deg}25%{rotate:-4deg}75%{rotate:4deg}}
.orb-caption[data-why]:not([data-why=""])::after{content:attr(data-why);display:block;font-size:10.5px;opacity:.7;font-weight:400;margin-top:2px;text-transform:none;letter-spacing:0}
@media (prefers-reduced-motion:reduce){.stage[data-persona] .orb{animation:none}}
.stage[data-mood=alert] .orb{outline:1px solid var(--bad);outline-offset:12px}
.stage[data-mood=night] .orb{filter:brightness(.82) saturate(.7)}
.stage[data-awake=true] .orb{--orb-x:-83%;--orb-y:38%;--orb-size:.24;animation:glow 2s ease-in-out infinite;outline:1px solid var(--signal);outline-offset:12px}
.orb-caption{position:absolute;bottom:55px;left:0;right:0;text-align:center;color:var(--muted);font-size:11px;letter-spacing:.06em;pointer-events:none;transition:opacity .3s}
.stage[data-mood=alert] .orb-caption{color:var(--bad);font-weight:600}
.stage[data-awake=true] .orb-caption{opacity:0}
.scene{position:absolute;inset:7% 8% 12%;display:grid;place-items:center;color:var(--signal);z-index:1;pointer-events:none}
.scene svg{grid-area:1/1;width:min(100%,340px);height:auto;visibility:hidden;opacity:0;transform:scale(.78) translateX(12px);overflow:visible}
.scene :is(path,circle,rect,line,polyline){vector-effect:non-scaling-stroke}
.stage[data-kind=bell] .scene-bell,.stage[data-kind=laundry] .scene-laundry,.stage[data-kind=energy] .scene-energy,.stage[data-kind=alert] .scene-alert,.stage[data-kind=status] .scene-status{visibility:visible;animation:reveal .55s .14s cubic-bezier(.2,.7,.3,1) both}
.scene .beam{stroke-dasharray:1;stroke-dashoffset:1}
.stage[data-awake=true] .scene .beam{animation:ink .9s .32s ease-out both}
.stage[data-kind=bell] .bell-wave{transform-origin:170px 108px;animation:wave 2.4s .35s ease-out infinite}
.stage[data-kind=alert] .bell-wave{transform-origin:170px 108px;animation:wave 1.65s ease-out infinite}
.stage[data-kind=laundry] .drum{transform-origin:170px 110px;animation:orbit 6s .2s linear infinite}
.stage[data-kind=energy] .current{stroke-dasharray:5 7;animation:current 1.25s linear infinite}
.stage[data-kind=status] .status-dot{animation:glow 2.1s ease-in-out infinite}
.close-x{display:none;position:absolute;top:8px;right:8px;z-index:5;width:44px;height:44px;place-items:center;font-size:20px;line-height:1;color:var(--ink)}
.close-x::before{content:'';position:absolute;inset:6px;border-radius:50%;z-index:-1;background:var(--convex);border:1px solid var(--edge);box-shadow:var(--raised-xs)}
.close-x:active::before{box-shadow:var(--sunken-sm)}
.signal-progress{position:absolute;inset:auto 0 0;height:2px;background:var(--signal);z-index:4;transform-origin:left;opacity:.7;pointer-events:none}
.signal-progress.run{animation:shrink 12s linear both}

/* ---------- HA scenes ---------- */
.presets{display:flex;flex-wrap:wrap;gap:12px;margin-top:22px}
.preset{display:inline-flex;align-items:center;gap:9px;padding:11px 17px 11px 13px;border-radius:17px;font-weight:500;color:var(--ink);transition:box-shadow .25s,background .25s,color .25s}
.preset svg{width:18px;height:18px;color:var(--muted);transition:color .25s}
.preset[aria-pressed=true] svg{color:var(--accent)}

/* ---------- tiles ---------- */
.section{margin-top:26px}
.section-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px}
.section-head h2{font-weight:500;font-size:29px;letter-spacing:-.055em}
.overview,.rooms{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:17px;padding:3px 0 10px}
.overview{grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr))}
.tile{--tilt-x:0deg;--tilt-y:0deg;position:relative;isolation:isolate;overflow:hidden;text-align:left;min-width:0;border-radius:24px;padding:17px 19px 19px;display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:10px;color:var(--ink);transition:transform .24s ease,box-shadow .24s ease,background .3s}
.overview .tile{min-height:172px}
.hf{padding:4px 20px 6px;border-radius:26px;background:var(--convex);border:1px solid var(--edge);box-shadow:var(--raised-sm)}
.hf-h{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 0 4px;font-size:12px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}.hf-h .ax-gear{position:static}
.hf-row{position:relative;display:grid;grid-template-columns:10px minmax(0,1fr) auto;gap:13px;align-items:start;padding:11px 0;border-top:1px solid var(--edge)}.hf-h+.hf-row{border-top:0}
.hf-dot{width:9px;height:9px;border-radius:50%;margin-top:6px;background:var(--c);box-shadow:0 0 0 4px color-mix(in srgb,var(--c) 16%,transparent)}
.hf-row.alert.warn{--c:var(--bad)}.hf-row.alert.info{--c:var(--warn)}.hf-row.tip.warn{--c:var(--warn)}.hf-row.tip.info{--c:var(--good)}
.hf-t b{display:block;font-weight:500;font-size:15px;line-height:1.3}.hf-t span{display:block;margin-top:3px;font-size:13px;line-height:1.35;color:var(--muted)}
.hf-row .ax-al-x{position:static;margin:-3px -8px 0 0}
.hf-more{border-top:1px solid var(--edge)}.hf-more>summary{list-style:none;cursor:pointer;padding:12px 0;font-size:13px;color:var(--muted)}.hf-more>summary::-webkit-details-marker{display:none}.hf-more>summary::before{content:'+ '}.hf-more[open]>summary::before{content:'– '}.hf-more .hf-row:first-of-type{border-top:1px solid var(--edge)}
.hs{margin-top:12px}.hs-d>summary{list-style:none;display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;padding:13px 20px;border-radius:20px;background:var(--convex);border:1px solid var(--edge);box-shadow:var(--raised-xs);cursor:pointer;font-size:13.5px}.hs-d>summary::-webkit-details-marker{display:none}
.hs-dot{flex:none;width:9px;height:9px;border-radius:50%;background:var(--good);box-shadow:0 0 0 4px color-mix(in srgb,var(--good) 16%,transparent)}.hs-dot.obs{background:var(--warn);box-shadow:0 0 0 4px color-mix(in srgb,var(--warn) 16%,transparent)}
.hs-main{flex:1 1 220px;min-width:0}.hs-main b{font-weight:600}.hs-t,.hs-next{color:var(--muted)}.hs-next{font-size:12.5px;flex:1 0 100%;padding-left:23px}@media(min-width:560px){.hs-next{flex:none;margin-left:auto;padding-left:0}}.hs-d[open]>summary{margin-bottom:10px}

.card[data-card]{cursor:pointer}
.tile::after{content:'';position:absolute;inset:0;z-index:-2;pointer-events:none;background:radial-gradient(ellipse at var(--light-x,20%) var(--light-y,8%),var(--glint),transparent 56%);opacity:0;transition:opacity .27s}
@media(hover:hover) and (pointer:fine){.tile:hover{transform:perspective(780px) translateY(-2px) rotateX(var(--tilt-x)) rotateY(var(--tilt-y))}.tile:hover::after{opacity:1}}
button.tile:active,.tile:has(> .room-hit:active){transform:scale(.982)}
.label{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:550;letter-spacing:.015em;position:relative;z-index:1;pointer-events:none;max-width:calc(100% - 34px)}
.label svg{width:29px;height:29px;padding:6px;border-radius:50%;color:var(--muted);transition:color .3s,box-shadow .3s}
.tile.active .label svg{color:var(--accent)}
.arrow{position:absolute;top:13px;right:13px;z-index:2;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;color:var(--symbol);transition:transform .25s,color .25s}
.arrow svg{width:13px;height:13px}
.tile:hover .arrow{transform:rotate(-25deg);color:var(--accent)}
.value{display:block;font-weight:520;font-size:clamp(24px,2.8vw,34px);letter-spacing:-.03em;line-height:1.05;font-variant-numeric:tabular-nums}
.tile small{display:block;color:var(--muted);font-size:11px;margin-top:5px}
.tile-art{position:absolute;right:0;bottom:0;width:134px;height:94px;color:var(--symbol);opacity:.48;z-index:-1;mask-image:linear-gradient(120deg,transparent 3%,#000 53%);transition:transform .45s,opacity .25s;pointer-events:none}
.tile:hover .tile-art{transform:translate(-3px,-3px) scale(1.06);opacity:.75}
.tile:hover .drawing{stroke-dasharray:1;animation:ink .7s ease both}
.tile.active .tile-art{color:var(--hot);opacity:.8}
.active-mark{fill:transparent;stroke:currentColor}.tile.active .active-mark{fill:var(--hot);stroke:none}
.card-body{position:relative;z-index:1;width:100%;display:flex;flex-direction:column;align-items:flex-start;gap:9px;flex:1;justify-content:flex-end}
.tags{display:flex;flex-wrap:wrap;gap:5px}
.tag{font-size:11px;padding:3px 9px;border-radius:999px;background:var(--wash);color:var(--accent)}
.mini{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 13px;border-radius:13px;font-size:12px;font-weight:500;color:var(--ink)}
.mini svg{width:14px;height:14px}
.climate-row{display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%}
.dial{position:relative;width:118px;height:100px;flex:none}
.dial svg{width:100%;height:100%;overflow:visible}
.dial .trk{stroke:color-mix(in srgb,var(--muted) 24%,transparent)}
.dial .val{transition:stroke-dashoffset .6s cubic-bezier(.3,1.2,.5,1)}
.dial .knob{fill:var(--high);stroke:var(--hot);stroke-width:2;transform-box:view-box;transform-origin:59px 59px;transition:transform .5s cubic-bezier(.3,1.3,.5,1);filter:drop-shadow(0 2px 3px var(--drop))}
.dial .mid{position:absolute;inset:31px 0 auto;text-align:center;line-height:1.15}
.dial .mid b{display:block;font-size:26px;font-weight:420;letter-spacing:-.06em;font-variant-numeric:tabular-nums}
.dial .mid span{font-size:10.5px;color:var(--muted)}
.round{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;font-size:18px;line-height:1;color:var(--ink);flex:none}
.spark{width:100%;height:56px;overflow:visible}
.spark .line{fill:none;stroke:var(--hot);stroke-width:1.6;vector-effect:non-scaling-stroke}
.hoenx{display:grid;grid-template-columns:1fr;gap:0;margin:8px 0 6px;width:100%;position:relative;z-index:1}.hoenx span{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:4px 0;border-bottom:1px solid color-mix(in srgb,var(--muted) 14%,transparent);text-align:left}.hoenx span:last-child{border-bottom:0}.hoenx small{font-size:12px;opacity:.7;text-align:left}.hoenx b{font-size:13px;font-weight:600;white-space:nowrap}
.price{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:500}
.price i{width:7px;height:7px;border-radius:50%;background:currentColor;box-shadow:0 0 8px currentColor}

/* ---------- rooms ---------- */
.room{min-height:116px;padding:15px 16px}
.room > span:not(.arrow){position:relative;z-index:1;pointer-events:none}
.room .value{font-size:15px;letter-spacing:-.025em;font-weight:500}
.room .tile-art{width:115px;height:85px;mask-image:linear-gradient(115deg,transparent 3%,#000 48%)}
.room .architect{opacity:.45}
.room-glow{fill:currentColor;stroke:none;opacity:0}
.room.active{background:radial-gradient(ellipse at 97% 100%,color-mix(in srgb,var(--tint) 55%,transparent),transparent 65%),var(--concave);border-color:transparent;box-shadow:var(--sunken),inset 0 0 0 1px color-mix(in srgb,var(--hot) 26%,transparent)}
.room.active .label svg{color:var(--accent)}
.room.active .room-glow{opacity:.85;animation:room-glow 5.5s ease-in-out infinite}
.room.active .value{color:var(--accent)}
.room-hit{position:absolute;inset:0;border-radius:inherit;z-index:0}
.room .label{max-width:calc(100% - 54px)}
.bulb{position:absolute;top:9px;right:9px;z-index:2;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;color:var(--muted);background:var(--convex);border:1px solid var(--edge);box-shadow:var(--raised-xs);transition:color .25s,box-shadow .25s,background .25s}
.bulb svg{width:19px;height:19px}
.bulb:hover{color:var(--accent)}
.bulb:active{box-shadow:var(--sunken-sm)}
.bulb[aria-pressed=true]{color:var(--accent);background:var(--concave);border-color:transparent;box-shadow:var(--sunken-sm),0 0 16px -2px color-mix(in srgb,var(--hot) 55%,transparent)}
.tile small.warn{color:var(--warn);font-weight:500}
.room-hit:focus-visible{outline-offset:-4px}
.ignite::before{content:'';position:absolute;left:var(--cx,50%);top:var(--cy,50%);width:12px;height:12px;margin:-6px;border-radius:50%;background:var(--hot);opacity:.42;animation:ignite .8s ease-out forwards;pointer-events:none;z-index:-1}

/* ---------- sub-pages ---------- */
.activity{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.activity button{display:flex;align-items:center;gap:9px;padding:9px 13px;border-radius:15px;min-height:46px}
.entry{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.activity time{color:var(--muted);font-size:11px;white-space:nowrap}
.inner{animation:rise .3s ease both}
.page-title{font-size:clamp(31px,5vw,51px);font-weight:400;letter-spacing:-.075em;line-height:1.05;margin:12px 0 10px}
/* the tab above already names the page: keep the heading for screen readers only */
#rooms>.page-title,#climate>.page-title,#heating>.page-title,#weather>.page-title,#security>.page-title,#car>.page-title,#bins>.page-title,#sports>.page-title,#energy .ax-ehead .page-title{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;margin:0}
.intro{color:var(--muted);margin-bottom:17px}
.room-banner{position:relative;isolation:isolate;overflow:hidden;border-radius:26px;background:var(--concave);box-shadow:var(--sunken);min-height:136px;padding:20px 200px 20px 24px;margin:12px 0 16px}
.room-banner .page-title{margin:6px 0 8px}
.room-banner p{color:var(--muted);font-size:13px}
.room-banner .tile-art{width:184px;height:136px;right:12px;opacity:.7;color:var(--aqua);mask-image:none}
.room-banner .drawing{stroke-dasharray:1;animation:ink .85s ease both}
.room-banner .room-glow,.room-banner .active-mark{display:none}
.filters{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:16px 0}
.search{flex:1 0 220px;max-width:100%}
.result-count{color:var(--muted);font-size:12px;margin:0 0 12px}
.entity-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px}.cams{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:15px}.tile.cam{padding:0;aspect-ratio:16/9;min-height:0;justify-content:flex-end;cursor:pointer;font:inherit}.cam img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0}.cam-off{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:8px;color:var(--muted);font-size:13px}.cam-off svg{width:26px;height:26px;opacity:.6}.cam-label{position:relative;z-index:1;width:100%;display:flex;align-items:center;gap:8px;padding:28px 16px 13px;color:#fff;font-weight:600;font-size:14px;background:linear-gradient(transparent,#000a)}.cam-label svg{width:16px;height:16px;flex:none}.cam-label small{margin-left:auto;font-weight:500;font-size:12px;color:#fff;opacity:.9}.cam[data-alert=true] .cam-label small{color:#ffb39b;opacity:1}.cam:not(:has(img)) .cam-label,.cam:not(:has(img)) .cam-label small{color:var(--ink);background:none}
.entity{min-height:72px;border-radius:18px;display:flex;align-items:center;min-width:0;overflow:hidden;transition:background .3s,box-shadow .3s}
.entity[data-on=true]{background:linear-gradient(90deg,var(--wash),transparent 60%),var(--convex)}
.entity-main{display:flex;align-items:center;gap:11px;text-align:left;padding:9px 11px;flex:1;min-width:0;min-height:70px}
.entity-main:focus-visible,.toggle:focus-visible{outline-offset:-3px}
.entity-icon{display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:11px;color:var(--muted)}
.entity-icon svg{width:17px;height:17px}
.entity[data-on=true] .entity-icon{color:var(--accent)}
.entity-text{min-width:0;flex:1}
.entity-name,.entity-state{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.entity-name{font-weight:550;font-size:13px}
.entity-state{color:var(--muted);font-size:12px;margin-top:3px}
.toggle{display:grid;place-items:center;width:41px;height:41px;margin-right:12px;flex:none;border-radius:50%;color:var(--muted)}
.toggle svg{width:17px;height:17px}
.more{margin-top:16px}
.empty{border:1px dashed color-mix(in srgb,var(--muted) 35%,transparent);border-radius:16px;padding:20px;color:var(--muted)}
.toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:20;background:var(--convex);border:1px solid var(--edge);box-shadow:var(--raised);border-radius:14px;padding:11px 16px;width:max-content;max-width:90vw;animation:rise .3s ease both}
.demo-dialog{max-width:min(440px,calc(100vw - 30px));border:1px solid var(--edge);border-radius:22px;background:var(--convex);box-shadow:var(--raised);color:var(--ink);padding:20px}
.demo-dialog::backdrop{background:#16192470}
.demo-dialog p{color:var(--muted);margin:8px 0 17px}

/* ---------- room view and tabs ---------- */
.room .note{display:block;color:var(--muted);font-size:11px;margin-top:5px;max-width:24ch}
.room-banner .chips{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}
.room-banner .back{margin-bottom:6px}
.block{margin-top:22px}
.block-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.block-head h2{display:flex;align-items:center;gap:9px;font-weight:500;font-size:21px;letter-spacing:-.04em}
.block-head h2 svg{width:20px;height:20px;color:var(--accent)}
.block-head .count{color:var(--muted);font-size:12px;font-weight:400;letter-spacing:0}
.entity-extra{display:flex;align-items:center;gap:6px;margin-right:12px;flex:none}
.entity-extra .round{width:34px;height:34px;font-size:13px}
.entity-extra .round svg{width:14px;height:14px}
.entity.has-dim{flex-wrap:wrap}
.dim{flex:1 0 100%;margin:0 14px 12px;accent-color:var(--hot);height:22px}
.entity[data-warn=true]{background:linear-gradient(90deg,color-mix(in srgb,var(--bad) 16%,transparent),transparent 60%),var(--convex)}
.entity[data-warn=true] .entity-state{color:var(--bad);font-weight:500}
.entity[data-warn=true] .entity-icon{color:var(--bad)}
.entity[data-off=true]{opacity:.45;filter:grayscale(1)}.entity[data-off=true] .toggle,.entity[data-off=true] .dim{pointer-events:none;opacity:.5}
.entity-stale{font-size:9px;letter-spacing:.04em;text-transform:uppercase;padding:1px 5px;border-radius:6px;background:color-mix(in srgb,var(--warn,#E9A23B) 22%,transparent);color:var(--warn,#E9A23B);vertical-align:middle}
.pr{position:absolute;width:min(103%,471px);aspect-ratio:1;overflow:visible;z-index:1;pointer-events:none;color:var(--muted);transition:opacity .5s}.pr-hit{fill:none;stroke:transparent;stroke-width:46;pointer-events:stroke;cursor:grab;touch-action:none}.pr:focus-visible{outline:2px solid var(--accent);outline-offset:6px;border-radius:50%}
.stage[data-ring]:not([data-awake=true]) .orbit{opacity:.18}.stage[data-awake=true] .pr{opacity:0;pointer-events:none}.stage[data-awake=true] .pr-hit{pointer-events:none}
.pr-hr{fill:var(--muted);font-size:12px;letter-spacing:.06em}@media(min-width:731px){.stage[data-ring]{min-height:500px}.stage[data-ring] .orb-zone{min-height:498px}.stage[data-ring] .orb{width:clamp(104px,12.5vw,148px)}.stage[data-ring]:not([data-awake=true]) .orb-caption,.stage[data-ring]:not([data-awake=true]) .stage-foot{display:none}.stage[data-ring]:not([data-awake=true]) .stage-copy{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);padding:0}.stage[data-ring]:not([data-awake=true]) .orb-zone{grid-column:1/-1;margin-right:0}}
.pr-t{fill:var(--ink);font-size:11.5px;font-weight:600;letter-spacing:.03em}.pr-t.sub{fill:var(--muted);font-weight:450;font-size:10px}.pr-t.hd{font-size:14.5px;font-weight:620;letter-spacing:-.005em}
.orb-zone .clock[data-plan]::before{content:attr(data-plan);display:block;text-align:center;font-size:9px;font-weight:600;letter-spacing:.2em;opacity:.55;margin-bottom:-1px}.orb-zone .clock[data-plan=PLAN]::before{color:#c4651a;opacity:.85}
.stage[data-tier] .orbit-halo{background:radial-gradient(ellipse,hsl(var(--orb-hue) 80% 58% / .42) 0,transparent 64%)}
.pr-knob{fill:var(--high);stroke:var(--ink)}.pr-hand[data-t=cheap] .pr-knob{fill:var(--t-cheap)}.pr-hand[data-t=mid] .pr-knob{fill:var(--t-mid)}.pr-hand[data-t=dear] .pr-knob{fill:var(--t-dear)}.pr-hand[data-t=cheap] .pl-hl{stroke:var(--t-cheap)}.pr-hand[data-t=mid] .pl-hl{stroke:var(--t-mid)}.pr-hand[data-t=dear] .pl-hl{stroke:var(--t-dear)}.pr-hand[data-t] .pl-hl{opacity:.9}.pr-hand[data-k=topup] .pr-knob{stroke:#12805A}.pr-hand[data-k=export] .pr-knob{stroke:#C2412F}.pr-knob{transition:fill .4s}.pr-ray{stroke:var(--sun-neon,#E9A800);stroke-width:1.6;opacity:.8}.pr-sunedge{stroke:var(--sun-neon,#E9A800);stroke-width:2;opacity:.95}.pr-hand[data-k=topup] .pr-knob,.pr-hand[data-k=export] .pr-knob{animation:pr-pulse 2.4s ease-in-out infinite}@keyframes pr-pulse{50%{opacity:.45}}@media(prefers-reduced-motion:reduce){.pr-knob{animation:none!important}}
.pl-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}#pl{display:flex;flex-direction:column;gap:12px}.pl-sub{margin:0;font-size:14px;flex:1;min-width:200px}.pl-pills{display:flex;gap:6px;flex-wrap:wrap}
.pl-pill,.pl-lg{font:inherit;font-size:12.5px;border-radius:99px;border:1px solid color-mix(in srgb,var(--muted) 30%,transparent);background:transparent;color:var(--muted);cursor:pointer;display:inline-flex;align-items:center;gap:6px}.pl-pill{padding:6px 13px}.pl-lg{padding:4px 10px;font-size:11px;letter-spacing:.05em;text-transform:uppercase}.pl-lg i{width:12px;height:3px;border-radius:2px}.pl-pill[aria-pressed=true]{color:var(--ink);border-color:var(--ink)}.pl-lg[aria-pressed=false]{opacity:.4;text-decoration:line-through}.pl-pill:focus-visible,.pl-lg:focus-visible,.pl-svg:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.pl-svg{width:100%;height:auto;max-width:390px;display:block;margin:0 auto;touch-action:none;cursor:grab;user-select:none}.pl-svg.wide{max-width:none}#pl[data-mode=clock] .pl-sky,#pl[data-mode=sky] .pl-clk{display:none}
.pl-tk{stroke:var(--symbol);opacity:.55}#plan-ring .pl-tk[data-t=cheap]{stroke:var(--t-cheap);opacity:.95}#plan-ring .pl-tk[data-t=mid]{stroke:var(--t-mid);opacity:.95}#plan-ring .pl-tk[data-t=dear]{stroke:var(--t-dear);opacity:.95}.pl-tk[data-s=topup]{stroke:#12805A;opacity:1}.pl-tk[data-s=export]{stroke:#C2412F;opacity:1}.pl-bar{fill:var(--symbol);opacity:.5}.pl-bar[data-s=topup]{fill:#12805A;opacity:1}.pl-bar[data-s=export]{fill:#C2412F;opacity:1}
#pl[data-hide~=topup] [data-s=topup]:is(.pl-arc,.pl-pill-bar),#pl[data-hide~=export] [data-s=export]:is(.pl-arc,.pl-pill-bar),#pl[data-hide~=cheap] [data-s=cheap].pl-arc,#pl[data-hide~=sun] [data-s=sun].pl-arc,#pl[data-hide~=soc] [data-s=soc].pl-arc{display:none}
#pl[data-hide~=topup] .pl-tk[data-s=topup],#pl[data-hide~=export] .pl-tk[data-s=export]{stroke:var(--symbol);opacity:.55}#pl[data-hide~=topup] .pl-bar[data-s=topup],#pl[data-hide~=export] .pl-bar[data-s=export]{fill:var(--symbol);opacity:.5}
.pl-sunb{stroke:color-mix(in srgb,var(--sun-neon) 78%,transparent);filter:drop-shadow(0 0 4px color-mix(in srgb,var(--sun-neon) 70%,transparent))}:host{--sun-neon:#E9A800}.hearth[data-theme=dark]{--sun-neon:#FFDD44}.pl-hr{fill:var(--muted);font-size:13.5px;letter-spacing:.06em}.pl-hl{stroke:var(--ink)}.pl-hc{fill:var(--high);stroke:var(--ink)}.pl-hd{fill:var(--ink)}.pl-mid{fill:var(--low);opacity:.7}.pl-lab{fill:var(--muted);font-size:11.5px;font-weight:600;letter-spacing:.16em}.pl-time{fill:var(--ink);font-size:38px;letter-spacing:-.02em;font-variant-numeric:tabular-nums}.pl-rate{fill:var(--muted);font-size:12.5px;font-weight:500;letter-spacing:.08em}.pl-st{fill:var(--ink);font-size:12px;font-weight:700;letter-spacing:.09em}.pl-note{fill:var(--muted);font-size:12.5px}
.pl-area{fill:color-mix(in srgb,#3C78D8 14%,transparent)}.pl-curve{stroke:#3C78D8}.pl-skl{stroke:var(--ink)}.pl-nb{fill:var(--high);stroke:var(--ink)}.pl-xl{fill:var(--muted);font-size:10.5px;font-weight:600;letter-spacing:.08em}
.pl-chips{display:flex;flex-wrap:wrap;gap:8px}.pl-chip{display:flex;flex-direction:column;gap:1px;padding:8px 12px;border-radius:14px;background:color-mix(in srgb,var(--muted) 10%,transparent);min-width:0}.pl-chip small{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}.pl-chip b{font-size:14px;font-weight:650;text-transform:capitalize}.pl-ban{background:color-mix(in srgb,var(--aqua) 12%,transparent);border-radius:16px;padding:12px 16px;font-size:14px;line-height:1.5}.pl-ban .b1{font-weight:700}.pl-sh{display:flex;justify-content:space-between;font-size:11.5px;font-weight:600;letter-spacing:.09em;color:var(--muted)}.pl-legend{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 10px}
.ax-plan-foot{display:flex;align-items:center;gap:12px;margin-top:10px}.ax-plan-foot .ax-plan-msg{font-size:12px;color:var(--muted)}
.ax-setup{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.ax-setup .note-line{flex:1;margin:0;min-width:200px;max-width:none;font-size:14px;color:var(--ink)}
.ax-ehead{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.ax-eview{max-width:100%;overflow-x:auto;scrollbar-width:none}.ax-eview::-webkit-scrollbar{display:none}.ax-esub{margin:8px 0 0}.ax-eview button{font-size:13px;padding:7px 14px;white-space:nowrap;flex:none}
#energy-ext hearth-studio{--bg:transparent;--surface:var(--high);--surface2:var(--low);--surface3:var(--base);--text:var(--ink);--muted:var(--muted);--line:color-mix(in srgb,var(--muted) 18%,transparent);--nav:var(--low);--good:var(--good);--warn:var(--warn);--bad:var(--bad);--o:var(--hot);--o-deep:var(--accent);--shadow:var(--raised-xs);--ff:'Inter Tight',system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:transparent;padding:0;min-height:0}
.ax-picks{display:grid;gap:0;margin:12px 0 14px}.ax-pick{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid color-mix(in srgb,var(--muted) 16%,transparent);font-size:13.5px}.ax-pick span{color:var(--muted)}.ax-pick b{font-weight:600;font-variant-numeric:tabular-nums;text-align:right}.ax-pick em{font-style:normal;font-weight:500}.ax-unset{color:var(--muted)}.ax-bad{color:var(--bad,#E26D5A)}
.ax-more{margin-top:4px}.ax-more>summary{cursor:pointer;list-style:none;color:var(--muted);font-size:13px;padding:10px 2px;display:flex;align-items:center;gap:8px}.ax-more>summary::-webkit-details-marker{display:none}.ax-more>summary::before{content:'›';display:inline-block;transition:transform .2s;font-size:16px}.ax-more[open]>summary::before{transform:rotate(90deg)}
.note-line{color:var(--muted);font-size:11px;margin-top:8px;max-width:40ch}
.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px}
.cards .tile{min-height:180px;justify-content:flex-start}
.cards .card-body{justify-content:flex-start}
.ch-goal{display:grid;gap:8px;margin:0 0 14px;font-size:14px;color:var(--muted)}
.ch-goal i{display:block;height:8px;border-radius:9px;background:color-mix(in srgb,var(--muted) 18%,transparent);overflow:hidden}.ch-goal b{display:block;height:100%;border-radius:9px;background:#E9A23B}
.ch-list{display:flex;flex-wrap:wrap;gap:10px}.ch-list .preset{min-height:48px;text-align:left}.ch-list small{display:block;font-size:12px;color:var(--muted)}
.ch-box{display:grid;place-items:center;width:22px;height:22px;border-radius:7px;border:1.5px solid var(--muted);font-size:14px;line-height:1}.ch-list [aria-pressed=true] .ch-box{background:#2E8B57;border-color:#2E8B57;color:#fff}
.device-rows{display:grid;gap:5px;width:100%;position:relative;z-index:1;margin-top:4px}
.device-rows div{display:flex;justify-content:space-between;gap:10px;font-size:12px;border-bottom:1px solid color-mix(in srgb,var(--muted) 14%,transparent);padding-bottom:4px}
.device-rows span{color:var(--muted)}
.device-rows b{font-weight:500;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60%}
.device-actions{display:flex;flex-wrap:wrap;gap:7px;position:relative;z-index:1}
.mini[aria-pressed=true]{background:var(--concave);color:var(--accent);box-shadow:var(--sunken-sm)}
.room-strip{position:sticky;bottom:12px;z-index:5;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin-top:28px;padding:6px;border-radius:999px;background:color-mix(in srgb,var(--base) 86%,transparent);backdrop-filter:blur(10px);box-shadow:var(--raised-sm);border:1px solid var(--edge)}
.room-strip::-webkit-scrollbar{display:none}
.room-strip button{flex:none;display:inline-flex;align-items:center;gap:7px;padding:8px 14px;border-radius:999px;color:var(--muted);border:1px solid transparent;font-size:13px}
.room-strip button svg{width:15px;height:15px}
.room-strip [aria-current=page]{color:var(--ink);background:var(--convex);border-color:var(--edge);box-shadow:var(--raised-xs)}
.room-strip button[data-on=true] svg{color:var(--accent)}
.status-banner{display:flex;align-items:center;gap:14px;border-radius:22px;padding:18px 20px;background:var(--concave);box-shadow:var(--sunken-sm);margin:6px 0 4px}
.status-banner svg{width:30px;height:30px;color:var(--good);flex:none}
.status-banner[data-bad=true] svg{color:var(--bad)}.status-banner[data-warn=true] svg{color:var(--warn)}
.status-banner b{display:block;font-size:18px;font-weight:500;letter-spacing:-.03em}
.status-banner span{color:var(--muted);font-size:12px}
.modes{display:flex;flex-wrap:wrap;gap:10px}
.modes .preset small{display:block;color:var(--muted);font-size:11px;font-weight:400}.look-pick{display:grid;gap:6px;justify-items:start;text-align:left}.look-sw{display:flex}.look-sw i{width:18px;height:18px;border-radius:50%;margin-right:-5px;border:1.5px solid var(--base)}
.big-value{font-size:clamp(26px,3.2vw,36px);font-weight:520;letter-spacing:-.03em;line-height:1.05}

.ax-menuwrap{position:relative}.ax-menu{position:absolute;right:0;top:calc(100% + 8px);z-index:30;min-width:210px;padding:8px;border-radius:18px;background:var(--base);border:1px solid var(--edge);box-shadow:var(--raised);display:grid;gap:2px}
.ax-menu[hidden],.ax-menu button[hidden]{display:none}.ax-adm{display:contents}.ax-menu button{display:flex;align-items:center;gap:12px;padding:11px 12px;border:0;border-radius:12px;background:none;color:var(--ink);font:inherit;font-size:14.5px;cursor:pointer;text-align:left}
.ax-menu button:hover,.ax-menu button:focus-visible{background:var(--low)}.ax-menu svg{width:18px;height:18px;color:var(--symbol);flex:none}
/* ---------- top bar: scrolls when there are many tabs; the theme button stays visible ---------- */
.top{min-width:0}
.brand,.top-right{flex:none}
.nav{flex:0 1 auto;min-width:0;overflow-x:auto;scrollbar-width:none;scroll-behavior:smooth;-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 10px,#000 calc(100% - 10px),transparent 100%);mask-image:linear-gradient(90deg,transparent 0,#000 10px,#000 calc(100% - 10px),transparent 100%)}
.nav::-webkit-scrollbar{display:none}
.nav button{flex:none;white-space:nowrap}
@media(max-width:1180px){.connection{display:none}.nav button{padding:8px 12px}.top{gap:12px}}

/* ---------- Weather tab: drawn scene ---------- */
.weather-hero{position:relative;isolation:isolate;overflow:hidden;border-radius:33px;min-height:300px;background:var(--concave);box-shadow:inset 8px 10px 23px var(--inset),inset -8px -9px 22px var(--lift);display:grid;grid-template-columns:minmax(230px,.75fr) 1.7fr;align-items:center}
.weather-hero[data-night=true]{background:radial-gradient(ellipse at 70% 0%,color-mix(in srgb,#5d6ea8 34%,transparent),transparent 70%),linear-gradient(180deg,color-mix(in srgb,#3b4a7a 14%,transparent),transparent 75%),var(--concave)}
.wx-copy{position:relative;z-index:2;padding:30px 0 30px 38px;display:flex;flex-direction:column;align-items:flex-start;gap:4px}
.wx-temp{font-size:clamp(64px,8.5vw,104px);font-weight:300;letter-spacing:-.08em;line-height:1;font-variant-numeric:tabular-nums}
.wx-cond{font-size:clamp(20px,2.4vw,27px);letter-spacing:-.04em}
.wx-copy .chips{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}
.wx-scene{width:100%;height:auto;display:block;color:var(--symbol);overflow:visible;margin-right:10px}
.wx-scene .ground{stroke:currentColor;opacity:.75}
.wx-scene .far{opacity:.35}
.wx-scene .sun-core{fill:#f6c27a;stroke:#dc9550}
.wx-scene .rays{stroke:#dc9550;transform-box:fill-box;transform-origin:center;animation:orbit 50s linear infinite}
.wx-scene .halo{transform-box:fill-box;transform-origin:center;animation:halo 6s ease-in-out infinite}
.wx-scene .moon{fill:#ece6d3;stroke:var(--symbol)}
.wx-scene .star{fill:var(--ink);stroke:none;animation:twinkle 3.2s ease-in-out infinite;animation-delay:var(--dl,0s)}
.wx-scene .cloud{fill:var(--high);stroke:currentColor;stroke-width:1.2;animation:drift var(--dur,24s) ease-in-out infinite alternate}
.wx-scene .cloud.dark{fill:color-mix(in srgb,var(--low) 72%,var(--symbol))}
.wx-scene .drop{stroke:var(--aqua);stroke-width:1.5;stroke-linecap:round;opacity:0;animation:fall var(--t,.9s) linear infinite;animation-delay:var(--dl,0s)}
.wx-scene .flake{fill:var(--high);stroke:var(--symbol);stroke-width:.7;opacity:0;animation:snowfall var(--t,6s) linear infinite;animation-delay:var(--dl,0s)}
.wx-scene .fogline{stroke:currentColor;opacity:.55;animation:drift var(--dur,10s) ease-in-out infinite alternate}
.wx-scene .gust{stroke:currentColor;stroke-dasharray:1;stroke-dashoffset:1;animation:gust 3.4s ease-in-out infinite;animation-delay:var(--dl,0s)}
.wx-scene .bolt{fill:#f7d36b;stroke:#c99430;opacity:0;animation:bolt 5.5s infinite}
.wx-scene .flash{fill:#fff;stroke:none;opacity:0;animation:flash 5.5s infinite}
.wx-scene .window{fill:transparent;transition:fill .6s}
.weather-hero[data-night=true] .wx-scene .window{fill:var(--hot);filter:drop-shadow(0 0 6px var(--hot))}
.wx-scene .smoke{stroke:currentColor;stroke-dasharray:1;animation:smoke 4.5s ease-in-out infinite}
.wx-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:15px}
.wx-stats .tile{min-height:150px;justify-content:flex-start}
.wx-stats .card-body{justify-content:flex-start}
.compass{width:52px;height:52px;position:absolute;right:16px;top:44px;color:var(--symbol)}
.compass .needle{fill:var(--hot);stroke:none;transform-origin:26px 26px;transition:transform .8s cubic-bezier(.3,1.3,.5,1)}
.hours{overflow-x:auto;padding:2px 3px 14px;scrollbar-width:thin}
.hours-track{position:relative}
.temp-curve{display:block;height:64px;overflow:visible}
.temp-curve .line{fill:none;stroke:var(--hot);stroke-width:1.8;stroke-linecap:round}
.temp-curve circle{fill:var(--base);stroke:var(--hot);stroke-width:1.5}
.hour-row{display:flex;gap:10px}
.hour{flex:none;width:74px;border-radius:20px;padding:11px 6px 12px;display:flex;flex-direction:column;align-items:center;gap:5px;background:var(--convex);border:1px solid var(--edge);box-shadow:var(--raised-sm);position:relative}
.hour time{font-size:11px;color:var(--muted)}
.hour svg{width:22px;height:22px;color:var(--accent)}
.hour b{font-weight:500;font-size:16px;letter-spacing:-.03em}
.hour small{font-size:10px;color:var(--aqua);min-height:1.2em}
.hour.now{background:var(--concave);box-shadow:var(--sunken-sm);border-color:transparent}
.days{display:grid;gap:10px}
.day{display:grid;grid-template-columns:minmax(80px,1fr) 30px minmax(110px,1.4fr) 58px 40px minmax(110px,2.2fr) 40px;align-items:center;gap:12px;border-radius:18px;padding:10px 16px;background:var(--convex);border:1px solid var(--edge);box-shadow:var(--raised-sm);position:relative}
.day > b{font-weight:550}
.day svg{width:22px;height:22px;color:var(--accent)}
.day .muted{color:var(--muted);font-size:12px}
.day .rain{color:var(--aqua);font-size:12px}
.day .lo{color:var(--muted);text-align:right}
.range{height:6px;border-radius:6px;background:color-mix(in srgb,var(--muted) 18%,transparent);position:relative}
.range i{position:absolute;top:0;bottom:0;border-radius:6px;background:linear-gradient(90deg,#7aa7e0,#e9a56b,#e9643f)}
@keyframes drift{to{transform:translateX(var(--dx,40px))}}
@keyframes fall{0%{transform:translate(0,-26px);opacity:0}12%{opacity:1}100%{transform:translate(-16px,150px);opacity:0}}
@keyframes snowfall{0%{transform:translate(0,-20px);opacity:0}10%{opacity:1}50%{transform:translate(13px,68px)}100%{transform:translate(-7px,150px);opacity:0}}
@keyframes gust{0%{stroke-dashoffset:1}55%{stroke-dashoffset:0}100%{stroke-dashoffset:-1}}
@keyframes bolt{0%,86%,100%{opacity:0}88%,93%{opacity:1}90%{opacity:.25}}
@keyframes flash{0%,86%,100%{opacity:0}88%{opacity:.3}93%{opacity:.12}}
@keyframes twinkle{50%{opacity:.2}}
@keyframes smoke{0%{stroke-dashoffset:1;opacity:.65;transform:translateY(0)}100%{stroke-dashoffset:0;opacity:0;transform:translateY(-16px)}}
@media(max-width:950px){.weather-hero{grid-template-columns:1fr}.wx-copy{padding:24px 24px 0}.wx-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.day{grid-template-columns:minmax(70px,1fr) 26px 50px 36px minmax(80px,2fr) 36px}.day .label-col{display:none}}

/* ---------- Sports tab ---------- */
.sp-views,.sp-sub{display:flex;gap:10px;overflow-x:auto;scrollbar-width:none;padding:4px 2px 8px;margin-bottom:10px}.sp-views::-webkit-scrollbar,.sp-sub::-webkit-scrollbar{display:none}
.sp-views button,.sp-sub button{flex:none;min-height:42px;padding:0 17px;border:1px solid color-mix(in srgb,var(--muted) 18%,transparent);border-radius:99px;background:color-mix(in srgb,var(--base) 55%,transparent);color:var(--ink);font:inherit;font-size:14px;cursor:pointer}.sp-sub button{min-height:40px;font-size:13px;border:1px solid color-mix(in srgb,var(--muted) 28%,transparent);background:transparent}
.sp-views button[aria-pressed=true],.sp-sub button[aria-pressed=true]{background:var(--ink);color:var(--base);font-weight:600}
.sp-g{margin-top:26px}.sp-g:first-child{margin-top:12px}.sp-g>h2{margin:0 0 14px;font-size:20px;font-weight:500;letter-spacing:-.03em}.sp-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:16px}
.sp-m{padding:18px;border-radius:22px;background:var(--convex);box-shadow:var(--raised-sm);display:flex;flex-direction:column;gap:12px;min-width:0}.sp-m.on{outline:1.5px solid #D2453A88}.sp-m h3{margin:0;font-size:17px;font-weight:600}
.sp-m header{display:flex;justify-content:space-between;gap:12px;font-size:12.5px;color:var(--muted)}.sp-m header>span:last-child{flex:none}.sp-m header b{color:var(--ink);font-weight:600}.sp-c{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sp-live{display:inline-flex;align-items:center;gap:6px;color:#D2453A;font-weight:600}.sp-live i{width:8px;height:8px;border-radius:50%;background:currentColor;animation:glow 1.6s ease-in-out infinite}
.sp-side{display:flex;align-items:center;gap:12px;min-height:30px;font-size:15px}.sp-side img,.sp-side>i{width:28px;height:28px;flex:none;object-fit:contain}.sp-side>i{display:grid;place-items:center;border-radius:50%;background:color-mix(in srgb,var(--muted) 18%,transparent);font-style:normal;font-size:13px}.sp-side b{flex:1;min-width:0;font-weight:550;line-height:1.3}.sp-side em{font-style:normal;color:#C98A1B;margin-left:6px;font-size:12px}.sp-side strong{font-weight:650;font-variant-numeric:tabular-nums;text-align:right}.sp-side.lost b,.sp-side.lost strong{color:var(--muted);font-weight:450}
.sp-m footer{display:grid;gap:4px;padding-top:12px;border-top:1px solid color-mix(in srgb,var(--muted) 16%,transparent);font-size:12.5px;line-height:1.4;color:var(--muted)}.sp-m.on footer span:first-child{color:var(--ink)}
.sp-tw{overflow-x:auto;border-radius:22px;background:var(--convex);box-shadow:var(--raised-sm);padding:6px 14px}.sp-t{width:100%;border-collapse:collapse;font-size:13.5px;font-variant-numeric:tabular-nums}.sp-t th{font-size:12px;font-weight:500;color:var(--muted)}.sp-t :is(th,td){padding:11px 6px;text-align:right;white-space:nowrap}.sp-t :is(th,td):nth-child(2){text-align:left;width:100%}.sp-t :is(th,td):first-child{text-align:left;color:var(--muted)}.sp-t tbody tr{border-top:1px solid color-mix(in srgb,var(--muted) 14%,transparent)}.sp-t img{width:20px;height:20px;object-fit:contain;vertical-align:-5px;margin-right:9px}.sp-t .mine{font-weight:650}
.sp-f{display:grid;gap:8px;font-size:13px;color:var(--muted)}.sp-teams{font:inherit;font-size:16px;color:var(--ink);padding:11px 14px;border-radius:14px;border:1px solid color-mix(in srgb,var(--muted) 30%,transparent);background:transparent;width:100%;box-sizing:border-box}.sp-foot{margin:26px 0 0;font-size:12px;color:var(--muted)}
/* ---------- F1 ---------- */
.f1-hero{position:relative;isolation:isolate;overflow:hidden;border-radius:33px;min-height:300px;background:var(--concave);box-shadow:inset 8px 10px 23px var(--inset),inset -8px -9px 22px var(--lift);display:grid;grid-template-columns:minmax(260px,.95fr) 1.3fr;align-items:center}
.f1-copy{position:relative;z-index:2;padding:28px 0 28px 36px;display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0}
.f1-badge{display:inline-flex;align-items:center;gap:7px;padding:5px 11px;border-radius:999px;background:var(--wash);color:var(--accent);font-size:12px;font-weight:550}
.f1-badge i{width:7px;height:7px;border-radius:50%;background:currentColor;animation:glow 1.6s ease-in-out infinite}
.f1-eye{display:flex;align-items:center;gap:8px;color:var(--muted);font-size:12px;letter-spacing:.04em}
.f1-eye img{width:24px;height:auto;border-radius:3px;box-shadow:0 0 0 1px var(--edge)}
.f1-name{font-size:clamp(30px,4.2vw,50px);font-weight:420;letter-spacing:-.06em;line-height:1.02}
.f1-sub{color:var(--muted);font-size:13px}
.f1-cd{display:flex;gap:10px;margin-top:10px}
.f1-cd div{min-width:66px;padding:9px 10px;border-radius:16px;text-align:center;background:var(--convex);border:1px solid var(--edge);box-shadow:var(--raised-xs)}
.f1-cd b{display:block;font-size:26px;font-weight:450;letter-spacing:-.05em;font-variant-numeric:tabular-nums}
.f1-cd small{font-size:10.5px;color:var(--muted)}
.f1-art{position:relative;align-self:stretch;display:grid;place-items:center;padding:8px 14px 8px 0;min-width:0}
.f1-art img{display:block;width:100%;max-width:640px;height:auto;user-select:none;mix-blend-mode:multiply;
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent),linear-gradient(transparent,#000 16%,#000 84%,transparent);-webkit-mask-composite:source-in;
  mask-image:linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent),linear-gradient(transparent,#000 16%,#000 84%,transparent);mask-composite:intersect}
.hearth[data-theme=dark] .f1-art img{filter:invert(1) hue-rotate(180deg) brightness(.92) contrast(1.05);mix-blend-mode:screen}
.f1-scene{width:100%;height:auto;display:block;color:var(--symbol);overflow:visible}
.f1-scene .car-body{fill:var(--high);stroke:var(--ink);stroke-width:1.4}
.f1-scene .livery{stroke:var(--hot);stroke-width:3}
.f1-scene .helmet{fill:var(--hot);stroke:none}
.f1-scene .wheel{transform-box:fill-box;transform-origin:center;animation:orbit .45s linear infinite}
.f1-scene .tyre{fill:var(--ink);stroke:none}
.hearth[data-theme=dark] .f1-scene .tyre{fill:#0b0d11;stroke:var(--symbol)}
.f1-scene .streak{stroke:var(--symbol);opacity:0;animation:streak 1.1s linear infinite;animation-delay:var(--dl,0s)}
.f1-scene .kerb{stroke:var(--bad);stroke-width:5;stroke-dasharray:14 14;animation:kerb .5s linear infinite}
.f1-scene .kerb-w{stroke:var(--high);stroke-width:5;stroke-dasharray:14 14;stroke-dashoffset:14;animation:kerb .5s linear infinite}
.f1-scene .lane{stroke:var(--symbol);stroke-dasharray:22 18;opacity:.6;animation:lane .5s linear infinite}
.f1-scene .car{animation:shake .18s ease-in-out infinite alternate}
.f1-scene .light{fill:#c0392b;fill-opacity:0;stroke:var(--symbol)}
.f1-scene .light:nth-child(1){animation:l1 6s infinite}.f1-scene .light:nth-child(2){animation:l2 6s infinite}.f1-scene .light:nth-child(3){animation:l3 6s infinite}.f1-scene .light:nth-child(4){animation:l4 6s infinite}.f1-scene .light:nth-child(5){animation:l5 6s infinite}
@keyframes l1{0%,8%{fill-opacity:0}9%,62%{fill-opacity:1;filter:drop-shadow(0 0 5px #ff4b3a)}63%,100%{fill-opacity:0}}
@keyframes l2{0%,17%{fill-opacity:0}18%,62%{fill-opacity:1;filter:drop-shadow(0 0 5px #ff4b3a)}63%,100%{fill-opacity:0}}
@keyframes l3{0%,26%{fill-opacity:0}27%,62%{fill-opacity:1;filter:drop-shadow(0 0 5px #ff4b3a)}63%,100%{fill-opacity:0}}
@keyframes l4{0%,35%{fill-opacity:0}36%,62%{fill-opacity:1;filter:drop-shadow(0 0 5px #ff4b3a)}63%,100%{fill-opacity:0}}
@keyframes l5{0%,44%{fill-opacity:0}45%,62%{fill-opacity:1;filter:drop-shadow(0 0 5px #ff4b3a)}63%,100%{fill-opacity:0}}
@keyframes streak{0%{transform:translateX(40px);opacity:0}20%{opacity:.8}100%{transform:translateX(-120px);opacity:0}}
@keyframes kerb{to{stroke-dashoffset:-28}}
@keyframes lane{to{stroke-dashoffset:40}}
@keyframes shake{to{transform:translateY(-1px)}}
.f1-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:17px}
.f1-grid > .wide,.cards > .wide-tile{grid-column:1 / -1}
.gen-yaml{width:100%;max-height:360px;overflow:auto;margin:6px 0 0;padding:14px 16px;border-radius:16px;background:var(--concave);box-shadow:var(--sunken-sm);font:12px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ink);white-space:pre;user-select:text}
.mini.arm{outline:2px dashed var(--accent);outline-offset:2px}
.tab-toggles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;width:100%}
.tab-toggles .toggle{margin-right:0;width:38px;height:38px}
.tab-toggles .f1-row.done{opacity:.6}
@media(max-width:700px){.tab-toggles{grid-template-columns:1fr}}
.f1-grid .tile{justify-content:flex-start;min-height:0}
.f1-grid .card-body{justify-content:flex-start;gap:7px}
.f1-row{display:flex;align-items:center;gap:12px;width:100%;padding:9px 12px;border-radius:15px;background:var(--convex);border:1px solid var(--edge);box-shadow:var(--raised-xs);position:relative}
.f1-row svg{width:18px;height:18px;color:var(--muted);flex:none}
.f1-row > div{flex:1;min-width:0}
.f1-row b{display:block;font-size:13px;font-weight:550}
.f1-row small{display:block;color:var(--muted);font-size:11.5px}
.f1-row .t{text-align:right;font-variant-numeric:tabular-nums;font-weight:550;font-size:13px}
.f1-row.done{opacity:.5}
.f1-row.next{background:linear-gradient(90deg,var(--wash),transparent 70%),var(--convex)}
.f1-row.next svg,.f1-row.now svg{color:var(--accent)}
.f1-row.now{box-shadow:var(--raised-xs),inset 0 0 0 1px var(--hot)}
.podium{display:grid;grid-template-columns:1fr 1fr 1fr;align-items:end;gap:10px;width:100%;margin-top:6px}
.podium div{display:flex;flex-direction:column;align-items:center;gap:2px;text-align:center}
.podium b{font-size:20px;font-weight:500;letter-spacing:-.03em}
.podium small{font-size:11px;color:var(--muted)}
.podium em{font-style:normal;font-size:11px;color:var(--accent);font-variant-numeric:tabular-nums}
.podium span.step{display:grid;place-items:center;width:100%;border-radius:12px 12px 4px 4px;background:var(--concave);box-shadow:var(--sunken-sm);font-weight:600;color:var(--muted);margin-top:6px}
.podium .p1 span.step{height:74px;color:var(--accent)}.podium .p2 span.step{height:54px}.podium .p3 span.step{height:40px}
.std{display:grid;gap:7px;width:100%}
.std-row{display:grid;grid-template-columns:22px 44px 1fr 46px;align-items:center;gap:9px;font-size:13px}
.std-row .p{color:var(--muted);text-align:right;font-variant-numeric:tabular-nums}
.std-row .cd{font-weight:650;letter-spacing:.03em;border-left:3px solid var(--tc,var(--hot));padding-left:6px}
.std-row .n small{display:block;color:var(--muted);font-size:11px}
.std-row .bar{display:block;height:4px;border-radius:4px;background:color-mix(in srgb,var(--muted) 16%,transparent);margin-top:4px}
.std-row .bar i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,var(--hot),var(--accent))}
.std-row .pt{text-align:right;font-weight:550;font-variant-numeric:tabular-nums}
.track-about{display:grid;grid-template-columns:minmax(140px,220px) 1fr;gap:18px;align-items:center;width:100%}
.track-about img{width:100%;height:auto;filter:brightness(0) saturate(0) opacity(.75)}
.hearth[data-theme=dark] .track-about img{filter:none;opacity:.85}
.facts{display:grid;gap:9px}
.facts div small{display:block;color:var(--muted);font-size:11px}
.facts div b{font-weight:550}
.wins{display:flex;flex-wrap:wrap;gap:5px;margin-top:3px}
.wins span{font-size:11px;padding:2px 8px;border-radius:999px;background:var(--wash);color:var(--accent)}
.flag-ring{position:relative;display:grid;place-items:center;width:min(240px,100%);aspect-ratio:1;margin:0 auto}
.flag-ring svg{position:absolute;inset:0;width:100%;height:100%}
.flag-ring .r1{fill:none;stroke:var(--fc);stroke-width:10;stroke-dasharray:30 8;transform-origin:center;animation:orbit 12s linear infinite;filter:drop-shadow(0 0 6px var(--fc))}
.flag-ring .r0{fill:none;stroke:color-mix(in srgb,var(--muted) 25%,transparent);stroke-width:1}
.flag-ring div{text-align:center;max-width:62%}
.flag-ring small{display:block;color:var(--muted);font-size:11px}
.flag-ring b{display:block;font-size:20px;font-weight:500;letter-spacing:-.03em;color:var(--fc)}
.rc{display:grid;gap:6px;width:100%}
.rc div{display:flex;gap:9px;font-size:12px}
.rc time{color:var(--muted);font-variant-numeric:tabular-nums}
@media(max-width:950px){.f1-hero{grid-template-columns:1fr}.f1-copy{padding:24px 24px 0}.f1-grid{grid-template-columns:1fr}.track-about{grid-template-columns:1fr}}

/* ---------- Bins tab ---------- */
.bins-next{display:grid;grid-template-columns:auto 1fr;gap:26px;align-items:center;min-height:220px}
.bins-next .card-body{justify-content:center}
.bin-art{display:flex;align-items:flex-end;gap:10px;padding:6px 6px 0 10px}
.bin-art svg{width:86px;height:auto;overflow:visible;color:var(--ink)}
.bins-next .bin-art svg{animation:bob 3.2s ease-in-out infinite}
.bins-next .bin-art svg:nth-child(2){animation-delay:-1.1s}
.bins-next .bin-art svg:nth-child(3){animation-delay:-2.2s}
.bin-art .lid{transform-box:fill-box;transform-origin:100% 100%;transition:transform .5s cubic-bezier(.3,1.4,.5,1)}
.bins-next:hover .bin-art .lid{transform:rotate(-14deg)}
.bin-body{fill:var(--bin);fill-opacity:.85;stroke:currentColor}
.bin-dot{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:50%;flex:none;background:var(--bin);box-shadow:inset 0 -3px 6px #0004,0 0 0 2px color-mix(in srgb,var(--bin) 35%,transparent)}
.bin-dot svg{width:17px;height:17px;color:#fff}
.bin-dots{display:inline-flex;gap:4px}
.bin-type{color:var(--accent);font-weight:500}
.bin-tip{display:inline-flex;align-items:center;gap:7px;margin-top:10px;padding:7px 12px;border-radius:999px;background:var(--wash);color:var(--accent);font-size:12.5px;font-weight:500}
.bin-tip svg{width:15px;height:15px}
.bin-rows{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}
.bin-row{display:flex;align-items:center;gap:13px;min-height:72px;border-radius:18px;padding:10px 16px;background:var(--convex);border:1px solid var(--edge);box-shadow:var(--raised-sm);position:relative}
.bin-row.soon{background:linear-gradient(90deg,var(--wash),transparent 60%),var(--convex)}
.bin-row > div{flex:1;min-width:0}
.bin-row b{display:block;font-weight:550;font-size:13.5px}
.bin-row small{display:block;color:var(--muted);font-size:12px;margin-top:2px}
.bin-row .when{font-size:12.5px;font-weight:550;color:var(--accent);white-space:nowrap}
.bin-date{display:grid;place-items:center;width:46px;flex:none;line-height:1.05}
.bin-date b{font-size:21px;font-weight:450;letter-spacing:-.04em}
.bin-date small{font-size:11px;color:var(--muted);text-transform:uppercase;margin:0}
@keyframes bob{50%{transform:translateY(-4px)}}
@media(max-width:950px){.bin-rows{grid-template-columns:1fr}.bins-next{grid-template-columns:1fr}}

/* ---------- Heating tab ---------- */
.heat-top{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}
.heat-grid{display:grid;grid-template-columns:minmax(250px,.85fr) 1.7fr;gap:17px;align-items:start}
.boiler{justify-content:flex-start}
.boiler .card-body{justify-content:flex-start}
.boiler-art{width:100%;max-width:210px;height:auto;color:var(--symbol);margin:4px auto 2px;overflow:visible}
.boiler-art .flame{fill:transparent;stroke:var(--symbol);transform-box:fill-box;transform-origin:50% 100%}
.boiler.heating .boiler-art .flame{fill:var(--hot);stroke:var(--hot);animation:flame 1.1s ease-in-out infinite alternate;filter:drop-shadow(0 0 6px var(--hot))}
.boiler-art .flow{stroke-dasharray:4 7;opacity:.4}
.boiler.heating .boiler-art .flow{stroke:var(--hot);opacity:1;animation:current 1s linear infinite}
.boiler.heating .boiler-art .pump{animation:orbit 1.4s linear infinite;transform-box:fill-box;transform-origin:center}
@keyframes flame{to{transform:scale(1.1,.86)}}
.heat-rooms{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}
.heat-room{min-height:196px;justify-content:flex-start;padding-left:24px}
.heat-room .label small{font-weight:400;color:var(--muted);margin-left:4px}
.heat-room .heat-note{font-size:11.5px;color:var(--muted)}
.heat-room.flow .heat-note{color:var(--accent);font-weight:500}
.heat-room.wait .heat-note{color:var(--warn);font-weight:500}
.heat-room .floor{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--muted)}
.heat-room .floor.on{color:var(--accent)}
.heat-room .floor svg{width:14px;height:14px}
.heat-room::before{content:'';position:absolute;left:10px;top:20px;bottom:20px;width:3px;border-radius:3px;background:color-mix(in srgb,var(--muted) 22%,transparent)}
.heat-room.flow::before{background:linear-gradient(var(--hot),transparent 45%,var(--hot));background-size:100% 200%;animation:pipe 1.5s linear infinite;box-shadow:0 0 8px color-mix(in srgb,var(--hot) 60%,transparent)}
.heat-room.wait::before{background:var(--warn)}
@keyframes pipe{to{background-position:0 -200%}}
.heat-foot{display:grid;grid-template-columns:1fr 1.6fr 1fr;gap:17px;margin-top:17px}
.heat-foot .tile{min-height:130px;justify-content:flex-start}
.preset.arm{outline:2px dashed var(--accent);outline-offset:2px}
@media(max-width:950px){.heat-grid,.heat-foot{grid-template-columns:1fr}}
@media(max-width:600px){.heat-rooms{grid-template-columns:1fr}}

/* ---------- entering a room: tiles grow out of the sunken circle ---------- */
/* the same effect on every top-menu tab (.inner sections) */
.inner.enter :is(.room-banner,.status-banner,.weather-hero){animation:dimple .85s cubic-bezier(.2,.8,.25,1) both}
.inner.enter :is(.block-head,.heat-top,.page-title,.intro){animation:rise .5s ease both;animation-delay:calc(var(--i,0) * 55ms)}
.entity{position:relative}
.bin-row{position:relative}
.inner.enter :is(.entity,.tile,.hour,.day,.bin-row){--d:calc(var(--i,0) * 60ms + 100ms);animation:emerge .95s cubic-bezier(.45,.05,.2,1) backwards;animation-delay:var(--d)}
.inner.enter :is(.entity,.tile,.hour,.day,.bin-row)::before{content:'';position:absolute;left:50%;top:50%;width:50px;height:50px;margin:-25px;border-radius:50%;z-index:4;pointer-events:none;background:var(--concave);box-shadow:var(--sunken-sm),inset 0 0 0 1px color-mix(in srgb,var(--hot) 18%,transparent);animation:pit .95s cubic-bezier(.3,.7,.3,1) both;animation-delay:var(--d)}
.inner.enter :is(.entity,.tile,.hour,.day,.bin-row) > *{animation:emerge-in .5s ease-out backwards;animation-delay:calc(var(--d) + 520ms)}
.inner.enter .room-strip{animation:rise .5s .35s ease both}
@keyframes emerge{
  0%{clip-path:circle(0 at 50% 50%)}
  28%,46%{clip-path:circle(27px at 50% 50%)}
  100%{clip-path:circle(140% at 50% 50%)}
}
@keyframes pit{0%{transform:scale(0)}28%,46%{transform:scale(1);opacity:1}72%{transform:scale(2.6);opacity:0}100%{opacity:0}}
@keyframes emerge-in{from{opacity:0;transform:translateY(5px) scale(.96)}}
@keyframes dimple{from{clip-path:circle(0% at 50% 50%);box-shadow:var(--sunken)}to{clip-path:circle(150% at 50% 50%)}}

@keyframes float{50%{translate:0 -7px}}
@keyframes contact{50%{scale:.82;opacity:.6}}
@keyframes halo{50%{scale:1.07;opacity:.73}}
@keyframes glow{50%{filter:brightness(1.12)}}
@keyframes orbit{to{transform:rotate(360deg)}}
@keyframes ink{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes reveal{to{opacity:1;transform:scale(1) translateX(0)}}
@keyframes wave{0%,12%{opacity:.25;transform:scale(.8)}50%{opacity:.9}100%{opacity:.13;transform:scale(1.13)}}
@keyframes current{to{stroke-dashoffset:-24}}
@keyframes shrink{from{transform:scaleX(1)}to{transform:scaleX(0)}}
@keyframes room-glow{50%{opacity:.45}}
@keyframes rise{from{transform:translateY(6px);opacity:0}}
@keyframes ignite{to{transform:scale(70);opacity:0}}

@media(max-width:950px){.entity-grid,.overview,.cards{grid-template-columns:repeat(2,minmax(0,1fr))}.connection{display:none}.nav button{padding-inline:11px}}
@media(max-width:480px){.cards{grid-template-columns:1fr}.nav{overflow-x:auto;scrollbar-width:none}.nav button{flex:none!important}}
@media(max-width:730px){.rooms{grid-template-columns:repeat(2,minmax(0,1fr))}.activity{grid-template-columns:1fr}.stage{min-height:300px}.orb-zone{min-height:298px}.stage-copy{padding-left:24px}.stage-foot{left:24px}.clock{font-size:clamp(54px,12vw,78px)}}
@media(max-width:480px){
  .hearth{padding-inline:13px}.top{flex-wrap:wrap;gap:0;padding:10px 0 6px;min-height:0;margin-bottom:12px}.top-right{order:1}.nav{order:2;width:100%;margin-top:8px}.nav button{flex:1;padding-inline:8px}
  .stage{border-radius:22px;grid-template-columns:1fr 112px;min-height:0}.orb-zone{min-height:132px;margin-right:4px}.stage-copy{padding:14px 0 14px 15px}.orb-zone .clock{font-size:15px}.orb-zone .clock[data-plan]::before{display:none}.stage-foot{display:none!important}.orbit{opacity:.45}.date{font-size:9px;gap:5px;letter-spacing:.07em}.date::before{width:10px}
  .stage-copy:not(.is-event) .headline{font-size:20px}.headline{font-size:clamp(22px,6vw,30px)}#summary{gap:5px;margin-top:9px}.state-chip{padding:3px 7px;font-size:10px}.state-chip svg{width:11px;height:11px}
  .stage-foot{left:14px;right:11px;min-height:36px;font-size:10px}.stage-foot button{min-height:27px;font-size:10px;padding:4px 9px}.weather svg{width:12px;height:12px}
  .orb{width:64px}.orbit,.orbit-halo{width:150px}.pr{width:167px}.orb-caption{display:none}.orb-contact{top:76%;width:52px;height:10px}.scene{inset:6% -6%}.stage[data-awake=true] .orb{--orb-x:-60%;--orb-y:55%;--orb-size:.4}.stage-copy.is-event .headline{font-size:22px;margin-top:6px}
  .presets{flex-wrap:nowrap;overflow-x:auto;gap:8px;margin:10px -13px 0;padding:6px 13px 12px;scrollbar-width:none}.presets::-webkit-scrollbar{display:none}.preset{flex:none}.preset{padding:8px 12px 8px 10px;font-size:12.5px;border-radius:14px}.preset svg{width:15px;height:15px}
  .overview,.rooms{gap:12px}.tile{border-radius:19px;padding:12px 12px 14px}.overview .tile{min-height:178px}.label{font-size:12px}.label svg{width:24px;height:24px;padding:4px}.arrow{top:9px;right:9px;width:24px;height:24px}.arrow svg{width:11px;height:11px}
  .dial{width:84px;height:72px}.dial .mid{inset:21px 0 auto}.dial .mid b{font-size:19px}.dial .mid span{font-size:9px}.round{width:30px;height:30px;font-size:15px}.climate-row{gap:0}
  .section-head h2{font-size:24px}.room{min-height:104px}.bulb{top:6px;right:6px;width:42px;height:42px}.bulb::after{content:'';position:absolute;inset:-1px;border-radius:50%}.stage[data-awake=true] .close-x{display:grid}.room .label{max-width:calc(100% - 46px)}.room .tile-art{width:88px;height:65px}.entity-grid{grid-template-columns:1fr}.room-banner{padding:14px 110px 14px 16px}.room-banner .tile-art{width:125px;height:100px;right:0}}
/* phones: the same ring chart, full width, with the greeting, date and readout bent round the orb */
@media(max-width:730px){
  .stage[data-ring]:not([data-awake=true]){grid-template-columns:1fr;min-height:0}
  .stage[data-ring]:not([data-awake=true]) .stage-copy{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);padding:0}
  .stage[data-ring]:not([data-awake=true]) .orb-zone{grid-column:1/-1;margin:0;min-height:min(104vw,430px)}
  .stage[data-ring]:not([data-awake=true]) .stage-foot,.stage[data-ring]:not([data-awake=true]) .orb-caption{display:none}
  .stage[data-ring] .orbit,.stage[data-ring] .orbit-halo{width:min(86vw,386px)}
  .stage[data-ring] .pr{width:min(95.6vw,429px)}
  .stage[data-ring] .orb{width:clamp(84px,24vw,118px)}
  .stage[data-ring] .orb-wx{width:clamp(84px,24vw,118px)}
  .stage[data-ring] .orb-zone .clock{font-size:clamp(20px,6.4vw,27px)}
  .stage[data-ring] .orb-zone .clock[data-plan]::before{display:block;font-size:8px}
  .stage[data-ring] .pr-t{font-size:12.5px}.stage[data-ring] .pr-t.sub{font-size:11.5px}.stage[data-ring] .pr-t.hd{font-size:16px}.stage[data-ring] .pr-hr{font-size:13px}
}
/* phones: the menu floats at the bottom, and the page keeps room below its last card so nothing sits under it */
@media(max-width:730px){
  .top .nav{position:fixed;z-index:15;left:50%;bottom:calc(12px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);width:max-content;max-width:calc(100vw - 24px);margin:0;padding:5px;background:color-mix(in srgb,var(--base) 78%,transparent);-webkit-backdrop-filter:blur(18px) saturate(1.4);backdrop-filter:blur(18px) saturate(1.4);border:1px solid color-mix(in srgb,var(--ink) 12%,transparent);box-shadow:0 10px 30px #0003;-webkit-mask-image:none;mask-image:none;transition:transform .28s cubic-bezier(.2,.7,.2,1)}
  .top .nav button{min-height:44px;padding-inline:15px;color:var(--ink)}.top .nav[data-away]:not(:focus-within){transform:translate(-50%,calc(100% + 40px + env(safe-area-inset-bottom,0px)))}
  .hearth{padding-bottom:calc(100px + env(safe-area-inset-bottom,0px))}.toast{bottom:calc(84px + env(safe-area-inset-bottom,0px))}
}
@media(prefers-reduced-transparency:reduce){.top .nav{background:var(--base)}}
/* room to breathe on every tab but Home: one spacing scale, text of 12px and up, buttons of 40px and up */
.inner .intro{margin-bottom:20px}#settings>.page-title{margin-bottom:20px}#energy .ax-esub{margin:18px 0 0}#energy .ax-ehead~.intro{margin-top:18px}.inner .date::before{display:none}
.inner :is(.cards,.entity-grid,.ax-stats,.ax-today,.ax-al-list){gap:16px}.inner .tile{padding:18px 18px 20px;border-radius:22px}.inner .card-body{gap:12px}
.inner .note-line{font-size:13px;line-height:1.55;max-width:62ch}.inner :is(.card-body small,.bin-date small,.modes .preset small,.f1-row small,.note-line code){font-size:12px}
.inner .label{font-size:13.5px}.inner .state-chip{font-size:12px;padding:6px 11px}.inner .chips{gap:10px}
.inner .device-rows{gap:10px}.inner .device-rows div{font-size:13px;padding-bottom:9px}.inner .device-actions{gap:10px}.inner .mini{min-height:40px;padding:0 15px;font-size:13px}
.inner .climate-row{gap:10px;justify-content:center}.inner .round{width:44px;height:44px;font-size:18px}.inner .dial{width:118px;height:100px}.inner .dial .mid{inset:31px 0 auto}.inner .dial .mid b{font-size:26px}.inner .dial .mid span{font-size:12px}
.inner .tab-toggles{gap:12px}.inner .f1-row{padding:12px 14px}.inner .tab-toggles .toggle{width:44px;height:44px}
.inner .ax-stat{padding:14px 16px;gap:6px}.inner .ax-stat :is(span,small,em){font-size:12px}.inner .ax-al-x{width:40px;height:40px;top:4px;right:4px}.inner .ax-al>div{padding-right:34px}
.inner .ax-chips{gap:8px;margin:10px 0 0}.inner .ax-chip{font-size:12px;padding:5px 10px}.inner .ax-row>summary{padding:18px;gap:8px 12px}.inner .ax-rh{gap:8px}
.inner #pl{gap:18px}.inner .pl-pills{gap:10px}.inner .pl-pill{min-height:40px;padding:0 16px}.inner .pl-legend{gap:10px}.inner .pl-lg{min-height:40px;padding:0 14px;font-size:12px}.inner .pl-sh{font-size:12px}.inner .ax-plan-foot{margin:4px 0 20px}.inner .ax-eview button{min-height:40px}
.inner .cv{gap:18px}.inner .cv-card{padding:20px}.inner .cv-hero{padding:22px}.inner .cv-kpi{padding:16px 18px 0;gap:4px}.inner .cv-kpi .cv-spark{width:calc(100% + 36px);margin:0 -18px}.inner .cv-kpis{gap:16px}.inner :is(.cv-card>p,.cv-h p){font-size:12.5px;margin:4px 0 14px;line-height:1.5}.inner :is(.cv-kpi span,.cv-kpi small,.cv-key,.cv-legend span,.cv-mini span,.cv-foot){font-size:12px}
.inner .vh-grid{gap:12px}.inner .vh-t{padding:12px 14px;gap:3px}.inner :is(.vh-t small,.vh-t span,.vh-age){font-size:12px}.inner .cv-card>.vh-advice{margin:18px 0 0;font-size:13.5px}.inner .vh-chips{gap:10px;margin-top:16px}.inner .vh-chip{font-size:12.5px;padding:7px 12px}
.inner .evt{gap:18px}.inner .evt-row{gap:10px}.inner .evt-chip{min-height:40px;padding:0 16px}
.inner .care-mini{display:grid;grid-template-columns:repeat(auto-fit,minmax(112px,1fr));gap:16px;margin-top:18px}.inner .care-mini div{display:grid;gap:3px;align-content:start;min-width:0}.inner .care-mini span{font-size:12px;line-height:1.35}.inner .care-mini b{font-size:15px}.inner .bt-pack{padding:16px}.inner .bt-pack .care-mini{grid-template-columns:repeat(auto-fit,minmax(76px,1fr));gap:14px 12px;margin-top:14px}.inner .bt-packs{gap:14px;margin-top:20px}
.inner .care-top{gap:18px}.inner .care-adv{gap:12px;margin-top:18px;line-height:1.5}.inner .care-ai{margin-top:18px}.inner .care-ai button{min-height:40px;padding:0 16px;font-size:13px}.inner .care-pick{margin-top:16px;font-size:12.5px}.inner .care-pick select{min-height:40px;font-size:14px;padding:0 10px}.inner .ol-key{font-size:12px;margin-top:8px}.inner .cv-card>.ol-text{margin:8px 0 0}.inner .bt>.care-mini{grid-template-columns:repeat(3,minmax(0,1fr))}.inner .ol-chart{margin-top:18px}.inner .ol-note{font-size:12px!important}.inner .ol-setup{font-size:13px;margin-top:16px}.inner .ol-setup summary{min-height:40px;display:flex;align-items:center}.inner .ol-setup summary::before{content:'›';margin-right:8px;font-size:18px;transition:transform .2s}.inner .ol-setup[open] summary::before{transform:rotate(90deg)}.inner .ol-setup label{gap:6px;margin-top:14px}
@media(max-width:730px){.inner .cards{grid-template-columns:1fr}.inner .cards .tile{min-height:0}.inner .wx-stats{gap:14px}.inner .cv-kpis{gap:14px}.inner .wx-stats .tile{padding:16px}.inner .wx-stats .compass{width:34px;height:34px}}
.inner .date{font-size:12px}
@media(max-width:560px){.inner .cv-lmarks{height:auto;display:flex;justify-content:space-between;gap:10px;font-size:12px;margin-top:10px}.inner .cv-lmarks span{position:static;transform:none!important}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}.scene svg{opacity:1;transform:none}.scene .beam,.room-banner .drawing{stroke-dashoffset:0}.signal-progress{display:none}}
/* Calm layer, Home only: flat surfaces, two weights, four text sizes, no decorative motion. */
#home .orbit,#home .orbit-halo,#home .orb-contact{display:none}
#home .stage{background:none;box-shadow:none}
#home .stage::before{display:none}
#home .stage:not([data-awake=true]) .orb{animation:none;background:var(--base);border:1px solid var(--edge);box-shadow:none}
#home .orb-zone .clock{text-shadow:none;font-weight:600;color:var(--ink)}
#home .orb-zone .clock *{color:var(--ink)}
#home .orb-zone .clock[data-plan]::before{font-size:11px;letter-spacing:.08em;opacity:1;color:var(--muted)}
#home .pr-t{font-size:13px;font-weight:600}
#home .pr-t.sub{font-size:11px;font-weight:400}
#home .pr-t.hd{font-size:17px}
#home .pr-hr{font-size:12px}
#home .pl-sunb{filter:none}
#home .chores .preset{box-shadow:none;border:1px solid var(--edge);background:transparent}
#home .stage:not([data-awake=true]) .orb::before,#home .stage:not([data-awake=true]) .orb::after{display:none}
#home .orb-wx,#home .orb-wx *:not(svg,path,circle,line){color:var(--ink);text-shadow:none}
#home .section-head h2{font-size:20px;font-weight:600}
#home .ch-goal{font-size:14px}
#home .ch-goal span{display:flex;align-items:center;gap:8px}
#home .ch-goal svg{width:16px;height:16px;flex:none;color:#E9A800}
#home .ch-list small{font-size:12px}
#home .chores .preset[aria-pressed=true]{background:color-mix(in srgb,#2E9E6B 10%,transparent);border-color:#2E9E6B;color:var(--ink)}
.sw{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.sw li{display:grid;grid-template-columns:3.2em 1fr 6.4em;align-items:center;gap:12px;font-size:14px}
.sw i{position:relative;display:block;height:10px;border-radius:5px;background:color-mix(in srgb,var(--muted) 18%,transparent)}
.sw b{display:block;height:100%;border-radius:5px;background:#E9A800}
.sw u{position:absolute;top:-3px;width:2px;height:16px;margin-left:-1px;background:var(--ink)}
.sw em{font-style:normal;font-weight:600;text-align:right}
.sw em small{display:block;font-weight:400;font-size:11px;color:var(--muted)}
.sw-note{margin:12px 0 0;font-size:13px;color:var(--muted)}
/* ---- the neon spaniel beside the orb ---- */
.home-row{display:grid;grid-template-columns:minmax(0,1fr) 232px;gap:14px;align-items:stretch}.home-row>.stage{min-width:0}
.pet{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:18px 14px;border:1px solid #00F0FF55;border-radius:28px;background:radial-gradient(ellipse at 50% 35%,#2a1150,#0a0820 70%);box-shadow:0 0 22px #00f0ff26,inset 0 0 26px #ff2bd61f;color:#EAF7FF;font:inherit;cursor:pointer;overflow:hidden;min-height:170px}
.pet:focus-visible{outline:2px solid #00F0FF;outline-offset:3px}
.pet .dog,.pet .runner{display:block;width:100%;max-width:190px;height:auto;overflow:visible;filter:drop-shadow(0 0 5px #ff2bd699) drop-shadow(0 0 12px #00f0ff55)}
.pet .runner{display:none;max-width:210px}.pet[data-run] .runner{display:block}.pet[data-run] .dog{display:none}
.pet-say{font-size:12.5px;line-height:1.35;text-align:center;color:#CFF9FF;text-shadow:0 0 8px #00f0ff88}
.run-body{fill:url(#runCoat)}.run-chest{fill:#FFF3D6}.run-belly,.run-ear path:first-child{fill:url(#runEar)}.run-tail{fill:#E03BFF}.run-ear path:first-child{stroke:#FF9DF0;stroke-width:1.5}.run-leg path{fill:none;stroke:#FF8A1F;stroke-width:10;stroke-linecap:round}.run-leg .run-thigh{stroke-width:16}.run-paw{fill:#FFF3D6}.run-leg.far path{stroke:#B94A00}.run-leg.far .run-paw{fill:#D9B98C}.run-dark{fill:#14071F}.run-mouth{fill:none;stroke:#14071F;stroke-width:2.4;stroke-linecap:round}.run-collar{fill:none;stroke:hsl(var(--orb-hue) 100% 52%);stroke-width:6;stroke-linecap:round}.run-wind,.run-ground{fill:none;stroke:#00F0FF;stroke-width:2.5;stroke-linecap:round}.run-wind{opacity:.6}.run-ground{stroke-dasharray:18 14}
.dog-skull,.dog-body{fill:url(#dogCoat)}.dog-paw{fill:#FF8A1F;stroke:#C94F00;stroke-width:1.5}.dog-toe{stroke:#7A2A00;stroke-width:2;stroke-linecap:round}.dog-blaze,.dog-chest{fill:#FFF3D6}.dog-tuft,.ear-fill,.dog-tail{fill:url(#dogEar)}.ear-fill{stroke:#FF9DF0;stroke-width:1.6}.dog-tail{fill:#E03BFF;transform-box:view-box;transform-origin:142px 200px}
.dog-curl{fill:none;stroke:#FFC2F6;stroke-width:2;stroke-linecap:round;opacity:.65}.dog-ear{transform-box:view-box;transform-origin:62px 52px;transition:transform .5s}
.dog-eye,.dog-nose{fill:#14071F}.dog-iris{fill:#00D9FF}.dog-shine{fill:#fff}.dog-gloss{fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;opacity:.55}.dog-freckle{stroke:#D98A5A;stroke-width:2.4;stroke-linecap:round}.dog-look{transform:translate(var(--lx,0px),var(--ly,0px));transition:transform .18s ease-out}.dog-lid{fill:#FF9A35;display:none}.dog-line{fill:none;stroke:#14071F;stroke-width:3.4;stroke-linecap:round;stroke-linejoin:round}
.dog-tongue,.run-tongue{fill:#FF5C8A}.dog-collar{fill:hsl(var(--orb-hue) 100% 52%)}.dog-tag{fill:#FFE14D;stroke:#B98A22;stroke-width:1.5}.dog-zzz{fill:#00F0FF;font:600 20px system-ui;display:none}.dog-head{transform-box:view-box;transform-origin:100px 130px;transition:transform .4s}
.dog .e-happy,.dog .e-sleep,.dog .dog-brow,.dog .m-pant,.dog .m-flat,.dog .m-sad{display:none}
.pet[data-persona=thriving] .dog .e-open,.pet[data-persona=night] .dog .e-open{display:none}
.pet[data-persona=thriving] .dog .e-happy,.pet[data-persona=night] .dog .e-sleep{display:inline}
.pet[data-persona=thriving] .dog .m-pant,.pet[data-persona=happy] .dog .m-pant,.pet:hover .dog .m-pant{display:inline}
.pet[data-persona=thriving] .dog .m-smile,.pet[data-persona=happy] .dog .m-smile,.pet:hover .dog .m-smile{display:none}
.pet[data-persona=tired] .dog .dog-lid{display:inline}.pet[data-persona=tired] .dog .m-flat,.pet[data-persona=worried] .dog .m-sad,.pet[data-persona=worried] .dog .dog-brow{display:inline}
.pet[data-persona=tired] .dog .m-smile,.pet[data-persona=worried] .dog .m-smile{display:none}
.pet[data-persona=tired] .dog .dog-ear{transform:translateY(4px)}.pet[data-persona=worried] .dog .dog-ear{transform:translateY(6px) rotate(-1deg)}
.pet[data-persona=night] .dog .dog-zzz{display:inline}
.pet[data-mood=alert] .dog .dog-ear{transform:rotate(11deg)}.pet[data-mood=alert] .dog .dog-brow{display:inline}
@media(prefers-reduced-motion:no-preference){.dog .e-open{transform-box:fill-box;transform-origin:center;animation:dog-blink 5.5s infinite}.pet[data-persona=thriving] .dog .dog-head,.pet[data-persona=happy] .dog .m-pant{animation:dog-pant 1.4s ease-in-out infinite}.pet:hover .dog-ear{transform:rotate(9deg)}}
@keyframes dog-blink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.08)}}@keyframes dog-pant{50%{transform:translateY(1.6px)}}
@media(prefers-reduced-motion:no-preference){.pet[data-run] .run-all{animation:run-bob .46s ease-in-out infinite;transform-origin:120px 90px}.pet[data-run] .runner{animation:run-in .7s ease-out}.run-leg,.run-shin,.run-tail,.run-ear,.run-tongue,.run-all{transform-box:view-box}.run-leg.hind{animation:leg-hind .46s ease-in-out infinite}.run-leg.fore{animation:leg-fore .46s ease-in-out infinite}.hind .run-shin{animation:shin-hind .46s ease-in-out infinite}.fore .run-shin{animation:shin-fore .46s ease-in-out infinite}.run-leg.far,.far .run-shin{animation-delay:-.07s}.run-ear{animation:run-flap .46s ease-in-out infinite}.run-tail,.run-tongue{animation:run-wag .23s ease-in-out infinite alternate}.run-ground{animation:run-ground .32s linear infinite}.run-wind{stroke-dasharray:14 10;animation:run-ground .3s linear infinite}
.dog-tail{animation:dog-wag 1.6s ease-in-out infinite}.pet:hover .dog-tail,.pet[data-persona=thriving] .dog-tail,.pet[data-persona=happy] .dog-tail{animation-duration:.45s}.pet[data-persona=night] .dog-tail,.pet[data-persona=worried] .dog-tail{animation:none}.dog-body{transform-box:view-box;transform-origin:100px 222px;animation:dog-breathe 3.6s ease-in-out infinite}.pet:hover .dog-head{transform:rotate(-7deg)}}
@keyframes run-bob{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-9px) rotate(3deg)}}@keyframes run-in{from{transform:translateX(-120%)}}@keyframes leg-hind{0%,100%{transform:rotate(48deg)}50%{transform:rotate(-38deg)}}@keyframes leg-fore{0%,100%{transform:rotate(-52deg)}50%{transform:rotate(36deg)}}@keyframes shin-hind{0%,100%{transform:rotate(12deg)}50%{transform:rotate(-14deg)}75%{transform:rotate(42deg)}}@keyframes shin-fore{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(22deg)}75%{transform:rotate(64deg)}}@keyframes run-flap{0%,100%{transform:rotate(4deg)}50%{transform:rotate(34deg)}}@keyframes run-wag{from{transform:rotate(-8deg)}to{transform:rotate(12deg)}}@keyframes run-ground{to{stroke-dashoffset:32}}@keyframes dog-wag{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(13deg)}}@keyframes dog-breathe{50%{transform:scaleY(1.018)}}
.ring-card{--t-cheap:#2E9E6B;--t-mid:#98A2B5;--t-dear:#E5604D;position:relative;width:min(100%,480px);aspect-ratio:1;margin:0 auto 18px}.ring-card[hidden]{display:none}.ring-card .pr{position:absolute;inset:0;width:100%;height:100%}.ring-card .clock{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);margin:0;font-size:clamp(30px,9vw,46px);font-weight:600;color:var(--ink);pointer-events:none}.ring-card .clock[data-plan]::before{content:attr(data-plan);display:block;text-align:center;font-size:10px;letter-spacing:.2em;color:var(--muted)}
@media(max-width:730px){.home-row{grid-template-columns:1fr}.pet{flex-direction:row;min-height:116px;padding:10px 16px}.pet .dog{width:118px;flex:none}.pet .runner{width:180px;flex:none}.ring-card .pr-t{font-size:12.5px}.ring-card .pr-hr{font-size:13px}}
`;

const glyphs = {
  price:'M12 4v16 M16 7.5c-1-1.2-2.4-1.7-4-1.7-2.2 0-3.8 1.1-3.8 2.9 0 4 8 2.3 8 6.4 0 1.9-1.8 3-4.2 3-1.8 0-3.4-.6-4.4-2',
  batt:'M4 8h13a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z M21 11v2 M6.5 11v2 M10 11v2 M13.5 11v2',
  wifi:'M2 9a15 15 0 0 1 20 0 M5 12.5a10.5 10.5 0 0 1 14 0 M8.5 16a5.5 5.5 0 0 1 7 0 M12 19.5h.01',
  calendar:'M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5', check:'M4 7h2 M4 12h2 M4 17h2 M9 7h11 M9 12h11 M9 17h7',
  car:'M3 16v-3l2-5a2 2 0 0 1 1.9-1.3h10.2A2 2 0 0 1 19 8l2 5v3H3z M3 16v2h3v-2 M18 16v2h3v-2 M6.5 13h.01 M17.5 13h.01',
  home:'M3 11 12 3l9 8v9H3z M9 20v-6h6v6', rooms:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  light:'M8 16c0-2-3-3-3-7a7 7 0 0 1 14 0c0 4-3 5-3 7 M8 17h8 M9 21h6', thermo:'M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z M12 10v7',
  bolt:'m13 2-9 12h7l-1 8 10-12h-8z', shield:'M12 3 20 6v6c0 5-4 8-8 10-4-2-8-5-8-10V6z M9 12l2 2 4-4',
  sofa:'M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3 M5 11a2 2 0 0 0-3 2v5h20v-5a2 2 0 0 0-4 0v2H6v-2a2 2 0 0 0-1-2 M5 18v2m14-2v2',
  kitchen:'M4 3v7a3 3 0 0 0 6 0V3 M7 3v18 M17 3c-2 2-3 6-3 10h4V3z M18 13v8', bed:'M3 6v14m18-7v7 M3 13h18v5H3 M6 13V9h5v4 M11 9h7a3 3 0 0 1 3 3v1',
  bath:'M3 12h18v3a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z M5 12V5a2 2 0 0 1 4 0 M7 19l-1 2m11-2 1 2', wash:'M4 3h16v18H4z M4 8h16 M7 5.5h1m3 0h1 M16 14.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  door:'M3 21h18 M6 21V4h12v17 M10 13h1', weather:'M5 17a4 4 0 1 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6z',
  moon:'M20 15A8.5 8.5 0 0 1 9 4a8.5 8.5 0 1 0 11 11z', sun:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M12 2v2m0 16v2M2 12h2m16 0h2 M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  power:'M12 2v9 M7 5a8 8 0 1 0 10 0', arrow:'M5 12h14m-6-6 6 6-6 6', sensor:'M3 12h4l3-7 4 14 3-7h4', device:'M4 5h16v12H4z M8 21h8m-4-4v4',
  fan:'M12 12c-6 0-8-5-4-7 3-1 5 2 4 7 4-4 9-3 8 1-1 4-5 3-8-1-1 6-5 8-7 4-1-3 2-5 7-4z', water:'M12 3c2 4 6 7 6 12a6 6 0 0 1-12 0c0-5 4-8 6-12z',
  bell:'M4 18h16l-2-4V9a6 6 0 0 0-12 0v5z M10 21h4', spark:'M12 3v4m0 10v4M3 12h4m10 0h4 M6 6l2.5 2.5m7 7L18 18M6 18l2.5-2.5m7-7L18 6',
  tree:'M12 3 6 10h3l-5 6h16l-5-6h3z M12 16v5', sunrise:'M3 18h18 M7 18a5 5 0 0 1 10 0 M12 4v4 M5 9l2 2m12-2-2 2',
  settings:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15l1.6 1.2-2 3.5-1.9-.8a7 7 0 0 1-1.6.9L15.2 22h-4l-.3-2.2a7 7 0 0 1-1.6-.9l-1.9.8-2-3.5L7 15a7 7 0 0 1 0-1.9L5.4 12l2-3.5 1.9.8a7 7 0 0 1 1.6-.9L11.2 6h4l.3 2.2a7 7 0 0 1 1.6.9l1.9-.8 2 3.5-1.6 1.2a7 7 0 0 1 0 2z',
  fire:'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1 1 2 2 3 4 0-3 0-5 0-7z',
  flag:'M5 21V3.5 M5 4h14v9H5 M5 4h3.5v3H5zM12 4h3.5v3H12zM8.5 7H12v3H8.5zM15.5 7H19v3h-3.5zM5 10h3.5v3H5zM12 10h3.5v3H12z', trophy:'M8 4h8v5a4 4 0 0 1-8 0z M8 6H5a3 3 0 0 0 3 4 M16 6h3a3 3 0 0 1-3 4 M12 13v4 M8 21h8 M9 17h6v4H9z',
  bin:'M6.6 8h10.8l-1 11.9a1.8 1.8 0 0 1-1.8 1.6H9.4a1.8 1.8 0 0 1-1.8-1.6z M4.6 8h14.8 M9.6 8V5.6c0-.7.5-1.2 1.2-1.2h2.4c.7 0 1.2.5 1.2 1.2V8 M10.4 11.4v6.4M13.6 11.4v6.4',
  rain:'M5 13a4 4 0 1 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6z M8 16l-1 4m5-4-1 4m5-4-1 4', snow:'M5 13a4 4 0 1 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6z M8 17.5h.01M12 19.5h.01M16 17.5h.01M10 21.5h.01M14 21.5h.01',
  storm:'M5 13a4 4 0 1 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6z M12 14l-2 4h4l-2 4', fog:'M4 8h16M3 12h18M5 16h14M7 20h10', wind:'M3 8h11a3 3 0 1 0-3-3 M3 12h16a3 3 0 1 1-3 3 M3 16h8',
  star:'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z',
  partly:'M8 3v1.5M3.5 5.5l1 1M2 10h1.5 M12.5 9.5A4 4 0 0 0 5 11.5 M9 20a4 4 0 1 1 1-8 5 5 0 0 1 9 2 3 3 0 0 1 0 6z', clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v5l3 2',
  film:'M4 5h16v14H4z M8 5v14m8-14v14 M4 9h4m8 0h4M4 15h4m8 0h4', out:'M14 4h5v16h-5 M10 8l-4 4 4 4 M6 12h10',
};
const art = {
  moon:'M98 12a34 34 0 1 0 30 50 28 28 0 1 1-30-50z M30 24h2 M22 46h2 M44 62h2 M132 18h2',
  sun:'M8 78h132 M50 78a24 24 0 0 1 48 0 M74 40V26 M48 50l-9-9 M100 50l9-9 M38 68H24 M124 68h-14 M10 78l22-26h30 M138 78l-18-26H96',
  price:'M10 80h128 M18 80V58h16v22 M44 80V42h16v38 M70 80V64h16v16 M96 80V30h16v50 M122 80V50h16v30 M14 30c22-16 44 12 66-4s34-14 54-8',
  battery:'M40 16h68a7 7 0 0 1 7 7v52a7 7 0 0 1-7 7H40a7 7 0 0 1-7-7V23a7 7 0 0 1 7-7z M62 9h24v7 M44 70h60 M44 58h60 M44 46h60 M78 24l-10 11h12l-10 11',
  car:'M6 70h136 M22 70v-9l12-21c3-5 8-8 14-8h46c6 0 11 3 15 8l13 14 13 3c4 1 6 4 6 8v5 M38 70a11 11 0 1 0 22 0 M102 70a11 11 0 1 0 22 0 M56 41h42 M128 36V22a6 6 0 0 1 12 0v22',
  light:'M12 81a61 61 0 0 1 117 0 M26 81a47 47 0 0 1 89 0 M41 81a31 31 0 0 1 60 0 M56 81a16 16 0 0 1 29 0',
  shield:'M16 69 72 38l59 32-57 31z M16 52l56-32 59 33-57 31z M16 35 72 3l59 33-57 31z',
  rooms:'M10 82V38h33V11h49v26h48v45 M43 38h49v44 M92 60h48 M10 62h33',
};
const roomArt = {
  sofa:['M8 79h132 M22 73V60h102v13 M27 58V43q0-9 9-9h74q9 0 9 9v15 M27 52h-8v20m100-20h8v20 M53 34v26m41-26v26 M87 29V9h36v20z M95 15h20 M95 21h17','M34 45h12v10H34z M55 45h15v10H55z'],
  kitchen:['M12 78h126 M19 72V37h107v35 M19 51h107 M42 52v19m32-19v19m27-19v19 M31 59h6m16 0h9m21 0h9 M20 29V12h48v17z M76 29V12h50v17z M70 38h27m-16-2v-8q0-5 6-5','M20 30h48v5H20z M77 30h49v5H77z'],
  bed:['M10 79h130 M20 72V44h15V30h75v14h15v28 M20 62h105 M20 69h105 M34 47h77l14 15H20z M40 45v-9h27v9m10 0v-9h27v9 M33 23V9h82v14 M74 10v12','M37 52h72l7 8H31z'],
  bath:['M15 78h126 M18 60h113m-106 0 4 11h91l5-11 M29 71v5m91-5v5 M30 58V31q0-8 9-8h8v7 M41 32h13 M41 37v5m5-5v8m6-8v5 M82 55V13h40v42 M82 42h40m-20-29v29','M85 16h34v23H85z'],
  wash:['M14 79h124 M27 72V19h42v53z M81 72V19h42v53z M27 31h42m12 0h42 M32 25h9m45 0h9 M63 51a15 15 0 1 1-30 0 15 15 0 0 1 30 0m54 0a15 15 0 1 1-30 0 15 15 0 0 1 30 0 M34 53q6-5 13 0t14 0m28 0q6-5 13 0t14 0','M41 50a7 7 0 1 0 14 0 7 7 0 1 0-14 0z'],
  door:['M10 79h130 M44 76V18h60v58 M55 76V24l40 6v46 M84 50h5 M31 17l42-13 43 13 M27 74h15m64 0h17 M16 64l12-12m92 0 12 12','M58 31l30 5v11l-30-2z'],
  tree:['M15 76h124 M31 74V41m-13 0 13-23 13 23z M60 74V30m-17 1 17-27 17 27z M107 74V46m-18 0 18-22 18 22z M37 61l16-7m68 8 10-4 M19 66l12 5','M69 60a6 6 0 1 0 12 0 6 6 0 1 0-12 0z'],
};
const signalScenes = `
  <svg class="scene-bell" viewBox="0 0 340 220"><g fill="none" stroke="currentColor"><circle class="bell-wave" cx="170" cy="108" r="92" stroke-width=".7" opacity=".33"/><circle class="bell-wave" cx="170" cy="108" r="74" stroke-width=".9" opacity=".56"/><circle cx="170" cy="108" r="58" stroke-width=".6" opacity=".65"/><path class="beam" pathLength="1" d="M138 128h64l-10-14V99a22 22 0 0 0-44 0v15z M160 139q10 13 20 0 M170 70v7" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/><path d="M50 108h18m204 0h18M170 11v11m0 172v13" opacity=".5"/></g><circle cx="246" cy="55" r="3.3" fill="currentColor"/></svg>
  <svg class="scene-laundry" viewBox="0 0 340 220"><g fill="none" stroke="currentColor"><path class="beam" pathLength="1" d="M101 187V34q0-10 10-10h118q10 0 10 10v153q0 10-10 10H111q-10 0-10-10z M101 53h138 M115 39h27 m58 0h25" stroke-width="1"/><circle cx="170" cy="110" r="47" stroke-width="1.4"/><circle cx="170" cy="110" r="37" stroke-width=".65" opacity=".5"/><g class="drum" opacity=".63"><path d="M141 121q14-19 29-8t29-9" stroke-width="1.1"/><path d="M141 128q16-17 29-7t29-10" stroke-width=".7" opacity=".65"/></g><path class="beam" pathLength="1" d="m157 171 8 8 18-18" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/><path d="M58 73h19m186 0h19m-224 74h19m186 0h19" opacity=".5"/></g></svg>
  <svg class="scene-energy" viewBox="0 0 340 220"><g fill="none" stroke="currentColor"><circle cx="170" cy="110" r="64" opacity=".55" stroke-width=".75"/><path class="beam" pathLength="1" d="m177 71-29 42h21l-6 35 32-48h-22z" stroke-width="1.5" stroke-linejoin="round"/><path class="current" d="M27 110h79m128 0h79M111 58l-20-21m138 21 20-21M111 162l-20 21m138-21 20 21" stroke-width=".8"/><circle cx="27" cy="110" r="4"/><circle cx="313" cy="110" r="4"/></g></svg>
  <svg class="scene-alert" viewBox="0 0 340 220"><g fill="none" stroke="currentColor"><circle class="bell-wave" cx="170" cy="108" r="94" stroke-width=".7"/><circle cx="170" cy="108" r="64" stroke-width=".7" opacity=".6"/><path class="beam" pathLength="1" d="m170 72 34 64h-68z M170 94v20" stroke-width="1.5" stroke-linejoin="round"/></g><circle cx="170" cy="125" r="1.9" fill="currentColor"/></svg>
  <svg class="scene-status" viewBox="0 0 340 220"><g fill="none" stroke="currentColor"><path class="beam" pathLength="1" d="m170 27 114 61v53l-114 56-114-56V88z M56 88l114 57 114-57 M170 145v52 M113 57l114 61v50 M227 57l-114 61v50 M56 113l114 57 114-57" stroke-width="1"/><path d="M170 15v11M38 141h17m230 0h17m-132 57v10" stroke-width=".7" opacity=".65"/></g><circle class="status-dot" cx="170" cy="145" r="4" fill="currentColor"/><circle class="status-dot" cx="227" cy="118" r="3" fill="currentColor"/></svg>`;
/* ---------- text: English. T() fills {name} placeholders. ---------- */
const T = (text, vars) => vars ? String(text).replace(/\{(\w+)\}/g,(m,k)=>k in vars ? String(vars[k]) : m) : text;
// English follows the browser's own English locale (date order, number style); Home Assistant sets the units.
const EN_LOC = (typeof navigator !== 'undefined' && (navigator.languages || [navigator.language]).find(l => /^en/i.test(l || ''))) || 'en';
const loc = () => EN_LOC;
const labels = {light:'Lights',switch:'Switches',climate:'Thermostats and AC',sensor:'Sensors',binary_sensor:'Binary sensors',weather:'Weather',media_player:'Media',cover:'Blinds and gates',fan:'Fans',vacuum:'Vacuums',camera:'Cameras',lock:'Locks',alarm_control_panel:'Alarms',automation:'Automations',script:'Scripts',scene:'Scenes',person:'People',device_tracker:'Location',update:'Updates',button:'Buttons',event:'Events',input_boolean:'Helper switches',number:'Numbers',select:'Selects',humidifier:'Humidifiers',water_heater:'Water heaters',calendar:'Calendars',timer:'Timers',sun:'Sun',counter:'Meters'};
const glyphFor = {light:'light',switch:'power',climate:'thermo',sensor:'sensor',binary_sensor:'sensor',weather:'weather',fan:'fan',lock:'door',cover:'door',camera:'shield',alarm_control_panel:'shield',automation:'bolt',event:'bell',input_boolean:'power',humidifier:'water',water_heater:'water',update:'arrow',button:'power',sun:'sun',scene:'spark'};
const stateLabels = {unavailable:'Unavailable',unknown:'Unknown',on:'On',off:'Off',heat:'Heat',cool:'Cool',heat_cool:'Heat/cool',auto:'Auto',idle:'Idle',heating:'Heating',cooling:'Cooling',dry:'Dry',fan_only:'Fan only',open:'Open',closed:'Closed',locked:'Locked',unlocked:'Unlocked',disarmed:'Disarmed',armed_home:'Armed home',armed_away:'Armed away',armed_night:'Armed night',triggered:'Alarm',playing:'Playing',paused:'Paused',home:'Home',not_home:'Away',cloudy:'Cloudy',partlycloudy:'Partly cloudy',rainy:'Rain',pouring:'Pouring',sunny:'Sunny','clear-night':'Clear night',snowy:'Snow',fog:'Fog',windy:'Windy',docked:'Docked',cleaning:'Cleaning',returning:'Returning',active:'Active',finished:'Finished',standby:'Standby',online:'Online',offline:'Offline',excellent:'Excellent',good:'Good',moderate:'Moderate',fair:'Moderate',poor:'Poor',very_poor:'Very poor',finish:'Finished',failed:'Error',running:'Running',printing:'Printing',prepare:'Preparing',pause:'Paused',ready:'Ready',recording:'Recording',streaming:'Live'};
const alarmShort = {disarmed:'Disarmed',armed_home:'Home',armed_away:'Away',armed_night:'Night',armed_vacation:'Vacation',armed_custom_bypass:'Armed',arming:'Arming',pending:'Pending',triggered:'Alarm!'};
const groups = {internet:{label:'Internet',glyph:'wifi'}, weather:{label:'Weather',glyph:'partly'}, solar:{label:'Solar',glyph:'sun'}, calendar:{label:'Calendar',glyph:'calendar'}, todo:{label:'To do',glyph:'check'}, lights:{label:'Lights',glyph:'light'}, climate:{label:'Climate',glyph:'thermo'}, energy:{label:'Energy',glyph:'bolt'}, security:{label:'Security',glyph:'shield'}};
const securityClasses = new Set(['door','window','opening','garage_door','lock','moisture','smoke','gas','carbon_monoxide','safety','tamper','motion','occupancy']);
const criticalClasses = new Set(['moisture','smoke','gas','carbon_monoxide','safety','tamper']);
const openingClasses = new Set(['door','window','opening','garage_door']);
const toggleDomains = new Set(['light','switch','fan','input_boolean']);
let number = new Intl.NumberFormat(EN_LOC,{maximumFractionDigits:1});
const collator = new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
/* Hearth's cocker spaniel. One drawing; the mood on the stage picks eyes and mouth, the collar takes the price colour. */
const SPANIEL = `<svg class="dog" viewBox="0 0 200 230" aria-hidden="true"><defs><linearGradient id="dogCoat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFB347"/><stop offset="1" stop-color="#FF6A00"/></linearGradient><linearGradient id="dogEar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF5CE1"/><stop offset="1" stop-color="#B400FF"/></linearGradient></defs>
<g class="dog-tail"><path d="M140 204c20 4 38-10 38-34-7 3-9 0-13 5-4-2-6 3-10 4-3 7-10 10-17 11z"/></g>
<path class="dog-body" d="M100 116c-30 4-42 38-46 72-4 24 12 34 46 34s50-10 46-34c-4-34-16-68-46-72z"/>
<path class="dog-chest" d="M100 134c-18 2-26 22-24 46l8-7 4 15 7-9 5 17 5-17 7 9 4-15 8 7c2-24-6-44-24-46z"/>
<path class="dog-paw" d="M76 172c-3 18-3 30-6 38-3 12 26 14 27 2 1-14-2-28-5-40z"/><path class="dog-toe" d="M78 212v6M87 212v6"/><g transform="matrix(-1 0 0 1 200 0)"><path class="dog-paw" d="M76 172c-3 18-3 30-6 38-3 12 26 14 27 2 1-14-2-28-5-40z"/><path class="dog-toe" d="M78 212v6M87 212v6"/></g>
<g class="dog-head">
<path class="dog-collar" d="M68 126q32 24 64 0l3 11q-35 25-70 0z"/><circle class="dog-tag" cx="100" cy="152" r="7"/>
<path class="dog-skull" d="M100 22c28 0 46 20 46 48 0 16-6 26-14 34-4 18-16 28-32 28s-28-10-32-28c-8-8-14-18-14-34 0-28 18-48 46-48z"/>
<path class="dog-blaze" d="M100 26c6 16 5 38 11 56 11 5 17 16 17 27 0 13-13 22-28 22s-28-9-28-22c0-11 6-22 17-27 6-18 5-40 11-56z"/>
<path class="dog-tuft" d="M80 31c-3-14 9-20 17-11 2-12 18-11 18 1 9-4 14 7 5 12-12-7-28-7-40-2z"/>
<g class="e-open"><circle class="dog-eye" cx="79" cy="76" r="10"/><circle class="dog-eye" cx="121" cy="76" r="10"/><g class="dog-look"><circle class="dog-iris" cx="79" cy="76" r="6.4"/><circle class="dog-iris" cx="121" cy="76" r="6.4"/><circle class="dog-eye" cx="79" cy="76" r="3.8"/><circle class="dog-eye" cx="121" cy="76" r="3.8"/><circle class="dog-shine" cx="82" cy="72" r="2.8"/><circle class="dog-shine" cx="124" cy="72" r="2.8"/></g><path class="dog-lid" d="M67 64h24v11q-12-4-24 0zM109 64h24v11q-12-4-24 0z"/></g>
<path class="e-happy dog-line" d="M69 79q10-13 20 0M111 79q10-13 20 0"/>
<path class="e-sleep dog-line" d="M69 75q10 9 20 0M111 75q10 9 20 0"/>
<path class="dog-brow dog-line" d="M68 62q9-3 18-9M132 62q-9-3-18-9"/>
<path class="dog-nose" d="M100 94c9 0 15 3 15 8 0 6-9 12-15 12s-15-6-15-12c0-5 6-8 15-8z"/><path class="dog-gloss" d="M93 99q6-3 12-1"/>
<path class="dog-freckle" d="M84 110h.1M80 115h.1M87 117h.1M116 110h.1M120 115h.1M113 117h.1"/>
<path class="m-smile dog-line" d="M100 114v5M84 117q8 9 16 2 8 7 16-2"/>
<g class="m-pant"><path class="dog-tongue" d="M90 121h20c1 14-2 23-10 23s-11-9-10-23z"/><path class="dog-line" d="M100 114v6M82 117q9 9 18 3 9 6 18-3M100 126v10"/></g>
<path class="m-flat dog-line" d="M100 114v7M89 122h22"/>
<path class="m-sad dog-line" d="M100 114v5M87 126q13-11 26 0"/>
<g transform="translate(-8 0)"><g class="dog-ear left"><path class="ear-fill" d="M64 48C46 42 30 58 26 82c-3 17-14 28-10 46 3 12 12 11 14 21 3 15 17 19 25 9 7-8 6-20 10-32 5-15 2-34 6-50 2-12 1-24-7-28z"/><path class="dog-curl" d="M42 66c-8 16-14 32-13 52M53 64c-6 24-4 44-11 80M61 84c-3 18-2 34-8 56"/></g></g><g transform="matrix(-1 0 0 1 208 0)"><g class="dog-ear right"><path class="ear-fill" d="M64 48C46 42 30 58 26 82c-3 17-14 28-10 46 3 12 12 11 14 21 3 15 17 19 25 9 7-8 6-20 10-32 5-15 2-34 6-50 2-12 1-24-7-28z"/><path class="dog-curl" d="M42 66c-8 16-14 32-13 52M53 64c-6 24-4 44-11 80M61 84c-3 18-2 34-8 56"/></g></g>
</g>
<g class="dog-zzz"><text x="150" y="34">z</text><text x="166" y="18">z</text></g>
</svg>`;
const RUNNER = `<svg class="runner" viewBox="0 0 240 150" aria-hidden="true"><defs><linearGradient id="runCoat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFB347"/><stop offset="1" stop-color="#FF6A00"/></linearGradient><linearGradient id="runEar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF5CE1"/><stop offset="1" stop-color="#B400FF"/></linearGradient></defs>
<path class="run-wind" d="M4 60h26M0 80h34M8 100h20"/>
<g class="run-all">
<g class="run-leg hind far" style="transform-origin:82px 88px"><path class="run-thigh" d="M82 88L76 110"/><g class="run-shin" style="transform-origin:76px 110px"><path d="M76 110L84 130"/><ellipse class="run-paw" cx="87" cy="132" rx="7.5" ry="4.5"/></g></g><g class="run-leg fore far" style="transform-origin:158px 88px"><path class="run-thigh" d="M158 88L162 110"/><g class="run-shin" style="transform-origin:162px 110px"><path d="M162 110L154 130"/><ellipse class="run-paw" cx="157" cy="132" rx="7.5" ry="4.5"/></g></g>
<path class="run-tail" style="transform-origin:66px 70px" d="M70 78C50 76 34 60 34 40c7 4 9 1 13 7 5-1 6 4 11 6 3 6 9 8 14 11z"/>
<path class="run-body" d="M58 78c2-20 28-25 54-21 24 3 36-3 44-15 6-10 18-14 26-12l14 30c-4 14-12 20-18 32-10 16-44 12-66 10-20 3-44 4-52-6-3-6-3-12-2-18z"/>
<path class="run-belly" d="M86 99q5 15 14 4 7 14 15 2 8 13 15 1 8 11 16-2-30-3-60-5z"/>
<path class="run-chest" d="M178 64c10 10 9 26-2 34-3-5-7-3-8-9-6-2-4-8-7-12 7-2 13-6 17-13z"/>
<g class="run-leg hind" style="transform-origin:74px 88px"><path class="run-thigh" d="M74 88L68 110"/><g class="run-shin" style="transform-origin:68px 110px"><path d="M68 110L76 130"/><ellipse class="run-paw" cx="79" cy="132" rx="7.5" ry="4.5"/></g></g><g class="run-leg fore" style="transform-origin:166px 88px"><path class="run-thigh" d="M166 88L170 110"/><g class="run-shin" style="transform-origin:170px 110px"><path d="M170 110L162 130"/><ellipse class="run-paw" cx="165" cy="132" rx="7.5" ry="4.5"/></g></g>
<path class="run-body" d="M166 42c0-14 10-24 23-24 12 0 20 8 23 18 10 2 19 7 19 14 0 9-12 15-26 15-22 0-39-6-39-23z"/>
<path class="run-chest" d="M206 41c12-2 25 4 25 10 0 8-12 14-25 14-8 0-13-4-13-10 0-7 6-13 13-14z"/>
<path class="run-tongue" style="transform-origin:212px 64px" d="M217 63c1 9-3 17-11 18-6-3-4-11-1-17z"/>
<path class="run-mouth" d="M226 58q-8 7-20 4"/><ellipse class="run-dark" cx="228" cy="47" rx="6" ry="5"/><circle class="run-dark" cx="203" cy="36" r="5"/><circle class="dog-shine" cx="205" cy="34" r="1.8"/>
<path class="run-collar" d="M164 56q10 14 26 16"/>
<g class="run-ear" style="transform-origin:184px 28px"><path d="M186 26c-16-4-30 10-36 28-3 10-12 14-9 25 3 9 13 9 19 4 6 2 10-5 14-11 9-8 18-32 12-46z"/><path class="dog-curl" d="M176 36c-10 10-16 22-21 38M184 40c-4 12-10 22-18 32"/></g>
</g>
<path class="run-ground" d="M10 143h220"/>
</svg>`;
const HEARTH_NEWS = [['0.48','Solar forecast self-tuning (Solcast/Helios/blend) and a forecast-vs-actual accuracy card.'],['0.47','Bins: a daily note from Hearth on landfill, recycling and cutting waste.'],['0.46','One settings hub for Hearth and Hearth, larger type, no per-widget gears; free-only OpenRouter models and AI fallback.'],['0.45','Settings hub with search; one house style across every screen.'],['0.44','Plan timeline, bill vs last month, 7/30-day history, phone layout, backups, big-load and gateway alerts, phone-approved EV charging.'],['0.43','Hearth: AI read of the home on the orb, ask-your-home chat.'],['0.42','Widget builder, energy-flow settings, energy alerts.']];
const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[key] || glyphs.device}"/></svg>`;
function drawing(key,room=false) {
  const design = room && roomArt[key];
  const accent = room ? design?.[1] && `<path class="room-glow" d="${design[1]}"/>` : '<circle class="active-mark" cx="116" cy="28" r="2.7"/>';
  return `<svg class="tile-art" viewBox="0 0 148 82" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">${room ? '<path class="architect" d="M8 78h132m-6-57h6m-3-3v6M13 27h7m-3.5-3.5v7"/>' : ''}${accent || ''}<path pathLength="1" class="drawing" d="${design?.[0] || art[key] || art.rooms}"/></svg>`;
}
const fold = value => String(value ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\u0142/g,'l');
const available = row => row && !['unknown','unavailable'].includes(row.state);
// stale: a sensor/binary_sensor that is still "available" but has not updated in a long time
// (generous 6h threshold so slow/daily sensors don't false-flag). SVG axis labels etc. never apply.
const STALE_MS = 6 * 36e5;
const stale = row => available(row) && ['sensor','binary_sensor'].includes(row?.domain) && row.lu && (Date.now() - Date.parse(row.lu)) > STALE_MS;
// number with a unit; the unit comes from HA attributes, so HTML characters are stripped
// (the result still goes through escapeHTML; this is an extra guard)
const format = (value, unit = '') => { const u = String(unit ?? '').replace(/[<>&"'`]/g,''); return value == null || value === '' || !Number.isFinite(Number(value)) ? '—' : `${number.format(Number(value))}${u ? (u === '°' ? '' : ' ') + u : ''}`; };
// Units follow Home Assistant's unit system (set in set hass): km/h and °C when metric, mph and °F otherwise.
let METRIC_LEN = true, METRIC_TEMP = true;
const windU = () => METRIC_LEN ? 'km/h' : 'mph';
const tempU = () => METRIC_TEMP ? '°C' : '°F';
const toKmh = (v, unit) => { if (v == null || !Number.isFinite(Number(v))) return null; const u = String(unit || '').toLowerCase(); const n = Number(v); const kmh = u.includes('m/s') ? n * 3.6 : u.includes('mph') ? n * 1.609344 : n; return METRIC_LEN ? kmh : kmh / 1.609344; };
const toC = (v, unit) => { if (v == null || !Number.isFinite(Number(v))) return null; const c = String(unit || '').toUpperCase().includes('F') ? (Number(v) - 32) * 5 / 9 : Number(v); return METRIC_TEMP ? c : c * 9 / 5 + 32; };
function roomIcon(name) {
  const plain = fold(name);
  const styles = [[/salon|living|lounge|family/,'sofa'],[/kuch|kitchen|dining|jadal/,'kitchen'],[/sypial|bed|dziec|kid|child/,'bed'],[/lazien|bath|toilet|(^| )wc( |$)/,'bath'],[/pral|laundry|utility/,'wash'],[/hall|korytar|przedpok/,'door'],[/ogrod|garden|outside/,'tree'],[/garaz|garage/,'home']];
  return styles.find(([match]) => match.test(plain))?.[1] || 'rooms';
}
function presetIcon(name) {
  const plain = fold(name);
  const styles = [[/rano|poran|morning|wake/,'sunrise'],[/wiecz|evening|relax/,'sofa'],[/film|movie|kino|tv/,'film'],[/noc|night|sleep|spa/,'moon'],[/wyj|away|leave|poza/,'out']];
  return styles.find(([match]) => match.test(plain))?.[1] || 'spark';
}

const listOf = value => (Array.isArray(value) ? value : value ? [value] : []).map(item=>typeof item === 'string' ? {entity:item} : item).filter(item=>item && typeof item.entity === 'string');
const pages = {home:'', rooms:'rooms', climate:'climate', heating:'heating', weather:'weather', energy:'energy', security:'security', bins:'bins', car:'car', battery:'battery', sports:'sports', settings:'settings'};
const tabNames = {rooms:'Rooms',climate:'Climate',heating:'Heating',weather:'Weather',energy:'Energy',security:'Security',bins:'Bins',car:'Car',battery:'Battery',sports:'Sports'};
const SP_VIEWS = [['you','For you'],['cricket','Cricket'],['football','Football'],['afl','AFL'],['nrl','NRL'],['f1','F1']];
/* F1: entities from the F1 Sensor integration; override with `f1: {...}` in the card config */
const F1_DEF = {next:'sensor.f1_next_race',drivers:'sensor.f1_driver_standings',teams:'sensor.f1_constructor_standings',last:'sensor.f1_last_race_results',
  weather:'sensor.f1_weather',season:'sensor.f1_current_season',week:'binary_sensor.f1_race_week',nospoil:'switch.f1_no_spoiler_mode',
  track:'sensor.f1_track_status',status:'sensor.f1_session_status',session:'sensor.f1_current_session',laps:'sensor.f1_race_lap_count',
  remain:'sensor.f1_session_time_remaining',positions:'sensor.f1_driver_positions',list:'sensor.f1_driver_list',
  rc:'sensor.f1_race_control',tw:'sensor.f1_track_weather',led:''};
const F1_SES = [['first_practice_start','Practice 1','clock',60],['second_practice_start','Practice 2','clock',60],['third_practice_start','Practice 3','clock',60],
  ['sprint_qualifying_start','Sprint qualifying','bolt',45],['sprint_start','Sprint','flag',60],['qualifying_start','Qualifying','bolt',60],['race_start','Race','flag',120]];
const F1_SNAME = {race:'Race',qualifying:'Qualifying',sprint:'Sprint','sprint qualifying':'Sprint qualifying','sprint shootout':'Sprint qualifying','practice 1':'Practice 1','practice 2':'Practice 2','practice 3':'Practice 3'};
const F1_TRACK = {CLEAR:['ok','Green flag','track clear, racing'],GREEN:['ok','Green flag','track clear, racing'],YELLOW:['warn','Yellow flag','caution, incident on track'],DOUBLE_YELLOW:['warn','Double yellow','danger on track'],
  VSC:['warn','Virtual SC','neutralised on the whole track'],VSC_ENDING:['warn','VSC ending','racing resumes shortly'],SC:['warn','Safety car','the field is behind the safety car'],RED:['bad','Red flag','session stopped']};
const F1_TEAM = {mercedes:'MER',ferrari:'FER',red_bull:'RBR',mclaren:'MCL',rb:'RB',aston_martin:'AMR',alpine:'ALP',williams:'WIL',haas:'HAA',sauber:'SAU',audi:'AUD',cadillac:'CAD'};
const F1_TEAM_COL = {mercedes:'#27f4d2',ferrari:'#e8002d',red_bull:'#3671c6',mclaren:'#ff8000',rb:'#6692ff',aston_martin:'#229971',alpine:'#ff87bc',williams:'#64c4ff',haas:'#b6babd',sauber:'#52e252',audi:'#c0c0c0',cadillac:'#d4af37'};
const plN = (n,one,many) => `${n} ${n === 1 ? one : many}`;
// car on the F1 page: a static sketch, inverted by CSS in the dark theme
const F1_CAR = 'data:image/webp;base64,UklGRrRbAABXRUJQVlA4IKhbAABQ/QGdASrIA94BPkkkj0WioiUkJTK5oKAJCWlu/8g6E5amb6L+uc/cgHKwjGAjB93rMc/0tMPq58ems9Jfh/Ko+D5CS9RZl/NPHd12zwf1TQ/8B/oeZnVZ/5f9D46/KD6h9gjGH/ad9NvH+5/bP2IPbb7p+ynsU/e+fv9P/pPYH/xPpt/uPEzoHf03/aekPqI/P/+B6ng4zMzMzMzMzM+gnLUVzjk+R7byM8zMzMzMzN0IMzMzM4LO+c5zgyIW8FZN82RERERu/F539sh63C9GpraazlpvG0EfasmZqXtHNokjcuZwkzMzJhyIhqS73sHnb+XeNq1UguzQFnzMzSx1Wu7u7u7yRJFJvdyb46qVw5mZdWzPQr6cFkREWpVz1H6BzMAQoTMzMy3gWziJIpPPm3d3d3d3cQobii55KrLzantu7u7u7u+/drXoiRzH9PaEKGY7j709eesRs0Bb4IjeTmpZu/arJwbd3a0MzMzMytx1MqGXTw678zMzMzpzw5gZx3cr8ZIKi930pO8uKClN0RaAkE/cWx3UjdRY+PeM+KD4a6IPW6XBIZtWRNf/+VbYShrrYWVv4/Cz6xNxibXd3d2tDMzMNQ6CxplIv93mUMzMyTqqqFt3TEPdxGZ9FL5cX9rVGcYsbj9S8QknBy++cNJTy1wo7EwxLWTML8QSR3sE+fvpHzHB3b7FQBsW5jIFf1AGzTJSnMiPtjncqLEA+/GPTtPtZQOqSLnN8/mYhwiIiIiIiIiIiTGYe+sk1BmZmjw6Zhdcoj8I1Qg/+Zc9egpIm1BBPf1ceC2wjdJFtmoa6pZBpGflbvBWReVi66WVQ0ZtXa2YKk14VTS7+ljMdxRMO5LyFLU63xco8VLdIxC+NmVxg0v8lchsnoHUn8+xvugWRMJpBF4doAv10ELLvmA4YBdj6qNTB6Lqr2sO6qqqogUzXgRFAuiIiIiJnN3duTWAC/pGWpKUN0OGwMQ5t86S9QtdKiaXVnQY1lCExJ1iXI8DyOn6a0enxaKgTeDcmlzlN99dBhwRN9xKR0BGK3VbLiJ4Y3k5HK+Ddn3wvdnJ2ZgxwXHvLB/KK6HZdx35tFvnLd207uMl8qEFcDy5mZmZMKArb4u6HfIHZlcOEcPmof4LGWoPUfGP7UphmNBtGgPXUFaIZ1TDBnjZAILLuIAbJen8EymCpCljD+bWZq5s4foCrepmQ5xqQJAqlja1dsa113Czwb6yvygkOBn7C5fb8s7U/5d25GeZmKKhByhYpCCzUWbM4vZmZBHgZPrM0FLiVsBlNsS+FwrMKwPIC/WWBkSQrmC0qqwX7lPlyrSllDC02aaHU9Vp0JVO+c6jOOB6cMaXqLy5GFiMMWLQLPvYEvSkRVdTF21t7lJtC9UoHZO2eqNWT4u9QjWqsmk1u0ENsWXVboQmt/2U+d8LF2XslKEIehIbXB8XmdEsZm3Eqqq8193VkKyvCcaqf+OSrIzNfPgkgLJmapxAmWG8XTedl2PKO9hv7/BGPFJyLJTmZcdmx4C76FS5KUTPORTQDKDDiJ1GlttPQ2I8R/uomqtsaLmpL2V0nnMFSX9WZ7pasiCpc45WQVHX79G974WMAz7uRAxT6bydVZ/3jRy0vjpetoTnXbYyEfF2Lhf/hIxORDjYZuTkj2TcfhsiIh8S4eqFLHXB33ERNC7ZS0fhWoXEH3w9805go6mI2nyYodieG+TY0asaHULfogcdLn3484b8F3dOOm4Rot05qMKwgycxuwdEnPKJeLjYZwRwZbx3FNotwf9ZAhhaOUOBdXeEoV6FtjEeYeWPWRDM11gy5nKJQOEDVqkmuyOLXxXojjkj+AtavWRiZFPa9k1gq4T+Ork0k+bFh4SDDOBeqv7SFB3GEtcl4ghgYYO6coqkLG5B+GO3DMacx9buOTne0Lum/blGjtv9egLpLul+Yh80gHY4kSOYj/9/RIlbb2C7N7SPCl0mXiccVhspcxXfuta/zIH3+eG4KopEnavQhEtNN/MnQ7SRzjrdnSouaYswzQXvn4ekwhsRapSH+pQrEht7TkO5Dmx9w6MuQjIc6Uql+ydpNwJnNwsm5R16lajO/zEL3zwgvJ96nIkAvbb6CqMUQ5RucmG39YaHXEAJgDDilUPYhX+2nTOwfzf80LYkUgzLGKUzM0+JxW7NzH0HGCV070hZw349hsiKjiQD8tYwN36UKCsD2+SmO+xVK62rQbdy3/q6T//cjTVk9I/hnL+FX705uHpRx5JcfzreZLASAZIUfCNW3kiNGLcQG+K6mC6qNmTDmdrSCAbKX6Oi2XgH1Mkv3jIsIC3+AH6udtJi2/f+8QT1YVozP7cZX93AeM86sBGuYbRzhHMthbivErZi5oXIVHpvavxMxiAxCjQpBDFPYZKbpDJA0biSyURtqvW+Q71R0deKxc3FBts/mZmVqK4XaSHGFrEQRA/cWEr0nHzdDGhfr566rTnGEfaJkimXTrzCRBZ0uRVOHz5C2MFMgjBA/+vdA35WEZ2x0q3oXohi93r7VjENKOIp3v03SRXbD2RQQYxqiD+8sWqlzT4EpjX8VSFMc/T9BLMbaGqLOYEUYf+eptswQitLdqDdCov0nwfSvtfjylXjnYS4gstbzn+Sl5nhrWSsWoRt/DGSesJ7GIqE+VO/t51cAeq8FhS+L5LFrnP+JQwa9AF8emmRRHb+TnfbvtRC8nMzZsp+tbKLY7lm59JYOBfhvAQl9dLN+Mwke3p7hwcMxibrF/KrjRAHd95IVxql2oCSB8qNt1Okkq+rXi5rJHaTzPe45exu7sJz5P6Gf+5VdOK4GFAcX10LiUsW6e/l03ORtK/u7YusyYAY70WGSpG2fqIqgz6QeAxhTYpyT3k65YSumnua+1rbxUYS4fc8Mx9fJiOpC+24L/+2s6pzV5PEuj4TH8tOGZtoeRCwpn6t7XlR7dUXeufoGstznUQ3qsHQanDwIewlAQIzyiDG2iXJfXQPSvYCTnB0Woa0UPCqOBDk3Zy6/lgLnuxuI0McK69MvjoP182DBnZ9byJX7G5e3BP3PeFmcT+3hLVM1Pe8M9iQHBl3c3wAYiAFtw2RlEd++fvNYy//6ajRVvpcTR98SdxoVb55ljsI/l41rzjZqsJZqzWR04dtJkcKsSo/+iRkrScIBw97qUG8Hgzwu46aiAGeeC4iHOnusDFfmJzFAdrCfmh2j4mAp69/WvLoI7r/+fm//bUJyUC3G4hS/fU+2+72lLFJzkQVNO9og2TeLQ/yBd7Rc0PRcR6xYm5Wqw5exHTgKuxby3yT1o8Cf0TsNTdHxSiH3p9FVRvF3CUZdGOtznSitdj//JO4ipxr/ZzeDDCf7EmatH/LidCSFn5S8KI/ziiUtNhS55jjFi0kuGeeLQbT8L2e/cZRWK/f3YYoDWXWpkLADlM/9X0pcAt6XiVCPVhEIjj/9L/JCa8hqKU12ZvH1iY/xy0aCWwmvQ5+4Fez7SHdBHZ9tuab/K3o//s4C0ffj4oA5P5R6LGez//HLTXMhPZNVMza8iI8ikZ4NCLODcjVZIXyLawpcRRCeV/9+PsdOCZ4XzG9a5mfrIm/RKbzidEzxvlnap+4CGHiUFKtQ8MKaWpUkRW2MTN77aDnFSzToJPBiw8xn8ybZH/byIGc2sjOZbjbS73lofuXlQeDryVlj2uDZO3OI+JSkKgZF0rvVVSj+lKP9NV05fUKZeZJ2E+azwf25Ohe7rYCSFTEqmbBWCuKE6784TFreiPPdvM9E1RjgLhwd9HWo1ZqIPPrv2ug9KcXXsUeOVtCdzJwv4Y9f0+7P/nDEeNmjc+14/dpd9mfHO1hjtdJg2LZDsuOTSuIbMtxn8rCdSmuXpdB/RaqRIsA4CNx0Zy+FOvp/wa1df/atA0ECh6zSScLUpDAtZtFSikM9lIn930qNBbjzdR/BLAz3/9rziaEp/Biv430MH9yDP0TdZoyl72XngAmQeQ344FZsW4DaaWPN0SNgYhJPdO7+frMbG66O2EyW+WHf83c80QUWa/piIbfbLWfuzFAnm07y80e4BL1IyLklnqVRf6miRvYSfrkTssmSTVrRJfwA6Ek5mouN1FVtumecfaMbxtFK+838ZttqYkYdfZM2fNnIGi34FjkHUWmtw+9aEiK4N61Io830TA8pUQf1DyUH5Q/8FR/i6mPsbfliQZA0Ju+5ovf//fwGv8Ur7Ro4qf1dT1WxaBE9to5AD4pS/9BwrORleT7TE0NjLs6Tl6rXV2jLAXBFkYHSMBld1h96B/2oz72bX0YZ/phQkWUmp10fujAyzpJ/n+jWXBliE8feXePGk3+R8mtCbkEPNaYsl+vHE9RHNbVCcDSA7WyEfcbNEmvPAh0Aoct9279AbxbCB5IhHsO6v/q+sVSDCmgJMR1Es2HTqEvRLAWe8Xn+w1GAabYqv8qumTe42ogeca/oD65/0G4Aj2mKQqL8QHYK3M/oNQ2iup0u/RR7aVI34vdq6D6Vj5RA7pc/UqltbsksxmM4wzpDdY5YfvFcKZt0oTj/fqq52zeRBIMDbrPNVF7T4gHA1DZoy2h/M5yg7QLBa4qXAKoBunZDk0IqvM/TBOHk4oc+Se6czEv6CcQ3oJQ3KhbAPjR2nCr+8pJXhlvJFxjSL7nvWVaYtAOURpbUYjSN1F+KoyxWgs1sw61txxO1S9vV67zX+2t/NOYW1TEtorkiHBg06FsEGluWYciJtU72pseJ/zgB9AyPxOffhuEZx6SD86INXdMOe1d7KBsotF3lD9dQh0KoPs8DX1EXfN9YM7pTUuBjdrD+1XWCZFisYpOR6AbcTHoDAifxd7bHw+gYNrj4E8PCy4X/+PM7smPF1X0Exd/8x/yUie8r3gcGZiIlFKzd6S3ad1BZdQP6SnlcZlBNjtoJUpUtFrvU8F3wbdERERERERJjMzMzMzanwKVXMx1+ttA+Vg49b5Rtnp1Yf5gzP/QCOan+Lq9uacIamtNVc5Nu7p4UpUQjetSXpnpVQmIHUPopwpe5TKoYIjBjts3eu4czuyGKdu3vwML6yW2BcnmUElVlc8EfFzCvM6lNB6rHj4B1/0J+2sbl9wXTopzLM0GSCOZ39bKHGgAC0QBuBkrNmZmVirmCjc6X5vrNBfeR7uURoyZUW2xrBm6trluaKw4FQm6dVUcj2933IcF0eotqX5VvRVrTtPnGybTyGUYDpOLiAKDupNiDo/BytZvJUKIHj67I5sLv52/wDM3/5mZmZmaBNzM303gKeUmyZgrUl1NmQr1YScb9NcgraNHsf+v7MIUDVtu1rpNzSc1xeJ4BGzYIABOUDYxMz//WR/iMzJZxy0nzdlC8yu/jQCjmqsPcUWYV9t7JaGf70FaNwOm76Zo2sOL+aasOp8FyuuHMt4k8ZmadGbag9t3d8Q7uoQsXpdryAfomZmZMKhk9RsjcuZmTDzZp6AA/vEuaca3+D1r7wa9QJ6rXmTdR3GY4Au5Q/AnFHvxPX1apUX7QYkrFkynxzYkZef6OhcG1MsillJ7/AxBLiLdMAnXDLGJEf0SaLag6FcU1DQKPlM+Zoy17UUjdclJ/vGnAC0o9p3c2jHyoCEJeTVYYdCXgazmM44u9Q3DXwBVFbFga15jNBqnq0okXfLSjiESBAQcXIKe6nEy3y5IfwwkVsEyogpN8baiguSB88WgAF8bCjWADROLos3UOKc0dwigCxuOrAjHm7kOHhQKH5DPKrFeJC3rusB7f5hGeK3GD9Mlq0EOkxR1l8ALcFlhQlM7I7faAd8n3GnQAO7K+ACZd7RWYFqQcyaw46uuI9Se/zoLSuXDOR8DLSYOYGqBJmCF7rlCA8hUr4Vr42TQxOAB2WO4xuAAAbjADm/tO7ntrhM/251IHU3jpEn3sTHD72564iNhax6hCM1iNDiC96qZr02j2VGDYGN7+4IUyvMtD82t29TJRC9a0OwvZPwLs0G676CotO2w7VJsqRXsMk+TFSUBpuXZXHmP44xQZ84neVX0cOl7Zvt1gdnoevUuFQFulwlboKQb3IVAtjL6GFtEpcmEMREIx+M2x4OSi29kTmT9J7qYd/HtGYg6sYjEx9z3GHQSz8vDs0KrAM2YkXKrYBSKLJm/fIDTQHaJn+xAAD6Nnw9gvD1iwcflKOPxB8oRwcp6Uza1OFgU25HW/FP8UA/mYzE7G5ERF+AVoqKODrLBuXRQSxpJ8OVFEvWXj4c01pFdfhDzaeDyqaXS0gdSLICO7NcTGMsPq8X8ZwPDBp7Hi/6jsRxcdUwpUPIaDJloWme0tgncQNMLwkHFDbfGzqFAfey5q9fcWMAyjLQQgPJ5y7aOMPHxS0luEX7Y/UyWxk2pccA70N8dxDmu+yhdOhfT0vK9AUUxOXJCZ9wCqFRBjzpTsiDunklqbj+Yp4byug0vuq663vkyTbvK78mjd653NctzfPHhV3+qw+bmRaMAt9bToV38xei9m+6b8KPupDIZhTvuglM9fWfs8z1+NHSbWkLgE3GdKBYzIFag9dQtJdYGbWGUNXwefA5YpuqsIoso87bmWH/pwMsF8PPBFwwZbgmp0XbDwWhZSjp9P7KfQ4ZDCta6x9iEmF2ns3QLOlljXzH2hUSscBZpnE6C5gDSB2d53ma9JhIwwJt+6p8owzIfAt0XxSAP3xNgA4X2AADMMaHjuriqK3OkBUpmpJRR69N67lddzsKCpBoIh5BawgACO/aJAaKvLmxPFNdUVt4Ym/r6IfNgTNWYVs1dloMxSznqnxEXSnJz/rmx4HCgI5H3/4d+IatzviR9Yq8ZCVBmOtGmt+G4HeXr2Hv4k1vJe+twEPt8J10Ki5Rxw/OXxg0n1c3yvZtBTP+Kk4pGEuVkam1gClusvbmlBfTFA7FgdynWwP4FDZvCLUUj70GY13eU5MoiADJcIvew5dsz6EZPyMMpzjoZOfNz8GMQbb+lGEnIny/+LDPpCh+puuetn4IRN/orTyG+6JSWmVyxR6Fm2NYlabsoyTN13+A/pcsvehqUEtRDpKSmPb9tuq4q2/8ajgjzrsozQNoj4qMgpVAroCnG0xS5hhKQ8p8TyJ96FiDkHZ0PvnE6yZwOwzDOL5QVVIyT2QGkLpz8YLrs37nt/00/Vd61FcIQjTY329YuN5aoOy4cFJ/7/LiZzJq/1qMzcutb5e5eFnnji9RPF5wGURMR6tKFaLG2MieW0rac51owRhBm8T8ayen7FYG4xeScMX+Kb4T5NHXum7qY61cQUK69hWZJL8xQIpzF2EAcVYzM7FMbV5uaZhFg017sI0xifbq0L2OxZx1tbMtUUB0dRaHBCTKN+hedBdPPfYwZz8GAI6HQRu8X8TLw+DIB2yGXwyxFgsDaNFNHHXhBI1LIBKMezrJgIGkTh85XxmINhHbekCy/pwd3xUNExEm68uDYuIA0dCiMk6bSw1sNShJ7TVfS9akUktqmP4iniIIdBBquA3Rf5JgWXmisjUC3AQqwwBbymLwJNrvHu/VYRD2ZMjSvcvcqwbg9CWggj3ZAAB3qhtn0E5DQYcNzOEypfCoW39mg4Gukuuhz5RELdvxPzhBhXJy7qndZDRTDYYjO1X3Eup0sBw3EY5fesPNZZjenPU4emkjlyM4NQmWUb2GLrIA2PTp/pALfjfGzediHR4wopsZxixduTJPzR/ybNKMiLWEpsW9gslgsVW7Q/SHMIHELaGC+uuyq/rgjU/K7jzJOr7R9YmtJRfDuBTPTJ2PWbFb0+tR+SE90WXExfACw5IldzYMJqtBhzeGbZkr4KuWW4kudFDnRFrsbGi0LciV3rS8hzvYbQCOwrE0tYka3V7714J3gJLV1f6btgvdZrAT7hd6WRDhbkCtczhxR3NtDew1o6+0KLKwcRQ0yJKuQCFOqh4oa6NqQzSp8r+6vo2qylepx/Dc5Kasd8e+1qvkgF+w2f5U7Q28GyNTH+VoPlhfRNSmwB0PCzD8YuEVo0V2cOlzk0qo/vlaZWlzALPUsemPD8/vDnbqS4hM8jXNQi5jf8dZiORjDA12fnmdtFftN8M/anDxtbatyuiulUjWluN88rlWmcn7faP1cUhHZVfgRr34MB+IpmELB71NzdlYPbHTXGyLRcdaNV4XmS1sFzQImKp0KHIzDSzR3FWS7L+GdDVzN9l+Qj2AWfWXdDGbmhNJDOgjkBDavfN1pUDb4AQjP1eKT5VkOaXruHB+7aLggDuquQbmIoTz3JfGHCKsRVklctvG0YL7yeeKRL+Jywl45I0ov0qEyzRXWhIX/6cWZO5+/Nykpop05i6kuY+ceoahKNry4ptW3V6hKS7JVv7KIrQootO+mVgoG9Q7tie0DHY9+h3IcF/abnF6QwURqQWjmxCpumWaWlgrFbFw9oICtlYStAAj6PB+GMJgWPEyGwjudqU2mHTKD/7pXv/v4ClB+uoE4vVAYG+fZ7ASjHCy5hMLa88sjF/qILOAg5AkKeW7p3ui0nZSbUgpTLRx/Z852tBEdVORMJudcif5q+VD2iZOu6kleaR25f3gTVo473/EyssAf/3jOwGbhM4E2qDRbOcBr7gUStef0RQEq6wKScLNdbp/v89hlrnZbc8euSEZK3AlrAzTOBx0SLvPI+8eRZLMl6xD7G9PlEYhK3cbSECM1TAs+b+9HRK3lCnD0BfT7mk/KK+nYdlxrhO+PDIU0Do+94oQlkUH/vYuSgwGl2qFjVx+Ds+RRLyqgCKlM2l8TWNx03Ajxh1Bl53JLbBMiSvV8U23rLQh+sUu3DlBANWeFm2ja4fXQWLkxtp/rhR2omCpiobPX1LN8tC0PceoAZUs+Z4YLIFEsQTtWJ6DTba/ylnt0Z1HR/P+opYx8EbtU/syZ6S3Ybo4BuYKnGJyYyN3D1u0RxhwDrwrfeCIEDiuIABz/92fdKGrp7BNV5m5Rd5ZRoMHMm/GJy7EPJsIAvmFauTnZWZTtGeX1cJUWry34RA5gZhYHQRDDdkwThBhJh9jUGSuTGdBU4xOVIJTmq4uA4kDj4OcfiewJKzsEn7wAJok+8vcJG2kQlOMtLn9eqBoST+pKRrUwJ5ux7bNoJSxNFhRQwTsQretWK0L7HmVh+pkRx8bQkwI63AKtf/mEwRhhECwJ7PtWttv1lrWRLw5EVzThJ9KLweEbCWIedvGbwPs+vNXHh9ENEx0JqWssPi+eSDJeb7kSjt9oDyOL4QoA83gNOu5z8KHNDL3ejn+4uCjhoIbEiqPMgGbcV4l+taPS2KZAlb5G3afIvTtFiXeWRk54PEH/OHZATl7BIH9wqH4dD+PW1U7xNqwWhFhdzHoCj+iQ4kiBpD2dGtRDz0YfdQccJfL5b7afXXu5RwObyFmfrvfMwK6biGFVXNUQC2xAZeQ+D0XmXacl3X/y6P3tzHqc+av/+M1mCyQkUmze2uPuLrBhHyEmjrWjYh3hq5QATsdPEGMWYGvLXIoEE3LzQdebn5riZbv0A2TwoCziZENylXuQMMwd3Bs5xOb2pUm8kCLTSEIwSRPL/9jKt+KxzFKBmBYrPhUm+A64QFAwivAzpO9CNPPVr9OSqgvvmNXmoPJAPDIWPtA57Gv9bwY3dgnrZG9lei05QRCyx7mrcGqYhs4sccRiqZJWcH5+OpsPGhSFCMmVWs05FUwUhHCQfr5UMGuEAul3YCMdNT48H1RWJvuy3k6uUFbpB59SQNSEDINFp1lTxl14/+4PbfFMKk12vFAbGI/WNtB/wrB3EXbSAKQScqv1rvMJ9YGR41yGO0aNlwqOVIXW4Ixki3UqasuK2lW0MEK2BWfcTQuSuy4Szwjrs6KKHCAxGhB0mAjPcnkm/xq3R6clESSmUOf2/YOzlPYdTpNzzg04b3RU8vyULyN3c2dYAK1k4U03D8+D1ZxrSCdj12kk6T1wi+vgFdBcOOi3YoYqHxuYzjlyqfdWpsdC/OQk2LaEl6KC0zSrqFiLfzHTgCTBaUVIQnZlKtM1gwCVzVgDDOLIcnGCsYI6LX4VZOYo1YnRM491L2rBbzy4fwr+t6uMRfwkRSGhPmYZWMRmoAusrEgblWQAGc81Zoa7LC9yd7w/hxq1pJjKzm/+feaAQr644qQdZ8BtnQDNwutDmbQNggJtMqgPrPRaTLLkNh2M2OnurGe0mFb1sT8E4XCAi4WzfSpe6uB90Qtst5z6bBUig73RxOi2YxHJblOXapLumUMqGGtZh2y8+FWJjvaYze4fCmmWgQL5fUOWEDYIya2zMpnwrU1sRi5i6NCNTTIhxPGEVSgc0X3++4RMKdjOObijRkCUg7zXqh/XxlenIin/TkSHsOBBgWLzSUrWOkht77kT5BDV9naYFlAh41dFOmJTWQVXsVkB2Oqd580ZaZG5SpDXpva/03v72QYAKnVmAwGQ77bW/7VvDc01V9ykSgW1tvuxsjIAxc5yrf1w05YqMoCWiQidoLhEQwPFYz0ciivCEUvXfQ53yft9BqviLb/laOxk5GoJwcjV5DlReH7xTj5SnWlKQA3qK0rdeLvxjj/GFX52hPQGQCxSu1M+bKPVFbGtS1GHk6f/EI4fh8dhhYGc5oLIFjw9RXKtGorqcN83h/M0fDfGGf+p0nICeav4NOqcttCjOFwh/0Ne6/hozaI/A/hFlpu3ROd88/NXUOATu58L0l1Gx6azJ4S97Fuov+XROwFHH9CaNlFuJybVdypSeKfIdBwUQI7e8KMgWTZ7EKBz7XsVLOM/eCiHyc7q6QaorE5dk6KYNDzh9rGZzVLcTLDizVowEQsKnc0lNuCy/7Hri+63kKsTkOItvY3qx5e6FtZnzhtWruBhTX/YyBro1Iu+COENJ5w4k8XGPKhR4oPR3mrnlCD6Kj9Dad8kV159KRp+UabzZEl4Yqi8zu1RZZ2NUXGP/8aXz0+9ZUqXO6cA1Tn+L1HUjzxwQM9ma2ieXWq/A/6pff8ckwSYBsN4HlmxMYPj73TaPybfbxMtrQDN2VwkD7u03293InXepcqeiwv9sTbcyxnRTa07Woy99sFvZgIpKa+3n7wU0JfFfGQyeFBJhquFah3YjUDY8nDXVqNvC9hxuFq/jtfgCwMXpp3eg92IGO2iD260amZM48dlaB5QVfSu0NQm7TwpTHj45Tx/KD4NnQd0ZV4cSyjFVcm+msAqw5HWYg2BuKwEKlAs6sg3dizHaP/Q/NqKYxDgrzqzCsSG29y7Yg13NU+5YmOdEyx4iFUC82x/j1h+n/Ox0+YQfK+ZwGaSYkjJX9C8//mSeaVJm43H+vOpJC73Dpp1ZV0/CMec0DizhI3i7eQtlSwQy845vSzTP72SiUAkiwnGrs4ZakyyuMZCEamWpy1MTj0hoYwTaRmYWJnPqgyARhNNHJhIKcNeNJ3kO5fVhHDoGh46McHrZBHyKsSFk0a9D4ItUvQchG70y9hiG57/Vk3T8nck4xYeP99tuMFKb8FixUK0xwDoAORZTf1IumdOC3PZKVtT99xIUD0DPoHw8rf3wIg4o0baHwbRkR6LJcizXfRVTpu8okpdzZILuUW3xEfqithfVLal4JXDxycHLhlCa7JwwMJ4PL9AiABJud0OYxLkQWx2MKdbNqmS/2Kp5t31takYvxjFN/LErQYZ7tRGTI83mWK8qWPqP/kBn1JNCy5o4b3svlfvxPObt5sfViYCMGaUVynCiDRMy4+qhPLbjS2aj5ERul/j5vBdLRc67609HRN7ZWkD8OTeMJsgGhsUWpRRrss1UeZJYgL9t8mv+GOvbHG37NoT7b731nkXNAea+1YjLTgLnwREVgDhUkzpRpoJ9XPUwozBWdi4fQ/DWvLJZsr4NlsTqJWCLmMNPG17DOQm0UcchRgqgSmH+fzUgqYkilV9hO8RJYN7/3YscPEckPT5333yz2ddX+vvqgPMc+P/3nNcwhK2ebYw0mGa/ue/IlmaySSYjxxy6G43tVI0Y6rEFwl1FKr/tf3FyKLWyLpE4muwtvkV6VkK4YY2+DGhfA9W1Ie4AI545AX1yKhCD4XsS7JebTtokfq0wJKXzHAxhAVttO4PbnK3CwKL5Tnsm/l6E2i3Esg/7NIy3xZZLEJgTJwAVRvsOtJw1xbMXuIqP4Oys9DvQ6hAfT9/jVb1BYYE+pbW8gjkrc2YSMSMFJTkd+qYrFCB7MEsor7g6hGoDMtg+gXwFW70A7zQ0nYmVcTx8WnCkANm9GhkHg5ZBKaHEJSuBttIBnGXME1zwU0y/CUKBpyW4YG8Z+04V70zmyMdyNHr1LgqorOIuK05z52AdzFVODSI11aTup0zq1pj1jIGqHJFnNDnqORkosCsUk2NOC+c+8MuyQZIVSiQcGorzX3x8jPlY2Ao98wzz53ZF1maYlCWM/OovBncOMgObrizU5TJ2CbAP9Ra3twI9knUO0R6lba2P6Av3ExKfcr4y/7LPzq2vw2LvmQNW8LV1FB8L5tZoLMheXr4Xgfgjrg/z37srkfbPncWB53mJfVCBo3YaSo0P+hlLzR20Hzc2xyNPgGnv1Z532lR/JrDKjY8P90JXup7JjtuW+ZBB/hOd2ok5/pQfjKGtWF5Twl7lRWAp0LpOvK99yeRX55YISSOXVfLg09RoahNiNZgON+4+XZDsF8P7oKz4IFa3ojClrEWCUlqwx+9bsEmDJpJDs9wHku10efY1DrNSLYrQmNdzsCiPIaUEYfemnE9nFxXs7/LPRZUhV46QN4ufUgE3G/CpP34blLQx5SVl6jaD/qbK/rfs6ff4rvVg3wtlzirc19SHi6TuEshHNBYIZ3VlB9/ajdGOtR/V9zmORAbGtvjPtAhyMOuGMCR6AYX/V12YH5BOMhd5dhyyox1eQQ2EC1pECMgsAStvGZFdoAVPMYPLEaeDMxEhS60cKp1P7/gceVIpU+UPfTa+CiQLFbSy8dpAeVBP3MRdh1kZWF4AKqerWWRVvPf2ql+NkuOXA1/lxDv8K9U7iy0Bx/4I4oe6zLlPjWpiIiWPsD0KRLTA2RJS82k/T4BEvfi7jv4lqm6Ra6iNhpZmKQ5HUcI8JcJxS/bJUBC5Cj4JOuqM8YhkbR0PmLojyXaq71FTVKkd2OihSRHFU0kQVJBNueEBJZH5n993S7JbDI6iM0jJk2mulRnQoQEBH1cnDpfrIq6nBRpbSVeNiXCXUZ3mBRZzQbHdwtENCD1unCvUezRowe/abF0DMMvA4gSjB39jTpAzyDDlmIfnbLFWuDyFL2T31H7HrILBCFmrCjb7BZxu4+bWMe78oVW2kfyo9eU/1FopXkUZdM2yt6pYe2uuEZ3a0nq3WgSqDeONQIUfzRGSOmVFfnD5FchpXdvIRasG0tuT/uyVXSd923rLSmxs/QXHX3hbv+kIBdZI/+A86cgyvTEwwtVdHLg7eUq7tYrhOuoC7vamPqy2mAfLqYsHUaod7+VkRUHL/gUyAtDAgqs/EVdszHjHJ9QT5qeeJnUfxN/++3Kf+ySuOB6M5NulfyQcpYtSc5FzXtVv2/6wq25qcZDa+5EYCdlsdtKA3hZvEJeIbgMuedu4penyhNe39r8L0dV/uVqO7ionn/0CuUymNTErhe3tjY98mbxiyvBEzJHoLv+9wV/QA2oEE89CNZsE2i/bXDXWVYJVv6OzMxGrEXXrRtjudO4guuKfNAuM7RP0qrSDelsfx/BW7Ul3xBMIR1BljuiDeJ6b8IBMrvkBCBmXg6GRaHFGNtv1MKVJVq4HYyj0qrWLgQo2Ttwh+XLUFNeaVsnABRdMbN80cI4eL92Hlh/3x8rdklwHwbdO8ssoeG1cruGjuiHUK1h800fbC6yuQ+loMyz32E6/x59ipF8vPeGICZeVHccqN7jJkiM43BH4JAZLAaFbHf/R0PTDtT/xHAsd6Albm9f/4eARpq0PbFooZ3a1pQFbkLlY4W+rSHdI4xrzk5hB6iS33A5CRlzoPv/DAVK4td0pauFiXw9rWnyd4C+z5CfAKaWSc7t5gF+jx9viMNVMD7ERcZLf9deU2X9jBUZgDYcdwo4N4WefCuGztQvJjLw6yCPEqQeFwjozDf85xMSf70ZiAhtpiZE/crg40nlslyqjbTjeYf7iR665A47kEpjVcn16497aXISdITSsN6cz1TZIcVqXpuD5Fwvt+PVzhkxwyZbQAnvvMZnKZ9BH/26Y247kGeXn5L/XW5yNk6D7HMxt92lom8PrFMpS26aDeOp1pT86gJQqe8WVVDTMjinONo8zQbAxEKK+IxyM/P+onHSrm2v3bSLIaBHSz9Q4yBYk6vyasvuvKoXczanSmrPXTgJi4IdRu5bgPSt3fFIFWg0+v2JvAl1KR7WUmWIIcvM4lJ3mUJTdsH/PSttjO6JeYxb/Dyzfx5KELsR73rG5ybtTRpQkH0iPeUZKjpRvmL6/Hg280sfoF4wrZrhDKu/xqdEKhS7MEYcpuf+3DgpVUxok/eT+cFdgf7sSWkUQyfnFotbiVD4uB3DHPErkFKzPEUTIB2zsWhhX3XhaJtiGPnNoKHsxNBKEmzolsAdSu1c2fSAH/owRv97F8UO0abpWApCVACPkXERCqqchw5EW4aoO6V2Pq6vF9Vp5zCiDmd4tfHMmjXSXHn00/UM7hguNBmd55uYDbUyjYDisT+1321A6zISb+R5rxdZOmXMYpCSd+3c7yxBtelUPvto8gThhP1oBuHCys/+ztu08BuP+RmaGdCCy3RFqKwtypN2VlhtztKPPdkWyiTU2jmE+ljkp/NMT8DmsDaxgcOnSt3e71IHxRXnrtYXg3bDaxJtDh3taBsex3WbW33LLuUD3AFW1EFhJBefq1IYdMqgvOBAypIlAb7bIrpStyZEt8PQx6j4gVj2G/9uWQ3OQmWiOKokmiFBsYDJv9euy5arHr0oj9xphWCeQbsLR+iIA6zvy0O9NdKF/SkqUeOy/v+N5l8ZRRycnN5XgoMyWYyLrrO6FSLGkOu3u0XUzvsGTDjtZUdgBEW7SHw37QwIR1eObwp2KOBeBplC69dIfiLHJtU92bEarsI7N7fSpAksvlyXEbscppd2zvI/l9P4d0+BUyCDnAEA904ig8o+l2589ZKs4yfrPFcbJ2xocpFF1ZYvkYKJ/yRb5/ExPlik1FaxZ7yK5A0ssHCSRMuz7C7AtY099jxAp1W2nh9Sh7O9oDhwAtwbnuyE5MWAnzD7WqkMrEYq+cX2gHErYIWQX2WvatpVQ+Zf9pWbmGrJAL00PWIOwMcBusFTwCXw5fNaCzc5BAwUHkddhOZJwgUKVP4kMqAML9/rL8vm5a5czgX40xX7+QIppOSsU1MbAS5wkkrTMrfv4RUsOjz8cMHNk6AHz4/Y9oodRsbhv5zPcOiU72PPLdxbVoD17kvXI7UevQDG4ZGEtyZwrjlXMCVEQb6967uc/gw6uI4PWMgJ6hM83vHPvaCr6bSyMj7W69D9ezfex6lT8COKrAS1it+iED16ClIEUn1AlA94CXkRiHI41SiO9h+bRzimlrGv8izHTRWkSvvCSUXjoNels2AwdUtb6ZE6J/hjuYFz3JtHozfYQsqsY9mX7+Lgn+sGdQYca1e3lnW3K3ydAlXwBPIWACWb+mklNe35NdBq+xB1GWMlFlMFgc2y5aYTFUChf0WTk3b5Za0ge6nx9WyXNsP6eCbpVjTv3cjKnN7ilWF8lSQwXgdvE4voFPxEZ8Ah4jypgmeIvuNvYUIhR1RL3S5cN7ASAg/cgPKfRv1Z+6/QtU6LnMsOJlizFarBrM5DcO7cnEdRS4vEG7HJCN14YNdSICyJBHxdyXO1Gum/b/eJ4OBs/s4d8VhQ9L/7tN/AwLwGbMfLS9JLyi8ridILWhS8JjhNFUDP9Ae2/Kthfq0WSnGAgt4Q2rAtNalYxdaKJ5k41NJ1qDORQjX6RQTRUmgfK/lhLrDoPpHdIQ6dcmb+NKUcRxdtvfU727cMl3sBkkuD7ct99+OPjM8pRgC2GT+b+IjwMkeWVBuG8rVrXvrycckjsGsWWgxLMitA0T38pnmepKkWt4sRGky8HadsZ/i3S3n5jqRFJGXSCdj5GysFiForUmq7gChs6PWDiGU44y0e8dgAl5Tebt6lqrokhM4wSEMZ788cPqkb0UkYoGWURhWU3MiASEE2UIMGygkAToQyNY1JZ/Dj5jo4Jo114EHVyyk3E/Y179qeIE7/83fgO0K5Xw/W9P6DMYXAe4oSIvHAnsm7UUs44iwsN7iUHIHle/Eos30Xtys/b0E8DbteqHHpm55KhAtjm+eJus8/GFjiRmRTszY45/vWrqmORNPHYJzzGNTL54C4Pe/y5XvgK3vGRD4PLRfx2Pw4oB5dj0x/oLvMGLw67Y0xQsjYmNl6ndaZbB52Hj53ExoAiTwyZZB+WrcLE9aLZvEpNLQ0Yz1oAu/bRK0yrb0tyT/oBfZrE3aBVNw3oPq3z9xnNMzOkdlADHHVaGeJrR/lCBxc2UYNO+8vRkqe6oRvoou2vzGAJwym3CVttbrHExwPt5eegT13JXoUcaT7DLLA05Nm6ABFRyuSEE0Bp5aSyp02QufrYU3gZHuTsI+kBkxXTLzqhrUekVA5/fen0sZhAlLugB125UoVHHNVmVmfEZr2XkgcVWbkLmJonnoR9e4RgohIMAI8QTANbhyA2m/tvWLXecnkMTyNtA8wSRzTDpfc73GOi4bHEagyYMdWOFM+ANLHyBKECnVrjpe8iRKvDMdUm12EJDP6GN+VdZmp21H5/JsdkIeFCls33Q3qtlJ2nJA2SmmigVTn+yjG4PGAYSfyY7LL0QAGAAHr2s0SxE3OXz6tyhbFFUlZGCM12QYB8rn6bzNqghlZldO22dXJfYxzxxsXgswqOxBfpgnnqQdGRisHHoOwEu7Mw5/19tzbzKGHjLjUd+C/2GcQejJhmM3D5prGU+wS0GI7K5lIKvhharZ9WEoCqisAh8hwVxu/IUtyDZvSk9u8O12vw7Lp/mHaZtCaZ4iBC/IyS+jaVfKgPre2gVjXfsYYSPc3GrSFh+pL5hLBaxuVh94wm+19AbPJrgmZR665pZ/DduqYSR/tU0430X39s1E4r/JazUZ0HkGUKJkJaR6LRJyS2uLS3iXdpvdh78KUS0Uf573XoQIJXNA/21c6G3JFIL2wNbzrE84BvTZwGg2wrDZW7U0T/U1RMKNNuJmIqacKnloCZGT/Vd3loAGllZpe60JKRWeudaeeNmXMLPUr6J2loNKZ/U4SYWQzlsk/ohl+3D5RDqLtgRnB9pdlPjTcPtW7BkrR0wcNjC1YMNyRdmL1KInoLZhgOVNjYeBmp/kwyesWyZpgQNWLAi2QL+PKoslAFmVviHxAeR+DZQGsDB4Xe1S3QD4TTTeqiKTXy89FzWsrAzKbRkoGURZKU+cgVomKbrNG/SRrgEEjRPXOAAH5G0/Y0Vyg8+PDVG3428+5LZohDVXfRX0YR+tmbdPy+Ks/T1DPnzYU/pLWID0He4UN17XDjJCKxufWA3g2MoS8pWgGXsUAWzVoUQWWVN00Bx4rgEMsCSEsPhyvVBfh4i/v8bnjXzMV199Gaij07gB9BdshnBZwR1VWAF6ehNTKTaUKC8qkRJLFG0ypwL/TSxH0c9WIpDYl2PzRLcRWE6vgoc1UU1fy1OK7w75GgqUi7bZpsTEs5fSCo7VJcfbCg9DyPI5fyjNj93WTkckG0UCFzz1fFQcpX3zzdMOduvAHGFO+wusYaQsY6/4AfCW+o605t+b7m2whney1qZqUHhfaAlx7JsnwrJuf8T1kTxFpFjtT7sETzK+Y29RGsSj7EsuHTosZpYqgt22APlL5cGu94VuLEVn1IvZMoZMMaySR4p0bdQcl56A5h/wOW3q73jxOw6AMrOCwWsxJkPJHPRs4fdxqDrqe4hFteplwtaBqDp0hGAVMs4LX0t+2lrpWqPvyDh1vf7oxvkMGkojrKtGHbY62+OI42qykkdPPfBAdLKSYgJ/VWCVkInLbybGSU2KtX3Xgzgb62Cp9s9y1QCrpO3C0vS39E1eiLsU1/OhEwXvmEmcrNWlqzXfDwBqAVKcvMAbonWwEw4SyV2rBq9X/0tHonETSd59gkZEPNN43KuQAFwW/0Nef3hdNstoQgyLbhDx8V6Tmz+GQfsVCF/l5gQlQS/02FmZoblpMoOvRJiHzDiixcdEcykcfF1BPCk53NGFk02hhEcrXB7tXS9IzT1i5+5gPsa7Y2no7LanmbLtkc8bpzob8YV4c3C8+NfNfdpDD8/CuUY1An7P/DIRutZ9wYsuH3jlqBB48SpIrHBQ+KgO7qGLr24UQhQmGzClInZFvSvvfIkgWxOJhUt1zaUmiXwC0P6b7zkRjDxMQV67y4BBby3lhFf10cwJfTcKze8j1yBB1jOa2acnzfmIX27aRNOYwQ9XXev9fLZiR6lvrN9blfW1FeQM+XQ9X+f0MszCJQSRUssTH/+SoPCPU6vETgaiFrz8LVY0x0/6ga/AgDPYJ3e1Cl6GIb43776+w1haT/E1JjHLzRX63ZO4SNvdNbSSKaGSMeRWqhIs0d7+69OBtmtuJoxENfzSwWTPL8walR40YUnefm3DY6xAolkR7kncwiqnzjM18TnlJ836DfID/+ZzE4dxo2yxDtMKdQO11rmDjn/3BQ6iyrWcAwXplCWwE6XAnL3uSoWgNdMGBvC1qOI5cb7GJ1yQl2iZjW2Cg5z+jgpLMZHtgmWxogqeN4R+8Davtmh8ZRkUsIvBgMNlas7IyDxp7yaejmc8hLJcvVjnVtYpR/ZwrZ8UwvOzzC8HzSBCZ8WXmAEjctvqgUNklwwd7TmnaAMM5I2M2tXUme9j0kNmqwJtDZ7BfkMEbtQ0eQE5d/b1yb3OgN4MFZlia3HcAlPB2eah9+jnyfcOIQJnM6bDCSSVqnTRPCsXpdzG2SW+Q4vi5vMNSMhA3FRarDVb+wX4ObJToaqj9onT32jQw6dUOi+1oJfxY7kSvx4bM2L2cpjgyTdaQgdX4LL8J6rw25tW10zuRCX5CujThaTgMlgswg2arGDDoNdX5p2/IfYJG37gT3HvFF+C0odt9V0xXzyDDmJXFT568F9/7CN1vTYnlgdNmh49eLne3gFvtv378nn5kkBPnOpsPRMN5zLKs4MGkeOokSUAo0c9TZCWLO7+UIxpMD72E//iN6f8xDEQOYVvzdWhcMS3W+TVTOo97qMQh7gMOLZ87IpbYjTpF2FzNCQdnOHFL0t4g+dYmi45JfVzdVJBcwwKIYavwOjv8N8DvjXDqmtWBSVVctw13n2q7BPRCY5wOupulJqruGuQfVeCwY02MUKNykxydrumcxbj/ovhoAjVZmdkqwRBmhy42VcS+fbcxnhTmbxOvlHm7/Ewz4Yv9/E2YfTk0ni2KSmtWz+btw2FSkA1JD8ZFa0Zm9MRcYvY2l7StDssWAfh7P04rtHTkTV0lpxlZk8eWa6W4ghb6bCN6nqG7SmNg4mwL13QWfRiTcaBlWFLkPR28ZRDisjAJ6cD4tVdtTZXQH+XLZs66W7r0Pxsadt16zsOiGqWvfQdGvLguZ4YMD1o1sWctWlTYSBhFLI41UfGjW/k9ZvobE+3gHRZoTVkQTMyzRdI7InkYgp6rm1vZo/3ECJYx8NX2Px+8axETT/9UB2gQvyQLabwz8+e+gmLH0qcklbf4Bods3IS6za/1XIE9zz7ikYjlXhS0qRv6uz8g65afNTvuSuyRxTzAf+1QqnssY7Garwrv3fRNIl4RISzwJWVVDqrXTZtAq1aChixECTptXBct0JJTcFURlbvMWmfNZQCWmR+SdESuuhWZ2OmstBjvQ4Dga9iqSyDKNYwNymnf5ClXO1BgnyUDF+T7o4Nv+cdKBqriLCUXBEsVsR+qUcDI4tepiAEwWY3Mq8fAPneeegm0OlHFL4YjzBWSVZOMG7fq3m+dhZcpBogzel5arhLD90tpnY5GQ2Xf+qJ0NDzlOSbdEAJMPxf2+O8fcqwKpxa+SXZbVt5EC8AAt0Qs9iqQT9NfWibl0z+QrSXSDBFVAiEOEMPBt2onG680Nvrf07THGiIcTdMfyNG4zGx/SuGuGUv2lWMPRgHyY8/ajiLyTN81C9PWMfdg+onLrlwDdkOYCP1KIs8XfMqzY/bVQlxKMAZkD2XHHeco6VQJb67j2NCseSaLCi1NssJj/Ism8+XrEmc6CqJD9JkBadU7fXj1r5cTPAtK3EFQ8wehi39hhPaXeqJmwzL2+4WvQNZbSt4PnWt4zjBPXQF5N2iTkQU1M5Zz8rg8Lrw7ByTHQAIR1iT26xi5JcD4g1dc08QXrHJNKFXOoT/zPiIYI6gPMITyFytQ4CqEjGrIVoAncjIpThsS2/QP5xWa47aQzc3RBJMC+EPXX9E1KFZ3NBQiZJsexc2BmggoCW85H1QhqwQLViFeSnc6yzvFmMVtLy94vSWHq0BBg7ZkL1d+hgsIeBYaZKnUo0I8sacf93G+5MYCLVGB1cKWsD9m5kDi9KEwINkUBtE9vHKYFv8XTuhbrNZaL2b8mdJ8czJCVI+VmhOPK3/hFLtMuqify1eZ9lQOP/RYXafd9n9V5yjdbHeAlXA82RrcgylPtJkrfrOqo1hilPhjg+xiZB/OIdPfD4H+jF3CHuB1bzxnt12HaRwENQiILCD140oXx0IU/hxYa1WVV7hwNZr3j/5ukvoG/lYAQucFm2x0Yh2SyWlCZmsu3O0DxPomAKDhGkLnzmxy+rCRAs/bYaZfEie1rilGIM/L2/4yyMUIf7m9kA58HhtfXo4qz2n3kuQHoem1/SOs6ouU5a88zVJekDXFLXPEZ82j9FnGrvIBP4xsyv94D7FMgiIBCY1z/bhwLxzUvog16MceGwG//+phcKhrWewuHWJtpt3JGTVHKdsAPVfrmPERC3qGC05BQy+ghh/7mdy440BwI1XW5lm7JgtrbpVgZG17YuPf0NEC8R8x2F+lwT4MoDKu6GiEa6CYVHrPU6qHju4o7tPC7k9ZYgZ5CySWuuYZLVK7WoNo9IAiblTW04nb1EbiMyu0HVE4Kp0ZYMNt2HI4RNh+F7c5wHfUCfDPfAjJrhQoBEIFVhDP1InDYTAZJtqeQ3+6pBMGhjjyTNJpYBrKOk177Yml0H1w5ZwnCWhhFmR5tK4b/AxozbVJ8Iz+/O6dOF1nLA/lkiNTzgfTZA5M/0Pd5Uw/v0+uXrv5bwbS0CwNUG5WbzVKXpZ/jENi926j2EAAMvMLSIVTzqm4ndgCMzzTtUNyaJmqqwlRMxI3P61AAClaiphE1WDEXKTFmHy0mwrqkYb1vn7BJcgc+2ebYLCLJCvX8hK1BO7Uts6WVoOupmRCJDpJNE2Tu4Q+kU5v2TXpkHWwT4wEWzmymL0J60BurOitNqGfRUhSYtncIwVpNqxUliQY/amqG60YdkWTNHWajMuux+afYGtEi0TpoIKfts7Gz1wbByVXAiBhfbDGZ3CeKFVkC9RuHqxS9NVWVTZARK7YwVurmixjcD2nK2/20s42I0+NZlskqvbawqaQrop+jQZmTgQ6QSlHiEtJFKYPfEO5VzQuJImEc3l6bsWBvzTM1qfCWFv516oj97nZbpNf8oY2Ibq7pSb358EScw7jCVcU87ZZ9kE7tJ3ydnixoZyLk1dSNDBL2mB/S/lH5VQJsUlag7iqJLiwqHBHSWMDJPJlp406t//0tSPQWzVB7UnchvOwwfLnvQQZqX3r8mJbEAETwYcyXAkvwcNDsYWAhLqfu04e2p4yd/RObh/hWB1nbBbTlPu3z3+nemPQWrGpmefbi7XS4dgj4JTWVQ0q25qqfTiW4UK4s3ljozUBESZOZjQOeFHjic8EGZG+9wnZSTN01o5caN7h1WQJ4aQlFuws42vK3BdVbSWCzbYl0UAZkkEV/IgBqmHRJMnI9NOPTnr5RDYiE9HjILT1MJHIi65dUT/p9Ye5/rbz3YoaJweE9C/HqT1rQbQ4FVb6W66DSa+3DGZRPeSedtWGcxvs+9SaaBkigbGrPiAAXm6usafL5a15uSpqiKO8S5ftcyiavYx89juuv+0ad4N/T9qyI3KWoO/KExiBVdtDHi1PdM2FXJkvakXGBluGuNJv6Rdi8scaOoQYkcRnkoa+zWmAtIk6vcd5amHmBgRQqQyr31/eRDkzfpjTAhkrgL+9Nr7s5V2vsqazFB0TLZ7pFrEYtSRSn0gFZjzkoU6gRxr7dCN5HthutcoySd/lzLpZHWDn4Em3EeThsG0FETMg3CvEXP979pdIDV4/8D8vdjSyjI+i3DBACUnhCEwVJrnn904c6ax0fhagSM55azUZ1JlQsQEJGCXQd55l5ew9VlWKw3isRuBT/FeiI6Wa22uOTvi7OHyfGpHJc9fhm1B5ck0ilm2YwryXknNR2jpt8xzRVyE7wSczM8xmOOgl4b+L+sjsOU+55HU0aLaK0sNZxzVkRUzIwnLeP2ADpNDKbrBr92oT862jXd7IrJhk89LABfMCBxonWb7HZrm/aBoAHQ6g0gmIFeKTiJteFPDMe51FlAMYm6O28hYVISBlgxAHFef8WluhhLg98ChVweR5oawp/tNnZWCLk1OsMz/qgNU116PexV5mUlnpVHHOgDkm7LRC+19C4yOlnixHvv4XEOaCy1suDAATlCTExBvRRi3xtlaXEADUpJQHhSHJrNIgH68W3rwjIs3OoK5O3KdsVKHCMC8CZB01JHiH3RNSPErFjJftIIPQhTwry42BVIdefJDeLVij23faTxHKqvlz8gSXaWOjdXJ7KLUa2urgQd6gaRxlWwsprUW0Y9y+5r47D3bAKf/JZ4M4+LoA7/p7nS1psD22/Ywzsp7B9XM9wVK7R4L7scpZ4dCLt0WMLL79M1G3Y3q6BWPLyHQ6KjAVC0Ww/C7ZuygTid6Z0rwWTLbu3hfddYg/sDWLkMOptQigV6CkDta9xnLe+tGJzckiXqeVbJz5tS/Rg+c6cv8nU00/hwVxheq7tcgJDH0BK2KeBbgyhgpNxe5rSlH8S1LIEDhrbZX7vAk+frhFrc9gs5FlyqOz5k3fE6wTDLUmvj5f9ZqYF1Z1sFnCjsO+fsnxaQtibsY3K+vaN80+39EvUmy/CqTBqJQthjp+7B9tBB0wAFu2pzveg2mME7Z+B4fa3URO0k22wf9xZvoEgxZKmffvF1R9fF/on9GtwA3B/b0PXLn+/x+VPzLTVrry6wM+fNNR8FpuTBae0qyPOk9P3EhOeMOD9iSExNQgu0cllxvJ2r6K+FtmCyvR+RYdpnT+cOI3dGYCOnPZcW+yFSI1HeihxO6TFtrpjxSok3VmU0Vtm8Noi7omK4m3pf5IA7PIDED9oznnptTDxN+Tgh44H83btMoIwG57ImodiSSzNJuD5mwAy18kKf91JRq9TNjaWheKmXVNmcK+C2Wk8PP1MLiCg/SUEAap1AdI2YE3mlp/sAN5BHoNhsBTlBPsn0qeeQpyJr/rLEFV6NgtYpnKipmU1mSsKK8EcJrCqf1S2EF6NefcGTlbrCgQxuhl+kwbm9KfySA/1cIhf+V2ZJIQRpSLIUQTwCUvPHN2VcSDcUeQWoeAQNMAYHfuLn5Sm6u87IMkXVvmAMql4DskTSNK1cYk+d/C7svvXszpH+bJYMLuJVmTD9XB3+b44E4Iz760vrS6GcURdPk1QIFHgdqIPlc+yBv0/dr7Q2f2n7xVg1cNrbwaFblyH9zegOGZKmroy7DWYDnGj5+ygT7A75v7zeG0w3EkC1N+iSmCVR6uoRPnsreU+EMQtROhcgRCoxpnpa/33nI1/ApxUdQtd82ufM58UYydn8b/UOMx5ZOC9Jv97Nx40bpAYm+hzk/xPHr0w7UmVGNqZNn+49dBQy21i075KfvEaCVBF+HH4LIMIei5EbWup2oWvIFP2aRDDc8QheW9IRGEIBWCbPtSYCTTY/k//ycairbdEkVC9sOMwpdGPa9LNqsDdQ0iOrkfSLZFBqoLYDSvPyzR8EyQIg8K4oa7ScrnItrLJCx11rOlSGKwupaYiANzv0LiaUIkSeoLybidCxEx3sztcfJ6vhyCkawqr6GGwsOZUwuItzbd4Fxxmz16SfUC/tc6NMUr6MCq1d8pZPXSmqp0xVfXhQsOgDqBQnj072aViHFQu0VPZ+CK4QwF1G1YNy04ZFA/TJ+ZDH03GV6CRlXIC0kuB4nqc+39zt47YOAx2FwcJ/bhqsS4PRt9OTSi0dLE1ECT/3IYLNTMx3R0qGpekq4JXs2jk1ICAnOkqzfPgqx82HnYpNrPvEfKbcS4JCeKiprkdlml24rpm4hArpHFTIw3uMxcP4/TwuKlpptTKzruXqD3A9Ywxw+xV0HBuBZG+gHRtKRGkZfSLbl8YLtgP/hlL6h9dmvsGaQgZugi8B+CQc7OJjJNkHIbxOso4bokoZZHtuD7c2M5dWmDer9bIX0s+T946jQrn+1Q4sHlJdJCZYJIhbNzonRJygT+4IM13dDNUvDegNHTOrDUUx8x8l3YttiCVD7y939zRCC9FeAtVLNa0ku4fUbqWdlaX06NCuoMNM24gtv5mtsd1jILEdwKIPQ5wVHc9HAHvXFLPn/VDtmdz79F+rsf9E995sunvwEgbAoMBb5bSQ3Jkz9gG9TYXXKAXuzGBPPUfCD8uHTig8eCdHQcFl2Zxyp31anTQ+Jv+opKEvfGsQ/WFINbVC1/3xoXLX2pW+SmpjrJ0rUPvRQDDaQj4Z2Ypm3i+n5cXUQbtcMqcjQfjx6xUyWLAXmAq7/M3L8/k0w3HuhCA20vOTZjzQPF9wZJRwm8vH38n+cDBCbq584kNcHhX/A2dHLUW2TM8DT6dD35wbBdJ5yiuLtlkd/I5rc4kDNPxYIroJFYPWBbPBaAUCf8BXqRAnnl8PR9xxyW8rZdeLiT+Tg4sxhc+gTJyZrjW/re1xTnhsBNtUjUgwHXqVF7DzI44kwhdCdqwoKS+PdmmNE05cLJvjHy+KkwcSchMmkVfY6+AqtLIqEiA8jLq6FLzFcVf5ER26vG3CTLIg66x0VS/ugvZbuDo0CGtZunnobLf9qO29CeodY6EJm733I3Bchx5gsVndDyIZxFU7g6bL6GxM83Kv3T6hZd5qKlSy3JI1hoxO57PXPeQ9vAvHZ5u0UZD4i8Umn6zasbq47eJS33LSLZibjDVaRi9w1ZbTaKCLN8l2fNZyuJxKt8PPCkdanwr18s7trPdwm18G/TT8dNPOigiaeEVgNbCe4EFEkNgGhEn/o4gJ3iucsYRU9AMwVOEnFSJjykcVDIR/gDhPkAP/f2mjxkfpFE6QWYu5DPf5WEETKaSnPqrootRieTbHhqEi/Kf9on2/eTb5SSWmobOBThFT9Rc3IovOjHXT8rINgfYzhNUseaShoUR23Q86q85cH+CUv/oZyY6KXXZE0iY+JjX/jEUaOH5BuXrXsNNwNfkAh33Lims0MDliRZIEcBKU7PKbQe06RMCdmfkvO3BCX9pzjAAqfAIowXo8AAuEnxUxfcBNTTkcyQDTWfwbfH9abmbKCKPNF4Jw2FqrMolGt78YrCUPJNHo1No9AouJk9apTxp8HkFKXS3DovDvBkdknAKD9qAaVTKpidNk/T8hrBxVviTPy5FXKYllSuauhQpn2HQ3SE1T1tE1UANxrlcfLPjFQTik7sm/mh7ZFZzEQbV5ehcSglT1X7kiCXOzFLBhTxF/JcKA0vTzqYAS7sgdU60WPMwrFFXI9llZ77UpcRhW8LnqsHJbzVywoFDOHzWHQu9z6TgD/QsQcZ9uArrv7/7ygrpja7S5dy+G7oXnNHgRvq0rBfEw1AszAas5u3g35JLYrcMaw7+qHh0NTRD+7rlqJK6TzF9rpxzbWOJXMDHr+Hd9R/YKXsdfBQC4quAqaNowj4haOSXTGrP5fVwo4D7ronXuyp6l7ctI6WEjCTr2d1bsVgFHi+6RNwRxDHBZfs/YB1cH3ge0Hk8TEK4UzPu/qY8l7Ih0824w6PlDtgfiPnUsgVmm76MwzJpCo8CJ3YdYCoOLCRMEL9NfFLudnYCZ6DwhXXe1aPU9SJHTKY0FCA7XEg7TkKcZnt6KmtOcIdAisGYmgtlefi2ZqInmSMoHj8T/5ujKFZWBsAbPs7SEtAqxuC/AMLIBtQTAfntAgYAbrLaEsANVsY9gSyCuZESFQLbUi5zHdMQVJkS12Q4oEc6dtxWIu+APGioHEp9nJ5vXmu4miIiMGfqwipZjDc5Ds0WiOhj0qN6z947q8pCxxjbsvjpL7ogJgwozGI6reqzxFEox7iKdWYERcnYng+zU/f/iPsWkmO4+nkL/r03OqzD8bGAogCB4zhoiN+gH5SMEWhW3i8By6oHqmsTt5yGtoQCQvU/o6RW8CZalQRDinbYaXJm8HhhIbD2q0d/X73uyI9dfxJVBX75GSJEDk3SWqcsMsqX+gplEwHsZ1dlY33ZyrgxMdUy8ZERsAa8VK9TLFzlKaDE1EFLRIv+lBQsV/2IV3gmBlU71AG1krhZkE8tUMp9nVgBizMT5mhDtD/2KDgb2bGZ65lNL0QC9VhEKU9YMdTSnKhXkIsBpL7xdSJSrRo6SIf+0/q05mpv5ZBX7NEL32ec6dQBXK/kW4na86tP+lDxtCtLY7Ej99ND0LsAst+CBG6lf58AhAMZbapkhVrO5cJtF3vFtXsJloA/wPCBAFNj1pptsTIZSbdSOuCLYfpwdP9wpyiA2Q60EDA6SNG5D0IkFQ50k1OOI8kmShlGuk31f0NKAwcKLM4WwsrsCxE68/fptH7lJlQE+2Nw4YWtLoDvvdeJm6GazqAHai17s1otLD83t25Y/UlxU6TOjDjPmxnnMQ5I7zb5e9jynYgjya3j11AXFyc9JiNnvCwhVkEqMULGc/+mnxT/F2/QQJajl/kl+QLnghbV0mNFevA2EYn1MtjxqBdiQXcl0x1IN63S2RjFsP0lCBuIBg6VQaARghoD8oO0cBgFlxFHzifIb0oLeyYdN56mHRhC6q169Gqpk+iClknhHbqNm8M9LPS2K4FVM6jyqBTGjOFqsNZ7tmz5BfvYnwMN4AQGLlU1gZ0asYsSdDOCb3D7YZLPznxnDxtMEdRaiuD9DTAInINWwhWr7ywMFvsOJ8lI6NzLOVniRP6nMjugAehMxzNMQawE0LfnJTfXgm8Cr1YseFUyJYoDW3zsB8eBaQHLwZxPbHNY71QtkZOf0Np5/RPX9ITxUz47aHRf0r5RTSLN7TxKB8Kh4KL+DRgGBsFPpEyCekvvacj6pXe2vDVd2X1cnupkP7Ux75AEZpRBMOk4aKYN8CCal+EzpLQeallm/pdA/4I5Mi1Js//EvIuf//6rteLs6+3//Ir8neke7r6BzhtxivlkIR2SeZKjQyfwvtMAOoLWbr9U0TksSk6zm/z5CO0YRgo1S4djtPO4n9hAziDvLsA4AUJluaWLDQmb5eZx5TGf+ENBprPZtjBCHLEPXlWi63LY5sy+MSt3kCADZZu4laanrf7dKe3ez+XLJThlmF0KEy8l9PopuQCquAQJtd8bbvN9LtPYArQH+9FkUrOoc5wA/Zy23+jXqChhdneYIuqsC8dxvNdTV0WLeFW4onMGPYIcrlePpG3tpAVW12C2jvVBEtK4LTl3IJGP5HWm1uUU3m290kgqCNTMur60cfWJC5pDGpkZ/8boDO6k0H5QGW0AEhYIYWPMTcJf6hbw7o00SuEU8fijI8aWd4WPZoCu8qVNBXrZ9oM8bhHGsJYi95lrTbt+mlIgKSYIg+5HiGkIOKNwcc54TfIFYjgL5AO8VN8viTJ5JXXkWf5cQRArUVEWbPFrRiPx57r5Un6sFoX9a/eq1VcXxf01E8YGqeiBQbtv45hfDX5o2yluNuRK9VjnlAfxL086Dk+XjgsMrDOTy7+Q+nEl7F8PMQNdEVotx7U+wp0Hfcdign1kJ8fr9tasKXKMYskwfgZmNnqsRW9S3h+Q73AcjmZPKuTpFghATY631x8bahXnr2UkgLGrNY1dMFqX57rkyV3a/bMEzqcnVVIGlhccteVIfgNj47Krd0IA41vwbVHHypmL0dsLHll0ioqrRPSKv/2KTxd8JTSJjeEE6dVud15YAuuPwoON98Zd6eHfXnooOhwmva48fBc1V/Kkw9XJNqWEMDhZiVsrGuJIJG0bUId472ugNuH0UZs1HCcndRCg6JdHNYFOPTmlqEuUV2mwGNWFE9tZhaeOaKVOtBo7oHbRUdnNCrlN/ne75rl70X2c2ufDpMl5zrawBM+9s8hElFGPHIl5SOdZwI0ApM1GyBPyBvtkiE+IABN9p8PpkeTaokk9ueLQv6alE/1u0SIG+6gLux6l95IzXTm3SfmxqNyNIYB3fDQ4F5nMgPtR30YYH+Wn/28DOLIiNSc4SXiQa1DJw6kjplBwPZehxE5ZPEfOCQgCwqJ/4DNoFTAey9C4RS3xMAPHhrq5LeRpgl2kfYKnzQaYUQvHr9n8q1kohtbzD9lVpx+i8EcX2SvpV8j8xrqwY/s9c47w9+oaSDnjG5S/kFtYEXpYvRfcvutDBWZss5BT0fLVKiF+EVGspTIFWFNn4LfiuTFuxzDdxOljcC6RSJtjdQ6kNnBqw40hlbfQYZaQGRptqCU+rAOFUE4DLIOWk2KZ/ToKUsvPt1uhubB8nhlLb/tsxQ9UFFYtsO4OkX2iBzzXF4ktAxTMRxzkAsSMoR5fZ9UoTXiqtg/BDheClk2rFwiqXwgv1C/NJA0GNlWYIhwRNiyPtYMBFcrQAX0xj1ucfHlzmyGLJuulv29utXrlUGsx5xu6zDbipBH/PrSgj0so/8msCNE0T6vFM+/5x5AGank029C1qHNCMCSVeY6win3DuYFHHkDFYYPTslKph+R1KyudG2ZMO9H4OFd+UQ8CQfoxz9MQntLGa+XuNVSGiaKvufSVcmnnGOImICokAQwaHUj8xCnlNkFohSqRfjzFjvEZnjIbf/g198bc1jQYKB7wkzQQGU2eyjpBd1xvhR6rN1qhdiSQt7o/4WWUnxJQBHg5Vn0Jrmeusl8Y1uXvk9UCNU7CADMWJ3t4ZPUUq1TUNSrHXAvM6uYJUtMIqxMTQxcCw4KQZ+/vUOmm++Qq2YoQ5szmj7k1p2/ZualYOEXgs7iecH8uB7h3JFT4jA+1/NX0YM7p90ucl/B5QXnDdTqiuwO3ePynczwo2bWJ/msjgLkccU/HQYsrqO5lp8aUqQkfcpXp+08YEi22AsuP9Umf/wHUOB+dZ10+5/LgbRdEuTW6jmzI+TYSCai/2R1sH7gK+N7h7Aw6LjzF3E1XdjdXaL+1rIinVOf2nSsvNLi/325o5G0w9F6Ei0Lza/Jqx/ffu6CuAXVzkLy1uZUwRh3wB3WEQQpaJFIYMxOd5I3vm+oJdjkT0L851ICVjXeFtr8tCq7eOCBeYAmLnavYKSlM+9/d3usFdwfyP5AIYTp+L+Ga/bjzqF5U3UvXKqNpLjdvNZ51P6Ej65alN3XiLTdss3sxPdCJZoawHzImbrxgOo4bjmB90Ou2aNbypxfCWNkKoqAa+paGH2dQUrOpwozex8y/VQhvKU0veEjNYpQKynqrdAmFJaWpujHqQH6L7MvHrxxTdtnz5u939bHjfHftwXXSb7U6MI+cOgZQXX8km4A2XYhfhuayBs2deqDkva46Iymk0yLlczZi/34hMVgETz8gAIVmgwzD4hEl4Ji0IYNL9li81zjgCfrKhMX52QMLwmIUQ85CB9ODkDEUkf7j9DU8dUzZBaqko8ME0L6sfMty8o7N+Yp8JAY9yKTgrgo20J6O9FxoXG1ouHW4b/JZTbQHuTaRHyLzZbmlu8+fn6+2tfx/UKgkyrJoHtGcee7Qjo8r+q30Uldb/z3b7FXkZck6Ulr5fl5MLecq8YoZtd/1bQPSmMBjeIdlvv79EuB93EUITTL/pxEUioxlI/OJ/vLj+isVEs6Kaxb5iJTcdyHVOjcNhdMy+RhkngU36JSUKKyMFkhs9JmSfr+XfIXAi87N0DqPnP5QRdWBnhUpJy9uDbjRk4GSw21zFMGxE/E6al1edR/ctfS0v2vYmu/d9j+3Z+90W9BXM18iJVM0Lp3DNBmv5r9W6aS5qIa4nFCox+7/jWoyGwXTEnoa9mnQWpc4fMbu4eZRrkwBJB/uEgLDc8B5MJqYzHqJiXDAGR1piPC8e1tFYE/euUsOR+pXH2QEaGay1FZFbI1PliQ3oNqTdfxlLaXBMEDNxHDUQ0UnpcP2CLLhaQRHGfXUU6S6WUjwfod4elUZAZV+QS6fCSGERgOiL6jUOjM6EyujoGx/PYX1xVkWmE3+2OnaUV20HH/ik3os0qAGO11oQ+f9SRLh0M/dfVZnux5Eb+aPvXl/5a4tzAEuEztq9586nVHKbODDwtAZdYLYrp7tdROdERSbpA99NADMauCeyPemJv1OFnfbYORxvWQkn3ncf1cuocMp08ht8FGW5nJBZWCR/f5JQe4lLOAhoeNAALzHvJNoDJNwGkOegAKIN6i2ntcpY0pN256quKK7WUbdpgxb093RR1O4zT5QYgm8aoqKWEi9pGWvLNUDtcXl3uZdYMEh7R1sZnQ9IhTLapZMC2j/a+jyFcXCL2j9Z+wTMRR4kJYe1NVepcGwOaT/7SKmLmqUXWHw21YneMzjOIcrZKrVb7a+Oy/eGGyUN1O27APNic74PfTRMOkrEh2MQbk2eFdQRs3UXaW2MneJ2gKshvn8DQHlFDq+huxz7TnGDOvtYu+OAr48aGJXL+crUq905T/EF8UpekPDz4vsgw6okthqH1nosFGi23lgos6+qAvwKMpvfKxBfLUzzchpAVi+9oz3yOrYzsxybPf5YlZ4JmPLAV5Zj6YcZgyASPD5GD728mPDAP7HaKF67KGGwAA+EoaQzy1XLLCNxEUjlQVB87SlQbLlaW2jiyrgBWI5atTjrYvlFRS7yYLJCbx9LcHgVCGgdzNKJy5iTM7iP6cFafwpB1Ze2o5TciB5KCxVFyZyP2pE6zkNNxYIV9q8J2GLiszrDjmqTzQPyAt/SruD8D3uqRiIcyac4YA8GOUH1adgMQo3v1s8Ofn6vXgWQ9sge+CQdwcAXjMhXl0sKL2QsiAfiQ3ur9J4aytJmwLDEL/ABAc+kHlKWPfodMQRHdB18PpKY2R7O5M1IRwWMLfwnrNtp9MQjfWkFfP9F0t5wUprFKAnpJ+ETuulMwgBFnE1IHyp51peurHA+Hi8ZFf8xaype9/21ccSrdF36RkVwnhdfAmkTEFgTuig8gK1AUUy/2gj9KEioAIXbNpqZQp78AA';
const f1Scene = () => `<div class="f1-art"><img src="${F1_CAR}" alt="" draggable="false"></div>`;
/* bins: colours from calendar event names (Waste Collection Schedule) */
const BIN_KIND = [[/black/i,'black','#26272b'],[/brown/i,'brown','#9a5a28'],[/green/i,'green','#2f8a45'],[/blue/i,'blue','#2f6fd0'],[/yellow/i,'yellow','#e0b21b'],[/gr[ae]y/i,'grey','#8a8a8a'],[/purple/i,'purple','#7a4fb0'],[/red/i,'red','#c0392b']];
const BIN_BY_NAME = [[/recycl/i,'recycling','#2f8a45'],[/garden|green waste/i,'garden waste','#9a5a28'],[/food|bio|kitchen/i,'food waste','#6d7d2a'],[/metal|plasti/i,'metals and plastics','#e0b21b'],[/glass/i,'glass','#2a8a86'],[/paper|card/i,'paper','#2f6fd0'],[/general|refuse|rubbish|residual|landfill|household/i,'general waste','#26272b']];
const BIN_PRESETS = [[/peterborough/i,{czarny:'general waste','brown':'garden waste',zielony:'recycling'}]];
const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
/* simple YAML writer (objects, lists, text, numbers) for the config generator */
const yamlStr = v => /^[\w.\-\/]+$/.test(v) && !/^(true|false|null|yes|no|on|off|~|-?\d[\d.e+\-]*)$/i.test(v) ? v : JSON.stringify(v);
const flowOk = o => o && typeof o === 'object' && !Array.isArray(o) && Object.values(o).every(v=>typeof v !== 'object' || v === null) && JSON.stringify(o).length < 110;
function toYaml(v,ind = '') {
  if (Array.isArray(v)) return v.map(x=>flowOk(x) ? `${ind}- {${Object.entries(x).map(([k,y])=>`${k}: ${typeof y === 'string' ? yamlStr(y) : y}`).join(', ')}}` : x && typeof x === 'object' ? `${ind}- ${toYaml(x,ind + '  ').trimStart()}` : `${ind}- ${typeof x === 'string' ? yamlStr(x) : x}`).join('\n');
  return Object.entries(v).filter(([,x])=>x !== undefined && x !== null).map(([k,x])=>Array.isArray(x) ? `${ind}${k}:\n${toYaml(x,ind + '  ')}` : x && typeof x === 'object' ? `${ind}${k}:\n${toYaml(x,ind + '  ')}` : `${ind}${k}: ${typeof x === 'string' ? yamlStr(x) : x}`).join('\n');
}
const andList = a => a.length <= 1 ? a.join('') : `${a.slice(0,-1).join(', ')} and ${a.at(-1)}`;
const binArt = (k,i = 0) => `<svg viewBox="0 0 64 86" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="--bin:${k.col}" aria-hidden="true">
  <path class="lid" d="M7 15h50l-3-7H10z" fill="var(--bin)" fill-opacity=".95"/><path d="M27 8V5h10v3"/>
  <path class="bin-body" d="M10 17h44l-4.5 56a4 4 0 0 1-4 3.7H18.5a4 4 0 0 1-4-3.7z"/><path d="M22 28v38M32 28v38M42 28v38" stroke-opacity=".35"/>
  <circle cx="20" cy="79" r="5" fill="var(--base)"/><circle cx="20" cy="79" r="1.4" fill="currentColor"/></svg>`;
const weatherLabels = {'clear-night':'Clear night',cloudy:'Cloudy',exceptional:'Exceptional',fog:'Fog',hail:'Hail',lightning:'Thunderstorm','lightning-rainy':'Thunderstorm with rain',partlycloudy:'Partly cloudy',pouring:'Pouring',rainy:'Rain',snowy:'Snow','snowy-rainy':'Sleet',sunny:'Sunny',windy:'Windy','windy-variant':'Windy and cloudy'};
const weatherGlyph = {'clear-night':'moon',cloudy:'weather',exceptional:'spark',fog:'fog',hail:'snow',lightning:'storm','lightning-rainy':'storm',partlycloudy:'partly',pouring:'rain',rainy:'rain',snowy:'snow','snowy-rainy':'snow',sunny:'sun',windy:'wind','windy-variant':'wind'};
// A drawn weather glyph for the orb: one scene per condition, a sun or a moon by day and night, with small motion.
function weatherIconSVG(state, night) {
  const sun = (x, y, r) => `<g class="wx-sun"><g class="wx-rays" style="transform-origin:${x}px ${y}px">${[0,45,90,135,180,225,270,315].map(a => `<line x1="${x}" y1="${y - r - 2.4}" x2="${x}" y2="${y - r - 5}" transform="rotate(${a} ${x} ${y})"/>`).join('')}</g><circle cx="${x}" cy="${y}" r="${r}"/></g>`;
  const moon = (x, y) => `<path class="wx-moon" transform="translate(${x - 16} ${y - 16})" d="M21 5.5A10.5 10.5 0 1 0 26.5 21 8.5 8.5 0 0 1 21 5.5z"/>`;
  const cloud = (t = '') => `<path class="wx-cloud" ${t ? `transform="${t}"` : ''} d="M9.5 25a5.5 5.5 0 0 1-.9-10.9A7.5 7.5 0 0 1 22.8 12.6 6.2 6.2 0 0 1 22.5 25z"/>`;
  const drops = (n, dy = 0) => Array.from({length: n}, (_, i) => { const x = 11 + i * (n > 3 ? 4.2 : 5); return `<line class="wx-drop" style="animation-delay:${(i * .23).toFixed(2)}s" x1="${x}" y1="${24 + dy}" x2="${x - 1.6}" y2="${28.5 + dy}"/>`; }).join('');
  const flakes = [[11, 27], [16, 28.5], [21, 27]].map(([x, y], i) => `<circle class="wx-flake" style="animation-delay:${(i * .5).toFixed(1)}s" cx="${x}" cy="${y}" r="1.8"/>`).join('');
  const bolt = `<path class="wx-bolt" d="M17.5 19 12.5 26.5h3.6l-1.2 5L21 23.6h-3.6z"/>`;
  const up = cloud('translate(0 -5)');
  const night_ = !!night;
  const art = {
    sunny: night_ ? moon(16, 16) : sun(16, 16, 6.2),
    'clear-night': moon(16, 16),
    partlycloudy: (night_ ? moon(12, 11) : sun(12, 11, 4.6)) + cloud('translate(4.5 3.5) scale(.86)'),
    cloudy: cloud('translate(0 -1)'),
    fog: up + `<g class="wx-fog"><line x1="7" y1="23" x2="25" y2="23"/><line x1="10" y1="27" x2="28" y2="27"/></g>`,
    rainy: up + drops(3),
    pouring: up + drops(5),
    lightning: up + bolt,
    'lightning-rainy': up + bolt + `<line class="wx-drop" x1="9" y1="24" x2="7.6" y2="28"/><line class="wx-drop" style="animation-delay:.3s" x1="24" y1="24" x2="22.6" y2="28"/>`,
    snowy: up + flakes,
    'snowy-rainy': up + drops(2) + `<circle class="wx-flake" cx="21.5" cy="27" r="1.35"/>`,
    hail: up + [[11, 27], [16, 28.5], [21, 27]].map(([x, y], i) => `<circle class="wx-hail" style="animation-delay:${(i * .3).toFixed(1)}s" cx="${x}" cy="${y}" r="1.7"/>`).join(''),
    windy: `<g class="wx-wind"><path d="M5 12h14a3.2 3.2 0 1 0-3.2-3.2"/><path d="M5 17.5h19a3.4 3.4 0 1 1-3.4 3.4"/><path d="M5 23h8"/></g>`,
    'windy-variant': cloud('translate(2 -7) scale(.9)') + `<g class="wx-wind"><path d="M6 21h15a3 3 0 1 1-3 3"/><path d="M6 26h9"/></g>`,
    exceptional: `<path class="wx-cloud" d="M16 4.5 29 27H3z"/><line class="wx-fog" x1="16" y1="12.5" x2="16" y2="19.5"/><circle class="wx-bolt" cx="16" cy="23.2" r="1.3"/>`
  }[state] || cloud('translate(0 -1)');
  return `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">${art}</svg>`;
}
const windDirs = ['N','NE','E','SE','S','SW','W','NW'];
const stl = state => stateLabels[state] ? T(stateLabels[state]) : state;
const country = c => c;
const rnd = i => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
const cloudPath = 'M-58 24c-14 0-23-10-21-21s13-18 25-16c4-16 20-26 38-24s30 14 32 30c12-4 26 2 30 14s-2 23-17 23z';
function weatherScene(cond,night,temp) {
  const c = cond || 'cloudy', is = (...k) => k.includes(c);
  const rain = is('rainy','pouring','lightning-rainy','snowy-rainy'), snow = is('snowy','snowy-rainy'), hail = is('hail'), storm = is('lightning','lightning-rainy');
  const fog = is('fog'), wind = is('windy','windy-variant'), clear = is('sunny','clear-night'), partly = is('partlycloudy','windy-variant');
  const sky = clear || partly || wind || is('exceptional');
  const dark = rain || snow || storm || hail;
  const clouds = clear ? 0 : partly ? 2 : wind ? 1 : fog ? 1 : 3;
  let s = '';
  if (sky && !night) s += `<circle class="halo" cx="250" cy="96" r="120" fill="url(#wx-glow)" stroke="none"/><g class="rays">${Array.from({length:12},(_,i)=>{ const a = i / 12 * Math.PI * 2; return `<path d="M${(250 + Math.cos(a) * 48).toFixed(1)} ${(96 + Math.sin(a) * 48).toFixed(1)}L${(250 + Math.cos(a) * 62).toFixed(1)} ${(96 + Math.sin(a) * 62).toFixed(1)}"/>`; }).join('')}</g><circle class="sun-core" cx="250" cy="96" r="36"/>`;
  if (sky && night) s += Array.from({length:16},(_,i)=>`<circle class="star" cx="${(70 + rnd(i) * 660).toFixed(0)}" cy="${(18 + rnd(i + 40) * 120).toFixed(0)}" r="${(1 + rnd(i + 80) * 1.4).toFixed(1)}" style="--dl:${(-rnd(i + 9) * 3).toFixed(2)}s"/>`).join('') + '<path class="moon" d="M262 58a40 40 0 1 0 34 60 33 33 0 1 1-34-60z"/>';
  const spots = [[340,96,1.25,26,34],[560,70,1,34,-44],[170,128,.9,30,38]];
  s += spots.slice(0,clouds).map(([x,y,k,d,dx])=>`<g transform="translate(${x} ${y}) scale(${k})"><path class="cloud${dark ? ' dark' : ''}" style="--dur:${d}s;--dx:${dx}px" d="${cloudPath}"/></g>`).join('');
  if (rain) { const n = is('pouring') ? 72 : 44, t = is('pouring') ? .55 : .95; s += Array.from({length:n},(_,i)=>{ const x = 120 + rnd(i) * 560, y = 118 + rnd(i + 99) * 40; return `<path class="drop" style="--t:${t}s;--dl:${(-rnd(i + 7) * t).toFixed(2)}s" d="M${x.toFixed(0)} ${y.toFixed(0)}l-4 13"/>`; }).join(''); }
  if (snow || hail) { const n = hail ? 50 : 46; s += Array.from({length:n},(_,i)=>{ const t = hail ? 1.3 + rnd(i) * .5 : 5 + rnd(i) * 4; return `<circle class="flake" style="--t:${t.toFixed(2)}s;--dl:${(-rnd(i + 3) * t).toFixed(2)}s" cx="${(110 + rnd(i + 21) * 580).toFixed(0)}" cy="${(110 + rnd(i + 61) * 40).toFixed(0)}" r="${(hail ? 1.6 : 2 + rnd(i + 5) * 2).toFixed(1)}"/>`; }).join(''); }
  if (storm) s += '<rect class="flash" x="-40" y="-40" width="880" height="380"/><path class="bolt" d="M372 132l-20 44h17l-11 38 36-52h-18l14-30z"/>';
  if (fog) s += [150,172,194,216,238].map((y,i)=>`<path class="fogline" style="--dur:${8 + i * 2}s;--dx:${i % 2 ? -36 : 36}px" d="M${60 + i * 18} ${y}q40-9 80 0t80 0t80 0t80 0t80 0t80 0t80 0"/>`).join('');
  if (wind) s += [[110,128],[150,162],[96,196]].map(([x,y],i)=>`<path class="gust" pathLength="1" style="--dl:${i * .55}s" d="M${x} ${y}h${260 - i * 40}c26 0 34-30 12-34s-26 18-10 22"/>`).join('');
  const smoke = temp != null && temp < 12 ? '<path class="smoke" pathLength="1" d="M587 150c-7-8 6-13 0-21s6-13 0-21"/>' : '';
  s += `<path class="far" d="M0 232c120-22 240-12 330-18s250-24 470-6"/>
    <path class="ground" d="M0 254c110-10 210-4 300-6s300-12 500 2"/>
    <g class="tree"><path d="M120 252v-34M104 218l16-34 16 34zM160 252v-24M148 228l12-26 12 26z"/><path d="M712 252v-30M698 222l14-30 14 30z"/></g>
    <path d="M488 198l62-46 62 46M500 189v63h100v-63M579 160v-14h14v25"/><rect class="window" x="515" y="205" width="24" height="20" rx="2"/><path d="M527 205v20M515 215h24" opacity=".6"/><rect x="560" y="216" width="20" height="36" rx="2"/>${smoke}`;
  return `<svg class="wx-scene" viewBox="0 0 800 270" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><defs><radialGradient id="wx-glow"><stop offset="0" stop-color="#f6b36b" stop-opacity=".38"/><stop offset="1" stop-color="#f6b36b" stop-opacity="0"/></radialGradient></defs>${s}</svg>`;
}
const boilerArt = `<svg class="boiler-art" viewBox="0 0 200 210" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect x="45" y="8" width="110" height="138" rx="12"/><rect x="72" y="24" width="56" height="20" rx="4"/><path d="M80 34h22" opacity=".6"/>
  <circle cx="80" cy="60" r="5"/><circle cx="120" cy="60" r="5"/><rect x="74" y="76" width="52" height="52" rx="9" opacity=".8"/>
  <path class="flame" d="M100 122c-12-5-12-18-1-31 1 8 7 9 6 17 3-2 5-5 5-9 7 9 3 21-10 23z"/>
  <path d="M65 146v26M88 146v26M112 146v26M135 146v26" opacity=".7"/>
  <path class="flow" d="M65 172v20h135M88 172v12h112M112 172v6h88"/>
  <circle class="pump" cx="150" cy="192" r="7"/><path class="pump" d="M150 186v12M144 192h12" opacity=".7"/>
</svg>`;
// old bookmarks used Polish slugs; they still open the right page
const pageOfHash = {...Object.fromEntries(Object.entries(pages).map(([k,v])=>[v,k])), f1:'sports', pokoje:'rooms', klimat:'climate', pogoda:'weather', energia:'energy', kosze:'bins', ustawienia:'settings'};
const sensorGlyph = {window:'door',door:'door',leak:'water',motion:'sensor',co:'shield',battery:'bolt',pm:'fan',aq:'fan',temperature:'thermo',humidity:'water'};
const deviceGlyph = {washer:'wash',dryer:'wash',purifier:'fan',printer:'device',pet_feeder:'device',litter_box:'device'};
const deviceLabels = {status:'Status',stage:'Stage',remaining:'Remaining',progress:'Progress',end_time:'Ends',layer:'Layer',total_layers:'Layers',task:'Job',nozzle:'Nozzle',nozzle_target:'Nozzle · target',bed:'Bed',bed_target:'Bed · target',pm25:'PM2.5',filter:'Filter',portions:'Portions',visits:'Visits today',weight:'Cat weight',duration:'Visit length',uses:'Uses',last:'Last portion',battery:'Battery',bin_full:'Bin',water_full:'Water tank',program:'Program',temperature:'Temperature',entity:'Device'};
const deviceActions = {clean:'Clean',feed:'Feed',pause:'Pause',resume:'Resume',stop:'Stop',power:'Power',light:'Light'};
const deviceSkip = new Set(['type','name','switches','problems','camera','image','style']);
const money = (row) => {
  const v = Number(row?.state);
  if (!available(row) || !Number.isFinite(v)) return '—';
  const unit = row.attrs.unit_of_measurement || '';
  return /aud|\$/i.test(unit) ? `$${v.toFixed(2)}` : /gbp|£/i.test(unit) ? `£${v.toFixed(2)}` : /eur|€/i.test(unit) ? `${v.toFixed(2)} €` : format(v,unit);
};

class HearthHome extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode:'open'});
    this.ui = {page:'home', area:'', event:null};
    this.events = [];
    this.pending = new Set();
    this.targets = new Map();
    this.powerLog = [];
    this.signatures = {};
    this.onPop = () => this.fromHash();
    this.darkQuery = matchMedia('(prefers-color-scheme: dark)');
    this.themeMode = 'auto';
    try { this.themeMode = localStorage.getItem('hearth-home:theme') || 'auto'; } catch {}
    this.lookPick = '';
    try { this.lookPick = localStorage.getItem('hearth-look') || ''; } catch {}
    this.darkQuery.addEventListener?.('change',() => { if (this.themeMode === 'auto') this.queue(); });
  }

  setConfig(config) {
    this.config = config || {};
    this.applyLang();
    this.invalidate();
    this.queue();
  }

  set narrow(v) { this._narrow = !!v; this.queue(); }
  set hass(hass) {
    if (!hass) return;
    const us = hass.config?.unit_system || {};
    METRIC_LEN = us.length !== 'mi'; METRIC_TEMP = us.temperature !== '°F';
    const old = this._hass;
    this._hass = hass;
    this.applyLang();
    if (old?.states !== hass.states) this.choreScan(old?.states, hass.states);
    if (old?.states && old.states !== hass.states && old.connected !== false && hass.connected !== false && this.isConnected) this.observeEvents(old.states, hass.states || {});
    if (old?.states !== hass.states || old?.areas !== hass.areas || old?.devices !== hass.devices || old?.entities !== hass.entities || old?.user?.id !== hass.user?.id) this.invalidate();
    this.queue();
  }

  getCardSize() { return 8; }

  applyLang() {}  // English only

  connectedCallback() {
    if (this.config?.load_font !== false && !document.querySelector('[data-hearth-font]')) {
      // bundled with Hearth (variable weight, no Google Fonts request; works offline and in the app)
      const base = (document.querySelector('script[src*="hearth-home.js"]')?.src || '/hearth_static/hearth-home.js').replace(/hearth-home\.js.*$/,'');
      const st = document.createElement('style');
      st.dataset.hearthFont = '';
      st.textContent = `@font-face{font-family:'Inter Tight';font-style:normal;font-weight:100 900;font-display:swap;src:url(${base}fonts/inter-tight-latin-wght-normal.woff2) format('woff2-variations'),url(${base}fonts/inter-tight-latin-wght-normal.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:'Inter Tight';font-style:normal;font-weight:100 900;font-display:swap;src:url(${base}fonts/inter-tight-latin-ext-wght-normal.woff2) format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}`;
      document.head.append(st);
    }
    if (!this.root) this.mount();
    window.addEventListener('popstate',this.onPop);
    window.addEventListener('hashchange',this.onPop);
    this.onResize ||= () => this.revealTab();
    // phones: the menu floats at the bottom; it slides away while reading down and returns on the way up
    this.onScroll ||= () => {
      const nav = this.$('.nav'); if (!nav) return;
      const box = this.getBoundingClientRect(), y = -box.top, was = this._scrollY ?? 0;
      if (Math.abs(y - was) < 8) return;
      this._scrollY = y;
      nav.toggleAttribute('data-away', y > was && y > 60 && box.bottom - window.innerHeight > 60);
    };
    this.scrollRoots = [];
    for (let r = this.getRootNode(); r; r = r.host?.getRootNode()) { r.addEventListener('scroll', this.onScroll, {capture:true, passive:true}); this.scrollRoots.push(r); }
    window.addEventListener('resize',this.onResize);
    this.fromHash(true);
    this.tick();
    this.watchIdle();
    this.clockTimer = setInterval(() => { this.tick(); if (this.ui.page === 'sports') this.queue(); this.ambientTick(); this.planShow(); }, 10000);
    this.queue();
  }

  disconnectedCallback() {
    this.unsubscribeForecast();
    window.removeEventListener('resize',this.onResize);
    (this.scrollRoots || []).forEach(r => r.removeEventListener('scroll', this.onScroll, {capture:true}));
    clearInterval(this.clockTimer);
    this.planStop?.();
    this.closeAmbient();
    this.unwatchIdle();
    clearTimeout(this.eventTimer);
    clearTimeout(this.toastTimer);
    window.removeEventListener('popstate',this.onPop);
    window.removeEventListener('hashchange',this.onPop);
    this.resetTileLight();
    this.ui.event = null;
  }

  invalidate() { this.model = null; }

  /* ---------- Hearth ---------- */
  hearth() {
    const now = Date.now();
    if (this._hass && !this._hearthBusy && (!this._hearthAt || now - this._hearthAt > 60000)) {
      this._hearthBusy = true;
      this._hass.callWS({type:'hearth/overview'}).then(d=>{ this._hearthData = d; this._hearthAt = Date.now(); this.invalidate(); this.queue(); if (this._amb) this.drawAmbient(); })
        .catch(()=>{ this._hearthAt = Date.now(); }).finally(()=>{ this._hearthBusy = false; });
    }
    return this._hearthData || null;
  }
  hearthDay() {
    const now = Date.now();
    if (this._hass && !this._dayBusy && (!this._dayAt || now - this._dayAt > 300000)) {
      this._dayBusy = true;
      this._hass.callWS({type:'hearth/analysis',period:'day'}).then(d=>{ this._dayData = d; this._dayAt = Date.now(); this.invalidate(); this.queue(); })
        .catch(()=>{ this._dayAt = Date.now(); }).finally(()=>{ this._dayBusy = false; });
    }
    return this._dayData || null;
  }
  /* one line for the stage: the same glance as the energy tile */
  hoenxLine() {
    const h = this._hass; if (!h) return '';
    const c = this.tcfg('hoenx'), num = id => { const v = parseFloat(h.states[id]?.state); return isFinite(v) ? v : null; };
    const d = this._dayData, o = this._hearthData, t = d && d.total;
    const dmd = o && o.energy && o.energy.demand, cost = t ? t.import_cost + ((o && o.energy && o.energy.daily_charge) || 0) + (dmd ? dmd.max_kw * dmd.rate / 100 : 0) - t.feed_in : null;
    const k = v => v == null ? null : `${v.toFixed(v >= 10 ? 0 : 1)} kWh`;
    return [num(c.pv_today) != null && `Solar ${k(num(c.pv_today))}${num(c.pv_forecast) != null ? ` of ${k(num(c.pv_forecast))}` : ''}`,
      num(c.ess_soc) != null && `${this.tcfg('neoess').name || 'Battery'} ${Math.round(num(c.ess_soc))}%`,
      num(c.ev_soc) != null && `${this.tcfg('charge').name || 'EV'} ${Math.round(num(c.ev_soc))}%`,
      num(c.used_today) != null && `used ${k(num(c.used_today))}`, cost != null && `cost $${cost.toFixed(2)}`].filter(Boolean).join(' · ');
  }
  /* Home energy: the home's energy at a glance (overridable with `hoenx:` in the card config). */
  hoenxRows() {
    const h = this._hass; if (!h) return '';
    const c = this.tcfg('hoenx',this.config?.hoenx || {});
    const num = id => { const v = parseFloat(h.states[id]?.state); return isFinite(v) ? v : null; };
    const kwh = v => v == null ? '—' : `${v.toFixed(v >= 10 ? 0 : 1)} kWh`, pct = v => v == null ? '—' : `${Math.round(v)}%`;
    const d = this.hearthDay(), o = this.hearth(), t = d && d.total;
    const dmd = o && o.energy && o.energy.demand, cost = t ? t.import_cost + ((o && o.energy && o.energy.daily_charge) || 0) + (dmd ? dmd.max_kw * dmd.rate / 100 : 0) - t.feed_in : null;
    const rows = [
      ['PV forecast',kwh(num(c.pv_forecast))],['Produced',kwh(num(c.pv_today))],
      ['Battery',`${num(c.ess_soc) == null ? '' : pct(num(c.ess_soc))}${(()=>{ const rt = o && o.energy && o.energy.battery_runtime; return !rt || !(rt.hours > 0) ? '' : (num(c.ess_soc) == null ? '' : ' · ') + (rt.hours >= 48 ? '2+ days' : `${Math.floor(rt.hours)}h ${Math.round((rt.hours % 1) * 60)}m left`); })() || '—'}`,this.tcfg('neoess').name],['EV',pct(num(c.ev_soc)),this.tcfg('charge').name],
      ['Used',kwh(num(c.used_today))],['Cost',cost == null ? '—' : `${cost < 0 ? '-' : ''}$${Math.abs(cost).toFixed(2)}`],
    ];
    return `<div class="hoenx">${rows.filter(([k])=>this.shown('hoenx',k)).map(([k,v,lab])=>`<span><small>${escapeHTML(lab || k)}</small><b>${escapeHTML(v)}</b></span>`).join('')}</div>`;
  }
  hearthAgenda() {
    const now = Date.now(), hass = this._hass; if (!hass) return {events:this._axEvents || [], todos:this._axTodos || []};
    const cals = Array.isArray(this.config?.calendars) ? this.config.calendars : Object.keys(hass.states).filter(id=>id.startsWith('calendar.') && !/workday/.test(id));
    const lists = Array.isArray(this.config?.todo) ? this.config.todo : Object.keys(hass.states).filter(id=>id.startsWith('todo.'));
    if (hass.callApi && !this._axCalBusy && (!this._axCalAt || now - this._axCalAt > 10 * 60e3)) {
      this._axCalBusy = true;
      const a = new Date(); a.setHours(0,0,0,0); const b = new Date(a.getTime() + 8 * 864e5);
      Promise.all(cals.map(id=>hass.callApi('GET',`calendars/${id}?start=${encodeURIComponent(a.toISOString())}&end=${encodeURIComponent(b.toISOString())}`).then(list=>(list || []).map(ev=>({...ev,cal:id}))).catch(()=>[])))
        .then(all=>{ this._axEvents = all.flat().map(ev=>({title:ev.summary || '', start:ev.start?.dateTime || ev.start?.date || ev.start, end:ev.end?.dateTime || ev.end?.date || ev.end, allDay:Boolean(ev.start?.date && !ev.start?.dateTime), cal:ev.cal}))
          .filter(ev=>Date.parse(ev.end || ev.start) >= Date.now()).sort((x,y)=>Date.parse(x.start) - Date.parse(y.start)); this._axCalAt = Date.now(); this.invalidate(); this.queue(); })
        .finally(()=>{ this._axCalBusy = false; });
    }
    // to-do lists refresh when their item count changes, or every five minutes
    const sig = lists.map(id=>`${id}:${hass.states[id]?.state}`).join('|');
    if (!this._axTodoBusy && (sig !== this._axTodoSig || !this._axTodoAt || now - this._axTodoAt > 5 * 60e3)) {
      this._axTodoBusy = true; this._axTodoSig = sig;
      Promise.all(lists.map(id=>hass.callWS({type:'todo/item/list',entity_id:id}).then(r=>(r.items || []).filter(i=>i.status === 'needs_action').map(i=>({...i,list:id}))).catch(()=>[])))
        .then(all=>{ this._axTodos = all.flat(); this._axTodoAt = Date.now(); this.invalidate(); this.queue(); })
        .finally(()=>{ this._axTodoBusy = false; });
    }
    return {events:this._axEvents || [], todos:this._axTodos || [], cals, lists};
  }
  /* ---- per-tile settings (saved in Hearth, shared by every screen) ---- */
  tileSchema() {
    // Sensors default to what Hearth is set up with (src = path in the Hearth profile), else the first
    // matching entity found in this Home Assistant — nothing here is specific to one house.
    const e = (key,label,dom,src,auto = {}) => ({key,label,type:'entity',dom,src,auto});
    const n = (key,label,def,unit,src) => ({key,label,type:'number',def,unit,src});
    const t = (key,label,src,def) => ({key,label,type:'text',src,def});
    const KWH = /kwh|wh$/i, PW = /^(k?w)$/i, TODAY = /today|daily|day/i;
    const pvDay = {dc:'energy',unit:KWH,re:/(pv|solar).*(gener|produc|yield|energy|today)|(gener|produc|yield).*(today|daily)/i,also:TODAY};
    const fc = {unit:KWH,re:/forecast.*today|today.*forecast/i};
    const load = {dc:'energy',unit:KWH,re:/(consum|load|house|home|usage)/i,also:TODAY};
    const bsoc = {dc:'battery',unit:/%/,re:/(batt|ess|soc|powerwall|storage)/i,not:/(phone|iphone|ipad|watch|car|ev|vehicle|tesla_model|sealion|leaf|remote|sensor_battery|door|motion|button)/i};
    const evsoc = {unit:/%/,re:/(car|ev_|vehicle|tesla|byd|sealion|model_|leaf|ioniq|kona|id\d|polestar|mg4).*(batt|soc|level|charge)/i};
    return {
      hoenx:{title:'Home energy',fields:[e('pv_forecast','PV forecast today','sensor','solar.today',fc),e('pv_today','PV produced today','sensor','day.pv',pvDay),e('ess_soc','Home battery SoC','sensor','battery.soc',bsoc),e('ev_soc','EV SoC','sensor','ev.soc',evsoc),e('used_today','House used today','sensor','day.load',load),t('title','Tile name',null,'')],
        rows:['PV forecast','Produced','Battery','EV','Used','Cost']},
      chores:{title:'Chores & stars',fields:[t('list','Chores, with commas. Days in brackets: Make bed, Pack bag (Mon-Fri), Dishwasher',null,''),t('who','Name (optional)',null,''),n('goal','Stars to reach each week (0 = set by itself)',0,''),t('reward','Reward (optional)',null,'')],rows:['On home page']},
      display:{title:'Ambient screen',fields:[n('idle_min','Start after idle (0 = only by hand)',10,'min'),n('dim_from','Night dim from',22,'h'),n('dim_to','Night dim until',6,'h'),n('dim_level','Night brightness',30,'%'),t('photos','Photo folder (Home Assistant media, empty = My media/photos)',null,''),t('pin','Wall screen PIN, 4 to 8 digits (empty = no lock)',null,'')],
        rows:['Flow','Photos','Chores','Price','Battery','Car','Next event','Bills due','Bins','Weather']},
      weather:{title:'Weather',fields:[e('weather','Weather entity','weather','weather',{})],rows:['High / low','Rain next 12h','UV · wind','Moon']},
      today:{title:'Solar · today',fields:[e('used','House used today','sensor','day.load',load),e('pv','PV produced today','sensor','day.pv',pvDay),e('fc','PV forecast today','sensor','solar.today',fc),
        e('chg','Battery charged today','sensor','day.charge',{dc:'energy',unit:KWH,re:/batt.*charg(?!.*dis)/i,also:TODAY}),e('dis','Battery discharged today','sensor','day.discharge',{dc:'energy',unit:KWH,re:/batt.*discharg/i,also:TODAY}),
        e('imp','Grid import today','sensor','day.import',{dc:'energy',unit:KWH,re:/(grid.*(import|consum|from))|import/i,also:TODAY,not:/(rate|price|tariff|cost)/i}),e('exp','Exported today','sensor','day.export',{dc:'energy',unit:KWH,re:/(export|feed.?in|to.?grid)/i,also:TODAY})],
        rows:['House used','PV produced','Battery charged','Exported']},
      price:{title:'Price now',fields:[n('cheap_c','Cheap at or below',12,'c/kWh','tariff.cheap'),n('peak_c','Peak at or above',40,'c/kWh','tariff.peak'),
        e('bill_cost','Retailer: usage cost this bill','sensor',null,{dc:'monetary',re:/consumption.?cost|usage.?cost/i}),e('bill_credit','Retailer: feed-in credit this bill','sensor',null,{dc:'monetary',re:/feed.?in.?credit/i,also:/period/i}),
        e('bill_projection','Retailer: bill projection','sensor',null,{dc:'monetary',re:/bill.?projection|projected/i})],rows:['Bar','Feed-in now','Cheap window','Daily supply','Demand peak','Demand window','Bill so far','Feed-in credit','Bill projection']},
      neoess:{title:'Home battery',fields:[t('name','Battery name','names.battery','Home battery'),e('bat_kw','Battery power','sensor','battery.power',{dc:'power',unit:PW,re:/batt/i}),
        n('sign','Power sign: +1 = discharging positive, -1 = charging positive',1,'','battery.sign')],rows:['Stored','Usable above reserve','Room to full','Lasts until','Plan']},
      charge:{title:'EV · Charge',fields:[t('name','EV name','names.ev','EV'),e('ev_soc','EV SoC','sensor','ev.soc',evsoc),e('ev_plug','Plugged-in sensor','binary_sensor','ev.plug',{re:/(plug|connected|charging|charger)/i}),
        e('ev_kw','Charger power','sensor','charger.power',{dc:'power',unit:PW,re:/(charger|wall.?connector|evse|wallbox|zappi|easee|juice)/i}),e('ev_session','Session energy','sensor',null,{unit:KWH,re:/session|added/i}),
        e('grid_kw','Grid power','sensor','grid',{dc:'power',unit:PW,re:/grid/i,not:/(today|daily|total|energy)/i}),
        n('target','Target',80,'%'),n('ev_kwh','EV battery size',60,'kWh','ev.capacity'),n('charger_kw','Charger max',7,'kW','ev.charger_kw')],rows:['To target','Source','Cost','This session','Advice']},
      internet:{title:'Internet',fields:[e('download','Download speed test','sensor',null,{dc:'data_rate',re:/(fast_com|speedtest|internet).*down/i,also:/fast_com/i}),e('ping','Ping','sensor',null,{unit:/^ms$/,re:/(starlink|speedtest|internet|wan).*(ping|latency)/i}),
        e('drop','Packet loss / ping drop','sensor',null,{unit:/%/,re:/(drop|loss)/i}),e('online','Connected','binary_sensor',null,{dc:'connectivity',re:/(starlink|internet|wan|router|modem)/i}),
        e('obstructed','Obstructed','binary_sensor',null,{re:/obstruct/i}),e('in_use','Live throughput (down)','sensor',null,{re:/(downlink|download).*(throughput|rate)/i}),e('power','Dish / router power','sensor',null,{dc:'power',re:/(starlink|router|dish)/i}),
        n('good_mbps','Good download',100,'Mbps')],rows:['Ping','Packet loss','In use','Power']},
      car:{title:'Car',fields:[e('odometer','Odometer','sensor',null,{dc:'distance',re:/odometer|mileage/i,not:/service/i}),e('soc','Battery level','sensor','ev.soc',{unit:/%/,re:/(car|ev_|vehicle|tesla|byd|sealion|sl7|model_).*(batt|soc|level)/i}),
        e('range','Range (car estimate)','sensor',null,{dc:'distance',re:/range|endurance/i}),
        e('tyre_fl','Tyre pressure: front left','sensor',null,{dc:'pressure',re:/front.?left.*(tire|tyre)|(tire|tyre).*front.?left/i}),e('tyre_fr','Tyre pressure: front right','sensor',null,{dc:'pressure',re:/front.?right.*(tire|tyre)|(tire|tyre).*front.?right/i}),e('tyre_rl','Tyre pressure: rear left','sensor',null,{dc:'pressure',re:/rear.?left.*(tire|tyre)|(tire|tyre).*rear.?left/i}),e('tyre_rr','Tyre pressure: rear right','sensor',null,{dc:'pressure',re:/rear.?right.*(tire|tyre)|(tire|tyre).*rear.?right/i}),
        e('locked','Locked','binary_sensor',null,{re:/(sl7|car|vehicle|tesla|byd|sealion).*lock/i}),e('doors','Doors','binary_sensor',null,{dc:'door',re:/(sl7|car|vehicle|tesla|byd|sealion).*doors?\b/i}),e('windows','Windows','binary_sensor',null,{dc:'window',re:/(sl7|car|vehicle|tesla|byd|sealion).*windows?\b/i}),e('frunk','Boot or frunk','binary_sensor',null,{re:/(sl7|car|vehicle|tesla|byd|sealion).*(frunk|boot|trunk|bonnet|hood)/i}),
        e('updated','Last update from the car','sensor',null,{dc:'timestamp',re:/(sl7|car|vehicle|tesla|byd|sealion).*(updated|last.?seen|last.?sync)/i}),n('tyre_target','Tyre pressure to aim for (door placard)',280,'kPa'),e('charger_energy','Home charger energy (lifetime kWh)','sensor','charger.energy',{dc:'energy',re:/(charger|wall.?connector|evse|wallbox).*energy/i,not:/session/i}),
        n('l_per_100','Petrol car to compare (L/100 km)',7,'L/100km'),n('fuel_price','Petrol price',1.8,'$/L'),n('public_spend','Public charging spent (not measured)',0,'$'),n('days','Period',365,'days')],rows:['Vehicle','Costs','Monthly','Efficiency']},
      flow:{title:'Energy flow',fields:[e('pv','Solar power','sensor','solar.power',{dc:'power',unit:PW,re:/(pv|solar)/i,not:/(forecast|today|total)/i}),
        e('grid','Grid power (+ import)','sensor','grid',{dc:'power',unit:PW,re:/grid/i,not:/(today|daily|total|energy)/i}),
        e('battery','Battery power','sensor','battery.power',{dc:'power',unit:PW,re:/batt/i}),e('load','House power','sensor','load',{dc:'power',unit:PW,re:/(house|home|load|consum)/i,not:/(today|daily|total)/i}),
        e('ev_power','EV charger power','sensor','charger.power',{dc:'power',unit:PW,re:/(charger|wall.?connector|evse|wallbox|zappi|easee|juice)/i}),
        e('soc','Home battery SoC','sensor','battery.soc',bsoc),e('ev_soc','EV SoC','sensor','ev.soc',evsoc),
        n('grid_invert','Flip grid sign (1 = export is positive)',0,'','grid_invert'),n('battery_invert','Flip battery sign (1 = charging is negative)',1,'','battery.invert')]},
      alerts:{title:'Energy alerts',fields:[n('soc_low','Alert when any SoC is below',30,'%'),
        n('import_kw','Grid import outside the cheap window above',0.3,'kW'),n('export_kw','Feed-in outside the cheap window above',0.3,'kW'),
        n('export_ok_c','Feed-in is fine at or above',20,'c/kWh'),n('big_kw','Big load (house, excl. EV) above',2,'kW'),n('push','Phone push for warnings (1 on, 0 off)',1,''),n('offer_ev','Ask on the phone to schedule EV charging (1/0)',1,''),n('live_push','Live charging notification (1/0)',1,'')],rows:['Home battery low','EV low','Grid import','Cheap feed-in','Big loads','Bill over budget','Battery full outlook','Device batteries'],rowsLabel:'Alert on'},
      plan:{title:'Plan, bill & history',fields:[],rows:['Timeline','Bill','Bills due','Solar week','Forecast','History']},
      bins:{title:'Bins',fields:[],rows:['Waste note']},
      vibe:{title:'Orb vibe',fields:[e('ess','Home battery SoC','sensor','battery.soc',bsoc),e('ev','EV SoC','sensor','ev.soc',evsoc),e('forecast','PV forecast today','sensor','solar.today',fc),e('produced','PV produced today','sensor','day.pv',pvDay),
        e('download','Internet download','sensor',null,{re:/(speedtest|internet|wan).*down/i}),e('ping','Internet ping','sensor',null,{re:/(speedtest|internet|wan).*ping/i}),
        n('good_solar_kwh','Good solar day',30,'kWh')],rows:['Batteries','Solar','Weather','Internet','Health'],rowsLabel:'Count in score'},
    };
  }
  /* Find the best entity for a field in this house. */
  discover(dom,auto = {}) {
    const S = this._hass?.states || {};
    let best = null, bestScore = -1;
    for (const id in S) {
      if (!id.startsWith(dom + '.')) continue;
      const st = S[id], a = st.attributes || {}, text = `${id} ${a.friendly_name || ''}`;
      if (auto.not && auto.not.test(text)) continue;
      if (auto.dc && a.device_class !== auto.dc && !(auto.re && auto.re.test(text))) continue;
      if (auto.unit && !auto.unit.test(a.unit_of_measurement || '')) continue;
      if (auto.re && !auto.re.test(text)) continue;
      let sc = 1 + (auto.dc && a.device_class === auto.dc ? 2 : 0) + (auto.also && auto.also.test(text) ? 2 : 0) + (['unknown','unavailable'].includes(st.state) ? -3 : 0);
      if (sc > bestScore) { best = id; bestScore = sc; }
    }
    return best;
  }
  profileAt(path) {
    if (!path) return undefined;
    return path.split('.').reduce((o,k)=>o == null ? undefined : o[k], this._hearthData?.profile || {});
  }
  loadUiPrefs(force = false) {
    if (!this._hass || (this._uiAt && !force && Date.now() - this._uiAt < 300000)) return;
    this._uiAt = Date.now();
    this._hass.callWS({type:'hearth/ui_get'}).then(r=>{ this.uiPrefs = r.ui || {}; this.invalidate?.(); this.queue?.(); }).catch(()=>{});
  }
  /* settings for a tile: saved > card config > defaults */
  tcfg(tile,legacy = {}) {
    this.loadUiPrefs();
    const sc = this.tileSchema()[tile], def = {}, S = this._hass?.states || {};
    const fixed = {};
    (sc?.fields || []).forEach(f=>{
      const fromHearth = this.profileAt(f.src), set = fromHearth !== undefined && fromHearth !== '' && fromHearth != null;
      if (f.type === 'entity') def[f.key] = (fromHearth && S[fromHearth] ? fromHearth : null) || this.discover(f.dom,f.auto) || fromHearth || '';
      else def[f.key] = set ? fromHearth : f.def;
      if (set) fixed[f.key] = fromHearth;  // picked in the setup: that pick wins over any old tile copy
    });
    const own = this.profileAt('ev.target');  // the car has a target of its own: nothing here may say otherwise
    if (tile === 'charge') { const pct = this.profileAt('ev.target_pct'); if (own && pct) fixed.target = pct; else if (pct) def.target = pct; }
    return {...def,...legacy,...((this.uiPrefs || {})[tile] || {}),...fixed};
  }
  shown(tile,row) { return !(((this.uiPrefs || {})[tile] || {}).hide || []).includes(row); }
  gear() { return ''; }  // settings live in one hub (top-bar gear), not on every widget
  /* ---- Settings hub: how the dashboard looks. The home's sensors are picked once, in the Hearth setup ---- */
  allGroups() {
    const out = {setup: {title:'Home setup', store:'setup', fields:[]}, appwrite: {title:'Appwrite', store:'info', fields:[]}};
    for (const [id,g] of Object.entries(this.tileSchema())) {
      const fields = g.fields.filter(f => !f.src && !(id === 'charge' && f.key === 'target' && this.profileAt('ev.target')));  // a sensor the setup names is not a tile setting
      if (fields.length || (g.rows || []).length) out['tile:' + id] = {...g, fields, store:'ui', tile:id};
    }
    return out;
  }
  // The Appwrite connection: what the last check said, a button to check again, and the way to the form that holds the key.
  appwriteHtml() {
    const a = this.hearth()?.appwrite || {}, l = a.last, busy = this._awBusy, admin = this._hass?.user?.is_admin;
    const when = l?.at ? new Date(l.at) : null, at = when && !isNaN(when) ? `${when.toLocaleDateString(undefined, {weekday:'short', day:'numeric', month:'short', timeZone:this._hass?.config?.time_zone})}, ${this.time(when)}` : '';
    const state = busy ? ['', 'Checking…'] : this._awErr ? ['bad', this._awErr] : !a.configured ? ['', 'Not set up'] : !l ? ['', 'Not checked yet'] : [l.ok ? 'ok' : 'bad', l.text];
    const list = !busy && l?.ok && l.databases?.length ? `<p class="ax-note">Databases: ${escapeHTML(l.databases.join(', '))}</p>` : '';
    return `<div class="aw ${state[0]}" role="status"><i aria-hidden="true"></i><div><b>${escapeHTML(state[1])}</b>${a.host ? `<span>${escapeHTML(a.host)}</span>` : ''}${at && !busy ? `<span>Checked ${escapeHTML(at)}</span>` : ''}</div></div>${list}
      ${admin ? `<div class="aw-b">${a.configured ? `<button class="mini" data-aw-check${busy ? ' disabled' : ''}>Check connection</button>` : ''}<button class="mini" data-act="setup">${icon('settings')}${a.configured ? 'Change' : 'Set up'}</button></div>
      <p class="ax-note">The address and key are entered in Home Assistant: Configure › Assistant › Appwrite.</p>` : ''}${a.configured ? this.appwriteCopyHtml(a, admin) : ''}`;
  }
  appwriteCopyHtml(a, admin) {
    const c = a.copy || {}, b = this._awCopy || {}, day = iso => { const d = new Date(iso); return iso && !isNaN(d) ? `${d.toLocaleDateString(undefined, {weekday:'short', day:'numeric', month:'short', timeZone:this._hass?.config?.time_zone})}, ${this.time(d)}` : ''; };
    const mb = n => `${(Number(n || 0) / 1048576).toFixed(1)} MB`;
    const head = b.busy === 'send' ? ['', 'Sending a copy…'] : b.busy === 'restore' ? ['', 'Restoring…'] : b.busy ? ['', 'Looking for copies…'] : b.err ? ['bad', b.err] : b.done ? ['ok', b.done]
      : a.copy_error ? ['bad', a.copy_error] : c.at ? ['ok', `Last copy ${day(c.at)}`] : [ '', a.backup ? 'The first copy goes out within the hour' : 'Nightly copy is off'];
    const sub = c.at && !b.busy ? `<span>${a.copy_error ? `Last good copy ${escapeHTML(day(c.at))} · ` : ''}${mb(c.size)}${c.kept ? ` · ${Number(c.kept)} kept` : ''}</span>` : '';
    const ask = b.ask ? `<div class="aw-ask"><b>Restore the copy from ${escapeHTML(day(b.ask.at))}?</b><p>It replaces Hearth's settings, rules and memories with the ones in that copy. Readings are only added. Hearth saves a backup of today first.</p><div class="aw-b"><button class="mini" data-aw-copy="restore">Restore</button><button class="mini" data-aw-copy="cancel">Cancel</button></div></div>` : '';
    return `<h4>Nightly copy</h4><div class="aw ${head[0]}" role="status"><i aria-hidden="true"></i><div><b>${escapeHTML(head[1])}</b>${sub}</div></div>
      ${admin && !b.ask ? `<div class="aw-b">${a.backup ? `<button class="mini" data-aw-copy="send"${b.busy ? ' disabled' : ''}>Copy now</button>` : ''}<button class="mini" data-aw-copy="find"${b.busy ? ' disabled' : ''}>Restore…</button></div>` : ''}${ask}`;
  }
  async appwriteCopy(action, done) {
    const was = this._awCopy || {};
    if (was.busy) return;
    if (action === 'cancel') { this._awCopy = {}; done(); return; }
    this._awCopy = {busy:action}; done();
    try {
      const r = await this._hass.callWS({type:'hearth/appwrite_copy', action, ...(action === 'restore' ? {item:was.ask?.id || ''} : {})});
      if (this._hearthData && r.appwrite) this._hearthData = {...this._hearthData, appwrite:r.appwrite};
      this._awCopy = action === 'find' ? (r.newest ? {ask:r.newest} : {err:'There is no copy in Appwrite yet'}) : {done:r.done || ''};
    } catch (e) { this._awCopy = {err:e?.message || 'That did not work'}; }
    done();
  }
  async appwriteCheck(done) {
    if (this._awBusy) return;
    this._awBusy = true; this._awErr = ''; done();
    try { const r = await this._hass.callWS({type:'hearth/appwrite_check'}); if (this._hearthData) this._hearthData = {...this._hearthData, appwrite:r}; }
    catch (e) { this._awErr = e?.message || 'The check could not run'; }
    this._awBusy = false; done();
  }
  // What the one setup has picked, read-only here, with one way to change it.
  setupSummary() {
    const S = this._hass?.states || {};
    const picks = [['Solar power','solar.power'],['Grid power','grid'],['Battery power','battery.power'],['House power','load'],
      ['Home battery level','battery.soc'],['EV charger power','charger.power'],['Car battery level','ev.soc'],['Solar forecast today','solar.today'],['Live import price','tariff.buy']];
    const rows = picks.map(([label,k]) => { const id = this.profileAt(k), st = id && S[id];
      const val = !id ? '<em class="ax-unset">not set</em>' : !st ? '<em class="ax-bad">missing</em>' : escapeHTML(`${st.state}${st.attributes.unit_of_measurement ? ' ' + st.attributes.unit_of_measurement : ''}`);
      return `<div class="ax-pick"><span>${escapeHTML(T(label))}</span><b>${val}</b></div>`; }).join('');
    return `<p class="ax-note">${T('Each sensor is picked once, in the Hearth setup, and every screen and feature uses it.')}</p>
      <div class="ax-picks">${rows}</div>${this.setupCheckHtml()}<button class="mini" data-act="setup-check">${T('Check my setup')}</button>
      <button class="mini" data-act="setup">${icon('settings')}${T('Change in Hearth setup')}</button>`;
  }
  // Live check: what Hearth reads for solar, grid and battery, with other fitting sensors one tap away.
  setupCheckHtml() {
    const c = this._setupCheck;
    if (!c) return '';
    if (c.error) return `<p class="ax-note">${escapeHTML(c.error)}</p>`;
    const kwTxt = v => `${Math.abs(v).toFixed(1)} kW`;
    return c.roles.map(r => `<div class="ax-check"><b>${escapeHTML(T(r.label))}</b>${r.options.map(o => o.chosen
      ? `<div class="ax-pick"><span>${escapeHTML(o.name)}</span><b>${kwTxt(o.kw)} ✓</b></div>`
      : `<div class="ax-pick"><span>${escapeHTML(o.name)}</span><button class="mini" data-act="setup-pick" data-k="${escapeHTML(r.key)}" data-id="${escapeHTML(o.id)}">${kwTxt(o.kw)} · ${T('Use this')}</button></div>`).join('')}</div>`).join('');
  }
  async setupCheck() {
    try { this._setupCheck = await this._hass.callWS({type: 'hearth/setup_check'}); }
    catch (e) { this._setupCheck = {error: e?.message || 'Could not check'}; }
    this.invalidate?.(); this.render?.();
  }
  async setupPick(k, id) {
    try { await this._hass.callWS({type: 'hearth/setup_pick', key: k, entity_id: id}); this._hearthAt = 0; }
    catch (e) { this._setupCheck = {error: e?.message || 'Could not save'}; this.render?.(); return; }
    setTimeout(() => this.setupCheck(), 4000);   // Hearth reloads on save
  }
  openHub(focus) {
    const groups = this.allGroups(), ids = Object.keys(groups);
    let gid = focus && groups[focus] ? focus : (focus && groups['tile:' + focus] ? 'tile:' + focus : ids[0]);
    let filter = '';
    const S = () => this._hass?.states || {};
    const sheet = document.createElement('div'); sheet.className = 'ax-sheet';
    const optVal = k => (this.hearth()?.options || {})[k];
    const status = id => { const st = S()[id]; return !id ? ['—','var(--muted)'] : !st ? ['not found','var(--bad,#E26D5A)'] : ['unknown','unavailable'].includes(st.state) ? [st.state,'var(--warn,#E9A23B)'] : [`${st.state}${st.attributes.unit_of_measurement ? ' ' + st.attributes.unit_of_measurement : ''}`,'var(--good,#1FA67A)']; };
    const gval = (g,key) => g.store === 'ui' ? (this.tcfg(g.tile)[key] ?? '') : (optVal(key) ?? '');
    // red-dot flag: an entity field that IS set but points at a missing/unavailable entity (broken), not merely blank
    const badCount = g => g.fields.filter(f => f.type === 'entity').filter(f => { const v = String(gval(g,f.key) || '').trim(); if (!v) return false; const st = S()[v]; return !st || ['unknown','unavailable'].includes(st.state); }).length;
    const exportSettings = () => {
      const data = {hearth: this.hearth()?.version || 'unknown', exported: new Date().toISOString(), options: this.hearth()?.options || {}, ui: JSON.parse(JSON.stringify(this.uiPrefs || {}))};
      if (data.ui.display) delete data.ui.display.pin;
      const blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'});
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'hearth-settings.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    const importSettings = () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
      inp.addEventListener('change', async () => {
        const file = inp.files?.[0]; if (!file) return;
        try {
          const data = JSON.parse(await file.text());
          if (!data || typeof data.options !== 'object') throw new Error('Not an Hearth settings file');
          msg('Importing…');
          if (Object.keys(data.options).length) await this._hass.callWS({type:'hearth/set_options', options:data.options});
          if (data.ui && typeof data.ui === 'object') for (const [tile,settings] of Object.entries(data.ui)) await this._hass.callWS({type:'hearth/ui_set', tile, settings});
          if (data.ui) this.uiPrefs = data.ui;
          this._hearthAt = 0; this._dayAt = 0; msg('Imported'); draw(); this.render(); setTimeout(() => msg(''), 1500);
        } catch (err) { msg(err?.message || 'Bad settings file'); }
      });
      inp.click();
    };
    const draw = () => {
      const g = groups[gid], tileCur = g.store === 'ui' ? this.tcfg(g.tile) : null;
      const val = f => g.store === 'ui' ? (tileCur[f.key] ?? '') : (optVal(f.key) ?? '');
      const doms = [...new Set(g.fields.filter(f => ['entity','list'].includes(f.type)).map(f => f.dom || 'sensor'))];
      const lists = doms.map(d => `<datalist id="axh-${d}">${Object.keys(S()).filter(id => id.startsWith(d + '.')).sort().map(id => `<option value="${id}">${escapeHTML(S()[id].attributes.friendly_name || '')}</option>`).join('')}</datalist>`).join('');
      const show = f => !filter || (f.label + ' ' + f.key).toLowerCase().includes(filter);
      const field = f => {
        const v = val(f), id = `axf-${f.key}`;
        if (f.type === 'entity') { const [txt,c] = status(String(v)); return `<label class="ax-f"><span>${escapeHTML(f.label)}</span><input id="${id}" data-k="${f.key}" data-t="entity" list="axh-${f.dom || 'sensor'}" spellcheck="false" value="${escapeHTML(String(v))}"><em style="color:${c}">${escapeHTML(txt)}</em></label>`; }
        if (f.type === 'list') return `<label class="ax-f"><span>${escapeHTML(f.label)}</span><input id="${id}" data-k="${f.key}" data-t="list" list="axh-${f.dom || 'sensor'}" spellcheck="false" value="${escapeHTML((Array.isArray(v) ? v : []).join(', '))}"><em>comma separated</em></label>`;
        if (f.type === 'bool') return `<label class="ax-f ax-fb"><span>${escapeHTML(f.label)}</span><input id="${id}" data-k="${f.key}" data-t="bool" type="checkbox" ${v ? 'checked' : ''}></label>`;
        if (f.type === 'select') return `<label class="ax-f"><span>${escapeHTML(f.label)}</span><select id="${id}" data-k="${f.key}" data-t="text">${f.opts.map(o => `<option${String(v) === o ? ' selected' : ''}>${escapeHTML(o)}</option>`).join('')}</select></label>`;
        if (f.type === 'hour') return `<label class="ax-f"><span>${escapeHTML(f.label)}</span><input id="${id}" data-k="${f.key}" data-t="hour" type="number" min="0" max="24" step="1" value="${escapeHTML(String(v).split(':')[0] || '')}"><em>hour</em></label>`;
        if (f.type === 'number') return `<label class="ax-f"><span>${escapeHTML(f.label)}</span><input id="${id}" data-k="${f.key}" data-t="number" type="number" step="any" value="${escapeHTML(String(v))}"><em>${escapeHTML(f.unit || '')}</em></label>`;
        return `<label class="ax-f"><span>${escapeHTML(f.label)}</span><input id="${id}" data-k="${f.key}" data-t="text" value="${escapeHTML(String(v))}"></label>`;
      };
      const fields = g.fields.filter(show);
      const isSetup = g.store === 'setup', isInfo = isSetup || g.store === 'info';
      const rows = (g.rows || []).map(r => `<label class="ax-r"><input type="checkbox" data-row="${escapeHTML(r)}" ${(tileCur?.hide || []).includes(r) ? '' : 'checked'}>${escapeHTML(r)}</label>`).join('');
      const nav = ids.filter(i => !filter || groups[i].fields.some(show) || i === gid)
        .map(i => `<button data-g="${i}" aria-pressed="${i === gid}">${escapeHTML(groups[i].title)}${badCount(groups[i]) ? '<i class="ax-dot" title="an entity here is missing or unavailable"></i>' : ''}</button>`).join('');
      sheet.innerHTML = `<div class="ax-panel ax-hub" role="dialog" aria-label="Hearth settings">
        <header><b>${icon('settings')} Settings</b><input class="ax-hs" placeholder="Search settings…" value="${escapeHTML(filter)}" aria-label="Search settings"><button data-x aria-label="Close">×</button></header>
        <div class="ax-hub-body"><nav class="ax-hub-nav">${nav}</nav><div class="ax-hub-main">
          <h3>${escapeHTML(g.title)}</h3>${lists}
          ${isSetup ? this.setupSummary() : g.store === 'info' ? this.appwriteHtml() : fields.length ? `<div class="ax-fields">${fields.map(field).join('')}</div>` : ''}
          ${rows ? `<h4>${escapeHTML(g.rowsLabel || 'Show')}</h4><div class="ax-rows">${rows}</div>` : ''}
        </div></div>
        <footer>${g.store === 'ui' ? '<button data-reset class="quiet">Reset tile</button>' : ''}<button data-export class="quiet">Export</button><button data-import class="quiet">Import</button><span class="ax-msg"></span>${isInfo ? '' : '<button data-save>Save</button>'}</footer></div>`;
      sheet.querySelectorAll('input[data-t=entity]').forEach(inp => inp.addEventListener('input', () => { const [txt,c] = status(inp.value.trim()); const em = inp.nextElementSibling; em.textContent = txt; em.style.color = c; }));
    };
    const msg = t => { const m = sheet.querySelector('.ax-msg'); if (m) m.textContent = t; };
    const save = async () => {
      const g = groups[gid], out = {};
      sheet.querySelectorAll('[data-k]').forEach(i => {
        const k = i.dataset.k, type = i.dataset.t;
        if (type === 'bool') { out[k] = i.checked; return; }
        const v = i.value.trim();
        if (type === 'list') { out[k] = v ? v.split(',').map(x => x.trim()).filter(Boolean) : []; return; }
        if (type === 'number' || type === 'hour') { if (v !== '') out[k] = Number(v); return; }
        out[k] = v;
      });
      msg('Saving…');
      try {
        if (g.store === 'ui') {
          const hidden = [...sheet.querySelectorAll('input[data-row]')].filter(i => !i.checked).map(i => i.dataset.row);
          const clean = Object.fromEntries(Object.entries(out).filter(([,v]) => v !== '' && v !== null));
          if (hidden.length) clean.hide = hidden;
          const r = await this._hass.callWS({type:'hearth/ui_set', tile:g.tile, settings:Object.keys(clean).length ? clean : null});
          this.uiPrefs = r.ui || {};
        } else {
          await this._hass.callWS({type:'hearth/set_options', options:out});
          this._hearthAt = 0;
        }
        msg('Saved'); this._dayAt = 0; this.render();
        setTimeout(() => msg(''), 1500);
      } catch (err) { msg(err?.message || 'Could not save (admin only)'); }
    };
    sheet.addEventListener('click', async ev => {
      const t = ev.target;
      if (t === sheet || t.closest('[data-x]')) { sheet.remove(); return; }
      const g = t.closest('[data-g]'); if (g) { gid = g.dataset.g; draw(); return; }
      if (t.closest('[data-export]')) { exportSettings(); return; }
      if (t.closest('[data-import]')) { importSettings(); return; }
      if (t.closest('[data-save]')) return save();
      const cp = t.closest('[data-aw-copy]'); if (cp) { void this.appwriteCopy(cp.dataset.awCopy, () => { if (sheet.isConnected && gid === 'appwrite') draw(); }); return; }
      if (t.closest('[data-aw-check]')) { void this.appwriteCheck(() => { if (sheet.isConnected && gid === 'appwrite') draw(); }); return; }
      if (t.closest('[data-act=setup]')) { sheet.remove(); this.openSetup(); return; }
      if (t.closest('[data-reset]')) { try { const r = await this._hass.callWS({type:'hearth/ui_set', tile:groups[gid].tile, settings:null}); this.uiPrefs = r.ui || {}; draw(); this.render(); } catch (e) { msg(e?.message || 'Could not reset'); } }
    });
    sheet.addEventListener('input', ev => { const s = ev.target.closest('.ax-hs'); if (!s) return; filter = s.value.trim().toLowerCase(); const at = s.selectionStart; draw(); const n = sheet.querySelector('.ax-hs'); n.focus(); n.setSelectionRange(at, at); });
    draw();
    this.root.appendChild(sheet);
  }
  openSettings(tile) { this.openHub(tile); }
  chartW() { return Math.round(Math.max(320, Math.min(1100, (this.$('#energy-body')?.clientWidth || 600) - 40))); }
  versionCheck() {
    const want = (this.hearth() || {}).version;
    const have = this.version();
    if (!want || have === 'dev') return;
    let foot = this.$('#ax-ver');
    if (!foot) { foot = document.createElement('div'); foot.id = 'ax-ver'; this.root.appendChild(foot); }
    if (want !== have && !this._reloaded) {
      foot.className = 'ax-ver stale';
      foot.innerHTML = `<button data-act="reload">Hearth ${escapeHTML(want)} ready — tap to refresh</button>`;
    } else {
      foot.className = 'ax-ver';
      foot.textContent = `Hearth ${escapeHTML(have)}`;
    }
  }
  version() {
    const src = [...document.querySelectorAll('script[src*="hearth-home.js"]')].map(s => s.src)[0] || '';
    return (src.match(/[?&]v=([\w.-]+)/) || [])[1] || 'dev';
  }
  /* Today's battery plan: 30-min cells coloured by action, SoC line on top. */
  // Today is this panel's own page; Live, Charts and Battery and car are Energy Studio, shown inside it.
  markEview(v) {
    const hasCharger = !!this.profileAt('charger.power'), dev = v.startsWith('devices/');
    this.shadowRoot.querySelectorAll('[data-eview]').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.egroup ? dev : b.dataset.eview === v));
      if (b.dataset.eview === 'devices/charger') b.hidden = !hasCharger && v !== 'devices/charger';
    });
    const sub = this.$('#energy-sub'); if (sub) sub.hidden = !dev;
  }
  energyView() {
    let v = this._eview;
    if (!v) { try { v = localStorage.getItem('hearth-eview'); } catch (e) { /* private mode */ } }
    if (!ENERGY_VIEWS.some(x => x[0] === v)) v = 'today';
    this._eview = v;
    this.markEview(v);
    const ext = this.$('#energy-ext'), own = v === 'today';
    this.$('#energy-body').hidden = !own; this.$('#energy-alerts').hidden = !own; this.$('#energy-intro').hidden = !own; ext.hidden = own;
    const ringCard = this.$('#energy-ring'); if (ringCard) ringCard.hidden = !own;
    const fslot = this.$('#hearth-flow-slot'); if (fslot) fslot.hidden = !own;  // the live flow belongs to Today only
    // The next-24-hours plan lives on the Plan view, with the clock set to now each time it opens.
    const planBox = this.$('#energy-plan'), wantPlan = v === 'energy/plan', d = this.hearth();
    if (planBox) {
      if (wantPlan && d) { this.setHTML('#energy-plan', this.hearthPlan(d)); if (this._planWas !== v) this._planAt = null; this.planShow(); }
      else if (planBox.innerHTML) planBox.innerHTML = '';
    }
    this._planWas = v;
    if (own) return;
    if (!this._studio) {
      if (!customElements.get('hearth-studio')) {
        if (!this._studioLoading) {
          this._studioLoading = import(globalThis.__hearthStudio || ((document.querySelector('script[src*="hearth-home.js"]')?.src || '/hearth_static/hearth-home.js').replace(/hearth-home\.js/, 'hearth-studio.js')))
            .then(() => this.queue()).catch(() => { this._studioLoading = null; ext.insertAdjacentHTML("beforeend", `<p class="empty">${T('This view could not load. Reload the page.')}</p>`); });
        }
        return;
      }
      this._studio = document.createElement('hearth-studio');
      this._studio.toggleAttribute('bare', true);
      // a link inside Studio moved it to another view: keep the one menu in step
      this._studio.addEventListener('hearth-view', e => { this._eview = e.detail; try { localStorage.setItem('hearth-eview', e.detail); } catch (err) { /* private mode */ } this.markEview(e.detail); });
      ext.append(this._studio);
    }
    this._studio.setAttribute('data-theme', this.theme);
    this._studio.setAttribute('data-look', this.look || 'liquid');
    if (this._hass) this._studio.hass = this._hass;
    if (this._studio._key?.() !== v) this._studio.go?.(v);  // the view keys are Studio's own
  }
  // Shown only until the core sensors are picked. One line and one button to the one setup.
  setupCard() {
    if (!this.hearth()?.profile) return '';
    if (['solar.power','grid','battery.power','battery.soc'].filter(k => this.profileAt(k)).length >= 2) return '';
    return `<section class="block ax-setup"><p class="note-line">${T('Pick your solar, grid and battery sensors so Hearth can show your home.')}</p>
      <button class="mini" data-act="setup">${icon('settings')}${T('Open Hearth setup')}</button></section>`;
  }
  // A saved tile setting that points somewhere other than the one setup quietly wins. Say so, with a way back.
  overrides() {
    const f = (this.uiPrefs || {}).flow || {}, st = this.hearth()?.studio || {}, pr = this.hearth()?.profile || {};
    const setup = {pv: st.pv, grid: st.grid, battery: st.battery, load: pr.load, soc: st.soc, ev_power: st.ev};
    const label = {pv: 'Solar power', grid: 'Grid power', battery: 'Battery power', load: 'House power', soc: 'Home battery level', ev_power: 'EV charger power'};
    return Object.keys(setup).filter(k => f[k] && setup[k] && f[k] !== setup[k]).map(k => ({k, label: label[k], used: f[k], setup: setup[k]}));
  }
  overrideNotice() {
    const list = this.overrides();
    if (!list.length) return '';
    const S = this._hass?.states || {}, nm = id => escapeHTML(S[id]?.attributes?.friendly_name || id);
    const live = id => { const s = S[id]; return s ? ` (${escapeHTML(s.state)}${s.attributes.unit_of_measurement ? ' ' + escapeHTML(s.attributes.unit_of_measurement) : ''})` : ''; };
    return `<section class="block ax-setup">${list.map(o => `<p class="note-line">${T('The energy flow shows')} <b>${nm(o.used)}</b>${live(o.used)} ${T('for')} ${T(o.label)} ${T('instead of your setup')}: <b>${nm(o.setup)}</b>${live(o.setup)}.</p>`).join('')}
      <button class="mini" data-act="flow-reset">${T('Use my setup')}</button></section>`;
  }
  async resetFlowOverrides() {
    const f = {...((this.uiPrefs || {}).flow || {})};
    for (const o of this.overrides()) { delete f[o.k]; if (o.k === 'battery') delete f.battery_invert; if (o.k === 'grid') delete f.grid_invert; }
    try {
      const r = await this._hass.callWS({type: 'hearth/ui_set', tile: 'flow', settings: Object.keys(f).length ? f : null});
      this.uiPrefs = r.ui || {}; this.invalidate?.(); this.render?.();
    } catch (e) { /* admin only: the setup page still works */ }
  }
  // The home's setup lives in one place: the integration's Configure page in Home Assistant.
  openSetup() {
    const id = this.hearth()?.entry_id;
    const path = id ? `/config/integrations/integration/hearth#config_entry=${id}` : '/config/integrations/integration/hearth';
    history.pushState(null, '', path);
    window.dispatchEvent(new CustomEvent('location-changed', {detail: {replace: false}}));
  }
  // broken-circle SoC gauge (270° arc, gap at the bottom); colour signals the level
  socGauge(soc, real, est) {
    const p = soc == null ? 0 : Math.max(0, Math.min(100, soc));
    const col = soc == null ? 'var(--muted)' : soc < 20 ? '#E26D5A' : soc < 50 ? '#E9A23B' : '#1FA67A';
    const val = (0.75 * p).toFixed(2);
    const sub = real != null ? `${real} km real` : est != null ? `${Math.round(est)} km` : 'range —';
    const sub2 = real != null && est != null ? `car: ${Math.round(est)} km` : '';
    return `<svg class="cv-gauge2" viewBox="0 0 120 120" role="img" aria-label="Battery ${soc != null ? Math.round(soc) + '%' : 'unknown'}">
      <g transform="rotate(135 60 60)"><circle class="trk" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="75 100"/>
      <circle class="val" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="${val} 100" style="stroke:${col}"/></g>
      <text class="pct" x="60" y="60">${soc != null ? Math.round(soc) : '—'}<tspan class="pu">%</tspan></text>
      <text class="sub" x="60" y="78">${escapeHTML(sub)}</text>${sub2 ? `<text class="sub2" x="60" y="90">${escapeHTML(sub2)}</text>` : ''}</svg>`;
  }
  async approvePlan(button) {
    const d = this.hearth() || {}, ctrl = d.control || {}, pl = d.plan || {};
    const msg = t => { const m = button.parentElement?.querySelector('.ax-plan-msg'); if (m) m.textContent = t; };
    // respect the safety flags: only actually drive the battery when Hearth is the engine AND not in observe mode
    const enact = !ctrl.face && ctrl.observe === false;
    button.disabled = true; msg(T('Working…'));
    try {
      if (enact) {
        await this._hass.callWS({type:'hearth/action', action:'manual_export', kw:pl.export_kw || undefined, soc:pl.floor || undefined});
        msg(T('Approved — exporting now per the plan.'));
      } else {
        await this._hass.callWS({type:'hearth/action', action:'autopilot_export'});
        msg(ctrl.face ? T('Logged. Your inverter runs the battery, so Hearth only advises.') : T('Logged (observe mode — no change made).'));
      }
      this._hearthAt = 0;
    } catch (err) { msg(err?.message || T('Could not approve')); }
    finally { button.disabled = false; }
  }
  /* Plan card: a 24 h price clock with a skyline view, a price strip and a "play the day" sweep.
     The layout follows the EnergyWizard "plan ahead" idea; every number comes from the live Hearth plan. */
  planHour(ts) {
    const f = this._planFmt || (this._planFmt = new Intl.DateTimeFormat('en-GB', {hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: this._hass?.config?.time_zone}));
    const p = f.formatToParts(ts);
    return (+p.find(x => x.type === 'hour').value % 24) + +p.find(x => x.type === 'minute').value / 60;
  }
  planKind(r) { return /top|charge/.test(r.action) ? 'topup' : r.action === 'export' ? 'export' : r.action === 'hold' ? 'hold' : ''; }
  planGeom(cx, cy) {
    const pt = (h, r) => { const a = (h / 24 * 360 - 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
    const arc = (h, len, r) => { const [x0, y0] = pt(h, r), [x1, y1] = pt(h + Math.min(len, 23.9), r); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${len > 12 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
    return {pt, arc};
  }
  // The next 24 h of the plan, with the tiers and lane helpers both the Plan card and the Home ring draw from.
  planPrep(d) {
    const rows = ((d.plan || {}).rows || []).slice(0, 48);
    if (!rows.length) return null;
    const N = rows.length, rates = rows.map(r => +r.rate || 0), sorted = [...rates].sort((a, b) => a - b);
    const rmin = sorted[0], rmax = sorted[N - 1], span = Math.max(rmax - rmin, 1e-6);
    const meta = this._planMeta = {lo: rmin + span * .25, hi: rmin + span * .66, rmin, span, flat: rmax - rmin < .5};
    this._planRows = rows;
    const COL = {topup: '#12805A', export: '#C2412F', cheap: '#6CC79B', sun: '#E9A800', soc: '#3C78D8'};
    const hrs = rows.map(r => this.planHour(Date.parse(r.t)));
    const tag = (r, i) => { const k = this.planKind(r); return k === 'topup' || k === 'export' ? k : !meta.flat && rates[i] <= meta.lo ? 'cheap' : ''; };
    const lane = test => { const out = []; rows.forEach((r, i) => { if (!test(r, i)) return; const l = out[out.length - 1]; if (l && l.e === i - 1) l.e = i; else out.push({s: i, e: i}); }); return out; };
    return {rows, N, rates, rmin, rmax, span, meta, hrs, tag, lane, COL};
  }
  // The ring with no plan behind it yet (no prices found, or Hearth still starting): the dial, the words and the hand
  // for the time of day, so the orb never loses its clock.
  planDial() {
    const cx = 180, cy = 180, {pt} = this.planGeom(cx, cy);
    let ticks = '';
    for (let i = 0; i < 96; i++) {
      const major = i % 12 === 0, [x0, y0] = pt(i / 4, major ? 144 : 150), [x1, y1] = pt(i / 4, 164);
      ticks += `<line class="pl-tk" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke-width="${major ? 3 : 2.2}" stroke-linecap="round"/>`;
    }
    const half = (r, top) => `M${cx - r} ${cy}A${r} ${r} 0 0 ${top ? 1 : 0} ${cx + r} ${cy}`;
    const bent = (id, r, top, cls) => `<path id="${id}" d="${half(r, top)}" fill="none"/><text class="pr-t${cls}" text-anchor="middle"><textPath href="#${id}" startOffset="50%" id="${id}-t"></textPath></text>`;
    const words = `${bent('pr-a2', 102, false, '')}`;
    const hours = [0, 6, 12, 18].map(h => { const [x, y] = pt(h, 191); return `<text class="pr-hr" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle">${String(h).padStart(2, '0')}</text>`; }).join('');
    return `${words}${ticks}${hours}<g id="pr-hand" class="pr-hand" data-none="1" style="transform-origin:${cx}px ${cy}px"><line x1="${cx}" y1="${cy - 112}" x2="${cx}" y2="${cy - 166}" class="pl-hl" stroke-width="2" stroke-linecap="round" opacity=".7"/><circle class="pr-knob" cx="${cx}" cy="${cy - 168}" r="7.5" stroke-width="2.2"/></g>`;
  }
  // The same plan drawn as a ring round the Home orb.
  planRing() {
    const P = this.planPrep(this.hearth() || {});
    if (!P) return this.planDial();
    const {rows, hrs, tag, lane, COL} = P, cx = 180, cy = 180, {pt, arc} = this.planGeom(cx, cy);
    const slotAt = new Map(rows.map((r, i) => [Math.round(hrs[i] * 2) % 48, i]));
    let ticks = '';
    for (let i = 0; i < 96; i++) {
      const j = slotAt.get(Math.floor(i / 2)), k = j == null ? '' : tag(rows[j], j), major = i % 12 === 0;
      const nr = j == null || P.meta.flat ? .35 : Math.min(1, Math.max(0, (rows[j].rate - P.meta.rmin) / P.meta.span)), inner = (major ? 150 : 156) - 16 * nr;
      const [x0, y0] = pt(i / 4, inner), [x1, y1] = pt(i / 4, 164);
      const rt = j == null || P.meta.flat ? '' : rows[j].rate <= P.meta.lo ? 'cheap' : rows[j].rate >= P.meta.hi ? 'dear' : 'mid';
      ticks += `<line class="pl-tk" ${k === 'topup' || k === 'export' ? `data-s="${k}"` : ''}${rt ? ` data-t="${rt}"` : ''} x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke-width="${major ? 3 : 2.2}" stroke-linecap="round"/>`;
    }
    const sunKw = r => (+r.pv || 0) * 2;
    // daylight: a ray for every half hour of sun, longer when the forecast is stronger, with a line at sunrise and at sunset
    const sunH = lane(r => sunKw(r) >= .3), peakKw = Math.max(...rows.map(sunKw), .5);
    let rays = rows.map((r, i) => { if (sunKw(r) < .3) return ''; const [x0, y0] = pt(hrs[i] + .25, 182), [x1, y1] = pt(hrs[i] + .25, 183.5 + 5.5 * Math.min(1, sunKw(r) / peakKw)); return `<line class="pr-ray" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke-linecap="round"/>`; }).join('');
    if (sunH.length) {
      const first = sunH[0], last = sunH[sunH.length - 1], edge = (h, id) => { const [x0, y0] = pt(h, 164), [x1, y1] = pt(h, 186); return `<line class="pr-sunedge" id="${id}" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke-linecap="round"><title>${id === 'pr-rise' ? T('Sunrise') : T('Sunset')} ${this.time(Date.parse(rows[id === 'pr-rise' ? first.s : last.e].t) + (id === 'pr-rise' ? 0 : 1800000))}</title></line>`; };
      rays += edge(hrs[first.s], 'pr-rise') + edge(hrs[last.e] + .5, 'pr-set');
    }
    const arcs = [['sun', 176, 4, r => sunKw(r) >= .3], ['topup', 134, 5, (r, i) => tag(r, i) === 'topup'], ['export', 126, 5, (r, i) => tag(r, i) === 'export']]
      .map(([k, rad, w, test]) => lane(test).map(g => `<path class="pl-arc${k === 'sun' ? ' pl-sunb' : ''}" data-s="${k}" d="${arc(hrs[g.s], (g.e - g.s + 1) * .5, rad)}" fill="none"${k === 'sun' ? '' : ` stroke="${COL[k]}"`} stroke-width="${w}" stroke-linecap="round"/>`).join('')).join('');
    // everything the stage says, bent round the orb: greeting and date on the top arcs, rates, action and next change on the bottom arcs
    const half = (r, top) => `M${cx - r} ${cy}A${r} ${r} 0 0 ${top ? 1 : 0} ${cx + r} ${cy}`;
    const bent = (id, r, top, cls) => `<path id="${id}" d="${half(r, top)}" fill="none"/><text class="pr-t${cls}" text-anchor="middle"><textPath href="#${id}" startOffset="50%" id="${id}-t"></textPath></text>`;
    const words = `${bent('pr-a1', 117, false, ' sub')}${bent('pr-a2', 102, false, '')}${bent('pr-a3', 87, false, ' sub')}`;
    const hours = [0, 6, 12, 18].map(h => { const [x, y] = pt(h, 191); return `<text class="pr-hr" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle">${String(h).padStart(2, '0')}</text>`; }).join('');
    return `<circle class="pr-hit" cx="${cx}" cy="${cy}" r="156"/>${words}${ticks}${rays}${arcs}${hours}
      <g id="pr-hand" class="pr-hand" style="transform-origin:${cx}px ${cy}px"><line x1="${cx}" y1="${cy - 112}" x2="${cx}" y2="${cy - 166}" class="pl-hl" stroke-width="2" stroke-linecap="round" opacity=".7"/><circle class="pr-knob" cx="${cx}" cy="${cy - 168}" r="7.5" stroke-width="2.2"/></g>`;
  }
  // What the plan sits on: the battery right now, what it is heading for, the sun, and when the rate changes next.
  planLive(d) {
    const e = d.energy || {}, b = d.battery || {}, o = d.outlook || {}, chip = (k, v) => `<span class="pl-chip"><small>${T(k)}</small><b>${escapeHTML(v)}</b></span>`;
    const kw = Number(b.kw) || 0, soc = b.soc ?? e.battery_soc;
    const flow = kw > .3 ? `${T('charging')} ${kw.toFixed(1)} kW` : kw < -.3 ? `${T('draining')} ${(-kw).toFixed(1)} kW` : T('idle');
    const chips = [];
    if (soc != null) chips.push(chip(b.name || 'Battery', `${Math.round(soc)}% · ${flow}`));
    if (o.at_ready != null && o.ready) chips.push(chip(`${T('By')} ${this.time(Date.parse(o.ready))}`, `${Math.round(o.at_ready)}%`));
    if (e.pv_today != null) chips.push(chip('Solar today', `${Math.round(e.pv_today)} kWh`));
    if (e.next_period && e.next_change) chips.push(chip('Next rate', `${String(e.next_period).replace('_', ' ')} ${this.time(Date.parse(e.next_change))}`));
    return chips.length ? `<div class="pl-chips">${chips.join('')}</div>` : '';
  }
  hearthPlan(d) {
    const pl = d.plan || {};
    if (!this.shown('plan','Timeline')) return '';
    const P = this.planPrep(d); if (!P) return '';
    const {rows, N, rates, rmin, rmax, span, meta, hrs, tag, lane, COL} = P, ui = this._planUI || (this._planUI = {mode: 'clock', hide: {}});
    const cx = 210, cy = 214, {pt, arc} = this.planGeom(cx, cy);
    const sunKw = r => (+r.pv || 0) * 2;
    const lanes = [['topup', 138, (r, i) => tag(r, i) === 'topup'], ['export', 127, (r, i) => tag(r, i) === 'export'], ['cheap', 116, (r, i) => tag(r, i) === 'cheap'], ['sun', 198, r => sunKw(r) >= .3]];
    const arcs = lanes.map(([k, rad, test]) => lane(test).map(g => {
      const h = hrs[g.s], len = (g.e - g.s + 1) * .5;
      return k === 'sun'
        ? `<path class="pl-arc pl-sunb" data-s="sun" d="${arc(h, len, rad)}" fill="none" stroke-width="14" stroke-linecap="round"/><path class="pl-arc" data-s="sun" d="${arc(h, len, rad)}" fill="none" stroke="var(--sun-neon)" stroke-width="2" stroke-dasharray="1.5 5.5" stroke-linecap="round"/>`
        : `<path class="pl-arc" data-s="${k}" d="${arc(h, len, rad)}" fill="none" stroke="${COL[k]}" stroke-width="7.5" stroke-linecap="round"/>`;
    }).join('')).join('');
    // the battery the plan expects, drawn as a thin ring inside the rate lanes: further out is fuller
    const socPath = rows.map((r, i) => { const [x, y] = pt(hrs[i], 99 + Math.max(0, Math.min(100, +r.soc || 0)) * .12); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }).join('');
    const socRing = `<path class="pl-arc" data-s="soc" d="${socPath}" fill="none" stroke="${COL.soc}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>`;
    const slotAt = new Map(rows.map((r, i) => [Math.round(hrs[i] * 2) % 48, i]));
    let ticks = '';
    for (let i = 0; i < 96; i++) {
      const j = slotAt.get(Math.floor(i / 2)), k = j == null ? '' : tag(rows[j], j), major = i % 4 === 0;
      const [x0, y0] = pt(i / 4, major ? 156 : 160), [x1, y1] = pt(i / 4, major ? 173 : 170);
      ticks += `<line class="pl-tk" ${k === 'topup' || k === 'export' ? `data-s="${k}"` : ''} x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke-width="${major ? 3.4 : 2.2}" stroke-linecap="round"/>`;
    }
    const hours = [[0, 0, -24], [6, 26, 4], [12, 0, 28], [18, -26, 4]].map(([h, dx, dy]) => { const [x, y] = pt(h, 172); return `<text class="pl-hr" x="${(x + dx).toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="middle" dominant-baseline="middle">${String(h).padStart(2, '0')}</text>`; }).join('');
    // price strip: one bar per half hour, coloured by what Hearth plans to do in it
    const pw = 400, bw = pw / N, bars = rows.map((r, i) => {
      const h = 6 + (rates[i] - rmin) / span * 50, k = tag(r, i), s = k === 'topup' || k === 'export' ? `data-s="${k}"` : '';
      return `<rect class="pl-bar" ${s} x="${(8 + i * bw + bw * .22).toFixed(1)}" y="${(96 - h).toFixed(1)}" width="${(bw * .56).toFixed(1)}" height="${h.toFixed(1)}" rx="${(bw * .28).toFixed(1)}"><title>${this.time(Date.parse(r.t))} · ${rates[i].toFixed(1)}c</title></rect>`;
    }).join('');
    const pills = lanes.slice(0, 2).map(([k,, test]) => lane(test).map(g => `<rect class="pl-pill-bar" data-s="${k}" x="${(8 + g.s * bw).toFixed(1)}" y="4" width="${((g.e - g.s + 1) * bw).toFixed(1)}" height="5.5" rx="2.75" fill="${COL[k]}"/>`).join('')).join('');
    const xl = [0, 12, 24, 36].filter(i => i < N).map(i => `<text class="pl-xl" x="${(8 + i * bw).toFixed(1)}" y="114">${this.time(Date.parse(rows[i].t))}</text>`).join('');
    // skyline: the rate curve over the day with the plan's windows as bands underneath
    const sx = i => 10 + i / Math.max(1, N - 1) * 360, sy = v => 146 - (v - rmin) / span * 108;
    const line = rates.map((v, i) => `${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join(' L');
    const bands = lanes.map(([k,, test], n) => lane(test).map(g => `<rect class="pl-arc" data-s="${k}" x="${(10 + g.s / N * 360).toFixed(1)}" y="${156 + n * 7}" width="${((g.e - g.s + 1) / N * 360).toFixed(1)}" height="4" rx="2" fill="${COL[k]}"/>`).join('')).join('');
    const sky = [0, 12, 24, 36].filter(i => i < N).map(i => `<text class="pl-xl" x="${sx(i).toFixed(1)}" y="194">${this.time(Date.parse(rows[i].t))}</text>`).join('')
      + `<text class="pl-xl" x="10" y="${(sy(rmax) - 6).toFixed(1)}">${rmax.toFixed(0)}c</text>` + (meta.flat ? '' : `<text class="pl-xl" x="10" y="${(sy(rmin) + 14).toFixed(1)}">${rmin.toFixed(0)}c</text>`);
    const lg = [['topup', 'Top-up'], ['export', 'Export'], ['cheap', 'Cheap rate'], ['sun', 'Sun forecast'], ['soc', 'Battery']].map(([k, n]) =>
      `<button type="button" class="pl-lg" data-plan="s:${k}" aria-pressed="${!ui.hide[k]}"><i style="background:${COL[k]}"></i>${T(n)}</button>`).join('');
    const hide = Object.keys(ui.hide).filter(k => ui.hide[k]).join(' ');
    const playing = !!this._planRaf;
    const body = `<div id="pl" data-mode="${ui.mode}" data-hide="${hide}">
      <div class="pl-top"><p class="pl-sub" id="pl-sub">${escapeHTML(pl.summary || '')}${pl.saving ? ` · ${T('saves')} $${Number(pl.saving).toFixed(2)}` : ''}</p>
        <div class="pl-pills"><button type="button" class="pl-pill" data-plan="sky" aria-pressed="${ui.mode === 'sky'}">${T('Skyline')}</button><button type="button" class="pl-pill" data-plan="clock" aria-pressed="${ui.mode === 'clock'}">${T('Clock')}</button>
        <button type="button" class="pl-pill" data-plan="play" aria-pressed="${playing}" id="pl-play">${playing ? '❚❚ ' + T('Pause') : '▶ ' + T('Play the day')}</button><button type="button" class="pl-pill" data-plan="now">${T('Now')}</button></div></div>
      <svg class="pl-svg pl-clk" viewBox="0 0 420 428" role="slider" tabindex="0" aria-label="${T('Plan clock: drag or use arrow keys to move through the next 24 hours')}" data-plan-scrub="clock">
        <g>${ticks}</g>${arcs}${socRing}<g>${hours}</g>
        <g id="pl-hand" style="transform-origin:${cx}px ${cy}px"><line x1="${cx}" y1="${cy - 134}" x2="${cx}" y2="${cy - 179}" class="pl-hl" stroke-width="2.4" stroke-linecap="round"/><circle cx="${cx}" cy="${cy - 179}" r="10.5" class="pl-hc" stroke-width="2.6"/><circle cx="${cx}" cy="${cy - 179}" r="3.6" class="pl-hd"/></g>
        <circle cx="${cx}" cy="${cy}" r="96" class="pl-mid"/>
        <text class="pl-lab" id="pl-lab" x="${cx}" y="${cy - 40}" text-anchor="middle">${T('NOW')}</text>
        <text class="pl-time" id="pl-time" x="${cx}" y="${cy + 2}" text-anchor="middle">--:--</text>
        <text class="pl-rate" id="pl-rate" x="${cx}" y="${cy + 27}" text-anchor="middle">&nbsp;</text>
        <text class="pl-st" id="pl-st" x="${cx}" y="${cy + 53}" text-anchor="middle">&nbsp;</text>
        <text class="pl-note" id="pl-note" x="${cx}" y="${cy + 74}" text-anchor="middle">&nbsp;</text>
      </svg>
      <svg class="pl-svg pl-sky wide" viewBox="0 0 380 196" role="slider" tabindex="0" aria-label="${T('Plan skyline: drag or use arrow keys to move through the next 24 hours')}" data-plan-scrub="sky">
        <path d="M10,150 L${line} L370,150Z" class="pl-area"/><path d="M${line}" class="pl-curve" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>${bands}
        ${sky}<line id="pl-sknow" x1="0" y1="14" x2="0" y2="152" class="pl-skl" stroke-width="1.8" stroke-dasharray="3 3"/></svg>
      ${this.planLive(d)}
      <div class="pl-ban" aria-live="polite"><div class="b1" id="pl-b1"></div><div id="pl-b2"></div><div id="pl-b3"></div></div>
      <div class="pl-sh"><span>${T('WHOLE PLAN · RATE')}</span><span id="pl-now"></span></div>
      <svg class="pl-svg wide pl-strip" viewBox="0 0 416 118" role="slider" tabindex="0" aria-label="${T('Rate strip: drag or use arrow keys to move through the next 24 hours')}" data-plan-scrub="strip">${pills}${bars}
        <rect id="pl-nowbar" x="-3.5" y="18" width="7" height="80" rx="3.5" class="pl-nb" stroke-width="2.2"/>${xl}</svg>
      <div class="pl-legend">${lg}</div>
      <div class="ax-plan-foot"><button class="mini" data-approve-plan>${T('Approve plan')}</button><span class="ax-plan-msg"></span></div></div>`;
    return this.block('Plan · next 24 h', 'clock', body, this.gear('plan'));
  }
  // Move the clock, readout, banner and strip to a moment inside the plan. Null means "now".
  planShow() {
    const rows = this._planRows, box = this.$('#pl'), hand = this.$('#pr-hand');
    if (hand && !rows) {
      hand.style.transform = `rotate(${(this.planHour(Date.now()) / 24 * 360).toFixed(1)}deg)`;
      const a2 = this.$('#pr-a2-t'), w = T('Waiting for prices to plan the day');
      if (a2 && a2.textContent !== w) a2.textContent = w;
      const clk = this.$('#ring-clock'); if (clk) { const t = new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', hour12: false}); if (clk.textContent !== t) clk.textContent = t; clk.dataset.plan = T('NOW'); }
    }
    if ((!box && !hand) || !rows) { if (this._planRaf) this.planStop(); return; }
    const N = rows.length, t0 = Date.parse(rows[0].t), len = N * 1800000;
    const live = this._planAt == null, ts = Math.min(t0 + len - 1, Math.max(t0, live ? Date.now() : this._planAt));
    const i = Math.min(N - 1, Math.floor((ts - t0) / 1800000)), r = rows[i], m = this._planMeta, k = this.planKind(r);
    const names = {topup: [T('TOP-UP FROM GRID'), T('Charging from the grid')], export: [T('SELLING TO GRID'), T('Selling to the grid')], hold: [T('HOLDING'), T('Holding the battery')], '': [T('SELF-USE'), T('Running the house')]};
    const tier = m.flat ? T('Flat rate') : r.rate <= m.lo ? T('Cheap rate') : r.rate >= m.hi ? T('Dear rate') : T('Middling rate');
    let j = i + 1; while (j < N && this.planKind(rows[j]) === k) j++;
    const nxt = j < N ? `${T('Next')} ${this.time(Date.parse(rows[j].t))} · ${(names[this.planKind(rows[j])] || names[''])[1]}` : T('No change in the next 24 h');
    const clock = this.time(ts), rate = `${(+r.rate).toFixed(1)}c`, fit = `${(+r.fit).toFixed(1)}c`;
    const orbClock = this.$('#ring-clock');
    if (orbClock && hand) { const t = this.clockText(ts); if (orbClock.textContent !== t) orbClock.textContent = t; orbClock.dataset.plan = live ? T('NOW') : T('PLAN'); }
    const set = (id, v) => { const e = this.$(id); if (e && e.textContent !== v) e.textContent = v; };
    // the orb's mood follows the price of the moment shown: green and slow when cheap, blue when middling, amber and quick when dear
    const stage = hand && this.$('.stage'), tr = m.flat ? '' : r.rate <= m.lo ? 'cheap' : r.rate >= m.hi ? 'dear' : 'mid';
    if (hand) hand.dataset.t = tr;
    if (stage) {
      if (stage.dataset.tier !== tr) stage.dataset.tier = tr;
      if (tr && stage.dataset.mood !== 'alert' && stage.dataset.mood !== 'night') {
        stage.style.setProperty('--orb-hue', {cheap: 152, mid: 214, dear: 10}[tr]);
        stage.style.setProperty('--orb-tempo', {cheap: '5s', mid: '4.2s', dear: '2.6s'}[tr]);
      }
    }
    const rot = `rotate(${(this.planHour(ts) / 24 * 360).toFixed(1)}deg)`, f = (ts - t0) / len;
    if (hand) {
      hand.style.transform = rot; hand.dataset.k = k;
      set('#pr-a1-t', `${rate} ${T('in')} · ${fit} ${T('out')}`); set('#pr-a2-t', `${names[k][1]} · ${tier.toLowerCase()}`); set('#pr-a3-t', nxt);
      this.$('#plan-ring')?.setAttribute('aria-valuetext', `${clock}, ${names[k][1]}`);
    }
    if (!box) return;
    box.querySelector('#pl-hand').style.transform = rot;
    box.querySelector('#pl-nowbar').style.transform = `translateX(${(8 + f * 400).toFixed(1)}px)`;
    box.querySelector('#pl-sknow').style.transform = `translateX(${(10 + f * 360).toFixed(1)}px)`;
    set('#pl-lab', live ? T('NOW') : T('PLAN')); set('#pl-time', clock); set('#pl-rate', `${rate} ${T('IN')} · ${fit} ${T('OUT')}`);
    set('#pl-st', names[k][0]); set('#pl-note', tier);
    set('#pl-b1', `${clock} · ${rate} ${T('in')} · ${fit} ${T('out')}`); set('#pl-b2', `${names[k][1]} · ${T('battery')} ${Math.round(r.soc)}%`); set('#pl-b3', nxt);
    set('#pl-now', `${rate} ${live ? T('NOW') : clock}`);
    set('#pl-sub', live ? `${T('Right now')}: ${names[k][1].toLowerCase()}. ${nxt}.` : `${clock}: ${names[k][1].toLowerCase()}. ${nxt}.`);
    box.querySelectorAll('[data-plan-scrub]').forEach(e => e.setAttribute('aria-valuetext', `${clock}, ${names[k][1]}`));
  }
  // A moment someone moved the dial to, not "now", lasts a few seconds and then the dial follows the clock again.
  planIdle() {
    clearTimeout(this._planIdleT);
    if (this._planAt == null) return;
    this._planIdleT = setTimeout(() => { if (!this._planRaf && !this._planDrag) { this._planAt = null; this.planShow(); } }, 12000);
  }
  planStop() {
    if (this._planReduce) clearInterval(this._planRaf); else cancelAnimationFrame(this._planRaf);
    this._planRaf = 0; this._planReduce = false;
    const b = this.$('#pl-play'); if (b) { b.setAttribute('aria-pressed', 'false'); b.textContent = '▶ ' + T('Play the day'); }
  }
  planPlay() {
    if (this._planRaf) { this.planStop(); return; }
    const rows = this._planRows, b = this.$('#pl-play'); if (!rows || !b) return;
    const t0 = Date.parse(rows[0].t), len = rows.length * 1800000;
    let ts = this._planAt ?? Date.now(); if (ts >= t0 + len - 1800000 || ts < t0) ts = t0;
    b.setAttribute('aria-pressed', 'true'); b.textContent = '❚❚ ' + T('Pause');
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {  // no sweep: one slot at a time
      this._planReduce = true;
      this._planRaf = setInterval(() => { ts += 1800000; if (ts >= t0 + len) ts = t0; this._planAt = ts; this.planShow(); }, 700);
      return;
    }
    let last = performance.now();
    const step = now => {
      ts += (now - last) / 1000 * 90 * 60000; last = now;  // 90 plan-minutes per second
      if (ts >= t0 + len) ts = t0 + (ts - t0 - len);
      this._planAt = ts; this.planShow();
      if (this._planRaf) this._planRaf = requestAnimationFrame(step);
    };
    this._planRaf = requestAnimationFrame(step);
  }
  planScrub(ev, el, start) {
    const rows = this._planRows; if (!rows) return;
    if (start) { this._planDrag = el; try { el.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic event */ } this.planStop(); }
    const t0 = Date.parse(rows[0].t), len = rows.length * 1800000, rc = el.getBoundingClientRect();
    let ts;
    if (el.dataset.planScrub === 'clock') {
      const deg = (Math.atan2(ev.clientY - (rc.top + rc.height / 2), ev.clientX - (rc.left + rc.width / 2)) * 180 / Math.PI + 90 + 360) % 360;
      ts = t0 + ((deg / 15 - this.planHour(t0) + 48) % 24) * 3600000;
    } else ts = t0 + Math.max(0, Math.min(1, (ev.clientX - rc.left) / (rc.width || 1))) * len;
    clearTimeout(this._planIdleT);
    this._planAt = Math.min(t0 + len - 1, ts); this.planShow();
  }
  planAct(b) {
    const k = b.dataset.plan, ui = this._planUI, box = this.$('#pl');
    if (k === 'play') { this.planPlay(); return; }
    if (k === 'now') { this._planAt = null; this.planStop(); clearTimeout(this._planIdleT); this.planShow(); return; }
    if (k === 'clock' || k === 'sky') {
      ui.mode = k; box.dataset.mode = k;
      box.querySelectorAll('[data-plan=clock],[data-plan=sky]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.plan === k)));
      return;
    }
    if (k.startsWith('s:')) {
      const s = k.slice(2); ui.hide[s] = !ui.hide[s]; b.setAttribute('aria-pressed', String(!ui.hide[s]));
      box.dataset.hide = Object.keys(ui.hide).filter(x => ui.hide[x]).join(' ');
    }
  }
  /* Bill: this month so far vs last month, plus the retailer's projection. */
  /* Your house's needs: what the house uses at each outdoor temperature (degree-day model, seeded from history). */
  hearthNeeds() {
    if (!this.shown('plan','Needs')) return '';
    if (this._hass && !this._needsBusy && (!this._needsAt || Date.now() - this._needsAt > 3600000)) {
      this._needsBusy = true;
      const w = Object.entries(this._hass.states || {}).find(([id]) => id.startsWith('weather.'));
      const t = w ? toC(Number(w[1].attributes.temperature), w[1].attributes.temperature_unit) : null;
      this._hass.callWS({type:'hearth/consumption_report', ...(t != null && isFinite(t) ? {now_temp:t} : {})})
        .then(r => { this._needs = r.report || null; this._needsStatus = r.status || null; }).catch(() => {}).finally(() => { this._needsBusy = false; this._needsAt = Date.now(); this.invalidate?.(); this.queue?.(); });
    }
    const r = this._needs;
    if (!r || !r.by_band?.length) {
      const st = this._needsStatus; if (!st) return '';
      const pct = Math.min(100, Math.round(st.days / st.need * 100));
      return this.block('Your house’s needs','home',`<div class="cv-card"><p style="margin:0 0 10px">Learning how much your house uses at each temperature.</p><div class="ax-soc"><i style="--p:${pct}%"></i></div><p class="ax-note">${st.days} of ${st.need} days collected · Hearth records one each night</p></div>`);
    }
    const mx = Math.max(...r.by_band.map(b => b.kwh_day), ...(r.scenarios || []).map(x => x.kwh_day), 1), up = r.vs_last_month_pct > 0;
    const inBand = b => { const [lo, hi] = b.band.match(/\d+/g).map(Number); return r.now_temp >= lo && r.now_temp < hi; };
    const bars = r.by_band.map(b => { const now = inBand(b);
      return `<div style="display:grid;grid-template-columns:84px 1fr 108px;gap:8px;align-items:center;font-size:13px;margin:5px 0"><span>${escapeHTML(b.band)}${now ? ' <b style="color:#E9A23B" title="now">●</b>' : ''}</span><i style="display:block;height:8px;border-radius:4px;background:${now ? '#E9A23B' : '#6C8EBF'};width:${Math.round(b.kwh_day / mx * 100)}%"></i><span style="text-align:right;white-space:nowrap"><b>${b.kwh_day.toFixed(1)}</b> kWh <small style="color:var(--muted)">· ${b.days}d</small></span></div>`; }).join('');
    const scen = (r.scenarios || []).map(x => `<div class="cv-card cv-kpi" style="--c:${x.temp_c < 15 ? '#6C8EBF' : x.temp_c > 22 ? '#E26D5A' : '#3FA77A'};padding-bottom:12px"><span>At ${x.temp_c} °C</span><b>${x.kwh_day.toFixed(1)} kWh/day</b></div>`).join('');
    const table = `<details class="ax-more"><summary>Show data table</summary><table style="width:100%;font-size:13px;border-collapse:collapse"><tr style="text-align:left;color:var(--muted)"><th>Temperature</th><th>Days</th><th>Avg kWh/day</th></tr>${r.by_band.map(b => `<tr><td>${escapeHTML(b.band)}</td><td>${b.days}</td><td>${b.kwh_day.toFixed(1)}</td></tr>`).join('')}</table></details>`;
    const body = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;font-size:13px"><span style="color:var(--muted)">What the house needs per day</span><b style="color:${up ? '#E26D5A' : '#1FA67A'}">${up ? '+' : '−'}${Math.abs(r.vs_last_month_pct).toFixed(0)}% vs last month</b></div>
      <div class="cv-kpis" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-bottom:14px">
      <div class="cv-card cv-kpi" style="--c:#E9A23B;padding-bottom:12px"><span>Now · ${r.now_temp.toFixed(1)} °C</span><b>${r.now_pred_kwh_day.toFixed(1)} kWh/day</b></div>
      <div class="cv-card cv-kpi" style="--c:#6C8EBF;padding-bottom:12px"><span>Cold days</span><b>+${r.sensitivity.heating_kwh_per_C.toFixed(1)} kWh/°C</b><small>below 15 °C</small></div>
      <div class="cv-card cv-kpi" style="--c:#E26D5A;padding-bottom:12px"><span>Hot days</span><b>+${r.sensitivity.cooling_kwh_per_C.toFixed(1)} kWh/°C</b><small>above 22 °C</small></div></div>
      ${scen ? `<div class="cv-kpis" style="grid-template-columns:repeat(auto-fit,minmax(110px,1fr));margin-bottom:14px">${scen}</div>` : ''}
      <div class="cv-card">${bars}<p class="ax-note">Typical use by outdoor temperature · ● is now · fit ±${r.model_rmse.toFixed(1)} kWh/day (error ${Math.round(r.model_mape * 100)}%) over ${r.days} days</p>${table}</div>`;
    return this.block('Your house’s needs','home',body);
  }
  /* Live price rules: what Hearth does on each new price, your own rules, and a replay on past prices. */
  hearthPriceRules() {
    if (!this.shown('plan','Price rules')) return '';
    if (this._hass && !this._prBusy && (!this._prAt || Date.now() - this._prAt > 60000)) {
      this._prBusy = true;
      this._hass.callWS({type:'hearth/price_rules'}).then(r => { this._pr = r; if (!this._prDraft) this._prDraft = (r.rules || []).map(x => ({...x})); }).catch(() => {})
        .finally(() => { this._prBusy = false; this._prAt = Date.now(); this.invalidate?.(); this.queue?.(); });
    }
    const r = this._pr; if (!r || r.mode === 'off') return '';
    const v = r.view || {}, st = r.settings || {}, draft = this._prDraft || [];
    const c = x => x == null ? '—' : `${Math.round(x * 10) / 10}c`;
    const modeWord = {shadow:'Shadow: shows, never acts', auto:'Auto: acts on each price'}[r.mode] || r.mode;
    const doing = v.battery ? `<p style="margin:6px 0;font-size:14px"><b>${escapeHTML(v.battery.reason)}</b>${v.acting ? '' : ' <span class="ax-note">(would do)</span>'}</p>` : `<p class="ax-note" style="margin:6px 0">${v.note ? escapeHTML(v.note) : 'Prices are normal: nothing to do.'}</p>`;
    const loads = (v.loads || []).map(l => `<span class="ax-chip">${escapeHTML(l.reason)}</span>`).join('');
    const cond = [['buy_above','price ≥'],['buy_below','price <'],['sell_above','feed-in ≥'],['sell_below','feed-in <'],['soc_above','battery ≥'],['soc_below','battery <']];
    const acts = [['export','export'],['charge','charge from grid'],['curtail','stop solar export'],['normal','battery normal'],['load_on','switch on'],['load_off','switch off']];
    const words = x => {
      const parts = cond.filter(([k]) => x[k] != null).map(([k,w]) => `${w} ${x[k]}${k.startsWith('soc') ? '%' : 'c'}`);
      if (x.from_hour != null || x.to_hour != null) parts.push(`${x.from_hour ?? 0}:00–${x.to_hour ?? 24}:00`);
      const a = (acts.find(([k]) => k === x.do) || [x.do, x.do])[1];
      return `${x.name ? `<b>${escapeHTML(x.name)}</b>: ` : ''}if ${escapeHTML(parts.join(' and '))} → ${escapeHTML(a)}${x.entity ? ` ${escapeHTML(x.entity)}` : ''}`;
    };
    const list = draft.map((x,i) => `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:13px;margin:4px 0"><span>${words(x)}</span><button class="evt-chip" data-act="pr-del" data-index="${i}" aria-label="Remove rule">✕</button></div>`).join('') || '<p class="ax-note">No rules of your own yet.</p>';
    const opt = pairs => pairs.map(([k,w]) => `<option value="${k}">${escapeHTML(w)}</option>`).join('');
    const inp = 'style="padding:7px 9px;border-radius:10px;border:0;background:var(--convex);box-shadow:var(--sunken-sm);color:inherit;font:inherit;font-size:13px;min-width:0"';
    const form = `<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px">
      <select id="pr-cond" ${inp}>${opt(cond)}</select><input id="pr-val" type="number" step="0.1" placeholder="c or %" ${inp} size="6">
      <select id="pr-do" ${inp}>${opt(acts)}</select><input id="pr-ent" placeholder="switch.pool_pump (switch on/off)" ${inp}>
      <input id="pr-from" type="number" min="0" max="24" placeholder="from h" ${inp} size="4"><input id="pr-to" type="number" min="0" max="24" placeholder="to h" ${inp} size="4">
      <button class="evt-chip" data-act="pr-add">Add rule</button></div>`;
    const dirty = JSON.stringify(draft) !== JSON.stringify(r.rules || []);
    const rp = this._prReplay;
    const fired = rp && Object.entries(rp.fired || {}).map(([k,n]) => `${escapeHTML(k)} ×${n}`).join(', ');
    const replay = rp ? (rp.error ? `<p class="ax-note">${escapeHTML(rp.error)}</p>` : `<p style="font-size:13px;margin:6px 0">Last ${rp.days} days: rules ${rp.saved_c >= 0 ? 'save' : 'cost'} <b>$${Math.abs(rp.saved_c / 100).toFixed(2)}</b> against self-consumption · lowest battery ${rp.min_soc}% · ${fired || 'no rule fired'}</p>`) : '';
    const toggle = r.mode !== 'auto' ? '<button class="evt-chip" data-act="pr-mode" data-v="auto">Turn on</button>' : '<button class="evt-chip" data-act="pr-mode" data-v="shadow">Shadow only</button>';
    const body = `<div class="ax-chips"><span class="ax-chip" style="--c:${r.mode === 'auto' ? 'var(--good)' : 'var(--warn)'}">${escapeHTML(modeWord)}</span><span class="ax-chip">import ${c(v.buy)}</span><span class="ax-chip">feed-in ${c(v.sell)}</span>${st.spike_c ? `<span class="ax-chip">spike at ${st.spike_c}c</span>` : ''}</div>
      ${doing}${loads ? `<div class="ax-chips">${loads}</div>` : ''}
      <div class="cv-card">${list}${form}
      <div class="evt-row" style="margin-top:10px">${dirty ? '<button class="evt-chip" data-act="pr-save" aria-pressed="true">Save rules</button>' : ''}<button class="evt-chip" data-act="pr-replay"${this._prReplayBusy ? ' disabled' : ''}>${this._prReplayBusy ? 'Replaying…' : 'Test on last 14 days'}</button>${toggle}</div>${replay}
      ${!r.has_prices ? '<p class="ax-note">Pick the live price sensors in Hearth setup, on Tariff, so rules can react to prices.</p>' : ''}${st.curtail_negative && !r.has_limit ? '<p class="ax-note">Pick the inverter export limit in Hearth setup, under Automation, so Hearth can stop solar export at negative prices.</p>' : ''}</div>`;
    return this.block('Live price rules','spark',body);
  }
  async priceRulesAct(act, button) {
    if (!this._hass) return;
    const draft = this._prDraft || (this._prDraft = []);
    const val = id => this.$(`#${id}`)?.value ?? '';
    try {
      if (act === 'pr-del') { draft.splice(Number(button.dataset.index), 1); }
      else if (act === 'pr-add') {
        const n = parseFloat(val('pr-val')), rule = {do: val('pr-do')};
        if (isFinite(n)) rule[val('pr-cond')] = n;
        const f = parseFloat(val('pr-from')), t = parseFloat(val('pr-to'));
        if (isFinite(f)) rule.from_hour = f;
        if (isFinite(t)) rule.to_hour = t;
        if (rule.do.startsWith('load_')) {
          const e = val('pr-ent').trim();
          if (!/^[a-z_]+\.[a-z0-9_]+$/.test(e)) { this.toast('Enter the device to switch, like switch.pool_pump'); return; }
          rule.entity = e;
        }
        if (!isFinite(n) && !isFinite(f)) { this.toast('Give the rule a price, battery level or hours'); return; }
        draft.push(rule);
      } else if (act === 'pr-save' || act === 'pr-mode') {
        const msg = {type:'hearth/price_rules_save', rules:draft};
        if (act === 'pr-mode') msg.mode = button.dataset.v;
        const out = await this._hass.callWS(msg);
        this._prDraft = (out.rules || []).map(x => ({...x}));
        if (out.dropped) this.toast(`${out.dropped} rule${out.dropped === 1 ? ' was' : 's were'} incomplete and left out`);
        else this.toast(act === 'pr-mode' ? (button.dataset.v === 'auto' ? 'Price rules now act on each price' : 'Price rules only show what they would do') : 'Rules saved');
        this._prAt = 0;
      } else if (act === 'pr-replay') {
        this._prReplayBusy = true; this.render();
        try { this._prReplay = await this._hass.callWS({type:'hearth/price_rules_replay', days:14, rules:draft}); }
        catch (e) { this._prReplay = {error: e.message || String(e)}; }
        finally { this._prReplayBusy = false; }
      }
    } catch (e) { this.toast(e.message || String(e)); }
    this.render();
  }
  /* Grid, storm and solar EV guard: outage, storm hold, battery hold, import limit, EV mode. */
  hearthGuard() {
    if (!this.shown('plan','Grid guard')) return '';
    if (this._hass && !this._gdBusy && (!this._gdAt || Date.now() - this._gdAt > 30000)) {
      this._gdBusy = true;
      this._hass.callWS({type:'hearth/guard'}).then(r => { this._gd = r; }).catch(() => {})
        .finally(() => { this._gdBusy = false; this._gdAt = Date.now(); this.invalidate?.(); this.queue?.(); });
    }
    const r = this._gd; if (!r || r.mode === 'off') return '';
    const modeWord = {shadow:'Shadow: shows, never acts', auto:'Auto: acts'}[r.mode] || r.mode;
    const evWord = {tariff:'Cheap window', solar:'Solar only', prefer_solar:'Prefer solar', ready_by:'Ready by'};
    const chip = (text, c) => `<span class="ax-chip"${c ? ` style="--c:${c}"` : ''}>${escapeHTML(text)}</span>`;
    const grid = r.outage ? chip('Grid out', 'var(--bad)') : (r.has_grid_status ? chip('Grid on', 'var(--good)') : chip('No grid status sensor'));
    const storm = r.storm ? chip('Storm hold', 'var(--warn)') : '';
    const hold = r.hold ? chip(r.hold_until ? `Held until ${new Date(r.hold_until).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}` : 'Battery held', 'var(--accent)') : '';
    const cap = r.import_limit > 0 ? chip(`Import ${(r.grid_kw ?? 0).toFixed(1)} / ${r.import_limit} kW`, r.grid_kw > r.import_limit ? 'var(--warn)' : '') : '';
    const s = r.solar;
    const solar = s ? `<p style="margin:6px 0;font-size:13px">EV: <b>${s.amps > 0 ? `${s.amps} A (${s.kw} kW)` : 'waiting for solar'}</b> · ${s.spare_kw} kW spare</p>` : '';
    const notes = (r.notes || []).map(n => `<p style="margin:4px 0;font-size:13px">${escapeHTML(n)}</p>`).join('');
    const evs = Object.entries(evWord).map(([k, w]) => `<button class="evt-chip" data-act="gd-ev" data-v="${k}"${r.ev_mode === k ? ' aria-pressed="true"' : ''}>${escapeHTML(w)}</button>`).join('');
    const holdBtns = r.hold
      ? '<button class="evt-chip" data-act="gd-hold" data-v="off">Release battery</button>'
      : '<button class="evt-chip" data-act="gd-hold" data-v="on">Hold battery</button><button class="evt-chip" data-act="gd-hold" data-v="on" data-m="120">Hold 2 h</button>';
    const toggle = r.mode !== 'auto' ? '<button class="evt-chip" data-act="gd-mode" data-v="auto">Turn on</button>' : '<button class="evt-chip" data-act="gd-mode" data-v="shadow">Shadow only</button>';
    const body = `<div class="ax-chips">${chip(modeWord, r.mode === 'auto' ? 'var(--good)' : 'var(--warn)')}${grid}${storm}${hold}${cap}</div>
      ${notes}${solar}
      <div class="cv-card"><div style="font-size:13px;color:var(--muted);margin-bottom:6px">EV charging</div><div class="evt-row">${evs}</div>
      <div class="evt-row" style="margin-top:10px">${holdBtns}${toggle}</div></div>
      ${!r.has_grid_status ? '<p class="ax-note">Pick a grid status sensor in Hearth setup, under Automation, to get outage alerts.</p>' : ''}`;
    return this.block('Grid, storm and solar EV','shield',body);
  }
  async guardAct(act, button) {
    if (!this._hass) return;
    const msg = {type:'hearth/guard_set'};
    if (act === 'gd-hold') { msg.hold = button.dataset.v === 'on'; if (button.dataset.m) msg.minutes = Number(button.dataset.m); }
    else if (act === 'gd-mode') msg.mode = button.dataset.v;
    else if (act === 'gd-ev') msg.ev_mode = button.dataset.v;
    try {
      const out = await this._hass.callWS(msg);
      if (out.message) this.toast(out.message);
      if (out.mode) this._gd = out;
      this._gdAt = 0;
    } catch (e) { this.toast(e.message || String(e)); }
    this.render();
  }
  /* Engine readiness: what still stands between the rules and an MPC-run battery. Read-only. */
  hearthReadiness() {
    if (!this.shown('plan','Readiness')) return '';
    if (this._hass && !this._readyBusy && (!this._readyAt || Date.now() - this._readyAt > 3600000)) {
      this._readyBusy = true;
      this._hass.callWS({type:'hearth/readiness'}).then(r => { this._ready = r; }).catch(() => {})
        .finally(() => { this._readyBusy = false; this._readyAt = Date.now(); this.invalidate?.(); this.queue?.(); });
    }
    const r = this._ready; if (!r) return '';
    const blocked = k => (r.blockers || []).includes(k) || (k === 'solver' && !(r.solver && r.solver.ok)), ok = k => !blocked(k);
    const row = (label, k, pct, text) => `<div style="display:grid;grid-template-columns:104px 1fr 150px;gap:8px;align-items:center;font-size:13px;margin:6px 0"><span>${label}</span><div class="ax-soc"><i style="--p:${Math.max(0, Math.min(100, pct))}%"></i></div><span style="text-align:right;white-space:nowrap">${text} <b style="color:${ok(k) ? '#1FA67A' : 'var(--muted)'}">${ok(k) ? '✓' : ''}</b></span></div>`;
    const pc = v => v == null ? '—' : `${Math.round(v * 100)}%`;
    const label = {not_ready:'Not ready', ready:'Ready', soaking:'Soaking', promoted:'Promoted'}[r.state] || r.state;
    const body = `<div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:13px"><span style="color:var(--muted)">Before Hearth runs the battery</span><b>${label}</b></div>
      <div class="cv-card">${row('Telemetry','days_telemetry',r.days_telemetry / r.need_days * 100,`${r.days_telemetry} / ${r.need_days} d`)}
      ${row('Load error','load_mape_7d',r.load_mape_7d == null ? 0 : 100 - r.load_mape_7d / r.need_mape * 50,`${pc(r.load_mape_7d)} (≤ ${pc(r.need_mape)})`)}
      ${row('Backtest','backtest_weeks',(r.backtest_weeks || 0) / r.need_weeks * 100,`${r.backtest_weeks || 0} / ${r.need_weeks} wk`)}
      ${row('MPC vs rules','mpc_beats_rules_pct',r.mpc_beats_rules_pct == null ? 0 : r.mpc_beats_rules_pct / r.need_delta * 100,r.mpc_beats_rules_pct == null ? 'not running yet' : `${pc(r.mpc_beats_rules_pct)} (≥ ${pc(r.need_delta)})`)}
      ${row('SoC floor','soc_min_violations',r.soc_min_violations == null ? 0 : r.soc_min_violations === 0 ? 100 : 0,r.soc_min_violations == null ? '—' : `${r.soc_min_violations} breaches`)}
      ${row('Solver','solver',r.solver && r.solver.ok ? 100 : 0,r.solver == null ? 'checking…' : r.solver.ok ? `HiGHS ${escapeHTML(String(r.solver.version))} · ${r.solver.ms} ms` : 'not installed')}
      <p class="ax-note">${r.ready ? 'All green. A 7-day observe-only soak comes before MPC takes over.' : 'MPC stays advice-only until every line is green, then soaks 7 days before it can take over.'}${r.backtest && r.backtest.rules_vs_self_use_pct != null ? ` Today's rules beat plain self-use by ${pc(r.backtest.rules_vs_self_use_pct)} over ${r.backtest.days} replayed days.` : ''}</p></div>`;
    return this.block('Engine readiness','power',body);
  }
  hearthBill(d) {
    if (!this.shown('plan','Bill')) return '';
    const now = new Date(), key = now.toISOString().slice(0,7);
    if (this._hass && !this._billBusy && (!this._billAt || Date.now() - this._billAt > 1800000)) {
      this._billBusy = true;
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 15).toISOString().slice(0,10);
      Promise.all([this._hass.callWS({type:'hearth/analysis',period:'month'}), this._hass.callWS({type:'hearth/analysis',period:'month',date:prev})])
        .then(([a,b]) => { this._bill = {now:a.total || {}, prev:b.total || {}}; }).catch(() => {}).finally(() => { this._billBusy = false; this._billAt = Date.now(); this.invalidate?.(); this.queue?.(); });
    }
    const b = this._bill; if (!b) return '';
    const sup = (d.energy || {}).daily_charge || 0, day = now.getDate(), dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), pdim = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    const cost = t => (t.import_cost || 0) - (t.feed_in || 0);
    const so = cost(b.now) + sup * day, last = cost(b.prev) + sup * pdim, run = so / day * dim;
    const pc = this.tcfg('price'), S = this._hass?.states || {}, proj = parseFloat(S[pc.bill_projection]?.state);
    const delta = run - last, $ = v => `$${Math.round(v).toLocaleString()}`;
    const body = `<div class="cv-kpis" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
      <div class="cv-card cv-kpi" style="--c:#3C78D8;padding-bottom:12px"><span>This month so far</span><b>${$(so)}</b><small>${day} days · energy + supply − feed-in</small></div>
      <div class="cv-card cv-kpi" style="--c:var(--ink);padding-bottom:12px"><span>On track for</span><b>${$(run)}</b><small>${isFinite(proj) ? `retailer says ${$(proj)} for the bill` : 'at this month’s pace'}</small></div>
      <div class="cv-card cv-kpi" style="--c:${delta > 0 ? '#E26D5A' : '#1FA67A'};padding-bottom:12px"><span>vs last month</span><b>${delta > 0 ? '+' : '−'}${$(Math.abs(delta))}</b><small>last month ${$(last)}</small></div></div>`;
    return this.block('Bill','power',body);
  }
  /* Chores for today; every tick by a person is a star. */
  choresHTML() {
    const c = this._hearthData?.chores;
    if (!c?.items?.length || !this.shown('chores','On home page')) return '';
    const pct = c.goal ? Math.min(100, Math.round(c.stars / c.goal * 100)) : 0, won = c.goal > 0 && c.stars >= c.goal;
    const hint = i => i.done ? '' : i.hint === 'solar' ? T('solar to spare: good time') : i.hint === 'running' ? T('running') : '';
    const line = [won ? T('Goal reached') : T('{n} of {m} stars this week',{n:c.stars,m:c.goal}), c.reward && `${T('Reward')}: ${c.reward}`].filter(Boolean).join(' · ');
    return `<section class="section chores" aria-labelledby="ch-h"><div class="section-head"><h2 id="ch-h">${escapeHTML(c.who ? `${T('Chores')} · ${c.who}` : T('Chores'))}</h2></div>
      <div class="ch-goal"><span>${icon('star')}${escapeHTML(line)}</span><i aria-hidden="true"><b style="width:${pct}%"></b></i></div>
      <div class="ch-list">${c.items.map(i => `<button class="preset" data-act="chore" data-id="${escapeHTML(i.id)}" aria-pressed="${i.done}"><span class="ch-box" aria-hidden="true">${i.done ? '✓' : ''}</span><span>${escapeHTML(i.name)}${hint(i) ? `<small>${hint(i)}</small>` : ''}</span></button>`).join('')}</div></section>`;
  }
  async choreTick(id, done) {
    try {
      const r = await this._hass.callWS({type:'hearth/chore', chore:id, done});
      if (this._hearthData) this._hearthData = {...this._hearthData, chores:r};
    } catch (e) { this._hearthAt = 0; }   // midnight passed or the list changed: read it again
    this.invalidate(); this.queue(); this.drawAmbient();
  }
  /* A tag or button named like a chore was just used: read the stars again now, not in a minute. */
  choreScan(was, now) {
    if (!was || !(this._hearthData?.chores?.tags || []).some(id => was[id]?.state !== now?.[id]?.state)) return;
    clearTimeout(this._scanT);
    this._scanT = setTimeout(() => { this._hearthAt = 0; this.hearth(); }, 600);
  }
  /* Bills found in the calendars and to-do lists of this Home Assistant. */
  hearthMoney(d) {
    const m = d.money; if (!m || !this.shown('plan','Bills due')) return '';
    if (!m.bills.length) return this.block('Bills coming up','calendar',`<p class="empty">${T('None found in the next 35 days. Add a bill to any Home Assistant calendar once, repeating, such as "Water bill $210", and it shows here.')}</p>`);
    const $ = v => `$${v.toLocaleString('en-AU',{minimumFractionDigits:v % 1 ? 2 : 0,maximumFractionDigits:2})}`;
    const kpi = (label, t, c) => `<div class="cv-card cv-kpi" style="--c:${c};padding-bottom:12px"><span>${T(label)}</span><b>${t.count > t.no_amount || !t.count ? $(t.total) : '—'}</b><small>${T(t.count === 1 ? '{n} bill' : '{n} bills',{n:t.count})}${t.no_amount ? ` · ${T('{n} without an amount',{n:t.no_amount})}` : ''}</small></div>`;
    const when = b => b.days === 0 ? T('Today') : b.days === 1 ? T('Tomorrow') : this.binDate(b.date,{weekday:'short',day:'numeric',month:'short'});
    return this.block('Bills coming up','calendar',`<div class="cv"><div class="cv-kpis" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${kpi('Next 7 days',m.week,'#E9A23B')}${kpi('Next 30 days',m.month,'#3C78D8')}</div>
      <div class="cv-card"><div class="device-rows">${m.bills.slice(0,8).map(b => `<div><span>${escapeHTML(when(b))} · ${escapeHTML(b.name)}</span><b>${b.amount == null ? '—' : $(b.amount)}</b></div>`).join('')}</div></div></div>`);
  }
  /* The week ahead: one bar a day, a tick for the cloudy case. */
  hearthSolarWeek(d) {
    const w = d.solar_week; if (!w?.days?.length || !this.shown('plan','Solar week')) return '';
    const max = Math.max(1, ...w.days.map(x => x.kwh));
    const pct = v => Math.max(0, Math.min(100, v / max * 100));
    const name = x => this.binDate(x.date,{weekday:'short'});
    const rows = w.days.map(x => `<li><span>${escapeHTML(name(x))}</span><i aria-hidden="true"><b style="width:${pct(x.kwh)}%"></b>${x.low != null ? `<u style="left:${pct(x.low)}%"></u>` : ''}</i><em>${Math.round(x.kwh)} kWh${x.low != null ? `<small>${T('cloudy {n}',{n:Math.round(x.low)})}</small>` : ''}</em></li>`).join('');
    const fills = w.days.filter(x => x.fills).map(name), judged = w.days.some(x => x.fills != null);
    const line = [w.left != null && T('Still to come today: {n} kWh',{n:Math.round(w.left)}),
      judged && (fills.length ? T('Sun alone can fill the battery: {days}',{days:fills.join(', ')}) : T('No day this week fills the battery from sun alone'))].filter(Boolean);
    return this.block('Solar week','sun',`<ul class="sw">${rows}</ul>${line.length ? `<p class="sw-note">${line.map(escapeHTML).join('<br>')}</p>` : ''}`);
  }
  /* Solar forecast vs actual: how close the provider is, and the correction Hearth applies. */
  hearthForecast(d) {
    const f = (d.energy || {}).solar_forecast; if (!f || !this.shown('plan','Forecast')) return '';
    const kwh = v => v == null ? '—' : `${Math.round(v)} kWh`, days = f.days || [];
    const src = {primary:'Primary', alt:'Second provider', blend:'Blend'}[f.source] || 'Primary';
    const fc = kwh(f.today), raw = f.raw_today, corr = f.today;
    const corrNote = f.factor && raw != null && Math.abs((corr ?? raw) - raw) >= 1 ? ` (raw ${kwh(raw)})` : '';
    const factorPct = f.factor ? Math.round((f.factor - 1) * 100) : 0;
    const factorTxt = f.factor == null ? 'learning…' : factorPct === 0 ? 'no correction' : `${factorPct > 0 ? '+' : ''}${factorPct}%`;
    const W = this.chartW(), H = 150, P = {l:30, r:8, t:10, b:22}, iw = W - P.l - P.r, ih = H - P.t - P.b;
    const mx = Math.max(1, ...days.flatMap(x => [x.forecast || 0, x.actual || 0])) * 1.12;
    const n = Math.max(days.length, 1), slot = iw / n, y = v => P.t + ih - (v || 0) / mx * ih;
    const bars = days.map((x, i) => { const bw = Math.min(slot * .34, 16), cx = P.l + slot * (i + .5);
      return `<rect x="${cx - bw - 1}" y="${y(x.forecast)}" width="${bw}" height="${P.t + ih - y(x.forecast)}" rx="2" fill="#E9A23B" opacity=".6"><title>forecast ${Math.round(x.forecast || 0)} kWh</title></rect>` +
             `<rect x="${cx + 1}" y="${y(x.actual)}" width="${bw}" height="${P.t + ih - y(x.actual)}" rx="2" fill="#1FA67A"><title>actual ${Math.round(x.actual || 0)} kWh · ${x.d}</title></rect>`; }).join('');
    const chart = days.length >= 2 ? `<svg viewBox="0 0 ${W} ${H}" class="cv-svg">${[.5,1].map(g => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(mx * g / 1.12)}" y2="${y(mx * g / 1.12)}" class="g"/>`).join('')}${bars}
      <line x1="${P.l}" x2="${W - P.r}" y1="${P.t + ih}" y2="${P.t + ih}" class="g"/></svg>
      <div class="cv-key"><span><i style="background:#E9A23B;opacity:.6"></i>forecast</span><span><i style="background:#1FA67A"></i>actual</span></div>` : '<p class="ax-note">Collecting a few days of forecast and actual to compare…</p>';
    const body = `<div class="cv-kpis" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:14px">
      <div class="cv-card cv-kpi" style="--c:#E9A23B;padding-bottom:12px"><span>Forecast today</span><b>${fc}</b><small>${escapeHTML(src)}${escapeHTML(corrNote)}</small></div>
      <div class="cv-card cv-kpi" style="--c:#1FA67A;padding-bottom:12px"><span>Hearth correction</span><b>${escapeHTML(factorTxt)}</b><small>${f.auto ? 'learned from actual' : f.factor ? 'manual' : 'off'}</small></div>
      <div class="cv-card cv-kpi" style="--c:#6C8EBF;padding-bottom:12px"><span>Avg error</span><b>${f.accuracy == null ? '—' : f.accuracy + '%'}</b><small>last ${days.length} days</small></div></div>
      <div class="cv-card">${chart}</div>`;
    return this.block('Solar forecast accuracy','sun',body);
  }
  /* History: home battery SoC (hourly mean) and daily grid import over 7 or 30 days, from recorder statistics. */
  hearthHistory() {
    if (!this.shown('plan','History')) return '';
    const days = this._histDays || 7, soc = this.tcfg('hoenx').ess_soc, imp = this.tcfg('today').imp;
    const k = `${days}|${soc}|${imp}`;
    if (this._hass && soc && !this._histBusy && (this._histKey !== k || Date.now() - (this._histAt || 0) > 1800000)) {
      this._histBusy = true; this._histKey = k;
      const start = new Date(Date.now() - days * 864e5).toISOString();
      Promise.all([this._hass.callWS({type:'recorder/statistics_during_period', start_time:start, statistic_ids:[soc], period: days > 7 ? 'day' : 'hour', types:['mean','min']}),
        imp ? this._hass.callWS({type:'recorder/statistics_during_period', start_time:start, statistic_ids:[imp], period:'day', types:['max','change']}) : Promise.resolve({})])
        .then(([a,b]) => { this._hist = {soc:(a[soc] || []).map(r => [r.start, r.mean ?? r.min]), imp:(b[imp] || []).map(r => [r.start, r.change ?? r.max])}; })
        .catch(() => { this._hist = {soc:[], imp:[]}; }).finally(() => { this._histBusy = false; this._histAt = Date.now(); this.invalidate?.(); this.queue?.(); });
    }
    const hs = this._hist; if (!hs || (!hs.soc.length && !hs.imp.length)) return '';
    const W = this.chartW(), H = W < 500 ? 150 : 190, P = {l:30, r:8, t:10, b:20}, iw = W - P.l - P.r, ih = H - P.t - P.b;
    const t0 = Date.now() - days * 864e5, x = t => P.l + (new Date(t).getTime() - t0) / (days * 864e5) * iw;
    const ys = v => P.t + ih - v / 100 * ih, imx = Math.max(...hs.imp.map(r => r[1] || 0), 1), yi = v => P.t + ih - v / imx * ih;
    const line = hs.soc.filter(r => r[1] != null).map(r => `${x(r[0]).toFixed(1)},${ys(r[1]).toFixed(1)}`).join(' ');
    const bw = iw / days * .55;
    const bars = hs.imp.map(r => `<rect x="${(x(r[0]) + iw / days * .22).toFixed(1)}" y="${yi(r[1] || 0).toFixed(1)}" width="${bw.toFixed(1)}" height="${(P.t + ih - yi(r[1] || 0)).toFixed(1)}" rx="2" fill="#6C8EBF" opacity=".55"><title>${new Date(r[0]).toLocaleDateString()} · ${(r[1] || 0).toFixed(1)} kWh imported</title></rect>`).join('');
    const ticks = [...Array(days + 1).keys()].filter(i => days <= 7 || i % 5 === 0).map(i => { const t = t0 + i * 864e5; return `<text x="${x(t)}" y="${H - 4}" text-anchor="middle" class="a">${new Date(t).toLocaleDateString(undefined, days > 7 ? {day:'numeric', month:'short'} : {weekday:'short'})}</text>`; }).join('');
    const tog = `<div class="ax-seg">${[7,30].map(n => `<button data-act="hist" data-step="${n}" aria-pressed="${n === days}">${n}d</button>`).join('')}</div>`;
    const body = `<div class="cv-card"><div class="cv-key" style="margin-bottom:6px"><span><i style="background:#1FA67A"></i>${escapeHTML(this.tcfg('neoess').name || 'Battery')} SoC</span><span><i style="background:#6C8EBF;opacity:.55"></i>grid import / day</span></div>
      <svg viewBox="0 0 ${W} ${H}" class="cv-svg">${[25,50,75,100].map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${ys(v)}" y2="${ys(v)}" class="g"/><text x="${P.l - 4}" y="${ys(v) + 3}" text-anchor="end" class="a">${v}%</text>`).join('')}${bars}
      <polyline points="${line}" fill="none" stroke="#1FA67A" stroke-width="1.8" stroke-linejoin="round"/>${ticks}</svg></div>`;
    return this.block('History','calendar',body,tog);
  }
  /* ---- The orb's AI mind (Hearth hearth/orb, hearth/orb_ask) ---- */
  vibeBrief(vb) { return vb ? {score: vb.score, label: vb.label, parts: vb.parts.map(p => `${p.k} ${Math.round(p.v * 100)} (${p.t})`)} : undefined; }
  loadOrb(vb, force = false) {
    if (!this._hass || !this.hearth() || this._orbBusy) return;
    if (!force && this._orbAt && Date.now() - this._orbAt < 300000) return;
    this._orbBusy = true;
    return this._hass.callWS({type:'hearth/orb', vibe:this.vibeBrief(vb), force})
      .then(d => { this._orb = d; }).catch(() => {})
      .finally(() => { this._orbBusy = false; this._orbAt = Date.now(); this.invalidate?.(); this.queue?.(); if (this._mind) this.drawMind(); });
  }
  openMind() {
    this._mind?.remove();
    const sheet = document.createElement('div'); sheet.className = 'ax-sheet ax-mind-sheet';
    this._mind = sheet; this._mindChat = this._mindChat || [];
    sheet.addEventListener('click', ev => {
      const t = ev.target;
      if (t === sheet || t.closest('[data-x]')) { sheet.remove(); this._mind = null; return; }
      if (t.closest('[data-refresh]')) { this._orbAt = 0; this.loadOrb(this.vibe(), true); this.drawMind(true); return; }
      const q = t.closest('[data-q]'); if (q) { this.askMind(q.dataset.q); return; }
      const f = t.closest('[data-fix]'); if (f) { void this.repairDo(f.dataset.fix, f.dataset.id); return; }
      const l = t.closest('[data-link]'); if (l) { sheet.remove(); this._mind = null; this.haNav(l.dataset.link); }
    });
    sheet.addEventListener('submit', ev => { ev.preventDefault(); const i = sheet.querySelector('.dm-ask input'); const v = i.value.trim(); if (v) { i.value = ''; this.askMind(v); } });
    this.root.appendChild(sheet);
    this.drawMind();
  }
  /* What the orb found wrong in its own system: one-tap fixes, stand-ins running now, and what it has already mended. */
  repairHtml() {
    const r = this.hearth()?.repair; if (!r) return '';
    const admin = this._hass?.user?.is_admin, c = r.checked || {}, busy = this._fixBusy;
    const when = iso => { const d = new Date(iso); return isNaN(d) ? '' : (d.toDateString() === new Date().toDateString() ? this.time(d) : d.toLocaleDateString(undefined, {weekday:'short', day:'numeric'})); };
    const item = i => `<div class="fx-i"><b>${escapeHTML(i.title)}</b><p>${escapeHTML(i.text || '')}</p><div class="fx-b">${i.button && admin ? `<button class="fx-go" data-fix="apply" data-id="${escapeHTML(i.id)}"${busy ? ' disabled' : ''}>${escapeHTML(busy === i.id ? 'Fixing…' : i.button)}</button>` : ''}${i.link ? `<button data-link="${escapeHTML(i.link)}">Open</button>` : ''}${admin ? `<button data-fix="dismiss" data-id="${escapeHTML(i.id)}">Ignore</button>` : ''}</div></div>`;
    const list = r.items || [], more = list.slice(3);
    const stand = (r.standing || []).map(s => `<p class="fx-s">${escapeHTML(s.label)}: reading ${escapeHTML(s.now)} while ${escapeHTML(s.was)} is down</p>`).join('');
    const log = (r.log || []).filter(l => l.kind !== 'try').slice(0, 6).map(l => `<li><time>${escapeHTML(when(l.at))}</time>${escapeHTML(l.text)}</li>`).join('');
    const head = r.total ? `${r.total} ${r.total === 1 ? 'thing' : 'things'} to fix` : !c.at ? 'First check runs a few minutes after a restart' : r.state === 'working' ? 'Working around a fault' : 'System healthy';
    const seen = c.at ? `${c.entities || 0} entities, ${c.integrations || 0} integrations and ${c.links || 0} links checked at ${this.time(new Date(c.at))}` : '';
    const db = this.hearth()?.database, stored = db?.at ? `${Number(db.readings || 0).toLocaleString()} readings in the new database (${(Number(db.size || 0) / 1048576).toFixed(1)} MB), ${(db.off || []).length ? 'not yet in step with the old files' : 'in step with the old files'}` : '';
    return `<section class="fx ${r.total ? 'warn' : escapeHTML(r.state)}"><div class="fx-h"><i aria-hidden="true"></i><h4>${head}</h4>${admin ? `<button data-fix="scan"${busy ? ' disabled' : ''}>${busy === 'scan' ? 'Checking…' : 'Check now'}</button>` : ''}</div>
      ${this._fixMsg ? `<p class="fx-m" role="status">${escapeHTML(this._fixMsg)}</p>` : ''}${stand}${list.slice(0, 3).map(item).join('')}${more.length ? `<details data-dd="fx"${this._ddOpen?.has('fx') ? ' open' : ''}><summary>${r.total - 3} more</summary>${more.map(item).join('')}</details>` : ''}
      ${log ? `<details data-dd="fxlog"${this._ddOpen?.has('fxlog') ? ' open' : ''}><summary>Repair log</summary><ul>${log}</ul>${r.undo && admin ? '<button data-fix="undo">Undo last dashboard fix</button>' : ''}</details>` : ''}${seen ? `<small>${seen}</small>` : ''}${stored ? `<small>${stored}</small>` : ''}</section>`;
  }
  async repairDo(action, id) {
    if (this._fixBusy) return;
    this._fixBusy = id || action; this._fixMsg = ''; this.drawMind();
    try {
      const r = await this._hass.callWS({type:'hearth/repair', action, ...(id ? {item:id} : {})});
      if (this._hearthData) this._hearthData = {...this._hearthData, repair:r.repair};
      this._fixMsg = r.done || ''; this._hearthAt = 0;
    } catch (e) { this._fixMsg = e?.message || 'That did not work'; }
    this._fixBusy = null; this.drawMind(); this.invalidate?.(); this.queue?.();
  }
  /* A small mark by the orb while something needs a hand or Hearth is working around a fault. The clock and chart stay as they are. */
  orbMark() {
    const b = this.$('#orb-fix'), r = this.hearth()?.repair; if (!b) return;
    const on = Boolean(r && (r.total || r.state === 'working'));
    b.hidden = !on; if (!on) return;
    const text = r.total ? `${r.total} to fix` : 'Repairing';
    if (b.textContent !== text) { b.textContent = text; b.setAttribute('aria-label', `${text}. Open the repair list`); }
  }
  drawMind(loading = false) {
    const sheet = this._mind; if (!sheet) return;
    const o = this._orb, vb = this.vibe(), ev = this.tcfg('charge').name || 'EV', bat = this.tcfg('neoess').name || 'battery';
    const moodCol = {thriving:'#1FA67A', happy:'#3FA77A', calm:'#6C8EBF', tired:'#E9A23B', worried:'#E26D5A'}[o?.mood || vb?.persona] || '#6C8EBF';
    const parts = vb ? vb.parts.map(p => `<div class="dm-p"><span>${escapeHTML(p.k)}</span><div class="dm-pb"><i style="width:${Math.round(p.v * 100)}%"></i></div><em>${escapeHTML(p.t)}</em></div>`).join('') : '';
    const chat = (this._mindChat || []).map(m => `<div class="dm-msg ${m.who}">${escapeHTML(m.text)}</div>`).join('');
    const prompts = [...(this.hearth()?.repair?.total ? ['What is wrong and how do I fix it?'] : []), `When should I charge ${ev}?`, `Will the ${bat} last tonight?`, 'What is using power now?', 'How can I cut my bill this week?'];
    const keep = sheet.querySelector('.dm-ask input')?.value || '', at = sheet.querySelector('.ax-mind')?.scrollTop || 0;
    sheet.innerHTML = `<div class="ax-panel ax-mind" role="dialog" aria-label="Hearth" style="--m:${moodCol}">
      <header><b><span class="dm-orb"></span>Hearth</b><span class="dm-src">${o ? (o.source === 'ai' ? 'AI' : 'rules') : ''}</span><button data-refresh aria-label="Refresh">${icon('arrow')}</button><button data-x aria-label="Close">×</button></header>
      <div class="dm-hero">${vb ? `<div class="dm-score" style="--s:${vb.score}"><b>${vb.score}</b><span>${escapeHTML(vb.label)}</span></div>` : ''}<div><h3>${escapeHTML(o?.headline || (loading || this._orbBusy ? 'Thinking…' : vb?.label || 'All calm'))}</h3><p>${escapeHTML(o?.insight || '')}</p></div></div>
      ${this.repairHtml()}
      ${o?.actions?.length ? `<div class="dm-acts">${o.actions.map(a => `<div class="dm-act">${icon('spark')}<div><b>${escapeHTML(a.label)}</b>${a.why ? `<span>${escapeHTML(a.why)}</span>` : ''}</div></div>`).join('')}</div>` : ''}
      ${parts ? `<details class="dm-parts"><summary>What shapes the mood</summary>${parts}</details>` : ''}
      <div class="dm-chat">${chat}${this._mindBusy ? '<div class="dm-msg ai dm-typing"><i></i><i></i><i></i></div>' : ''}</div>
      ${(this._mindChat || []).length ? '' : `<div class="dm-chips">${prompts.map(p => `<button data-q="${escapeHTML(p)}">${escapeHTML(p)}</button>`).join('')}</div>`}
      <form class="dm-ask"><input placeholder="Ask your home…" maxlength="500" value="${escapeHTML(keep)}" aria-label="Ask your home"><button type="submit" aria-label="Send">${icon('arrow')}</button></form>
      <p class="ax-note">Answers come from your Hearth assistant with live home data; it can also act (lights, charging) if you ask.</p></div>`;
    const c = sheet.querySelector('.dm-chat'); if (c) c.scrollTop = c.scrollHeight;
    if (at) sheet.querySelector('.ax-mind').scrollTop = at;
  }
  async askMind(q) {
    if (this._mindBusy) return;
    this._mindChat = [...(this._mindChat || []), {who:'me', text:q}].slice(-12);
    this._mindBusy = true; this.drawMind();
    try { const r = await this._hass.callWS({type:'hearth/orb_ask', question:q, vibe:this.vibeBrief(this.vibe())}); this._mindChat.push({who:'ai', text:r.answer}); }
    catch (e) { this._mindChat.push({who:'ai', text:e?.message || 'No answer right now.'}); }
    this._mindBusy = false; this.drawMind();
  }
  /* ---- Widget builder: hide / reorder any section on Home, Energy and the car tab, plus custom entity widgets ---- */
  layoutItems(page) {
    const root = this.$(`#${page}`); if (!root) return [];
    const sel = {home:':scope > .section, :scope > #ax-advice, :scope .overview > *', energy:'#energy-alerts > *, #hearth-flow-slot, #energy-body > *', car:'#car-body .cv > *, #car-body .cv-grid3 > *'}[page];
    if (!sel) return [];
    const els = [...root.querySelectorAll(sel)].filter(el => !el.matches('.cv-grid3, #ax-now-fallback, .ax-custom-wrap') && !el.closest('.ax-custom-wrap'));
    return els.map(el => {
      const h = el.querySelector('h2, h3, .label, .ax-name, b');
      let name = (h?.textContent || el.id || '').replace(/\s+/g,' ').trim().slice(0,40);
      if (el.matches('.cv-hero')) name = 'Car status'; else if (el.matches('.cv-kpis')) name = 'Headline numbers'; else if (el.matches('.cv-ins')) name = 'Insights'; else if (el.id === 'ax-advice') name = 'Advice';
      const key = name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || null;
      return key && {el, key, name};
    }).filter(Boolean);
  }
  applyLayout(page) {
    if (!['home','energy','car'].includes(page)) return;
    const L = ((this.uiPrefs || {}).layout || {})[page] || {}, phone = window.matchMedia?.('(max-width: 600px)').matches, hide = [...(L.hide || []), ...(phone ? L.phone || [] : [])], order = L.order || [];
    const items = this.layoutItems(page);
    items.forEach(({el,key}) => { el.style.display = hide.includes(key) ? 'none' : ''; });
    if (order.length) {
      const byParent = new Map();
      items.forEach(it => { const p = it.el.parentNode; if (!byParent.has(p)) byParent.set(p,[]); byParent.get(p).push(it); });
      byParent.forEach((list,parent) => {
        const rank = k => { const i = order.indexOf(k); return i < 0 ? 999 : i; };
        const sorted = [...list].sort((a,b) => rank(a.key) - rank(b.key));
        if (sorted.every((it,i) => it === list[i])) return;
        const anchor = list[list.length - 1].el.nextSibling;
        sorted.forEach(it => parent.insertBefore(it.el, anchor));
      });
    }
    this.renderCustom(page);
  }
  renderCustom(page) {
    const root = this.$(`#${page}`); if (!root) return;
    const list = (((this.uiPrefs || {}).custom || {}).list || []).filter(w => w.page === page), S = this._hass?.states || {};
    let wrap = root.querySelector(':scope > .ax-custom-wrap');
    if (!list.length) { wrap?.remove(); return; }
    if (!wrap) { wrap = document.createElement('section'); wrap.className = 'section ax-custom-wrap'; root.appendChild(wrap); }
    const fmt = id => { const st = S[id]; if (!st) return ['—','not found']; const u = st.attributes.unit_of_measurement; const v = parseFloat(st.state); return [isFinite(v) && st.state.trim() !== '' && !/[a-z]/i.test(st.state.replace(/e[+-]?\d+$/i,'')) ? `${Math.round(v * 100) / 100}${u ? ' ' + u : ''}` : st.state, st.attributes.friendly_name || id]; };
    const html = `<div class="section-head"><h2>My widgets</h2></div><div class="ax-cw-grid">${list.map(w => {
      const ents = (w.entities || []).filter(Boolean), [v] = fmt(ents[0]), pct = parseFloat(S[ents[0]]?.state);
      const big = w.style === 'gauge' && isFinite(pct) ? `<div class="cv-ring" style="--p:${Math.max(0,Math.min(100,pct))};--c:${w.color || '#1FA67A'};width:92px;height:92px"><div><b style="font-size:20px">${escapeHTML(v)}</b></div></div>` : `<b class="ax-cw-v" style="color:${w.color || 'var(--ink)'}">${escapeHTML(v)}</b>`;
      return `<article class="ax-cw">${icon(w.icon || 'sensor')}<span class="ax-cw-t">${escapeHTML(w.title || fmt(ents[0])[1])}</span>${big}${ents.slice(1).map(id => { const [vv,nn] = fmt(id); return `<div class="ax-cw-l"><span>${escapeHTML(nn)}</span><b>${escapeHTML(vv)}</b></div>`; }).join('')}</article>`; }).join('')}</div>`;
    if (wrap.__h !== html) { wrap.innerHTML = html; wrap.__h = html; }
  }
  async saveUi(tile, settings) {
    const r = await this._hass.callWS({type:'hearth/ui_set', tile, settings});
    this.uiPrefs = r.ui || {};
  }
  openBuilder() {
    const pageNow = ['home','energy','car'].includes(this.ui.page) ? this.ui.page : 'home';
    const names = {home:'Home', energy:'Energy', car:this.tcfg('charge').name || 'Car'};
    const glyphOpts = ['sensor','bolt','power','spark','car','home','sun','water','thermo','wifi','fan','light','shield','bin','clock','calendar','weather'];
    const S = this._hass?.states || {};
    const sheet = document.createElement('div'); sheet.className = 'ax-sheet';
    const allIds = Object.keys(S).sort();
    let page = pageNow, editing = null;
    const draw = () => {
      if (this.ui.page !== page) { /* list items come from the rendered page */ }
      const L = ((this.uiPrefs || {}).layout || {})[page] || {}, hide = L.hide || [];
      let items = this.ui.page === page ? this.layoutItems(page).map(({key,name}) => ({key,name})) : (L.known || []);
      const order = L.order || [], rank = k => { const i = order.indexOf(k); return i < 0 ? 999 : i; };
      items = [...items].sort((a,b) => rank(a.key) - rank(b.key));
      const custom = (((this.uiPrefs || {}).custom || {}).list || []);
      const mine = custom.filter(w => w.page === page);
      const w = editing || {page, title:'', entities:[''], icon:'sensor', style:'stat', color:''};
      sheet.innerHTML = `<div class="ax-panel ax-builder" role="dialog" aria-label="Widget builder"><header><b>${icon('rooms')} Widgets</b><button data-x aria-label="Close">×</button></header>
        <div class="ax-tabs">${Object.entries(names).map(([k,n]) => `<button data-pg="${k}" aria-pressed="${k === page}">${escapeHTML(n)}</button>`).join('')}</div>
        <h4>On this page</h4>${items.length ? `<div class="ax-wl">${items.map((it,i) => `<div class="ax-wi" data-key="${escapeHTML(it.key)}"><label><input type="checkbox" data-show ${hide.includes(it.key) ? '' : 'checked'}><span>${escapeHTML(it.name)}</span></label><label class="ax-ph" title="Show on phone"><input type="checkbox" data-phone ${(L.phone || []).includes(it.key) ? '' : 'checked'}>📱</label><button data-up ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button data-down ${i < items.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button></div>`).join('')}</div>` : `<p class="ax-note">Open the ${escapeHTML(names[page])} tab once to list its sections here.</p>`}
        <h4>My widgets</h4>${mine.length ? `<div class="ax-wl">${mine.map(m => `<div class="ax-wi" data-id="${escapeHTML(m.id)}"><span>${icon(m.icon || 'sensor')} ${escapeHTML(m.title || m.entities[0])}</span><button data-edit>Edit</button><button data-del aria-label="Remove">✕</button></div>`).join('')}</div>` : '<p class="ax-note">None yet.</p>'}
        <h4>${editing ? 'Edit widget' : 'Add a widget'}</h4>
        <datalist id="axl-all">${allIds.map(id => `<option value="${id}">${escapeHTML(S[id].attributes.friendly_name || '')}</option>`).join('')}</datalist>
        <div class="ax-fields">
          <label class="ax-f"><span>Title</span><input data-w="title" value="${escapeHTML(w.title || '')}" placeholder="from the first entity"></label>
          ${[0,1,2,3].map(i => `<label class="ax-f"><span>${i ? `Extra line ${i}` : 'Main entity'}</span><input data-w="e${i}" list="axl-all" spellcheck="false" value="${escapeHTML((w.entities || [])[i] || '')}"></label>`).join('')}
          <label class="ax-f"><span>Style</span><select data-w="style"><option value="stat"${w.style === 'stat' ? ' selected' : ''}>Number</option><option value="gauge"${w.style === 'gauge' ? ' selected' : ''}>Ring (0–100%)</option></select></label>
          <label class="ax-f"><span>Icon</span><select data-w="icon">${glyphOpts.map(g => `<option${g === w.icon ? ' selected' : ''}>${g}</option>`).join('')}</select></label>
          <label class="ax-f"><span>Colour</span><input data-w="color" type="color" value="${w.color || '#1FA67A'}"></label>
        </div>
        <footer>${editing ? '<button data-cancel class="quiet">Cancel</button>' : '<button data-resetpg class="quiet">Reset page</button>'}<span class="ax-msg"></span><button data-add>${editing ? 'Save widget' : 'Add widget'}</button></footer>
        <p class="ax-note">Saved in Hearth — applies on every screen. 📱 = also show on phones. Entity settings for each section are under its own gear.</p>
        <h4>Backup</h4><div class="ax-bk"><button data-backup>Back up now</button><button data-restore class="quiet">Restore latest</button></div>
        <details class="ax-new"><summary>Hearth ${escapeHTML(this.version())} · what's new</summary><ul>${HEARTH_NEWS.map(n => `<li><b>${escapeHTML(n[0])}</b> ${escapeHTML(n[1])}</li>`).join('')}</ul></details></div>`;
    };
    const msg = t => { const m = sheet.querySelector('.ax-msg'); if (m) m.textContent = t; };
    const commitLayout = async mutate => {
      const all = {...((this.uiPrefs || {}).layout || {})}, L = {hide:[], order:[], ...(all[page] || {})};
      mutate(L); L.known = this.ui.page === page ? this.layoutItems(page).map(({key,name}) => ({key,name})) : (L.known || []);
      all[page] = L;
      try { await this.saveUi('layout', all); this.applyLayout(this.ui.page); draw(); } catch (e) { msg(e?.message || 'Could not save (admin only)'); }
    };
    sheet.addEventListener('click', async ev => {
      const t = ev.target;
      if (t === sheet || t.closest('[data-x]')) { sheet.remove(); this.render(); return; }
      const pg = t.closest('[data-pg]'); if (pg) { page = pg.dataset.pg; editing = null; draw(); return; }
      const wi = t.closest('.ax-wi');
      if (wi && wi.dataset.key && (t.closest('[data-up]') || t.closest('[data-down]'))) {
        const keys = [...sheet.querySelectorAll('.ax-wi[data-key]')].map(x => x.dataset.key), i = keys.indexOf(wi.dataset.key), j = t.closest('[data-up]') ? i - 1 : i + 1;
        [keys[i], keys[j]] = [keys[j], keys[i]];
        return commitLayout(L => { L.order = keys; });
      }
      if (wi && wi.dataset.id) {
        const custom = [...(((this.uiPrefs || {}).custom || {}).list || [])], idx = custom.findIndex(c => c.id === wi.dataset.id);
        if (t.closest('[data-del]')) { custom.splice(idx,1); try { await this.saveUi('custom', {list:custom}); } catch (e) { return msg(e?.message || 'Could not save'); } this.applyLayout(this.ui.page); draw(); return; }
        if (t.closest('[data-edit]')) { editing = {...custom[idx]}; draw(); return; }
      }
      if (t.closest('[data-cancel]')) { editing = null; draw(); return; }
      if (t.closest('[data-backup]')) { try { await this._hass.callWS({type:'hearth/action', action:'backup'}); msg('Backup saved'); } catch (e) { msg(e?.message || 'Backup failed'); } return; }
      if (t.closest('[data-restore]')) { if (!confirm('Restore the newest Hearth backup? Current dashboard settings are replaced.')) return; try { await this._hass.callService('hearth','restore',{with_options:false}); this._uiAt = 0; this.loadUiPrefs(true); msg('Restored'); } catch (e) { msg(e?.message || 'Restore failed'); } return; }
      if (t.closest('[data-resetpg]')) return commitLayout(L => { L.order = []; L.hide = []; });
      if (t.closest('[data-add]')) {
        const v = k => sheet.querySelector(`[data-w=${k}]`)?.value.trim() || '';
        const entities = [0,1,2,3].map(i => v('e' + i)).filter(Boolean);
        if (!entities.length) return msg('Pick a main entity');
        if (!S[entities[0]]) return msg(`${entities[0]} not found`);
        const custom = [...(((this.uiPrefs || {}).custom || {}).list || [])];
        const item = {id: editing?.id || Math.random().toString(36).slice(2,9), page, title:v('title'), entities, style:v('style'), icon:v('icon'), color:v('color')};
        const idx = custom.findIndex(c => c.id === item.id); if (idx >= 0) custom[idx] = item; else custom.push(item);
        try { await this.saveUi('custom', {list:custom}); } catch (e) { return msg(e?.message || 'Could not save (admin only)'); }
        editing = null; this.applyLayout(this.ui.page); draw();
      }
    });
    sheet.addEventListener('change', ev => {
      const ph = ev.target.closest('[data-phone]');
      if (ph) { const key = ph.closest('.ax-wi').dataset.key; return commitLayout(L => { L.phone = (L.phone || []).filter(k => k !== key); if (!ph.checked) L.phone.push(key); }); }
      const cb = ev.target.closest('[data-show]'); if (!cb) return;
      const key = cb.closest('.ax-wi').dataset.key;
      commitLayout(L => { L.hide = (L.hide || []).filter(k => k !== key); if (!cb.checked) L.hide.push(key); });
    });
    draw();
    this.root.appendChild(sheet);
  }
  /* ---- Car: efficiency, running cost vs petrol (Hearth hearth/car) ---- */
  /* Charge timer: works for cars that can't take start/stop by themselves. */
  evTimerCard() {
    const ev = (this._hearthData || {}).sealion7 || {};
    if (!ev || ev.enabled === false) return '';
    const t = ev.timer || null, run = !!(t && t.end);
    const pick = this._evPick || (this._evPick = {minutes: 60, target: 80});
    const route = {switch:'Charger switch', buttons:'Start and stop buttons', current:'Charge current', plug:'Smart plug', timer:'Timer only'}[ev.method] || 'Not set';
    let pct = 0, left = pick.minutes, soc = ev.soc, tgt = pick.target;
    if (run) {
      const end = Date.parse(t.end), start = Date.parse(t.start), now = Date.now();
      left = Math.max(0, Math.round((end - now) / 60000));
      pct = Math.min(100, Math.max(0, (now - start) / Math.max(1, end - start) * 100));
      soc = t.soc_now ?? t.soc_start ?? soc; tgt = t.target ?? tgt;
    }
    const hm = m => m >= 60 ? `${Math.floor(m/60)}h ${String(m%60).padStart(2,'0')}m` : `${m}m`;
    const R = 52, Cc = 2 * Math.PI * R, ang = pct * 3.6;
    const ticks = Array.from({length:12},(_,i) => { const a = i*30*Math.PI/180; return `<line x1="${60+46*Math.sin(a)}" y1="${60-46*Math.cos(a)}" x2="${60+42*Math.sin(a)}" y2="${60-42*Math.cos(a)}"/>`; }).join('');
    const dial = `<svg class="evt-dial${run ? ' run' : ''}" viewBox="0 0 120 120" role="img" aria-label="${run ? `${hm(left)} left` : 'Charge timer'}">
      <circle class="evt-track" cx="60" cy="60" r="${R}"/>
      <circle class="evt-prog" cx="60" cy="60" r="${R}" stroke-dasharray="${Cc}" stroke-dashoffset="${Cc*(1-pct/100)}" transform="rotate(-90 60 60)"/>
      <g class="evt-ticks">${ticks}</g>
      <line class="evt-hand" x1="60" y1="60" x2="60" y2="22" transform="rotate(${ang} 60 60)"/>
      <circle class="evt-hub" cx="60" cy="60" r="4"/></svg>`;
    const chips = (list, key, fmt) => `<div class="evt-row">${list.map(v => `<button class="evt-chip" data-act="evt-pick" data-k="${key}" data-v="${v}" aria-pressed="${pick[key]===v}" ${run?'disabled':''}>${fmt(v)}</button>`).join('')}</div>`;
    const info = `<div class="evt-info"><b>${hm(left)}</b><span>${run ? 'left' : 'charge time'}</span>
      <p>${soc != null ? `${Math.round(soc)}%` : '–'} → <b>${tgt}%</b></p>
      <span class="cv-chip${run ? ' live' : ''}" style="--c:var(--ev,#2BB673)"><i></i>${run ? 'Charging' : route}</span></div>`;
    const ctl = run
      ? `<button class="evt-go stop" data-act="evt-stop">${icon('power')}Stop</button>`
      : `${chips([30,60,120,180],'minutes',v=>hm(v))}${chips([60,80,100],'target',v=>`${v}%`)}<button class="evt-go" data-act="evt-start" ${this._evBusy?'disabled':''}>${icon('clock')}Charge now</button>`;
    if (run && !this._evTick) this._evTick = setInterval(() => { if (this.ui.page === 'car') this.renderCar(); else { clearInterval(this._evTick); this._evTick = null; } }, 30000);
    if (!run && this._evTick) { clearInterval(this._evTick); this._evTick = null; }
    return `<div class="cv-card cv-wide evt"><div class="evt-top">${dial}${info}</div>${ctl}${ev.method === 'timer' ? '<p class="evt-note">Your car has no remote control here, so Hearth will remind you when to unplug.</p>' : ''}</div>`;
  }

  async evTimer(action) {
    if (this._evBusy || !this._hass) return;
    this._evBusy = true;
    try {
      const p = this._evPick || {minutes:60,target:80};
      const r = await this._hass.callWS(action === 'start' ? {type:'hearth/ev_timer',action,minutes:p.minutes,target:p.target} : {type:'hearth/ev_timer',action});
      if (r && r.message) this.toast(r.message);
      const d = await this._hass.callWS({type:'hearth/overview'}); this._hearthData = d;
    } catch (e) { this.toast(e.message || String(e)); }
    finally { this._evBusy = false; if (this.ui.page === 'car') this.renderCar(); }
  }

  /* The car as it stands: four tyre pressures with advice, doors, windows, lock and how old the reading is.
     Information only: nothing here locks, unlocks or opens anything. */
  vehicleCard(c, S) {
    const KPA = {kPa: 1, bar: 100, psi: 6.894757, Pa: .001, hPa: .1, mbar: .1};
    const kpa = st => { const v = parseFloat(st?.state); return isFinite(v) ? v * (KPA[st.attributes?.unit_of_measurement] ?? 1) : null; };
    const pos = [['fl', 'Front left'], ['fr', 'Front right'], ['rl', 'Rear left'], ['rr', 'Rear right']];
    const P = {}; pos.forEach(([k]) => { P[k] = kpa(S[c['tyre_' + k]]); });
    const have = Object.values(P).filter(v => v != null);
    const flag = (id, kind) => { const st = S[id]; if (!st || ['unknown', 'unavailable'].includes(st.state)) return null; const on = st.state === 'on'; return kind === 'lock' && st.attributes?.device_class === 'lock' ? !on : kind === 'lock' ? on : on; };
    const locked = flag(c.locked, 'lock'), open = {doors: flag(c.doors), windows: flag(c.windows), frunk: flag(c.frunk)};
    if (!have.length && locked == null && Object.values(open).every(v => v == null)) return '';
    const target = Number(c.tyre_target) || 280, psi = this._hass?.config?.unit_system?.pressure === 'psi';
    const show = k => k == null ? '—' : psi ? (k / 6.894757).toFixed(1) : String(Math.round(k));
    const tone = k => k == null ? ['', 'var(--muted)'] : k < target * .8 ? ['low', '#E26D5A'] : k < target * .92 ? ['low', '#E9A800'] : k > target * 1.08 ? ['high', '#E9A800'] : ['ok', '#1FA67A'];
    const cell = ([k, lab], side) => { const [st, col] = tone(P[k]); return `<div class="vh-t ${side}" style="--c:${col}" data-t="${k}" data-s="${st}"><small>${lab}</small><b>${show(P[k])}</b><span>${psi ? 'psi' : 'kPa'}</span></div>`; };
    let advice = '';
    if (have.length) {
      const lowest = pos.map(([k, lab]) => [k, lab, P[k]]).filter(x => x[2] != null).sort((a, b) => a[2] - b[2])[0], spread = Math.max(...have) - Math.min(...have);
      advice = lowest[2] < target * .92 ? `${lowest[1]} is ${show(target - lowest[2])} ${psi ? 'psi' : 'kPa'} under the ${show(target)} target. Top it up when the tyres are cold.`
        : have.some(v => v > target * 1.08) ? 'A tyre reads high. Warm tyres read higher after driving, so check again when cold.'
        : spread > 25 ? `Tyres differ by ${show(spread)} ${psi ? 'psi' : 'kPa'}. Check the lowest one.` : `All ${have.length} tyres are close to the ${show(target)} ${psi ? 'psi' : 'kPa'} target.`;
    }
    const chips = [['Locked', locked, locked == null ? '' : locked ? 'Locked' : 'Unlocked', locked === false], ['Doors', open.doors, open.doors ? 'Open' : 'Closed', open.doors], ['Windows', open.windows, open.windows ? 'Open' : 'Closed', open.windows], ['Boot or frunk', open.frunk, open.frunk ? 'Open' : 'Closed', open.frunk]]
      .filter(x => x[1] != null).map(([lab, , txt, bad]) => `<span class="vh-chip" data-bad="${bad ? 1 : 0}"><i></i>${lab}: ${txt}</span>`).join('');
    const ts = Date.parse(S[c.updated]?.state), mins = isFinite(ts) ? Math.max(0, Math.round((Date.now() - ts) / 60000)) : null;
    const age = mins == null ? '' : `<small class="vh-age" data-old="${mins > 360 ? 2 : mins > 60 ? 1 : 0}">Reading ${mins < 1 ? 'just now' : mins < 60 ? `${mins} min old` : mins < 1440 ? `${Math.round(mins / 60)} h old` : `${Math.round(mins / 1440)} d old`}</small>`;
    const body = `<svg viewBox="0 0 120 210" class="vh-car" aria-hidden="true"><rect x="28" y="14" width="64" height="182" rx="30" fill="color-mix(in srgb,var(--muted) 16%,transparent)" stroke="var(--muted)" stroke-width="1.4"/><path d="M40 62h40l-4-24a22 22 0 0 0-32 0z M40 150h40l-3 22H43z" fill="color-mix(in srgb,var(--muted) 30%,transparent)"/>
      ${pos.map(([k], i) => `<rect x="${i % 2 ? 94 : 16}" y="${i < 2 ? 40 : 134}" width="10" height="34" rx="4" fill="${tone(P[k])[1]}"/>`).join('')}</svg>`;
    return `<div class="cv-card cv-wide vh"><div class="cv-h"><div><h3>Vehicle</h3><p>tyres, doors and lock · information only</p></div>${age}</div>
      ${have.length ? `<div class="vh-grid">${cell(pos[0], 'l')}${cell(pos[1], 'r')}${body}${cell(pos[2], 'l')}${cell(pos[3], 'r')}</div>` : ''}
      ${advice ? `<p class="vh-advice">${escapeHTML(advice)}</p>` : ''}${chips ? `<div class="vh-chips">${chips}</div>` : ''}</div>`;
  }
  /* Battery care: score, grade and advice for the home battery and the car (read-only, see care.py). */
  careCards() {
    const c = (this._hearthData || {}).care;
    return c ? (c.packs || []).map(p => this.careCard(p, c.profiles || [])).join('') : '';
  }
  careCard(p, profiles) {
    if (!p || !p.configured) return '';
    const col = {good:'#1FA67A', fair:'#E9B23B', poor:'#D2457A'}[p.grade] || 'var(--muted)', lvl = {info:'#6C8EBF', warn:'#E9B23B', alert:'#D2457A'};
    const learning = p.state === 'learning', bad = p.state === 'unknown_chem';
    const grade = bad ? 'Pick a chemistry' : learning ? 'Learning' : {good:'Healthy use', fair:'Could be gentler', poor:'Stressful use'}[p.grade];
    const ring = `<div class="cv-ring" style="--p:${p.score ?? 0};--c:${col};width:84px;height:84px"><div><b>${p.score ?? '—'}</b><small>of 100</small></div></div>`;
    const sub = bad ? 'Choose the battery chemistry below.' : learning ? `Needs about 6 hours of readings (${Math.round(p.hours || 0)} so far).` : [p.chem_name, p.cap_kwh ? `${Number(p.cap_kwh).toFixed(1)} kWh` : ''].filter(Boolean).join(' · ');
    const adv = (p.advice || []).map(a => `<li style="--c:${lvl[a.level] || 'var(--muted)'}"><i></i><span>${escapeHTML(a.text)}</span></li>`).join('');
    const bits = [
      p.days_since_full != null && ['Last full charge', `${Math.round(p.days_since_full)} d ago`],
      p.aging_x != null && ['Ageing vs 25°C', `${p.aging_x}×`],
      p.efc_per_day != null && ['Cycles', `${p.efc_per_day}/day`],
      p.cycle_years != null && ['Cycle life at this rate', `~${p.cycle_years} y`],
      p.storage && ['Best resting level', `${p.storage[0]}–${p.storage[1]}%`],
    ].filter(Boolean).map(([k, v]) => `<div><span>${k}</span><b>${escapeHTML(String(v))}</b></div>`).join('');
    const opts = profiles.map(x => `<option value="${escapeHTML(x.id)}"${x.id === p.chem ? ' selected' : ''}>${escapeHTML(x.name)}</option>`).join('');
    return `<div class="cv-card cv-wide care"><div class="care-top">${ring}<div class="care-sum"><h3>${escapeHTML(p.name)} care</h3><b style="color:${col}">${escapeHTML(grade)}</b><p>${escapeHTML(sub)}</p></div></div>
      ${adv ? `<ul class="care-adv">${adv}</ul>` : ''}${bits ? `<div class="care-mini">${bits}</div>` : ''}
      ${p.score == null ? '' : this.careAsk(p)}
      <label class="care-pick">Chemistry <select class="care-chem" data-pack="${p.kind}" aria-label="${escapeHTML(p.name)} battery chemistry">${opts}</select></label></div>`;
  }
  careAsk(p) {
    const a = (this._careAI || {})[p.kind] || {};
    const note = a.busy ? 'Thinking…' : a.err ? escapeHTML(a.err) : a.text ? escapeHTML(a.text) : '';
    return `<div class="care-ai"><button type="button" data-act="care-ask" data-pack="${p.kind}"${a.busy ? ' disabled' : ''}>${a.text ? 'Ask again' : 'Explain with AI'}</button>${note ? `<p data-err="${a.err ? 1 : 0}">${note}</p>` : ''}</div>`;
  }
  async careAsk_(pack, force) {
    if (!this._hass) return;
    const m = this._careAI || (this._careAI = {});
    m[pack] = {busy: true};
    this.renderCare();
    try { m[pack] = {text: (await this._hass.callWS({type: 'hearth/care_ask', pack, force: !!force})).answer || ''}; }
    catch (e) { m[pack] = {err: e.message || String(e)}; }
    this.renderCare();
  }
  async setCareChem(pack, chem) {
    if (!this._hass) return;
    try {
      await this._hass.callWS({type:'hearth/set_options', options: {[pack === 'car' ? 'care_car_chem' : 'care_home_chem']: chem}});
      this._hearthData = await this._hass.callWS({type:'hearth/overview'});
    } catch (e) { this.toast(e.message || String(e)); }
    this.renderCare();
  }
  renderCare() { if (this.ui.page === 'battery') this.renderBattery(); }
  /* Will the battery be full when the evening feed-in starts, and what grid charge gets it there. */
  outlookCard() {
    const o = (this._hearthData || {}).outlook;
    if (!o || !o.ready) return '';
    const hm = t => t ? escapeHTML(String(t).slice(11, 16)) : '', c = o.charge && o.charge.do ? o.charge : null;
    const min = t => { const [h, m] = String(t).slice(11, 16).split(':').map(Number); return h * 60 + m; };
    const rows = (o.levels || []).filter((r, i, a) => !i || min(r[0]) > min(a[i - 1][0])), end = min(o.ready);
    const pts = rows.filter(r => min(r[0]) <= end + 60);
    let chart = '';
    if (pts.length > 2) {
      const a = min(pts[0][0]), b = min(pts[pts.length - 1][0]), x = m => ((m - a) / (b - a) * 300).toFixed(1), y = v => (64 - v * .6).toFixed(1);
      const clip = m => Math.min(Math.max(m, a), b);
      chart = `<svg class="ol-chart" viewBox="0 0 300 68" preserveAspectRatio="none" aria-hidden="true">
        ${c ? `<rect x="${x(clip(min(c.start)))}" y="4" width="${Math.max(x(clip(min(c.end))) - x(clip(min(c.start))), 2).toFixed(1)}" height="60" class="ol-grid"/>` : ''}
        <path d="M${pts.map(r => `${x(min(r[0]))} ${y(r[1])}`).join('L')}" class="ol-line"/><path d="M${x(end)} 4V64" class="ol-ready"/></svg>
        <div class="ol-key"><span>${hm(pts[0][0])}</span><span>Sun only${c ? ' · shaded: grid charge' : ''}</span><span>${hm(pts[pts.length - 1][0])}</span></div>`;
    }
    const bits = [['Now', `${Math.round(o.soc)}%`], [`By ${hm(o.ready)}`, `${Math.round(o.at_ready)}%`], ['On sun alone', `${Math.round(o.sun_only)}%`],
      ['Solar against forecast', `${Math.round((o.solar_pace || 1) * 100)}%`], c && ['Grid charge', `${hm(c.start)}–${hm(c.end)}`], c && ['Time needed', `${Math.floor(c.minutes / 60)} h ${c.minutes % 60} min`], c && ['Charge power', `${c.kw} kW`], c && ['Stop at', `${Math.round(c.stop)}%`]]
      .filter(Boolean).map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    return `<div class="cv-card cv-wide outlook"><h3>Full by ${hm(o.ready)}</h3><p class="ol-text">${escapeHTML(o.text || '')}</p>${chart}<div class="care-mini">${bits}</div></div>`;
  }
  /* The whole home battery, then each pack in it: level and energy left, plus the sizes the plan uses. */
  batteryCard() {
    const d = this._hearthData || {}, b = d.battery, q = d.options || {};
    if (!b) return '';
    const n1 = v => (Math.round((Number(v) || 0) * 10) / 10).toFixed(1), pc = v => Math.min(Math.max(Number(v) || 0, 0), 100);
    const col = v => v < Math.max(Number(b.reserve) || 0, 15) ? '#C6453C' : v < 40 ? '#C98A1B' : '#2E9E6B';
    const bar = v => `<i class="bt-bar"><b style="width:${pc(v)}%;background:${col(v)}"></b></i>`;
    const when = new Map(((d.outlook || {}).packs || []).map(p => [p.name, p.full_at]));
    const flow = b.kw > .1 ? `Charging ${n1(b.kw)} kW` : b.kw < -.1 ? `Supplying ${n1(-b.kw)} kW` : 'Idle';
    const packs = b.packs || [], guess = packs.length && !packs[0].measured;
    const facts = rows => `<div class="care-mini">${rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
    const pack = p => {
      const at = when.get(p.name);
      return `<div class="bt-pack"><h4>${escapeHTML(p.name)}</h4><div class="bt-n"><strong>${guess ? '≈' : ''}${Math.round(p.soc)}%</strong><span><b>${n1(p.left)}</b> of ${n1(p.kwh)} kWh</span></div>${bar(p.soc)}
        ${facts([['Usable', `${n1(p.usable)} kWh`], ['To full', `${n1(p.room)} kWh`], ...(p.soc >= 99 ? [['Status', 'Full']] : at ? [['Full about', escapeHTML(String(at).slice(11, 16))]] : [])])}</div>`;
    };
    const field = (k, label, v, mode) => `<label>${label}<input class="ol-set" data-k="${k}"${mode ? ' inputmode="decimal"' : ''} value="${escapeHTML(String(v ?? ''))}"></label>`;
    return `<div class="cv-card cv-wide bt"><h3>${escapeHTML(b.name)}</h3><div class="bt-n bt-all"><strong>${Math.round(b.soc)}%</strong><span><b>${n1(b.left)}</b> of ${n1(b.kwh)} kWh left</span><em>${flow}</em></div>${bar(b.soc)}
      ${facts([['Usable', `${n1(b.usable)} kWh`], ['Kept in reserve', `${Math.round(b.reserve)}%`], ['To full', `${n1(b.room)} kWh`]])}
      ${packs.length ? `<div class="bt-packs">${packs.map(pack).join('')}</div>` : ''}
      ${guess ? '<p class="ol-note">Pack levels are assumed equal to the whole battery. Add their charge sensors below to see the real ones.</p>' : ''}
      <details class="ol-setup" data-dd="olset"${this._ddOpen?.has('olset') ? ' open' : ''}><summary>Battery setup</summary>
      ${field('battery_packs', 'Pack sizes, one per inverter, host first (kWh, e.g. 30, 20)', (q.battery_packs || []).join(', '))}
      ${field('battery_pack_names', 'Pack names, same order (e.g. Host, Follower)', (q.battery_pack_names || []).join(', '))}
      ${field('battery_pack_soc', 'Pack charge sensors, same order (found by name when blank)', (q.battery_pack_soc || []).join(', '))}
      ${field('battery_max_kw', 'Most it charges at, all inverters (kW)', q.battery_max_kw, 1)}${field('topup_kw', 'Usual grid charge power (kW)', q.topup_kw, 1)}</details></div>`;
  }
  /* Morning forecast against the battery at the start of feed-in, day by day. */
  reviewCard() {
    const r = (this._hearthData || {}).plan_review;
    if (!r) return '';
    const col = {good:'#2E9E6B', fair:'#C98A1B', poor:'#C6453C'}[r.verdict] || 'var(--muted)', sg = v => `${v > 0 ? '+' : ''}${Math.round(v)}`;
    const say = {good:'Forecasts are close', fair:'Forecasts are roughly right', poor:'Forecasts are off'}[r.verdict] || `Learning · ${r.days} of ${r.need} days`;
    const day = d => new Date(`${d}T12:00`).toLocaleDateString(undefined, {weekday:'short', day:'numeric', month:'short'});
    const rows = (r.rows || []).slice(0, 7).map(x => {
      const m = x.actual - x.expected, c = Math.abs(m) <= 5 ? '#2E9E6B' : Math.abs(m) <= 10 ? '#C98A1B' : '#C6453C';
      const how = x.followed == null ? 'sun only' : x.followed >= .8 ? 'grid charge done' : x.followed > .1 ? `${Math.round(x.followed * 100)}% of the grid charge` : 'grid charge skipped';
      const packs = (x.packs || []).map(p => `<small>${escapeHTML(p.name)}: ${Math.round(p.expected)}% → ${Math.round(p.actual)}%</small>`).join('');
      return `<div class="rv-row"><div><b>${escapeHTML(day(x.d))}</b><small>${how}</small>${packs}</div><span>${Math.round(x.expected)}%</span><span>${Math.round(x.actual)}%</span><em style="color:${c}">${sg(m)}</em></div>`;
    }).join('');
    return `<div class="cv-card cv-wide rv"><h3>Plan against actual</h3><p style="color:${col}">${say}${r.miss != null ? ` · ${r.miss} points off on average` : ''}</p>
      ${rows ? `<div class="rv-row rv-h"><div>Day</div><span>Expected</span><span>Actual</span><em>Miss</em></div>${rows}` : `<p class="ol-note">${r.waiting ? 'This morning’s forecast is saved. The first result comes when feed-in starts today.' : 'A forecast is saved each morning, then compared with the battery when feed-in starts.'}</p>`}</div>`;
  }
  async setOutlook(key, raw) {
    if (!this._hass) return;
    const list = String(raw).split(/[,;+\s]+/).filter(Boolean);
    const value = key === 'battery_packs' ? list.map(Number) : key === 'battery_pack_soc' ? list
      : key === 'battery_pack_names' ? String(raw).split(/[,;]/).map(v => v.trim()).filter(Boolean) : Number(raw);
    try {
      if ([].concat(value).some(v => typeof v === 'number' && !(v > 0))) throw new Error('Enter numbers above zero.');
      await this._hass.callWS({type:'hearth/set_options', options: {[key]: value}});
      this._hearthData = await this._hass.callWS({type:'hearth/overview'});
    } catch (e) { this.toast(e.message || String(e)); }
    this.renderCare();
  }
  /* Battery tab: the care score, advice and chemistry for the home battery and the car (read-only). */
  renderBattery() {
    const c = (this._hearthData || {}).care, cards = this.batteryCard() + this.outlookCard() + this.reviewCard() + this.careCards();
    this.$('#battery-intro').textContent = 'Charge left, today\u2019s charge plan and battery care';
    this.setHTML('#battery-body', cards ? `<div class="cv">${cards}</div>` : `<p class="empty">${c ? 'Set a battery charge sensor in Hearth settings to see its care score.' : 'Loading…'}</p>`);
  }

  renderCar() {
    const h = this._hass, S = h?.states || {}, c = this.tcfg('car'), name = this.tcfg('charge').name || 'Car';
    this.$('#car-title').innerHTML = `${escapeHTML(name)} ${this.gear('car')}`;
    const key = JSON.stringify([c.odometer,c.soc,c.charger_energy,c.l_per_100,c.fuel_price,c.days]);
    if (h && (this._carKey !== key || Date.now() - (this._carAt || 0) > 600000) && !this._carBusy) {
      this._carBusy = true; this._carKey = key;
      h.callWS({type:'hearth/car',odometer:c.odometer,soc:c.soc,charger_energy:c.charger_energy || undefined,days:Number(c.days) || 365,l_per_100:Number(c.l_per_100) || 7,fuel_price:Number(c.fuel_price) || 1.8,capacity:Number(this.tcfg('charge').ev_kwh) || undefined})
        .then(d => { this._car = d; this._carErr = null; }).catch(e => { this._carErr = e.message || String(e); })
        .finally(() => { this._carBusy = false; this._carAt = Date.now(); if (this.ui.page === 'car') this.renderCar(); });
    }
    const d = this._car, num = id => { const v = parseFloat(S[id]?.state); return isFinite(v) ? v : null; };
    if (!d) { this.setHTML('#car-body', `<p class="empty">${escapeHTML(this._carErr || 'Loading…')}</p>`); return; }
    const soc = num(c.soc), odo = num(c.odometer), est = num(c.range), kpp = d.km_per_pct;
    const ch = this.tcfg('charge'), o = this._hearthData || {}, photo = ((o.profile || {}).photos || {}).ev;
    const plugged = S[ch.ev_plug]?.state === 'on', evkw = num(ch.ev_kw), kwNow = evkw == null ? null : (S[ch.ev_kw]?.attributes?.unit_of_measurement === 'W' ? evkw / 1000 : evkw);
    const charging = plugged && kwNow > 0.1;
    const L = Number(c.l_per_100) || 7, F = Number(c.fuel_price) || 1.8, pub = Math.max(Number(c.public_spend) || 0, 0);
    const pet = k => k * L / 100 * F, $0 = v => v == null ? '—' : `$${Math.round(v).toLocaleString()}`, $2 = v => v == null ? '—' : `$${Number(v).toFixed(2)}`;
    const ev = d.cost + pub, petrol = d.petrol_cost, saved = petrol - ev, per100 = d.km ? ev / d.km * 100 : null;
    const C = {ev:'#1FA67A', pe:'#EE8A2E', km:'#6C8EBF', vi:'#8E6BD8', dr:'#C86FB5'};
    const fmtD = iso => new Date(iso + 'T12:00').toLocaleDateString(undefined,{day:'numeric',month:'short'});
    const real = kpp != null && soc != null ? Math.round(kpp * soc) : null, to = p => kpp != null && soc != null ? Math.max(0, Math.round(kpp * (soc - p))) : null;
    this.$('#car-title').innerHTML = `${escapeHTML(name)} ${this.gear('car')}`;
    this.$('#car-intro').textContent = `Since ${fmtD(d.since)} · ${Math.round(d.km).toLocaleString()} km tracked · home charging${pub ? ' + public' : ''}`;
    /* daily rows from the cumulative series */
    const daily = d.series.map((p,i) => ({d:p.d, km: p.km - (i ? d.series[i-1].km : 0), ev: p.ev - (i ? d.series[i-1].ev : 0), ckm:p.km, cev:p.ev}));
    const useMonths = d.months.length >= 3, buckets = useMonths ? d.months.map(m => ({lab:new Date(m.key + '-15').toLocaleDateString(undefined,{month:'short'}), km:m.km, ev:m.cost})) : daily.slice(-30).map(r => ({lab:new Date(r.d + 'T12:00').getDate(), km:r.km, ev:r.ev}));
    /* tiny chart helpers */
    const spark = (vals, col) => { if (vals.length < 2) return ''; const mx = Math.max(...vals, 1e-6), mn = Math.min(...vals, 0), pts = vals.map((v,i) => `${(i / (vals.length - 1) * 100).toFixed(1)},${(28 - (v - mn) / (mx - mn || 1) * 26).toFixed(1)}`).join(' ');
      return `<svg class="cv-spark" viewBox="0 0 100 30" preserveAspectRatio="none"><polygon points="0,30 ${pts} 100,30" fill="${col}" opacity=".14"/><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`; };
    const ring = (pct, col, size, inner) => `<div class="cv-ring" style="--p:${Math.max(0,Math.min(100,pct || 0))};--c:${col};width:${size}px;height:${size}px"><div>${inner}</div></div>`;
    /* hero */
    const status = charging ? `<span class="cv-chip live" style="--c:${C.ev}"><i></i>Charging ${kwNow.toFixed(1)} kW</span>` : plugged ? `<span class="cv-chip" style="--c:${C.km}"><i></i>Plugged in</span>` : `<span class="cv-chip" style="--c:var(--muted)"><i></i>Parked · unplugged</span>`;
    const ladder = soc == null ? '' : `<div class="cv-ladder"><div class="cv-track"><i style="width:${soc}%"></i><b style="left:30%"></b><b style="left:10%"></b></div><div class="cv-lmarks"><span style="left:10%">10% · ${to(10) ?? '—'} km</span><span style="left:30%">30% · ${to(30) ?? '—'} km</span><span style="left:100%;transform:translateX(-100%)">full ${d.full_range ?? '—'} km</span></div></div>`;
    const rp = (o.sealion7 || {}).ready;
    const readyLine = rp && rp.hours ? `<p class="cv-ready">${icon('clock')} Ready by ${String(rp.ready_hour).padStart(2,'0')}:00 — ${escapeHTML(rp.summary)}</p>` : '';
    const hero = `<div class="cv-card cv-hero">
      <div class="cv-hero-l">${photo ? `<img src="${escapeHTML(photo)}" alt="">` : `<div class="cv-carsvg">${icon('car')}</div>`}
        <div class="cv-hero-t">${status}<h2>${escapeHTML(name)}</h2><p>${odo != null ? `${Math.round(odo).toLocaleString()} km on the clock` : ''}</p>${readyLine}</div></div>
      <div class="cv-hero-r">${this.socGauge(soc, real, est)}</div>
      ${ladder}</div>`;
    /* KPI tiles with sparklines */
    const kp = (label, val, sub, col, sp) => `<div class="cv-card cv-kpi" style="--c:${col}"><span>${escapeHTML(label)}</span><b>${escapeHTML(val)}</b><small>${escapeHTML(sub)}</small>${sp || ''}</div>`;
    const kpis = `<div class="cv-kpis">
      ${kp('Distance', `${Math.round(d.km).toLocaleString()} km`, `${Math.round(d.km / Math.max(daily.length,1)).toLocaleString()} km a day`, C.km, spark(daily.map(r => r.ckm), C.km))}
      ${kp('Spent charging', $2(ev), `${Math.round(d.home_kwh)} kWh at home`, C.ev, spark(daily.map(r => r.cev), C.ev))}
      ${kp('Saved vs petrol', $0(saved), petrol ? `${Math.round(saved / petrol * 100)}% cheaper · petrol ${$0(petrol)}` : '', C.ev, spark(daily.map(r => pet(r.ckm) - r.cev), C.ev))}
      ${kp('Per 100 km', $2(per100), `petrol ${$2(d.petrol_per_100)}`, C.vi, '')}</div>`;
    /* driving chart: bars km + line spend */
    const W = Math.round(Math.max(340, Math.min(1100, (this.$('#car-body')?.clientWidth || 600) - 40))), H = W < 500 ? 190 : 230, P = {l:34, r:36, t:16, b:22}, iw = W - P.l - P.r, ih = H - P.t - P.b, n = Math.max(buckets.length, 1), sl = iw / n;
    const kmMx = Math.max(...buckets.map(r => r.km), 1) * 1.15, evMx = Math.max(...buckets.map(r => r.ev), 0.01) * 1.15;
    const yk = v => P.t + ih - v / kmMx * ih, ye = v => P.t + ih - v / evMx * ih, every = Math.ceil(n / 10);
    const evLine = buckets.map((r,i) => `${(P.l + sl * (i + .5)).toFixed(1)},${ye(r.ev).toFixed(1)}`).join(' ');
    const drive = `<div class="cv-card cv-wide"><div class="cv-h"><div><h3>${useMonths ? 'Monthly driving' : 'Daily driving'}</h3><p>${useMonths ? 'km per month' : 'last 30 days'} · charging spend line</p></div><div class="cv-key"><span><i style="background:${C.km}"></i>km</span><span><i style="background:${C.ev}"></i>spend</span></div></div>
      <svg viewBox="0 0 ${W} ${H}" class="cv-svg"><defs><linearGradient id="cvbar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.km}"/><stop offset="1" stop-color="${C.km}" stop-opacity=".35"/></linearGradient></defs>
      ${[.25,.5,.75,1].map(f => `<line x1="${P.l}" x2="${W - P.r}" y1="${P.t + ih - f * ih}" y2="${P.t + ih - f * ih}" class="g"/><text x="${P.l - 5}" y="${P.t + ih - f * ih + 3}" text-anchor="end" class="a">${Math.round(kmMx * f)}</text><text x="${W - P.r + 5}" y="${P.t + ih - f * ih + 3}" class="a" fill="${C.ev}">$${(evMx * f).toFixed(evMx < 10 ? 1 : 0)}</text>`).join('')}
      ${buckets.map((r,i) => { const bw = Math.min(sl * .6, 26), x = P.l + sl * (i + .5) - bw / 2; return `<rect x="${x}" y="${yk(r.km)}" width="${bw}" height="${Math.max(P.t + ih - yk(r.km), r.km > 0 ? 2 : 0)}" rx="${Math.min(bw / 2, 5)}" fill="url(#cvbar)"><title>${r.lab}: ${Math.round(r.km)} km · $${r.ev.toFixed(2)}</title></rect>${i % every ? '' : `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" class="a">${r.lab}</text>`}`; }).join('')}
      <polyline points="${evLine}" fill="none" stroke="${C.ev}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      ${buckets.map((r,i) => r.ev > 0 ? `<circle cx="${P.l + sl * (i + .5)}" cy="${ye(r.ev)}" r="2.6" fill="${C.ev}"/>` : '').join('')}</svg></div>`;
    /* charge source donut */
    const free = Math.max(d.home_kwh - d.grid_kwh, 0), fpct = d.home_kwh ? free / d.home_kwh * 100 : 0, cpk = d.home_kwh ? d.cost / d.home_kwh * 100 : null;
    const donut = `<div class="cv-card"><h3>Where the charge came from</h3><p>home charger, by hour</p>
      <div class="cv-donut-row">${ring(fpct, '#E9B23B', 120, `<b>${cpk != null ? cpk.toFixed(1) : '—'}<small>c</small></b><span>per kWh</span>`).replace('class="cv-ring"','class="cv-ring dn"').replace('--c:#E9B23B','--c:#E9B23B;--c2:' + C.km)}
      <div class="cv-legend"><div><i style="background:#E9B23B"></i><b>${Math.round(free)} kWh</b><span>solar / ${escapeHTML(this.tcfg('neoess').name || 'battery')} · free</span></div><div><i style="background:${C.km}"></i><b>${Math.round(d.grid_kwh)} kWh</b><span>grid · ${$2(d.cost)}</span></div></div></div></div>`;
    /* cost per 100 km comparison */
    const cmp = [['Home', d.cost_per_100, C.ev]]; if (pub) cmp.push(['All charging', per100, '#167A5A']); cmp.push(['Petrol', d.petrol_per_100, C.pe]);
    const cmx = Math.max(...cmp.map(x => x[1] || 0), .01);
    const costs = `<div class="cv-card"><h3>Cost per 100 km</h3><p>vs a ${L} L/100 km car at $${F.toFixed(2)}/L</p><div class="cv-bars">${cmp.map(([l,v,col]) => `<div><span>${l}</span><div class="cv-bt"><i style="width:${(v || 0) / cmx * 100}%;background:${col}"></i></div><b>${$2(v)}</b></div>`).join('')}</div>
      <div class="cv-save">${icon('spark')}<span>${d.cost_per_100 != null && d.petrol_per_100 ? `Every 100 km saves <b>${$2(d.petrol_per_100 - d.cost_per_100)}</b>` : 'Drive a little to see the comparison'}</span></div></div>`;
    /* cumulative */
    const SR = d.series.length ? d.series : [{km:0, ev:0}], kE = Math.max(SR[SR.length - 1].km, 1), yM = Math.max(pet(kE), ev, 1) * 1.1;
    const cxp = k => P.l + k / kE * (iw - 40), cyp = v => P.t + ih - v / yM * ih;
    const evPts = [[0,0], ...SR.map(p => [p.km, p.ev + pub * p.km / kE])].map(([k,v]) => `${cxp(k).toFixed(1)},${cyp(v).toFixed(1)}`).join(' ');
    const cum = `<div class="cv-card cv-wide"><div class="cv-h"><div><h3>Running cost vs petrol</h3><p>cumulative dollars as the odometer climbs</p></div><div class="cv-key"><span><i style="background:${C.pe}"></i>petrol ${$0(petrol)}</span><span><i style="background:${C.ev}"></i>EV ${$0(ev)}</span></div></div>
      <svg viewBox="0 0 ${W} ${H}" class="cv-svg"><defs><linearGradient id="cvsave" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.ev}" stop-opacity=".28"/><stop offset="1" stop-color="${C.ev}" stop-opacity=".04"/></linearGradient></defs>
      ${[.25,.5,.75,1].map(f => `<line x1="${P.l}" x2="${W - P.r}" y1="${cyp(yM * f)}" y2="${cyp(yM * f)}" class="g"/><text x="${P.l - 5}" y="${cyp(yM * f) + 3}" text-anchor="end" class="a">$${Math.round(yM * f)}</text>`).join('')}
      ${[0,.5,1].map(f => `<text x="${cxp(kE * f)}" y="${H - 6}" text-anchor="middle" class="a">${Math.round(kE * f).toLocaleString()} km</text>`).join('')}
      <polygon points="${cxp(0)},${cyp(0)} ${cxp(kE)},${cyp(pet(kE))} ${evPts.split(' ').reverse().join(' ')}" fill="url(#cvsave)"/>
      <line x1="${cxp(0)}" y1="${cyp(0)}" x2="${cxp(kE)}" y2="${cyp(pet(kE))}" stroke="${C.pe}" stroke-width="2.2" stroke-linecap="round"/>
      <polyline points="${evPts}" fill="none" stroke="${C.ev}" stroke-width="2.4" stroke-linejoin="round"/>
      <text x="${cxp(kE) - 6}" y="${(cyp(pet(kE)) + cyp(ev)) / 2 + 4}" text-anchor="end" class="s">${$0(saved)} saved</text></svg></div>`;
    /* efficiency gauge */
    const k100 = d.kwh_per_100, gpct = k100 == null ? 0 : Math.max(0, Math.min(1, (25 - k100) / 13)), ang = Math.PI * (1 - gpct);
    const gauge = `<div class="cv-card"><h3>Efficiency</h3><p>lower kWh/100 km is better</p><svg viewBox="0 0 200 118" class="cv-gauge">
      <defs><linearGradient id="cvg" x1="0" x2="1"><stop offset="0" stop-color="${C.pe}"/><stop offset=".5" stop-color="#E9B23B"/><stop offset="1" stop-color="${C.ev}"/></linearGradient></defs>
      <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="color-mix(in srgb,var(--muted) 20%,transparent)" stroke-width="14" stroke-linecap="round"/>
      <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="url(#cvg)" stroke-width="14" stroke-linecap="round" stroke-dasharray="${(gpct * 251.3).toFixed(1)} 400"/>
      <circle cx="${(100 + 80 * Math.cos(ang)).toFixed(1)}" cy="${(100 - 80 * Math.sin(ang)).toFixed(1)}" r="8" fill="var(--high,#fff)" stroke="var(--ink)" stroke-width="2"/>
      <text x="100" y="88" text-anchor="middle" class="gv">${k100 ?? '—'}</text><text x="100" y="106" text-anchor="middle" class="a">kWh/100 km</text></svg>
      <div class="cv-mini">${[['km/kWh', d.km_per_kwh ?? '—'], ['Full charge', d.full_range != null ? `${d.full_range} km` : '—'], ['Parked drain', d.drain_kwh_day != null ? `${d.drain_kwh_day} kWh/d` : '—']].map(([l,v]) => `<div><span>${l}</span><b>${v}</b></div>`).join('')}</div>${(() => { const cap = d.capacity || Number(ch.ev_kwh) || 0, dp = d.drain_kwh_day != null && cap ? d.drain_kwh_day / cap * 100 : null, wk = dp != null && kpp != null ? dp * 7 * kpp : null; return `<p class="cv-foot">${k100 != null ? `${k100} kWh/100 km over ${Math.round(d.km).toLocaleString()} km in ${daily.length} d` : 'Needs a few drives'}${dp != null ? ` · parked ${dp.toFixed(2)}%/day${wk != null ? ` ≈ ${Math.round(wk)} km range/week` : ''}` : ''}</p>`; })()}</div>`;
    /* insights */
    const notes = [];
    if (d.cost_per_100 != null && d.petrol_per_100) notes.push(['spark', C.ev, `Home charging is ${Math.round((1 - d.cost_per_100 / d.petrol_per_100) * 100)}% cheaper than petrol`]);
    if (d.home_kwh) notes.push(['partly', '#E9B23B', `${Math.round(fpct)}% of charging was free from solar or the ${this.tcfg('neoess').name || 'home battery'}`]);
    const best = daily.reduce((a,r) => !a || r.km > a.km ? r : a, null);
    if (best && best.km > 0) notes.push(['car', C.km, `Longest day: ${Math.round(best.km)} km on ${fmtD(best.d)}`]);
    if (!pub) notes.push(['power', 'var(--muted)', 'Public charging not counted. Add it under the gear.']);
    const ins = notes.length ? `<div class="cv-card cv-wide cv-ins">${notes.map(([g,col,t]) => `<div style="--c:${col}"><span class="cv-ic">${icon(g)}</span><p>${escapeHTML(t)}</p></div>`).join('')}</div>` : '';
    const show = k => this.shown('car', k);
    const timer = this.evTimerCard();
    this.setHTML('#car-body', `<div class="cv">${hero}${show('Vehicle') ? this.vehicleCard(c, S) : ''}${timer}${show('Costs') ? kpis : ''}${ins}
      ${show('Monthly') && buckets.length ? drive : ''}
      <div class="cv-grid3">${show('Costs') ? costs : ''}${show('Costs') ? donut : ''}${show('Efficiency') ? gauge : ''}</div>
      ${show('Costs') ? cum : ''}</div>`);
    this.applyLayout('car');
  }

  /* Moon phase from the synodic month (no entity needed). */
  moonPhase(at = Date.now()) {
    const syn = 29.530588853, ref = Date.UTC(2000,0,6,18,14) ; // new moon 6 Jan 2000 18:14 UTC
    const age = (((at - ref) / 864e5) % syn + syn) % syn, f = age / syn;
    const illum = Math.round((1 - Math.cos(2 * Math.PI * f)) / 2 * 100);
    const names = [['New moon','🌑'],['Waxing crescent','🌒'],['First quarter','🌓'],['Waxing gibbous','🌔'],['Full moon','🌕'],['Waning gibbous','🌖'],['Last quarter','🌗'],['Waning crescent','🌘']];
    const [name, emoji] = names[Math.floor(f * 8 + 0.5) % 8];
    const toFull = ((0.5 - f + 1) % 1) * syn, toNew = (1 - f) * syn;
    return {name, emoji, illum, next: toFull < toNew ? `Full in ${Math.round(toFull)}d` : `New in ${Math.round(toNew)}d`};
  }
  internetTile(onlyIfBad = false) {
    const S = this._hass?.states || {}, c = this.tcfg('internet');
    if (!S[c.download] && !S[c.online] && !S[c.ping]) return '';
    const num = id => { const v = parseFloat(S[id]?.state); return isFinite(v) ? v : null; };
    const dl = num(c.download), ping = num(c.ping), drop = num(c.drop), use = num(c.in_use), pw = num(c.power);
    const offline = c.online && S[c.online]?.state === 'off', blocked = c.obstructed && S[c.obstructed]?.state === 'on';
    if (onlyIfBad && !offline && !blocked && !(drop != null && drop >= 5)) return ''; // the home screen shows the connection only when it is a problem
    const status = offline ? 'Offline' : blocked ? 'Obstructed' : 'Online';
    const tested = S[c.download] ? this.time(Date.parse(S[c.download].last_updated)) : null;
    const rows = [
      ['Ping', ping != null ? `${Math.round(ping)} ms` : null], ['Packet loss', drop != null ? `${drop.toFixed(drop < 1 ? 1 : 0)}%` : null],
      ['In use', use != null ? `${use.toFixed(use < 10 ? 1 : 0)} Mbps` : null], ['Power', pw != null ? `${Math.round(pw)} W` : null]
    ].filter(r => r[1] != null && this.shown('internet', r[0]));
    const body = `<span class="value" style="display:flex;align-items:baseline;gap:5px">${dl != null ? Math.round(dl) : '—'}<small style="font-size:.38em;opacity:.65">Mbps</small></span><small>${escapeHTML(status)}${tested ? ` · tested ${tested}` : ''}</small>
      <div class="ax-mrows">${rows.map(([k, v]) => `<span>${escapeHTML(k)} <b>${escapeHTML(v)}</b></span>`).join('')}</div>`;
    return this.card('internet', !offline && !blocked, body, '', false, 'internet');
  }
  agendaTiles() {
    const {events, todos, cals, lists} = this.hearthAgenda(), d = this._hearthData || {}, out = [];
    const day = t => { const x = new Date(t), today = new Date(); today.setHours(0,0,0,0); const diff = Math.round((new Date(x).setHours(0,0,0,0) - today) / 864e5);
      return diff === 0 ? T('Today') : diff === 1 ? T('Tomorrow') : new Intl.DateTimeFormat(loc(),{weekday:'short',day:'numeric',month:'short',timeZone:this._hass?.config?.time_zone}).format(x); };
    const when = ev => `${day(Date.parse(ev.start))}${ev.allDay ? '' : ` ${this.time(Date.parse(ev.start))}`}`;
    if ((cals || []).length) {
      const next = events[0], rest = events.slice(1,3);
      const body = next ? `<span class="value ax-clip">${escapeHTML(next.title)}</span><small>${escapeHTML(when(next))}</small>${rest.length ? `<div class="device-rows">${rest.map(ev=>`<div><span>${escapeHTML(when(ev))}</span><b>${escapeHTML(ev.title)}</b></div>`).join('')}</div>` : ''}`
        : `<span class="value">${T('Free')}</span><small>${T('Nothing this week')}</small>`;
      out.push(this.card('calendar',Boolean(next && day(Date.parse(next.start)) === T('Today')),body,'',true));
    }
    const reminders = (d.reminders || []).map(r=>({summary:r.message,due:r.at,reminder:true}));
    if ((lists || []).length || reminders.length) {
      const items = [...reminders,...todos], first = items.slice(0,3);
      const body = `<span class="value">${items.length ? `${items.length}` : '—'}</span><small>${items.length ? T('to do') : T('All done')}</small>${first.length ? `<div class="tags">${first.map(i=>`<span class="tag">${escapeHTML(i.summary)}</span>`).join('')}</div>` : ''}`;
      out.push(this.card('todo',items.length > 0,body,'',true));
    }
    return out;
  }
  hearthNum(id) { const r = id && this.row(id); const v = r ? Number(r.state) : NaN; return Number.isFinite(v) ? v : null; }
  hearthChips() {
    const d = this.hearth(); if (!d) return [];
    const out = [], e = d.energy || {}, rt = e.battery_runtime;

    if ((d.health || []).length) out.push(['shield', `${d.health.length} ${T(d.health.length === 1 ? 'house issue' : 'house issues')}`]);
    return out;
  }
  hearthBlocks() {
    const d = this.hearth(); if (!d) return '';
    const h = this._hass, e = d.energy || {}, p = d.profile || {}, sch = d.schedule || [], sl = d.sealion7 || {}, plan = d.plan || {};
    const leg = this.config?.energy_page?.hearth || {};
    const bn = this.tcfg('neoess').name || 'Home battery', en = this.tcfg('charge').name || 'EV';
    const cfg = {...this.tcfg('today',leg),...this.tcfg('neoess',leg),...this.tcfg('charge',leg)}, pc = this.tcfg('price',leg);
    const money$ = id => { const v = parseFloat(h?.states[id]?.state); return isFinite(v) ? `$${v.toFixed(2)}` : null; };
    const num = id => { const v = parseFloat(h?.states[id]?.state); return isFinite(v) ? v : null; };
    const kw = id => { const s = h?.states[id], v = num(id); return v == null ? null : (s.attributes.unit_of_measurement || '').toLowerCase() === 'w' ? v / 1000 : v; };
    const kwh = v => v == null ? '—' : `${(Math.round(v * 10) / 10).toFixed(v >= 100 ? 0 : 1)} kWh`, $ = v => `${v < 0 ? '-' : ''}$${Math.abs(v).toFixed(2)}`;
    const row = (k,v,tile = '') => v == null || v === false || (tile && !this.shown(tile,k)) ? '' : `<div><span>${escapeHTML(k)}</span><b>${escapeHTML(String(v))}</b></div>`;
    const tile = (glyph,label,value,body,cls = '',artKey = '',gt = '') => {
      // one row of the live panel: name + value on top, chips/bar under, details fold open
      const cut = body.indexOf('<div class="device-rows">'), head = cut < 0 ? body : body.slice(0,cut), more = cut < 0 ? '' : body.slice(cut);
      const open = (this._ddOpen || new Set()).has(gt) ? ' open' : '';
      return `<details class="ax-row ax-${artKey} ${cls}" data-dd="${gt}"${open}><summary><span class="ax-ri">${icon(glyph)}</span><span class="ax-rn">${escapeHTML(label)}</span><span class="ax-rv">${value}</span><div class="ax-rh">${head}</div></summary><div class="ax-ddb">${more}<div class="ax-rf">${gt ? this.gear(gt) : ''}</div></div></details>`;
    };
    const hhmm = ms => this.time(ms);

    // ---- today strip (top of Solar) ----
    const used = num(cfg.used), pv = num(cfg.pv), fc = num(cfg.fc) ?? e.pv_today, chg = num(cfg.chg), dis = num(cfg.dis), imp = num(cfg.imp), exp = num(cfg.exp);
    const pct = fc ? Math.min(100, Math.round(((pv || 0) / fc) * 100)) : null;
    const stat = (label,val,sub,bar,g = 'bolt',tint = 'var(--muted)',shown = label) => !this.shown('today',label) ? '' : `<div class="ax-stat" style="--t:${tint}"><small><span class="ax-ic">${icon(g)}</span>${escapeHTML(shown)}</small><b>${escapeHTML(val)}</b>${sub ? `<em>${escapeHTML(sub)}</em>` : ''}${bar != null ? `<i style="--p:${bar}%"></i>` : ''}</div>`;
    const today = `<div class="ax-today-head">${this.gear('today')}</div><div class="ax-today">
      ${stat('House used',kwh(used),imp != null ? `grid ${kwh(imp)}` : '',null,'home','#6C8EBF')}
      ${stat('PV produced',kwh(pv),fc ? `of ${kwh(fc)} forecast` : '',pct,'sun','#E9A23B')}
      ${stat('Battery charged',kwh(chg),dis != null ? `used ${kwh(dis)}` : '',null,"bolt","#3FA77A",`${bn} charged`)}
      ${stat('Exported',kwh(exp),e.export_earned != null ? `earned ${$(e.export_earned)}` : '',null,'power','#C86FB5')}</div>`;

    // ---- pricing ----
    const level = c => c <= pc.cheap_c ? ['var(--good)','cheap'] : c >= pc.peak_c ? ['var(--bad)','peak'] : ['var(--warn)','normal'];
    const [col, word] = level(e.import_rate ?? 0), dm = e.demand;
    const nextAt = e.next_change ? Date.parse(e.next_change) : null, mins = nextAt ? Math.max(0, Math.round((nextAt - Date.now()) / 60000)) : null;
    const until = mins == null ? '' : mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
    const cheapRow = sch.filter(r => r.import <= pc.cheap_c).map(r => r.hour);
    const cheapTxt = cheapRow.length ? `${String(cheapRow[0]).padStart(2,'0')}:00–${String(cheapRow.at(-1) + 1).padStart(2,'0')}:00` : null;
    const ribbon = sch.length ? `<div class="ax-ribbon">${sch.map(r=>`<i style="background:${level(r.import)[0]}" class="${r.hour === d.hour ? 'now' : ''}" title="${r.hour}:00 · ${r.import}c · export ${r.feed_in}c"></i>`).join('')}</div><div class="ax-ticks"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>` : '';
    const price = tile('spark','Price now',`<span style="color:${col};display:inline-flex;align-items:baseline;gap:4px">${e.import_rate != null ? Number(e.import_rate).toFixed(1) : '—'}<small>c/kWh</small></span>`,
      `<div class="ax-chips"><span class="ax-chip" style="--c:${col}">${word} · ${escapeHTML(String(e.period || '').replace('_',' '))}</span>${until ? `<span class="ax-chip">${escapeHTML(String(e.next_period || '').replace('_',' '))} in ${until}</span>` : ''}${dm && dm.in_window ? `<span class="ax-chip" style="--c:var(--bad)">demand window${dm.slot_kw != null ? ` · ${dm.slot_kw} kW now` : ''}</span>` : ''}</div>${this.shown('price','Bar') ? ribbon : ''}
       <div class="device-rows">${row('Feed-in now',e.feed_in_rate != null ? `${e.feed_in_rate}c` : null,'price')}${row('Cheap window',cheapTxt,'price')}${row('Daily supply',e.daily_charge != null ? $(e.daily_charge) : null,'price')}${row('Bill so far',money$(pc.bill_cost),'price')}${row('Feed-in credit',money$(pc.bill_credit),'price')}${row('Bill projection',money$(pc.bill_projection),'price')}${dm ? row("Demand peak",`${dm.max_kw.toFixed(2)} kW · ${$(dm.month_cost)}/mo`,"price") : ''}${dm ? row("Demand window",`${dm.window} Mon–Fri`,"price") : ''}</div>`,(e.import_rate ?? 99) <= pc.cheap_c ? 'active' : '','price','price');

    // ---- Home battery ----
    const soc = e.battery_soc ?? num(this.tcfg('hoenx').ess_soc), bkw0 = kw(cfg.bat_kw), bkw = bkw0 == null ? null : bkw0 * (Number(cfg.sign) || 1), charging = bkw != null && bkw < -0.05, discharging = bkw != null && bkw > 0.05; // battery sensor: + discharge
    const rt = e.battery_runtime, lasts = rt ? (rt.hours >= 48 ? '2+ days' : hhmm(Date.parse(rt.empty_at))) : null;
    const neo = tile('bolt',bn,`${soc != null ? Math.round(soc) : '—'}<small>%</small>`,
      `<div class="ax-soc"><i style="--p:${soc ?? 0}%"></i></div><div class="ax-chips"><span class="ax-chip" style="--c:${charging ? 'var(--good)' : discharging ? 'var(--warn)' : 'var(--muted)'}">${charging ? `charging ${Math.abs(bkw).toFixed(1)} kW` : discharging ? `discharging ${bkw.toFixed(1)} kW` : 'idle'}</span></div>
       <div class="device-rows">${row('Stored',e.battery_stored != null ? kwh(e.battery_stored) : null,'neoess')}${row('Usable above reserve',e.battery_usable != null ? kwh(e.battery_usable) : null,'neoess')}${row('Room to full',e.battery_room != null ? kwh(e.battery_room) : null,'neoess')}${row('Lasts until',lasts,'neoess')}${row('Plan',plan.summary || null,'neoess')}</div>`,charging ? 'active' : '','battery','neoess');

    // ---- EV charge ----
    const evSoc = num(cfg.ev_soc) ?? sl.soc ?? e.ev_soc, evKw = Math.max(kw(cfg.ev_kw) ?? 0, 0), plugged = h?.states[cfg.ev_plug]?.state === 'on' || e.ev_plugged || evKw > 0.2;
    const target = Number(cfg.target) || sl.target || 80, evCap = Number(cfg.ev_kwh) || Number(sl.kwh) || 60, need = evSoc != null ? Math.max(0, (target - evSoc) / 100 * evCap) : null;
    const rateKw = evKw > 0.2 ? evKw : (Number(cfg.charger_kw) || 7.2), hrs = need != null ? need / rateKw : null;
    const gridKw = Math.max(kw(cfg.grid_kw) ?? 0, 0), fromGrid = evKw > 0.2 ? Math.min(1, gridKw / evKw) : (e.import_rate ?? 99) <= pc.cheap_c ? 1 : 0;
    const cRate = e.import_rate ?? 0, costNow = need != null ? need * fromGrid * cRate / 100 : null;
    const src = evKw > 0.2 ? (fromGrid > 0.05 ? `grid ${Math.round(fromGrid * 100)}%` : `${bn} / solar`) : '—';
    const surplus = (e.pv_now ?? 0);
    let advice;
    if (need != null && need < 0.5) advice = `At ${target}% — nothing to do.`;
    else if (!plugged) advice = (e.import_rate ?? 99) <= pc.cheap_c ? `Cheap window now (${cRate}c) — plug in.` : cheapTxt ? `Plug in for the cheap window ${cheapTxt}.` : 'Plug in when convenient.';
    else if (evKw > 0.2 && fromGrid > 0.05 && e.demand && e.demand.in_window) advice = `Demand window (${e.demand.window}) — grid charging now can set this month's demand peak. Pause until ${e.demand.window.slice(6)}.`;
    else if (evKw > 0.2 && fromGrid > 0.05 && cRate >= 30) advice = `Pulling ${cRate}c grid power — pause until ${cheapTxt ? cheapTxt.slice(0,5) : 'cheaper'}.`;
    else if (evKw > 0.2) advice = fromGrid > 0.05 ? `Charging at ${cRate}c — fine.` : `Charging free from ${bn}/solar.`;
    else advice = cheapTxt ? `Plugged in, waiting — start at ${cheapTxt.slice(0,5)}.` : 'Plugged in, idle.';
    const session = num(cfg.ev_session);
    const charge = tile('car',`${en} · Charge`,`${evSoc != null ? Math.round(evSoc) : '—'}<small>%</small>`,
      `<div class="ax-soc ev"><i style="--p:${evSoc ?? 0}%"></i><b style="left:${target}%"></b></div><div class="ax-chips"><span class="ax-chip" style="--c:${evKw > 0.2 ? 'var(--good)' : plugged ? 'var(--warn)' : 'var(--muted)'}">${evKw > 0.2 ? `charging ${evKw.toFixed(1)} kW` : plugged ? 'plugged in' : 'unplugged'}</span></div>
       <div class="device-rows">${!this.shown('charge','To target') ? '' : row(`To ${target}%`,need != null ? `${kwh(need)} · ${hrs < 0.05 ? 'done' : `${Math.floor(hrs)}h ${Math.round((hrs % 1) * 60)}m`}` : null)}${row('Source',src,'charge')}${!this.shown('charge','Cost') ? '' : row(`Cost to ${target}%`,costNow != null ? (fromGrid < 0.05 ? `$0.00 (${bn}/solar)` : `${$(costNow)} at ${cRate}c`) : null)}${row('This session',session != null ? kwh(session) : null,'charge')}</div>
       ${this.shown('charge','Advice') ? `<p class="ax-advice-line">${escapeHTML(advice)}</p>` : ''}`,evKw > 0.2 ? 'active' : '','car','charge');

    this._nowHTML = `<div class="ax-now">${price}${neo}${charge}</div>`;
    // phone: tuck the detail blocks (forecast + history) behind a collapsible so the Energy tab isn't a mile long
    const more = this.hearthForecast(d) + this.hearthHistory();
    const moreBlock = more ? `<details class="ax-more"><summary>${T('Forecast & history')}</summary>${more}</details>` : '';
    // Order: anything that needs you, then today (solar, plan, bill), then the detail, folded.
    const fold = (title, body) => body ? `<details class="ax-more"><summary>${T(title)}</summary>${body}</details>` : '';
    return this.setupCard() + this.overrideNotice() + this.block('Solar','sun',today + this.hearthSolar(d)) + this.hearthSolarWeek(d) + this.hearthBill(d) + this.hearthMoney(d)
      + moreBlock + fold('Price rules and grid guard', this.hearthPriceRules() + this.hearthGuard()) + fold('What Hearth has learned', this.hearthNeeds() + this.hearthReadiness());
  }
  /* Price / battery / EV cards sit next to the energy flow (flow card side panel is turned off). */
  placeNow() {
    const root = this.shadowRoot, slot = root && root.querySelector('#hearth-flow-slot'), html = this._nowHTML || '';
    const fallback = root && root.querySelector('#ax-now-fallback');
    const card = slot && slot.querySelector('hearth-flow-card');
    if (!card) { if (fallback) fallback.innerHTML = html; return; }
    if (fallback) fallback.innerHTML = '';
    card.querySelector('.ax-nowcol')?.remove(); // the flow stands alone; battery and car have their own tabs
  }
  hearthSolar(d,compact = false) {
    const p = d.profile || {}, solar = p.solar || {}, e = d.energy || {};
    const fcRow = this.row(solar.today), det = (fcRow && (fcRow.attrs.detailedForecast || fcRow.attrs.detailed_forecast)) || [];
    if (!det.length) return '';
    const now = Date.now(), rows = det.map(r=>({t:Date.parse(r.period_start), kw:Number(r.pv_estimate) || 0, lo:Number(r.pv_estimate10 ?? r.pv_estimate) || 0, hi:Number(r.pv_estimate90 ?? r.pv_estimate) || 0})).filter(r=>Number.isFinite(r.t)).sort((a,b)=>a.t - b.t);
    if (!rows.length) return '';
    const step = rows.length > 1 ? (rows[1].t - rows[0].t) / 3600000 : 0.5;
    const total = Number(fcRow.state) || rows.reduce((a,r)=>a + r.kw * step,0);
    // forecast energy up to now, counting the running period by the part already gone
    const byNow = rows.reduce((a,r)=>{ const end = r.t + step * 3600000; return a + (end <= now ? r.kw * step : r.t < now ? r.kw * (now - r.t) / 3600000 : 0); },0);
    const made = this.hearthNum((p.day || {}).pv), live = Math.max(0, (this.hearthNum((d.studio || {}).pv) ?? 0) / (/^W$/i.test(this.row((d.studio || {}).pv)?.attrs.unit_of_measurement || '') ? 1000 : 1));
    const pace = made != null && byNow >= 2 ? made / byNow : null; // too early in the day to judge below 2 kWh
    const left = Math.max(total - byNow, 0), expect = made != null ? made + left * Math.min(pace ?? 1, 1.3) : total;
    const peak = rows.reduce((a,r)=>r.kw > a.kw ? r : a, rows[0]);
    // best two hours still ahead for big loads
    const ahead = rows.filter(r=>r.t + step * 3600000 > now), win = Math.max(1, Math.round(2 / step));
    let best = null;
    for (let i = 0; i + win <= ahead.length; i++) { const sum = ahead.slice(i,i + win).reduce((a,r)=>a + r.kw,0); if (!best || sum > best.sum) best = {sum,from:ahead[i].t,to:ahead[i + win - 1].t + step * 3600000}; }
    const tomorrow = this.hearthNum(solar.tomorrow), full = ((d.plan || {}).rows || []).find(r=>Date.parse(r.t) > now && r.soc >= 99.5 && new Date(r.t).toDateString() === new Date().toDateString());
    const kwh = v => format(Math.round(v * 10) / 10,'kWh');
    if (compact) {
      const verdict = pace == null ? T('Waiting for the sun') : pace >= 1.05 ? T('Ahead of forecast') : pace >= 0.9 ? T('On forecast') : pace >= 0.7 ? T('A little under forecast') : T('Well under forecast');
      // sparkline of today's forecast with a dot for now
      const w = 220, h = 44, x = t => (t - rows[0].t) / (rows[rows.length - 1].t - rows[0].t || 1) * w, top = Math.max(...rows.map(r=>r.kw), live, 0.5);
      const y = v => h - 3 - v / top * (h - 8);
      const path = rows.map((r,i)=>`${i ? 'L' : 'M'}${x(r.t).toFixed(1)} ${y(r.kw).toFixed(1)}`).join('');
      const dot = now > rows[0].t && now < rows[rows.length - 1].t ? `<circle cx="${x(now).toFixed(1)}" cy="${y(live).toFixed(1)}" r="3.4" fill="#E9A23B"/>` : '';
      const spark = `<svg class="ax-mini" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${path}L${w} ${h}L0 ${h}Z" fill="#E9A23B" opacity=".16"/><path d="${path}" fill="none" stroke="#E9A23B" stroke-width="1.8"/>${dot}</svg>`;
      return {active: live > 0.05, body: `<span class="value">${made == null ? '—' : kwh(made)}</span><small>${T('of')} ${kwh(total)} · ${escapeHTML(verdict)}</small>${spark}
        <div class="ax-mrows"><span>${T('Now')} <b>${format(Math.round(live * 10) / 10,'kW')}</b></span>${best ? `<span>${T('Best')} <b>${this.time(best.from)}–${this.time(best.to)}</b></span>` : ''}${tomorrow != null ? `<span>${T('Tomorrow')} <b>${kwh(tomorrow)}</b></span>` : ''}</div>`};
    }
    // chart: P10–P90 band, forecast line, live power at now
    const W = 1600, H = 210, L = 8, R = 8, T0 = 12, B = 26, t0 = rows[0].t, t1 = rows[rows.length - 1].t + step * 3600000;
    const mx = Math.max(...rows.map(r=>r.hi), live, 0.5) * 1.1;
    const X = t => L + (t - t0) / (t1 - t0) * (W - L - R), Y = v => T0 + (1 - v / mx) * (H - T0 - B);
    const mid = r => r.t + step * 1800000;
    const line = rows.map((r,i)=>`${i ? 'L' : 'M'}${X(mid(r)).toFixed(1)} ${Y(r.kw).toFixed(1)}`).join('');
    const band = rows.map((r,i)=>`${i ? 'L' : 'M'}${X(mid(r)).toFixed(1)} ${Y(r.hi).toFixed(1)}`).join('') + rows.slice().reverse().map(r=>`L${X(mid(r)).toFixed(1)} ${Y(r.lo).toFixed(1)}`).join('') + 'Z';
    const hrs = []; for (let h = 6; h <= 20; h += 3) { const t = new Date(); t.setHours(h,0,0,0); if (t.getTime() > t0 && t.getTime() < t1) hrs.push(`<span style="left:${(X(t.getTime()) / W * 100).toFixed(2)}%">${h}:00</span>`); }
    const nowMark = now > t0 && now < t1 ? `<line x1="${X(now).toFixed(1)}" x2="${X(now).toFixed(1)}" y1="${T0}" y2="${H - B}" class="ax-now"/><circle cx="${X(now).toFixed(1)}" cy="${Y(live).toFixed(1)}" r="5" class="ax-live"/>` : '';
    const chart = `<svg class="ax-solar" viewBox="0 0 ${W} ${H}" role="img" aria-label="${T('Solar forecast')}"><defs><linearGradient id="axsg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#E9A23B" stop-opacity=".45"/><stop offset="1" stop-color="#E9A23B" stop-opacity="0"/></linearGradient></defs>
      <path d="${band}" class="ax-band"/><path d="${line}L${X(t1).toFixed(1)} ${Y(0)}L${X(t0).toFixed(1)} ${Y(0)}Z" fill="url(#axsg)"/><path d="${line}" class="ax-line"/>${nowMark}</svg><div class="ax-hours">${hrs.join('')}</div>`;
    const verdict = pace == null ? T('Waiting for the sun') : pace >= 1.05 ? T('Ahead of forecast') : pace >= 0.9 ? T('On forecast') : pace >= 0.7 ? T('A little under forecast') : T('Well under forecast');
    const stat = (k,v,sub = '') => `<div class="ax-stat"><span>${escapeHTML(T(k))}</span><b>${escapeHTML(v)}</b>${sub ? `<small>${escapeHTML(sub)}</small>` : ''}</div>`;
    const stats = [
      stat('Made so far',made == null ? '—' : kwh(made),pace != null ? `${Math.round(pace * 100)}% ${T('of expected so far')}` : ''),
      stat('Forecast today',kwh(total),`${T('left')} ${kwh(left)}`),
      stat('Expected by sunset',kwh(expect),verdict),
      stat('Peak',`${format(Math.round(peak.kw * 10) / 10,'kW')}`,this.time(mid(peak))),
      best && stat('Best 2 hours',`${this.time(best.from)}–${this.time(best.to)}`,T('for big loads')),
      tomorrow != null && stat('Tomorrow',kwh(tomorrow),total ? `${tomorrow >= total ? '+' : ''}${Math.round((tomorrow / total - 1) * 100)}% ${T('vs today')}` : ''),
      full && stat('Battery full',this.time(Date.parse(full.t)),T('per Hearth plan')),
    ].filter(Boolean).join('');
    return `<div class="ax-solar-card"><div class="ax-solar-top"><div><span class="ax-live-k">${T('Now')}</span><b class="ax-live-v">${format(Math.round(live * 100) / 100,'kW')}</b></div><span class="ax-verdict">${escapeHTML(verdict)}</span></div>${chart}<div class="ax-stats">${stats}</div></div>`;
  }
  /* What needs you, in one card above the flow: what to do first, the reason under it, and where to do it. */
  hearthAlerts(d) {
    const now = Date.now(), hid = this.snoozed(), o = d.outlook || {}, c = o.charge;
    const all = [...(d.alerts || [])];
    if (c?.do && now >= Date.parse(c.start) - 15 * 6e4 && now < Date.parse(c.end)) all.push({id:'charge_plan', level:'info', title:'Grid charge planned now', advice:o.text, text:''});
    const list = all.filter(a => !(hid[a.id] > now)).sort((a, b) => (a.level === 'warn' ? 0 : 1) - (b.level === 'warn' ? 0 : 1)), hidden = all.length - list.length;
    const glyph = id => id === 'soc_ev' ? 'car' : id === 'soc_devices' ? 'sensor' : id === 'ai_gateway' ? 'wifi' : id === 'big_load' ? 'fire' : id === 'charge_plan' ? 'clock' : id.startsWith('grid') ? 'power' : 'bolt';
    const to = {soc_ev:['car','Open car'], soc_battery:['battery','Open battery'], charge_plan:['battery','See the plan']};
    const row = a => { const g = to[a.id], go = g && this.tabVisible(g[0]) ? `<button class="al-go" data-go="${g[0]}">${g[1]} ›</button>` : '';
      const why = a.advice && a.text && /\$|\d+ min/.test(a.text) ? `<small>${escapeHTML(a.text)}</small>` : ''; // only when it adds a cost or a time
      return `<article class="al-row ${a.level === 'warn' ? 'warn' : 'info'}"><span class="al-ic">${icon(glyph(a.id))}</span><div class="al-t"><b>${escapeHTML(a.title)}</b><p>${escapeHTML(a.advice || a.text)}</p>${why}${go}</div><button class="ax-al-x" data-act="snooze" data-id="${escapeHTML(a.id)}" aria-label="Hide ${escapeHTML(a.title)} for 4 hours" title="Hide for 4 hours">×</button></article>`; };
    const warn = list.filter(a => a.level === 'warn').length;
    const head = warn ? `${warn} ${warn === 1 ? 'thing needs' : 'things need'} you` : list.length ? 'Good to know' : 'Nothing needs you';
    const more = list.slice(2);
    return `<section class="al ${warn ? 'warn' : list.length ? 'info' : 'ok'}"><header><i aria-hidden="true"></i><h2>${head}</h2>${hidden ? `<button class="al-hide" data-act="unsnooze">Show ${hidden} hidden</button>` : ''}${this.gear('alerts')}</header>${list.slice(0, 2).map(row).join('')}${more.length ? `<details data-dd="al"${this._ddOpen?.has('al') ? ' open' : ''}><summary>${more.length} more</summary>${more.map(row).join('')}</details>` : ''}</section>`;
  }
  snoozed() { try { return JSON.parse(localStorage.getItem('hearth-alert-snooze') || '{}') || {}; } catch (e) { return {}; } }
  /* Home: the decision logic in plain view: who is in charge, the rule ladder with the rule that is deciding now,
     the last decision and its reason, and the next move in the 48 h plan. */
  hearthLogic(d) {
    const c = d.control || {}, last = (d.journal || [])[0], plan = d.plan || {};
    const LADDER = [['stale','Stale data','Hand the battery back to the inverter'],['peak_guard','Peak guard','Never charge from the grid at peak'],
      ['ev_grid','EV on the grid','Keep the battery out of the way while the car charges'],['reserve','Keep the reserve','Stop discharging at the reserve'],
      ['house_rule','House off the grid','Cover the house from the battery outside the cheap window'],['export_cap','Export cap','Limit how much is sent to the grid'],
      ['manual','Manual','Your own start/stop'],['plan','48 h plan','Follow the planned top-up or export'],
      ['autopilot','Autopilot','Top up cheap, export dear'],['self_consumption','Self-consumption','Solar first, battery for the house']];
    const who = c.face ? `${escapeHTML(c.engine_label || 'An external engine')} decides. Hearth shows and explains.`
      : c.observe ? 'Hearth decides but only advises (observe mode): nothing is sent to the battery.' : 'Hearth decides and controls the battery.';
    const now = Date.now(), nextRow = (plan.rows || []).find(r => Date.parse(r.t) > now && r.action && r.action !== 'self-use');
    const next = nextRow ? `${escapeHTML(nextRow.action)} from ${this.time(Date.parse(nextRow.t))} ${[Number.isFinite(+nextRow.rate) ? `${(+nextRow.rate).toFixed(1)}c in` : '', Number.isFinite(+nextRow.fit) ? `${(+nextRow.fit).toFixed(1)}c out` : ''].filter(Boolean).join(', ').replace(/^(.+)$/, '($1)')}` : 'nothing planned: self-use';
    const rule = last ? last.rule : null, pretty = x => String(x || '').replace(/_/g, ' ');
    const ladder = LADDER.map(([k, name, what], i) => { const on = k === rule;
      return `<div style="display:grid;grid-template-columns:22px 1fr;gap:8px;padding:5px 0;font-size:13px;${on ? 'font-weight:600' : 'color:var(--muted)'}"><span style="${on ? 'color:#E9A23B' : ''}">${on ? '●' : i + 1}</span><span>${escapeHTML(name)}<small style="display:block;font-weight:400;color:var(--muted)">${escapeHTML(what)}</small></span></div>`; }).join('');
    const lastTxt = last ? `<b>${escapeHTML(pretty(last.action))}</b> · ${escapeHTML(pretty(last.rule))} · ${this.time(Date.parse(last.time))}${last.observe ? ' · advice only' : ''}<br><span style="color:var(--muted)">${escapeHTML(last.reason || '')}</span>` : 'No decision yet.';
    const rows = [['In charge', who], ['Last decision', lastTxt], ['Next move', next], ...(plan.summary ? [['Plan', `${escapeHTML(plan.summary)}${plan.saving != null ? ` · saves $${Number(plan.saving).toFixed(2)}` : ''}`]] : [])]
      .map(([k, v]) => `<div style="display:grid;grid-template-columns:96px 1fr;gap:10px;padding:6px 0;font-size:13px"><span style="color:var(--muted)">${k}</span><span>${v}</span></div>`).join('');
    const SAY = {'top up':'Topping up the battery','top-up':'Topping up the battery','export':'Selling to the grid','self use':'Running on solar and battery','self-use':'Running on solar and battery','hold':'Holding the battery','charge':'Charging the battery','discharge':'Discharging the battery'};
    const say = x => { const k = pretty(x).toLowerCase(); return SAY[k] || (k ? k.charAt(0).toUpperCase() + k.slice(1) : ''); };
    const lead = c.face ? escapeHTML(c.engine_label || 'External engine') : 'Hearth';
    const now2 = last ? `${escapeHTML(say(last.action))}<span class="hs-t"> · ${this.time(Date.parse(last.time))}${last.observe ? ' · advice only' : ''}</span>` : 'Waiting for the first decision';
    const nxt = nextRow ? `Next: ${escapeHTML(pretty(nextRow.action))} ${this.time(Date.parse(nextRow.t))}` : '';
    return `<section class="section ax-logic hs"><details class="ax-logic-d hs-d"${this._logicOpen ? ' open' : ''}><summary><i class="hs-dot${c.observe ? ' obs' : ''}" aria-hidden="true"></i><span class="hs-main"><b>${lead}</b><span class="hs-t"> · </span>${now2}</span>${nxt ? `<span class="hs-next">${nxt}</span>` : ''}</summary><div class="cv-card">${rows}<details class="ax-more ax-rules"${this._rulesOpen ? ' open' : ''}><summary>All ${LADDER.length} rules, top to bottom</summary><p class="ax-note" style="margin:6px 0 4px">The first rule that applies decides. ● marks the one deciding now.</p>${ladder}</details></div></details></section>`;
  }
  /* Home, below the orb: one card for what needs a look (alerts first, then Hearth's tips, three at most)
     and one line for what Hearth is doing with the battery. Device faults stay in the orb chip. */
  hearthFocus(d) {
    let snoozed = {}; try { snoozed = JSON.parse(localStorage.getItem('hearth-alert-snooze') || '{}'); } catch (e) { snoozed = {}; }
    const now = Date.now();
    const alerts = (d.alerts || []).filter(a => !(snoozed[a.id] > now)).map(a => ({alert:true, id:a.id, level:a.level === 'warn' ? 'warn' : 'info', title:a.title, line:a.advice || a.text}));
    const tips = (d.advice || []).map(a => ({alert:false, level:a.level === 'warn' ? 'warn' : 'info', title:a.text, line:a.why || ''}));
    const rank = x => (x.alert ? 0 : 2) + (x.level === 'warn' ? 0 : 1);
    const list = [...alerts,...tips].map((x,i) => [x,i]).sort((a,b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]);
    if (!list.length) return '';
    const row = x => `<div class="hf-row ${x.alert ? 'alert' : 'tip'} ${x.level}"><i class="hf-dot" aria-hidden="true"></i><div class="hf-t"><b>${escapeHTML(x.title)}</b>${x.line ? `<span>${escapeHTML(x.line)}</span>` : ''}</div>${x.alert ? `<button class="ax-al-x" data-act="snooze" data-id="${escapeHTML(x.id)}" aria-label="Hide for 4 hours" title="Hide for 4 hours">×</button>` : ''}</div>`;
    const head = alerts.some(x => x.level === 'warn') ? 'Needs a look' : alerts.length ? 'Heads up' : 'Suggestions';
    const more = list.slice(3);
    return `<section class="section"><div class="hf"><div class="hf-h"><span>${T(head)}</span>${this.gear('alerts')}</div>${list.slice(0,3).map(row).join('')}${more.length ? `<details class="hf-more" data-dd="hf"${this._ddOpen?.has('hf') ? ' open' : ''}><summary>${more.length} more</summary>${more.map(row).join('')}</details>` : ''}</div></section>`;
  }
  hearthHome() {
    const d = this.hearth(); if (!d) return '';
    return this.hearthFocus(d) + this.hearthLogic(d);
  }

  queue() {
    if (!this.isConnected || !this.root || this.frame) return;
    this.frame = requestAnimationFrame(() => { this.frame = null; if (this.isConnected) this.render(); });
  }

  mount() {
    this.shadowRoot.innerHTML = `<style>${HEARTH_CSS}</style><main class="hearth">
      <header class="top"><button class="theme ax-hamenu" data-act="ha-menu" aria-label="Home Assistant menu" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button><div class="brand" aria-label="Hearth"><span class="brand-mark" aria-hidden="true"></span><span id="brand" hidden></span></div>
        <nav class="nav" aria-label="${T('Dashboard views')}"><button data-go="home">${T('Home')}</button><button data-go="energy">${T('Energy')}</button><button data-go="weather" hidden>${T('Weather')}</button><button data-go="bins" hidden>${T('Bins')}</button><button data-go="car" hidden>Car</button><button data-go="battery" hidden>${T('Battery')}</button><button data-go="rooms">${T('Rooms')}</button><button data-go="climate">${T('Climate')}</button><button data-go="heating" hidden>${T('Heating')}</button><button data-go="security">${T('Security')}</button><button data-go="sports" hidden>${T('Sports')}</button></nav>
        <div class="top-right"><span class="connection" id="connection"></span><div class="ax-menuwrap"><button class="theme" data-act="menu" aria-label="Menu" aria-haspopup="true" aria-expanded="false">${icon('settings')}</button>
          <div class="ax-menu" role="menu" hidden><button role="menuitem" data-act="theme"><span class="mi"></span><span class="ml"></span></button><button role="menuitem" data-act="ambient">${icon('moon')}<span class="ml">${T('Ambient screen')}</span></button><span class="ax-adm"><button role="menuitem" data-act="builder">${icon('rooms')}<span class="ml">${T('Widgets')}</span></button><button role="menuitem" data-act="hub">${icon('settings')}<span class="ml">${T('Settings')}</span></button></span></div></div></div>
      </header>
      <section id="home"><div class="home-row"><div class="stage" aria-label="${T('Home status')}"><div class="stage-copy"><span class="date"></span><h1 class="headline">${T('Home')}</h1><p id="summary" aria-live="polite"></p></div>
        <div class="orb-zone"><div class="orbit-halo" aria-hidden="true"></div><svg class="orbit" viewBox="0 0 360 360" aria-hidden="true" fill="none" stroke="currentColor" stroke-width=".65">
          <circle cx="180" cy="180" r="97" opacity=".43"/><circle cx="180" cy="180" r="119" opacity=".86"/><circle cx="180" cy="180" r="139" class="track"/><circle cx="180" cy="180" r="153" opacity=".37"/>
          <ellipse cx="180" cy="180" rx="158" ry="75" transform="rotate(-32 180 180)" opacity=".66"/><ellipse cx="180" cy="180" rx="157" ry="86" transform="rotate(33 180 180)" opacity=".32"/>
          <g class="ring-calibration"><circle cx="180" cy="180" r="165" stroke-dasharray="1 10" opacity=".78"/><path d="M180 13v16m0 302v17M13 180h16m302 0h17M62 62l13 13m210 210 13 13M298 62l-13 13M75 285l-13 13" opacity=".55"/></g>
          <path class="trace" pathLength="1" d="M180 61a119 119 0 1 1-119 119"/><circle cx="180" cy="61" r="3.5" class="point"/><circle cx="180" cy="319" r="2.1" class="point secondary"/><g id="room-signals"></g>
        </svg><div class="orb-contact" aria-hidden="true"></div><div class="scene" aria-hidden="true">${signalScenes}</div><button class="orb" data-act="orb" aria-label="${T('Show event or home status')}" aria-pressed="false"></button><button class="orb-fix" id="orb-fix" data-act="orb-fix" hidden></button><time class="clock" aria-label="${T('Current time')}"></time><div class="orb-wx" id="orb-wx" hidden></div><span class="orb-caption"></span></div>
        <div class="stage-foot"><span id="stage-weather" class="weather"></span><button data-act="power" class="quiet" hidden>${T('Power draw')}</button><button data-act="close-event" class="quiet" hidden>${T('Close preview')}</button></div><button class="close-x" data-act="close-event" aria-label="${T('Close event preview')}">×</button><span class="signal-progress" aria-hidden="true" hidden></span></div>
        <button class="pet" id="home-pet" data-act="pet" aria-label="${T('Ask the dog what the home needs')}">${SPANIEL}${RUNNER}<span class="pet-say" aria-live="polite"></span></button></div>
        <div class="presets" id="presets" role="group" aria-label="${T('Scenes')}" hidden></div>
        <div id="ax-advice"></div><div id="home-week"></div><div id="home-chores"></div>
        <section class="section" aria-labelledby="now-heading"><div class="section-head"><h2 id="now-heading">${T('Now')}</h2></div><div class="overview"></div></section>
        <section class="section" id="home-rooms-section"><div class="section-head"><h2>${T('Rooms')}</h2><button class="quiet" data-go="rooms">${T('All rooms')}</button></div><div class="rooms" id="home-rooms"></div></section>
        <section class="section" id="activity" hidden><div class="section-head"><h2>${T('Recent events')}</h2></div><div class="activity"></div></section>
      </section>
      <section id="rooms" class="inner" hidden><h1 class="page-title">${T('Rooms')}</h1><p class="intro" id="rooms-intro"></p><div class="rooms" id="all-rooms"></div></section>
      <section id="room" class="inner" hidden><div class="room-banner"></div><div id="room-body"></div><nav class="room-strip" aria-label="${T('Switch room')}"></nav></section>
      <section id="climate" class="inner" hidden><h1 class="page-title">${T('Climate')}</h1><p class="intro" id="climate-intro"></p><div id="climate-body"></div></section>
      <section id="heating" class="inner" hidden><h1 class="page-title">${T('Heating')}</h1><p class="intro" id="heating-intro"></p><div id="heating-body"></div></section>
      <section id="weather" class="inner" hidden><h1 class="page-title">${T('Weather')}</h1><p class="intro" id="weather-intro"></p><div id="weather-body"></div></section>
      <section id="energy" class="inner" hidden><div class="ax-ehead"><h1 class="page-title">${T('Energy')}</h1><div class="ax-seg ax-eview" role="group" aria-label="${T('Energy views')}">${ENERGY_MENU.map(([k,l,g])=>`<button data-eview="${k}"${g ? ` data-egroup="${g}"` : ''}>${T(l)}</button>`).join('')}</div></div><div class="ax-seg ax-eview ax-esub" id="energy-sub" role="group" aria-label="${T('Devices')}" hidden>${ENERGY_DEVICES.map(([k,l])=>`<button data-eview="${k}">${T(l)}</button>`).join('')}</div><p class="intro" id="energy-intro"></p><div class="ring-card" id="energy-ring"><svg class="pr" id="plan-ring" viewBox="-20 -20 400 400" role="slider" tabindex="0" aria-label="${T('Plan ring: drag or use arrow keys to move through the next 24 hours')}" data-plan-scrub="clock"></svg><time class="clock" id="ring-clock"></time></div><div id="energy-alerts"></div><div id="energy-body"></div><div id="energy-ext" hidden><div id="energy-plan"></div></div></section>
      <section id="security" class="inner" hidden><h1 class="page-title">${T('Security')}</h1><div id="security-body"></div></section>
      <section id="battery" class="inner" hidden><h1 class="page-title">${T('Battery')}</h1><p class="intro" id="battery-intro"></p><div id="battery-body"></div></section>
      <section id="car" class="inner" hidden><h1 class="page-title" id="car-title">Car</h1><p class="intro" id="car-intro"></p><div id="car-body"></div></section>
      <section id="bins" class="inner" hidden><h1 class="page-title">${T('Bins')}</h1><p class="intro" id="bins-intro"></p><div id="bins-body"></div></section>
      <section id="sports" class="inner" hidden><h1 class="page-title">${T('Sports')}</h1><div class="sp-views" role="group" aria-label="${T('Sports')}"></div><div id="sports-body"></div><div id="f1-wrap" hidden><div class="heat-top" id="f1-pills"></div><div id="f1-body"></div></div></section>
      <section id="settings" class="inner" hidden><h1 class="page-title">${T('Settings')}</h1><div id="settings-body"></div></section>
      <div class="toast" role="status" hidden></div><dialog class="demo-dialog"><h2></h2><p></p><form method="dialog"><button class="quiet">${T('Close')}</button></form></dialog>
    </main>`;
    this.root = this.shadowRoot.querySelector('main');
    this.root.addEventListener('click', ev => this.click(ev));
    this.root.addEventListener('toggle', ev => { const d = ev.target; if (!d?.dataset?.dd) return; this._ddOpen = this._ddOpen || new Set(); d.open ? this._ddOpen.add(d.dataset.dd) : this._ddOpen.delete(d.dataset.dd); }, true);
    this.root.addEventListener('change', ev => { if (ev.target.matches('.dim')) void this.dim(ev.target.dataset.id,Number(ev.target.value)); else if (ev.target.matches('.sp-teams')) void this.setTeams(ev.target.value); else if (ev.target.matches('.ol-set')) void this.setOutlook(ev.target.dataset.k, ev.target.value); else if (ev.target.matches('.care-chem')) void this.setCareChem(ev.target.dataset.pack,ev.target.value); });
    this.root.addEventListener('pointerdown',ev => { if (ev.target.matches?.('.dim')) this.dragging = true; });
    this.root.addEventListener('pointerdown', ev => { const s = ev.target.closest?.('[data-plan-scrub]'); if (s) this.planScrub(ev, s, true); });
    this.root.addEventListener('pointermove', ev => { if (this.ui.page === 'home') this.petLook(ev); });
    this.root.addEventListener('pointerleave', () => this.petLook());
    this.root.addEventListener('pointermove', ev => { if (this._planDrag) this.planScrub(ev, this._planDrag); });
    for (const type of ['pointerup', 'pointercancel']) this.root.addEventListener(type, () => { if (this._planDrag) { this._planDrag = null; this.planIdle(); } });
    this.root.addEventListener('keydown', ev => {
      const s = ev.target.closest?.('[data-plan-scrub]'), rows = this._planRows;
      if (!s || !rows || !/^Arrow(Left|Right|Up|Down)$/.test(ev.key)) return;
      ev.preventDefault(); this.planStop();
      const t0 = Date.parse(rows[0].t), end = t0 + rows.length * 1800000;
      this._planAt = Math.min(end - 1, Math.max(t0, (this._planAt ?? Date.now()) + (/Right|Up/.test(ev.key) ? 1 : -1) * 1800000)); this.planShow(); this.planIdle();
    });
    if (!this.pointerBound) { this.pointerBound = true; for (const type of ['pointerup','pointercancel']) window.addEventListener(type,() => { this.dragging = false; }); }
    this.root.addEventListener('pointermove',ev => this.lightTile(ev),{passive:true});
    this.root.addEventListener('pointerout',ev => {
      if (this.litTile && (!ev.relatedTarget || !this.litTile.contains(ev.relatedTarget))) this.resetTileLight();
    });
  }

  $(selector) { return this.shadowRoot.querySelector(selector); }

  lightTile(event) {
    if (event.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tile = event.target.closest('.tile');
    if (!tile) return;
    if (this.litTile !== tile) { this.resetTileLight(); this.litTile = tile; this.litBounds = tile.getBoundingClientRect(); }
    const {left,top,width,height} = this.litBounds;
    if (!width || !height) return;
    const clamp = v => Math.max(0,Math.min(1,v));
    const x = clamp((event.clientX-left)/width), y = clamp((event.clientY-top)/height);
    tile.style.setProperty('--light-x',`${Math.round(x*100)}%`);
    tile.style.setProperty('--light-y',`${Math.round(y*100)}%`);
    tile.style.setProperty('--tilt-x',`${(2-y*4).toFixed(1)}deg`);
    tile.style.setProperty('--tilt-y',`${(x*4-2).toFixed(1)}deg`);
  }

  resetTileLight() {
    if (!this.litTile) return;
    for (const name of ['--light-x','--light-y','--tilt-x','--tilt-y']) this.litTile.style.removeProperty(name);
    this.litTile = null;
    this.litBounds = null;
  }

  setHTML(selector, value) {
    if (this.signatures[selector] === value) return;
    const container = this.$(selector);
    const focus = this.shadowRoot.activeElement;
    // don't interrupt a brightness slider drag
    if (focus?.matches?.('.dim') && container.contains(focus) && this.dragging) return;
    const key = focus && container.contains(focus) && focus.dataset.id;
    if (this.litTile && container.contains(this.litTile)) this.resetTileLight();
    this.signatures[selector] = value;
    container.innerHTML = value;
    if (key) [...container.querySelectorAll('[data-id]')].find(el => el.dataset.id === key && el.dataset.act === focus.dataset.act && el.dataset.step === focus.dataset.step)?.focus({preventScroll:true});
  }

  /* ---- Ambient screen: an Echo Show style night-stand view. One shared profile (tile "display") governs
   * every screen: idle time, night dimming and which parts show. ---- */
  // The one top-bar menu: theme, ambient screen, widgets and settings (the last two for admins).
  toggleMenu(open) {
    const menu = this.$('.ax-menu'), btn = this.$('[data-act=menu]'); if (!menu) return;
    const want = open === undefined ? menu.hidden : open;
    menu.hidden = !want; btn?.setAttribute('aria-expanded', String(want));
    const adm = this._hass?.user?.is_admin !== false; menu.querySelectorAll('.ax-adm button').forEach(b => { b.hidden = !adm; });
    if (want) {
      this._menuOff ||= ev => { if (!ev.composedPath().some(n => n.classList?.contains('ax-menuwrap'))) this.toggleMenu(false); };
      setTimeout(() => document.addEventListener('pointerdown', this._menuOff), 0);
    } else document.removeEventListener('pointerdown', this._menuOff || (() => {}));
  }
  watchIdle() {
    this._idleAt = Date.now();
    this._idleReset ||= () => { this._idleAt = Date.now(); };
    for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel']) window.addEventListener(ev, this._idleReset, {passive: true});
    // A wall screen is one opened at Hearth?ambient: it starts here at once, stays awake and can hold a PIN.
    this._wall ||= /[?&#]ambient\b/.test(location.href);
    if (this._wall) setTimeout(() => this.openAmbient(), 800);
  }
  unwatchIdle() { for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel']) window.removeEventListener(ev, this._idleReset || (() => {})); }
  ambientCfg() {
    const c = ((this.uiPrefs || {}).display) || {}, num = (k, d) => (c[k] === undefined || c[k] === '' || !Number.isFinite(Number(c[k]))) ? d : Number(c[k]);
    return {idle: num('idle_min', 10), from: num('dim_from', 22), to: num('dim_to', 6), level: Math.min(100, Math.max(5, num('dim_level', 30))), hide: c.hide || [],
      photos: String(c.photos || '').trim() || 'media-source://media_source/local/photos', pin: /^\d{4,8}$/.test(String(c.pin ?? '')) ? String(c.pin) : ''};
  }
  ambientNight(cfg) { const h = this.hour(); return cfg.from > cfg.to ? (h >= cfg.from || h < cfg.to) : (h >= cfg.from && h < cfg.to); }
  ambientTick() {
    this.loadUiPrefs();
    if (this._amb) { this.drawAmbient(); return; }
    const cfg = this.ambientCfg();
    // a wall screen always comes back by itself, or its PIN would guard nothing after the first unlock
    const idle = this._wall ? cfg.idle || 10 : window.innerWidth >= 700 ? cfg.idle : 0;
    if (idle > 0 && !document.hidden && this._hass && Date.now() - (this._idleAt || 0) > idle * 60000) this.openAmbient();
  }
  openAmbient() {
    if (this._amb || !this.root) return;
    const el = document.createElement('div');
    el.className = 'ax-amb';
    el.innerHTML = `<style>
.ax-amb{position:fixed;inset:0;z-index:50;display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:4vmin;padding:5vmin;background:var(--base);color:var(--ink);font-family:'Inter Tight',system-ui,sans-serif;transition:filter 1.2s,opacity .4s;cursor:pointer;overflow:hidden}
.ax-amb .amb-l{display:flex;flex-direction:column;justify-content:center;gap:2vmin;min-width:0}
.ax-amb .amb-time{font-size:min(16.5vw,30vh);font-weight:400;line-height:.9;letter-spacing:-.04em}
.ax-amb .amb-date{font-size:max(3.2vmin,20px);color:var(--muted)}
.ax-amb .amb-chips{display:flex;flex-wrap:wrap;gap:1.4vmin;margin-top:1vmin}
.ax-amb .amb-chip{display:flex;align-items:center;gap:1vmin;padding:1.2vmin 2vmin;border-radius:99px;border:1px solid var(--edge);font-size:max(2.4vmin,16px);white-space:nowrap}
.ax-amb .amb-chip svg{width:2.6vmin;height:2.6vmin;min-width:16px;min-height:16px}
.ax-amb .amb-chip .bin-dot svg{width:2.4vmin;height:2.4vmin}
.ax-amb .amb-chores{display:flex;flex-wrap:wrap;gap:1.4vmin;align-items:center}
.ax-amb .amb-chores:empty{display:none}
.ax-amb .amb-chores b{display:flex;align-items:center;gap:8px;font-size:max(2.4vmin,16px);font-weight:600;animation:amb-pop .3s ease-out both}
.ax-amb .amb-chores b svg{width:20px;height:20px;color:#E9A800}
.ax-amb .amb-chores button{min-height:48px;padding:0 20px;border:1.5px solid var(--ink);border-radius:99px;background:transparent;color:inherit;font-family:inherit;font-size:max(2.4vmin,16px);font-weight:600;cursor:pointer}
.ax-amb .amb-chores button:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
@keyframes amb-pop{from{transform:scale(1.35)}}
.ax-amb .amb-r{display:flex;align-items:center;justify-content:center;min-width:0}
.ax-amb .amb-r hearth-flow-card{width:100%;--ha-card-box-shadow:none;--ha-card-background:transparent;--ha-card-border-width:0}
.ax-amb [hidden]{display:none!important}
.ax-amb .amb-flow{width:min(100%,72vh)}
.ax-amb .amb-photo{width:100%;height:100%;min-height:0;display:flex;align-items:center;justify-content:center}
.ax-amb .amb-photo img{max-width:100%;max-height:88vh;border-radius:28px;object-fit:contain;animation:amb-in .8s ease-out both}
@keyframes amb-in{from{opacity:0}}
.ax-amb .amb-lock{position:absolute;inset:0;display:grid;place-items:center;background:color-mix(in srgb,var(--base) 97%,transparent);cursor:default}
.ax-amb .amb-pad{display:grid;grid-template-columns:repeat(3,72px);gap:12px;justify-content:center;text-align:center}
.ax-amb .amb-pad p{grid-column:1/-1;margin:0;font-size:18px}
.ax-amb .amb-dots{grid-column:1/-1;height:24px;font-size:22px;letter-spacing:.3em}
.ax-amb .amb-pad button{height:60px;border:0;border-radius:20px;background:var(--convex);box-shadow:var(--raised-xs);color:inherit;font:500 22px/1 inherit;font-family:inherit;cursor:pointer}
.ax-amb .amb-pad button.word{font-size:14px}
.ax-amb .amb-pad button:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
@media(max-width:700px),(max-aspect-ratio:1/1){.ax-amb .amb-photo img{max-height:50vh}.ax-amb .amb-flow{width:min(100%,46vh)}.ax-amb{grid-template-columns:1fr;grid-template-rows:auto 1fr}.ax-amb .amb-time{font-size:min(28vw,18vh)}}
@media(prefers-reduced-motion:reduce){.ax-amb{transition:none}.ax-amb .amb-photo img,.ax-amb .amb-chores b{animation:none}}
</style><div class="amb-l"><div class="amb-time"></div><div class="amb-date"></div><div class="amb-chips"></div><div class="amb-chores"></div></div><div class="amb-r"><div class="amb-flow"></div><div class="amb-photo" hidden></div></div>`;
    el.addEventListener('click', ev => { ev.stopPropagation();
      // ticking a chore needs no PIN; taking a tick back is done in the panel
      const ch = ev.target.closest?.('[data-chore]'); if (ch) { ch.disabled = true; void this.choreTick(ch.dataset.chore, true); return; }
      if (this._wall && this.ambientCfg().pin) this.ambientPad(ev); else this.closeAmbient(); });
    this.root.appendChild(el);
    this._amb = el;
    this._ambCfgSig = ''; this._ambMin = null;
    this.keepAwake();
    this.drawAmbient();
  }
  // Browsers only allow this on https; elsewhere the tablet's own "stay awake" setting does it.
  keepAwake() {
    if (!this._wall || document.hidden || !navigator.wakeLock || (this._awake && !this._awake.released)) return;
    navigator.wakeLock.request('screen').then(l => { this._awake = l; }).catch(() => { /* low battery or not allowed */ });
  }
  // The PIN pad: a child lock for a shared screen, not account security.
  ambientPad(ev) {
    const el = this._amb; let lock = el.querySelector('.amb-lock');
    const b = ev.target.closest?.('.amb-pad button');
    if (!lock) {
      lock = document.createElement('div'); lock.className = 'amb-lock';
      lock.innerHTML = `<div class="amb-pad" role="group" aria-label="${T('Enter PIN')}"><p role="status">${T('Enter PIN')}</p><div class="amb-dots" aria-hidden="true"></div>${[1,2,3,4,5,6,7,8,9].map(n => `<button data-n="${n}">${n}</button>`).join('')}<button class="word" data-n="x">${T('Cancel')}</button><button data-n="0">0</button><button class="word" data-n="b">${T('Delete')}</button></div>`;
      el.appendChild(lock); this._pin = ''; el.style.filter = '';
    } else if (!b) { if (ev.target === lock) this.closePad(); }
    else {
      const n = b.dataset.n, pin = this.ambientCfg().pin, say = lock.querySelector('p');
      if (n === 'x') { this.closePad(); return; }
      if (Date.now() < (this._pinWait || 0)) { say.textContent = T('Too many tries. Wait 30 seconds.'); return; }
      this._pin = n === 'b' ? this._pin.slice(0, -1) : this._pin + n;
      say.textContent = T('Enter PIN');
      if (this._pin.length >= pin.length) {
        if (this._pin === pin) { this._pinBad = 0; this.closeAmbient(); return; }
        this._pin = ''; this._pinBad = (this._pinBad || 0) + 1;
        if (this._pinBad % 5 === 0) this._pinWait = Date.now() + 30000;
        say.textContent = T('Wrong PIN. Try again.');
      }
      lock.querySelector('.amb-dots').textContent = '•'.repeat(this._pin.length);
    }
    this._padAt = Date.now();
  }
  closePad() { this._pin = ''; this._amb?.querySelector('.amb-lock')?.remove(); this.drawAmbient(); }
  // Pictures from a Home Assistant media folder and the folders in it, shuffled; read again every hour.
  loadPhotos(cfg) {
    const age = Date.now() - (this._phAt || 0), same = this._phDir === cfg.photos;
    if (this._phBusy || !this._hass || (same && age < ((this._photos || []).length ? 3600000 : 600000))) return;
    this._phBusy = true; this._phDir = cfg.photos; if (!same) this._photos = [];
    const list = id => this._hass.callWS({type: 'media_source/browse_media', media_content_id: id}).then(r => r?.children || []);
    const pics = kids => kids.filter(k => k.media_class === 'image' || String(k.media_content_type).startsWith('image/')).map(k => k.media_content_id);
    list(cfg.photos).then(async kids => {
      const more = await Promise.all(kids.filter(k => k.can_expand).slice(0, 12).map(k => list(k.media_content_id).then(pics).catch(() => [])));
      const all = [...pics(kids), ...more.flat()];
      for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
      this._photos = all; this._phI = 0;
    }).catch(() => { /* no such folder: no photos */ }).finally(() => { this._phAt = Date.now(); this._phBusy = false; });
  }
  async nextPhoto(box) {
    const ids = this._photos || []; if (!ids.length) return;
    const id = ids[(this._phI = ((this._phI || 0) + 1) % ids.length)];
    try {
      const r = await this._hass.callWS({type: 'media_source/resolve_media', media_content_id: id});
      const img = new Image(); img.alt = '';
      img.onload = () => box.replaceChildren(img);
      img.src = r.url;
    } catch (e) { /* removed since the list was read: the next minute shows another */ }
  }
  closeAmbient() {
    if (!this._amb) return;
    this._amb.remove(); this._amb = null; this._idleAt = Date.now();
  }
  drawAmbient() {
    const el = this._amb; if (!el) return;
    const cfg = this.ambientCfg(), now = new Date(), tz = this._hass?.config?.time_zone;
    if (el.querySelector('.amb-lock') && Date.now() - (this._padAt || 0) > 30000) { this._pin = ''; el.querySelector('.amb-lock').remove(); }
    this.keepAwake();
    const night = this.ambientNight(cfg), d = this.hearth();
    el.style.filter = night && !el.querySelector('.amb-lock') ? `brightness(${cfg.level}%)` : '';
    el.querySelector('.amb-time').textContent = new Intl.DateTimeFormat(loc(), {hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz}).format(now);
    el.querySelector('.amb-date').textContent = new Intl.DateTimeFormat(loc(), {weekday: 'long', day: 'numeric', month: 'long', timeZone: tz}).format(now);
    const chips = [], on = r => !cfg.hide.includes(r);
    if (on('Weather')) { const w = this.weatherRow(); if (w) chips.push(`${icon('weather')}${escapeHTML(this.stateText(w))}`); }
    const rate = d?.energy?.import_rate;
    if (on('Price') && rate != null) chips.push(`${icon('price')}${escapeHTML(`${Number(rate.toFixed(1))}c/kWh`)}`);
    const bat = d?.battery || {}, soc = bat.soc ?? d?.energy?.battery_soc, kw = Number(bat.kw) || 0;
    if (on('Battery') && soc != null) chips.push(`${icon('batt')}${escapeHTML(`${bat.name || T('Battery')} ${Math.round(soc)}%${kw > .3 ? ` · ${T('charging')}` : kw < -.3 ? ` · ${T('in use')}` : ''}`)}`);
    if (on('Bins')) { const b = this.tabVisible('bins') ? this.binCollections()[0] : null; if (b && b.n <= 2) chips.push(`${this.binDots(b.bins)}${T(b.n === 0 ? 'Today' : b.n === 1 ? 'Tomorrow' : 'In 2 days')} · ${escapeHTML(this.binWhat(b.bins))}`); }
    if (on('Car')) { const id = this.profileAt('ev.soc'), st = id && this._hass?.states?.[id]; if (st && Number.isFinite(Number(st.state))) chips.push(`${icon('bolt')}${escapeHTML(String(this.hearth()?.profile?.names?.ev || 'Car'))} ${Math.round(Number(st.state))}%`); }
    const day = n => T(n === 0 ? 'Today' : 'Tomorrow');
    if (on('Next event')) {
      const ev = this.hearthAgenda().events[0], n = ev ? this.dayDiff(this.dayKey(Date.parse(ev.allDay ? `${ev.start}T12:00` : ev.start))) : 9;
      if (ev && n <= 1) chips.push(`${icon('calendar')}${n < 1 ? '' : `${day(n)} `}${ev.allDay ? (n < 1 ? `${T('Today')} ` : '') : `${this.time(Date.parse(ev.start))} `}· ${escapeHTML(ev.title)}`);
    }
    // names only: a wall is no place for amounts
    if (on('Bills due')) (d?.money?.bills || []).filter(b => b.days <= 1).slice(0, 2).forEach(b => chips.push(`${icon('price')}${day(b.days)} · ${escapeHTML(b.name)}`));
    const box = el.querySelector('.amb-chips'), html = chips.map(c => `<span class="amb-chip">${c}</span>`).join('');
    if (box.__html !== html) { box.innerHTML = html; box.__html = html; }
    const c = d?.chores, cbox = el.querySelector('.amb-chores'), todo = (c?.items || []).filter(i => !i.done && !i.appliance);
    const ch = on('Chores') && c?.items?.length ? `<b>${icon('star')}${c.stars}${c.goal ? `/${c.goal}` : ''}</b>${todo.length ? todo.slice(0, 4).map(i => `<button data-chore="${escapeHTML(i.id)}">${escapeHTML(i.name)}</button>`).join('') : `<span>${T('All done')}</span>`}` : '';
    if (cbox.__html !== ch) { cbox.innerHTML = ch; cbox.__html = ch; }
    const right = el.querySelector('.amb-flow'), photo = el.querySelector('.amb-photo'), min = Math.floor(Date.now() / 60000);
    const flow = on('Flow') && d && customElements.get('hearth-flow-card');
    if (on('Photos') && !night) this.loadPhotos(cfg);
    const pics = on('Photos') && !night && (this._photos || []).length > 0;
    if (pics && this._ambMin !== min) { this._ambMin = min; void this.nextPhoto(photo); }
    // the flow and a photo take turns, a minute each; with only one of them, that one stays
    const showPhoto = pics && Boolean(photo.firstChild) && (!flow || min % 2 === 1);
    photo.hidden = !showPhoto; right.hidden = showPhoto;
    if (flow) {
      let card = right.querySelector('hearth-flow-card');
      if (!card) { card = document.createElement('hearth-flow-card'); right.appendChild(card); }
      const saved = {...(((this.uiPrefs || {}).flow) || {})}; delete saved.hide;
      ['grid_invert', 'battery_invert'].forEach(k => { if (k in saved) saved[k] = !!Number(saved[k]); });
      const conf = {...saved, embedded: true, side: false}, sig = JSON.stringify(conf);
      if (this._ambCfgSig !== sig) { card.setConfig(conf); this._ambCfgSig = sig; }
      card.hass = this._hass;
    } else right.innerHTML = '';
  }

  clockText(ms) {
    return new Intl.DateTimeFormat(loc(),{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:this._hass?.config?.time_zone}).format(new Date(ms));
  }
  // The dog beside the orb: same mood as the stage; runs when tapped or when the battery starts charging.
  petSync(stage, s) {
    const pet = this.$('#home-pet'); if (!pet) return;
    pet.dataset.mood = stage.dataset.mood; pet.dataset.persona = stage.dataset.persona; pet.style.setProperty('--orb-hue', s.hue);
    const d = this.hearth() || {}, b = d.battery || {}, kw = Number(b.kw), charging = kw > .3, soc = b.soc ?? d.energy?.battery_soc;
    this._petLine = [soc == null ? '' : `${T('Battery')} ${Math.round(soc)}%${charging ? ` · ${T('charging')}` : kw < -.3 ? ` · ${T('draining')}` : ''}`, s.vibe ? s.vibe.why : s.brief].filter(Boolean).join('. ') || T('All calm');
    const started = charging && this._petCharging === false;
    if (b.kw != null) this._petCharging = charging;
    if (started) this.petRun();
  }
  // Eyes follow the pointer anywhere on the page; called with nothing, they look ahead again.
  petLook(ev) {
    const pet = this.$('#home-pet'); if (!pet) return;
    let x = 0, y = 0;
    if (ev) { const r = pet.getBoundingClientRect(), dx = ev.clientX - r.left - r.width / 2, dy = ev.clientY - r.top - r.height * .4, n = Math.hypot(dx, dy) || 1, k = Math.min(1, n / 120) * 3.2; x = dx / n * k; y = dy / n * k; }
    pet.style.setProperty('--lx', `${x.toFixed(1)}px`); pet.style.setProperty('--ly', `${y.toFixed(1)}px`);
  }
  petRun() {
    const pet = this.$('#home-pet'); if (!pet) return;
    pet.dataset.run = '1'; pet.querySelector('.pet-say').textContent = this._petLine || T('All calm');
    clearTimeout(this._petT); this._petT = setTimeout(() => { delete pet.dataset.run; pet.querySelector('.pet-say').textContent = ''; }, 6000);
  }
  tick() {
    const now = new Date();
    const timeZone = this._hass?.config?.time_zone;
    if (this._planAt == null) this.$('.clock').textContent = this.clockText(now.getTime());
    if (!this.ui.event) this.$('.date').textContent = new Intl.DateTimeFormat(loc(),{weekday:'long',day:'numeric',month:'long',timeZone}).format(now);
  }

  hour() { return Number(new Intl.DateTimeFormat('en-GB',{hour:'numeric',hourCycle:'h23',timeZone:this._hass?.config?.time_zone}).format(new Date())); }

  greeting() {
    const h = this.hour();
    const word = T(h < 5 || h >= 23 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');
    const name = String(this.config?.name ?? this._hass?.user?.name ?? '').trim().split(/\s+/)[0];
    return name ? `${word}, ${name}` : word;
  }

  /* ---------- model: rooms from the config, or from HA areas ---------- */
  getModel() {
    if (this.model) return this.model;
    const hass = this._hass || {};
    const registry = hass.entities || {};
    const devices = hass.devices || {};
    const areas = new Map(Object.values(hass.areas || {}).filter(a=>a.area_id).map(a=>[a.area_id,{id:a.area_id,name:a.name || a.area_id,rows:[]}]));
    const unassigned = {id:'__unassigned',name:T('No room'),rows:[]};
    const byId = new Map();
    const rows = Object.values(hass.states || {}).map(entity => {
      const id = entity.entity_id;
      const domain = id.split('.')[0];
      const entry = registry[id];
      const room = areas.get(entry?.area_id || devices[entry?.device_id]?.area_id) || unassigned;
      const attrs = entity.attributes || {};
      const name = attrs.friendly_name || entry?.name || entry?.original_name || id;
      const row = {id,domain,state:entity.state,attrs,lu:entity.last_updated,room:room.id,roomName:room.name,name,search:fold(`${name} ${id} ${room.name} ${labels[domain] || domain}`)};
      room.rows.push(row);
      byId.set(id,row);
      return row;
    }).sort((a,b)=>collator.compare(a.name,b.name));

    // with no config of its own the card picks rooms, security and heating from HA areas
    this.auto = this.buildAuto(areas,registry,byId);
    const own = Array.isArray(this.config?.rooms);
    const roomsCfg = own ? this.config.rooms : this.auto.rooms;
    const configured = roomsCfg.length ? roomsCfg.filter(r=>r && r.id && !r.link && !r.hidden) : null;
    let rooms;
    if (configured) {
      this.lightIds = new Set();
      rooms = configured.map(cfg => {
        const room = {id:String(cfg.id),name:cfg.name || cfg.id,cfg,rows:[]};
        const ids = new Set();
        const add = id => { if (typeof id === 'string' && /^[a-z_]+\.[^#\s]+$/.test(id)) ids.add(id); };
        for (const item of listOf(cfg.lights)) { add(item.entity); if (item.type !== 'fan') this.lightIds.add(item.entity); }
        for (const key of ['climate','media','sensors','cameras']) for (const item of listOf(cfg[key])) add(item.entity);
        for (const device of cfg.devices || []) for (const [key,value] of Object.entries(device)) {
          if (key === 'switches') listOf(value).forEach(item=>add(item.entity));
          else if (key === 'problems') listOf(value).forEach(item=>add(item.entity));
          else if (!deviceSkip.has(key)) add(value);
        }
        for (const id of ids) {
          const row = byId.get(id);
          if (!row) continue;
          room.rows.push(row);
          if (this.lightIds.has(id) || row.room === '__unassigned') { row.room = room.id; row.roomName = room.name; }
        }
        return room;
      });
    } else {
      this.lightIds = null;
      rooms = [...areas.values()].sort((a,b)=>collator.compare(a.name,b.name));
      if (unassigned.rows.length) rooms.push(unassigned);
    }
    this.model = {rows,rooms,byId,configured:Boolean(configured),roomsCfg:configured || [],autoRooms:!own};
    return this.model;
  }

  /* ---------- auto mode: config built from HA areas ---------- */
  buildAuto(areas,registry,byId) {
    const usable = row => { const e = registry[row.id]; return e && !e.entity_category && !e.hidden && !e.hidden_by && !e.disabled_by; };
    const short = (row,area) => {
      const name = String(row.name || row.id), a = fold(area || '');
      if (!a) return name;
      const f = fold(name);
      if (f.startsWith(a + ' ') || f.startsWith(a + ':') || f.startsWith(a + '-')) { const s = name.slice(area.length).replace(/^[\s:·\-–]+/,''); return s ? s.charAt(0).toUpperCase() + s.slice(1) : name; }
      return name;
    };
    const oid = row => row.id.split('.').slice(1).join('.');
    const isLightName = row => { const t = fold(`${row.name} ${oid(row)}`); return /light|swiatl|oswietl|lamp|(^|[\s_.\-])led([\s_.\-]|$)|sufit|kinkiet|zarowk|bulb|ceiling|zyrandol/.test(t) && !/standby|status|indicator|wskaznik|kontrolk|do not disturb|child lock/.test(t); };
    const isFanName = row => /(^|[\s_.])fan|wentyl/.test(fold(`${row.name} ${oid(row)}`));
    const SEC = {window:'window',door:'window',garage_door:'window',opening:'window',moisture:'leak',carbon_monoxide:'co',smoke:'co',gas:'co',motion:'motion',occupancy:'motion',presence:'motion'};
    const sec = {windows:[],leaks:[],co:[],motion:[],batteries:[]}, secDevices = new Set();
    const heat = [];
    const rooms = [];
    const isAC = row => (row.attrs.hvac_modes || []).some(m=>['cool','dry','fan_only'].includes(m));
    const list = [...areas.values()].sort((a,b)=>collator.compare(a.name,b.name));
    const temps = [], hums = [], cams = [];
    for (const area of list) {
      const cfg = {id:area.id,name:area.name,lights:[],climate:[],media:[],sensors:[],cameras:[]};
      for (const row of area.rows.filter(usable).sort((a,b)=>collator.compare(a.name,b.name))) {
        const item = {entity:row.id,name:short(row,area.name)};
        const dc = row.attrs.device_class;
        if (row.domain === 'light') cfg.lights.push(item);
        else if (row.domain === 'fan' && isFanName(row)) cfg.lights.push({...item,type:'fan'});
        else if (row.domain === 'fan' || row.domain === 'humidifier') (cfg.devices ||= []).push({type:/purif|oczysz|air|powietrz|core/.test(fold(`${row.name} ${row.id}`)) ? 'purifier' : 'fan',name:item.name,entity:row.id});
        else if (row.domain === 'switch' && isLightName(row)) cfg.lights.push(item);
        else if (row.domain === 'switch' && isFanName(row)) cfg.lights.push({...item,type:'fan'});
        else if (row.domain === 'climate') {
          cfg.climate.push(item);
          if ((row.attrs.hvac_modes || []).includes('heat') && !isAC(row)) heat.push({row,area});
        }
        else if (row.domain === 'media_player') cfg.media.push(item);
        else if (row.domain === 'camera') { cfg.cameras.push(item); cams.push({entity:row.id,name:item.name === area.name ? area.name : `${item.name} · ${area.name}`}); }
        else if (row.domain === 'binary_sensor' && SEC[dc]) {
          cfg.sensors.push({...item,type:SEC[dc]});
          const key = {window:'windows',leak:'leaks',co:'co',motion:'motion'}[SEC[dc]];
          sec[key].push({entity:row.id,name:`${item.name} · ${area.name}`});
          const dev = registry[row.id]?.device_id; if (dev) secDevices.add(dev);
        }
        else if (row.domain === 'sensor' && this.isRoomTemp(row)) temps.push(row);
        else if (row.domain === 'sensor' && dc === 'humidity' && available(row) && this.isRoomTemp({...row,attrs:{...row.attrs,device_class:'temperature'},state:'20'})) hums.push(row);
      }
      // room temperature: preferably from a sensor that also measures humidity (a real room sensor)
      const devOf = row => registry[row.id]?.device_id;
      const humDevs = new Set(hums.map(devOf).filter(Boolean));
      const t = temps.find(row=>humDevs.has(devOf(row))) || temps[0];
      if (t) cfg.temperature = t.id;
      else { const c = cfg.climate.map(x=>byId.get(x.entity)).find(row=>row?.attrs.current_temperature != null); if (c) cfg.temperature = c.id; }
      const h = hums.find(row=>t && devOf(row) === devOf(t)) || hums[0];
      if (h) cfg.humidity = h.id;
      temps.length = 0; hums.length = 0;
      for (const key of ['lights','climate','media','sensors','cameras']) if (!cfg[key].length) delete cfg[key];
      if (cfg.lights || cfg.climate || cfg.media || cfg.sensors || cfg.cameras || cfg.devices || cfg.temperature) rooms.push(cfg);
    }
    // security sensor batteries (often diagnostic entities, so no category filter)
    for (const row of byId.values()) {
      const e = registry[row.id];
      if (row.domain === 'sensor' && row.attrs.device_class === 'battery' && e?.device_id && secDevices.has(e.device_id) && !e.hidden && !e.disabled_by) sec.batteries.push({entity:row.id,name:row.name});
    }
    const alarm = [...byId.values()].find(row=>row.domain === 'alarm_control_panel' && usable(row));
    const anySec = sec.windows.length || sec.leaks.length || sec.co.length || sec.motion.length || cams.length || alarm;
    const security = anySec ? Object.fromEntries(Object.entries({...sec,cameras:cams,alarm:alarm?.id}).filter(([,v])=>Array.isArray(v) ? v.length : v)) : null;
    let heating = null;
    if (heat.length) {
      const floor = h => /podlog|floor|ufh/.test(fold(`${h.row.name} ${h.row.id}`));
      const thermo = h => /termostat|thermostat/.test(fold(`${h.row.name} ${h.row.id}`));
      // main thermostat: from the config, or one with an eco mode (e.g. Nest), or the first that isn't underfloor
      const boilerPlatforms = /^(nest|ecobee|honeywell|evohome|opentherm_gw|ebusd|vaillant|viessmann|bosch|nibe|plugwise|netatmo|tado|google|homematicip_cloud|sensibo)$/;
      const roomPlatforms = /^(versatile_thermostat|better_thermostat|generic_thermostat|dual_smart_thermostat)$/;
      const score = h => { const p = registry[h.row.id]?.platform || ''; return (h.row.id === this.config?.climate_entity ? 100 : 0) + (boilerPlatforms.test(p) ? 20 : 0) - (roomPlatforms.test(p) ? 10 : 0) - (floor(h) ? 30 : 0) + ((h.row.attrs.preset_modes || []).includes('eco') ? 2 : 0); };
      const pick = [...heat].sort((a,b)=>score(b) - score(a))[0];
      // one circuit per room: thermostat (or TRV), underfloor separately
      const byArea = new Map();
      for (const h of heat) { if (!byArea.has(h.area.id)) byArea.set(h.area.id,[]); byArea.get(h.area.id).push(h); }
      const hRooms = [...byArea.values()].map(list=>{
        const area = list[0].area, floors = list.filter(floor), others = list.filter(h=>!floor(h));
        const main = others.find(h=>h.row.id === pick.row.id) || others.find(thermo) || others[0] || floors[0];
        const fl = floors.find(h=>h !== main);
        const room = rooms.find(r=>r.id === area.id);
        return {name:area.name,climate:main.row.id,sub:short(main.row,area.name),...(fl ? {floor_climate:fl.row.id} : {}),...(room?.humidity ? {humidity:room.humidity} : {})};
      });
      heating = {source:pick.row.id,source_name:short(pick.row,pick.area.name),rooms:hRooms};
    }
    return {rooms,security_page:security,heating_page:heating};
  }

  // the config actually in use: your own or the auto-built one
  effective() {
    const m = this.getModel(), a = this.auto || {};
    const out = {rooms:m.roomsCfg};
    const sec = this.config?.security_page || this.config?.security || a.security_page;
    const heat = this.config?.heating_page || a.heating_page;
    if (sec) out.security_page = sec;
    if (heat) out.heating_page = heat;
    return out;
  }

  row(id) { return id ? this.getModel().byId.get(id) : undefined; }

  isLight(row) {
    if (this.config?.exclude_lights?.includes(row.id)) return false;
    if (this.lightIds) return this.lightIds.has(row.id);
    if (row.domain === 'light') return true;
    if (row.domain !== 'switch') return false;
    if (Array.isArray(this.config?.light_switches)) return this.config.light_switches.includes(row.id);
    return /light|oswietl|swiatl|lampa|lampka/.test(fold(`${row.name} ${row.id}`));
  }

  isRoomTemp(row) {
    if (row.domain !== 'sensor' || row.attrs.device_class !== 'temperature' || !available(row)) return false;
    if (this._hass?.entities?.[row.id]?.entity_category) return false;
    if (/battery|bateria|cpu|mcu|soc|process|nozzle|dysz|bed temp|stolu|floor temp|podlog|ema|slope|forecast|light|switch|plug|socket|fan|radiator|_in_|_out_|floor|ams|printer|drukark|chamber|komor|fridge|lodow|freezer|zamraz|oven|piekarn|water|woda|boiler|kociol|outdoor|zewn|outside/.test(row.search)) return false;
    const value = Number(row.state);
    return Number.isFinite(value) && value > -30 && value < 45;
  }

  // entity value: "sensor.x", "climate.y" (current_temperature) or "climate.y#attribute"
  reading(ref, attr = 'current_temperature') {
    if (!ref) return null;
    const [id,key] = String(ref).split('#');
    const row = this.row(id);
    if (!available(row)) return null;
    const value = key ? row.attrs[key] : row.domain === 'climate' ? row.attrs[attr] : row.state;
    return Number.isFinite(Number(value)) ? Number(value) : null;
  }

  roomTemp(room) {
    if (room.cfg) return this.reading(room.cfg.temperature);
    const climate = room.rows.find(row=>row.domain === 'climate' && available(row) && row.attrs.current_temperature != null);
    if (climate) return Number(climate.attrs.current_temperature);
    const temp = room.rows.find(row=>this.isRoomTemp(row));
    return temp ? Number(temp.state) : null;
  }

  roomLights(room) { return room.rows.filter(row=>this.isLight(row) && available(row)); }

  priceInPence(row) {
    const value = Number(row?.state);
    if (!Number.isFinite(value)) return null;
    return /gbp|£|eur|€/i.test(row.attrs.unit_of_measurement || '') ? value * 100 : value;
  }

  securityConfig() { return this.config?.security_page || this.config?.security || (this.getModel() && this.auto?.security_page) || null; }

  securityRows(rows) {
    const cfg = this.securityConfig();
    if (!cfg) return rows.filter(row=>['alarm_control_panel','lock','camera'].includes(row.domain) || securityClasses.has(row.attrs.device_class));
    const ids = new Set([cfg.alarm,...['windows','motion','leaks','co'].flatMap(key=>listOf(cfg[key]).map(item=>item.entity))].filter(Boolean));
    return [...ids].map(id=>this.row(id)).filter(Boolean);
  }

  stateText(row) {
    if (!row) return T('No entity');
    if ((row.domain === 'event' || row.domain === 'scene' || row.attrs.device_class === 'timestamp') && available(row) && !Number.isNaN(Date.parse(row.state))) return `${row.attrs.device_class === 'timestamp' && Date.parse(row.state) > Date.now() ? T('At') : T('Last')} ${this.time(Date.parse(row.state))}`;
    if (row.domain === 'binary_sensor' && row.state === 'on') {
      if (openingClasses.has(row.attrs.device_class)) return T('Open');
      if (criticalClasses.has(row.attrs.device_class)) return T('Detected');
      if (['motion','occupancy','presence'].includes(row.attrs.device_class)) return T('Presence detected');
      if (row.attrs.device_class === 'problem') return 'Problem';
    }
    if (row.domain === 'binary_sensor' && row.state === 'off') {
      if (securityClasses.has(row.attrs.device_class) || row.attrs.device_class === 'presence') return T(openingClasses.has(row.attrs.device_class) ? 'Closed' : 'Clear');
      if (row.attrs.device_class === 'problem') return 'OK';
    }
    if (row.domain === 'climate' && row.attrs.current_temperature != null) return `${format(row.attrs.current_temperature,this.tempUnit())} · ${stl(row.attrs.hvac_action || row.state)}`;
    if (row.domain === 'weather' && row.attrs.temperature != null) return `${format(toC(row.attrs.temperature,row.attrs.temperature_unit),tempU())} · ${stl(row.state)}`;
    if (row.domain === 'media_player' && available(row) && row.attrs.media_title) return `${stl(row.state)} · ${row.attrs.media_title}`;
    if (row.domain === 'light' && row.state === 'on' && row.attrs.brightness != null) return `${T('On')} · ${Math.round(row.attrs.brightness / 2.55)}%`;
    if (row.attrs.unit_of_measurement && available(row) && Number.isFinite(Number(row.state))) return /gbp|£|eur|€/i.test(row.attrs.unit_of_measurement) ? money(row) : format(row.state,row.attrs.unit_of_measurement);
    return stateLabels[row.state] ? stl(row.state) : row.state || T('No state');
  }

  tempUnit() { return this._hass?.config?.unit_system?.temperature || '°C'; }

  /* ---------- power: history + chart ---------- */
  trackPower(row) {
    if (this.powerId !== row.id) { this.powerId = row.id; this.powerLog = []; void this.loadPowerHistory(row.id); }
    const v = Number(row.state);
    if (!Number.isFinite(v)) return;
    const last = this.powerLog.at(-1);
    if (last && last.v === v && Date.now() - last.t < 60000) return;
    this.powerLog.push({t:Date.now(),v});
    if (this.powerLog.length > 120) this.powerLog.shift();
  }

  async loadPowerHistory(id) {
    if (!this._hass?.callWS) return;
    try {
      const res = await this._hass.callWS({type:'history/history_during_period',start_time:new Date(Date.now() - 3 * 3600e3).toISOString(),entity_ids:[id],minimal_response:true,no_attributes:true,significant_changes_only:false});
      const pts = (res?.[id] || []).map(p=>({t:(p.lu ?? p.lc) * 1000,v:Number(p.s)})).filter(p=>Number.isFinite(p.v) && Number.isFinite(p.t));
      if (this.powerId !== id || !pts.length) return;
      const step = Math.ceil(pts.length / 90);
      this.powerLog = [...pts.filter((_,i)=>i % step === 0),...this.powerLog].sort((a,b)=>a.t - b.t).slice(-120);
      this.queue();
    } catch {}
  }

  spark() {
    const log = this.powerLog;
    if (log.length < 3) return '';
    const vs = log.map(p=>p.v), min = Math.min(...vs), span = Math.max(...vs) - min || 1;
    const t0 = log[0].t, tspan = log.at(-1).t - t0 || 1;
    const d = log.map((p,i)=>`${i ? 'L' : 'M'}${((p.t - t0) / tspan * 100).toFixed(2)} ${(38 - (p.v - min) / span * 34).toFixed(2)}`).join('');
    return `<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--hot)" stop-opacity=".32"/><stop offset="1" stop-color="var(--hot)" stop-opacity="0"/></linearGradient></defs><path d="${d}L100 40L0 40Z" fill="url(#spark-fill)"/><path class="line" d="${d}"/></svg>`;
  }

  powerRow(rows) {
    const id = this.config?.power_entity || this.config?.energy_page?.power || this.config?.energy?.power;
    return this.row(id) || rows.find(row=>row.attrs.device_class === 'power' && /^(sensor\.)((house|home|mains|grid)_(power|active_power)|power_(house|home|mains|grid))$/.test(row.id) && available(row));
  }

  /* The price every screen shows is Hearth's own; a price named on the card only fills in when Hearth has none. */
  hearthPrice() { const row = this.hearth() ? this.row('sensor.hearth_import_rate') : null; return available(row) ? row : null; }
  /* ---------- "Now" cards ---------- */
  overview(rows,rooms) {
    const lights = rows.filter(row => this.isLight(row));
    const lightsOn = lights.filter(row=>row.state === 'on');
    const climate = rows.filter(row=>row.domain === 'climate' && available(row));
    const climateRow = climate.find(row=>row.id === this.config?.climate_entity) || climate[0];
    const energy = this.powerRow(rows);
    const priceId = this.config?.price_entity || this.config?.energy_page?.el_rate;
    const price = this.hearthPrice() || this.row(priceId) || rows.find(row=>row.domain === 'sensor' && available(row) && row.attrs.unit_of_measurement && /agile|tariff|taryfa|octopus.*(rate|price)/.test(row.search));
    const power = available(energy) ? format(energy.state,energy.attrs.unit_of_measurement || 'W') : '';
    const security = this.securityRows(rows);
    const urgent = security.filter(row=>(criticalClasses.has(row.attrs.device_class) && row.state === 'on') || row.state === 'triggered');
    const alarm = security.find(row=>row.domain === 'alarm_control_panel' && available(row));
    const openings = security.filter(row=>row.domain === 'binary_sensor' && openingClasses.has(row.attrs.device_class));
    const open = openings.filter(row=>row.state === 'on');
    const weather = rows.find(row=>row.id === this.config?.weather_entity && row.domain === 'weather' && available(row)) || rows.find(row=>row.domain === 'weather' && available(row));
    const heating = climate.some(row=>row.attrs.hvac_action === 'heating');
    const unit = this.tempUnit();
    const temperature = climateRow?.attrs.current_temperature;
    const powerUnit = energy?.attrs.unit_of_measurement || 'W';
    const watts = available(energy) && Number.isFinite(Number(energy.state)) ? Number(energy.state) * (/^kW$/i.test(powerUnit) ? 1000 : 1) : null;
    if (available(energy)) this.trackPower(energy);

    // orb mood: colour = room temperature, pace = power draw, alarm = red
    const temps = rooms.map(room=>this.roomTemp(room)).filter(Number.isFinite).map(t=>unit === '°F' ? (t - 32) * 5 / 9 : t);
    const avg = temps.length ? temps.reduce((a,b)=>a + b,0) / temps.length : 21;
    const h = this.hour();
    const mood = urgent.length ? 'alert' : (h >= 23 || h < 6) && !lightsOn.length ? 'night' : climateRow?.attrs.hvac_action === 'heating' || (watts ?? 0) > 1500 ? 'active' : 'calm';
    const chips = [];
    if (urgent.length) chips.push(['shield',T('Alarm detected')]);
    if (this.tabVisible('rooms') && lights.some(available)) chips.push(['light',`${lightsOn.length} ${T('on')}`]);
    const mainHeats = climateRow?.attrs.hvac_action === 'heating';
    const roomsCall = !mainHeats && climate.some(row=>row !== climateRow && (row.attrs.hvac_action === 'heating' || Number(row.attrs.valve_open_percent) > 0));
    if (this.tabVisible('climate') && temperature != null) chips.push(['thermo',`${format(temperature,unit)}${mainHeats ? ` · ${T('heating')}` : roomsCall ? ` · ${T('rooms calling for heat')}` : ''}`]);
    chips.push(...this.hearthChips());
    const f1c = this.f1Chip();
    if (f1c) chips.push(['flag',f1c]);
    const binNext = this.tabVisible('bins') ? this.binCollections()[0] : null;
    if (binNext && binNext.n <= 1) chips.push(['bin',T(binNext.n === 0 ? 'Today' : 'Tomorrow'),binNext.bins.map(b=>`<span class="ax-bin" style="--b:${b.col}" title="${escapeHTML(b.name || b.adj)}">${icon('bin')}</span>`).join('')]);
    const brief = [lights.some(available) && `${T('Lights')} · ${lightsOn.length} ${T('on')}`,mainHeats ? T('Heating is on') : roomsCall && T('Rooms calling for heat'),urgent.length && T('Alarm detected')].filter(Boolean).join(' / ');
    this.snapshot = {
      brief:brief || T('Devices and rooms'), weather:weather ? this.stateText(weather) : '', power, chips, mood,
      hue:mood === 'alert' ? 6 : Math.round(210 + Math.min(1,Math.max(0,(avg - 16) / 6)) * 175) % 360,
      tempo:mood === 'alert' ? 1.6 : watts == null ? 6.5 : Math.round(Math.max(2.2,Math.min(6.5,6.5 - watts / 700)) * 4) / 4,
      caption:T({alert:'Attention',night:'Home is resting',active:'Home is busy',calm:'All calm'}[mood]),
    };
    const vb = this.vibe();
    if (vb && mood !== 'alert') {
      Object.assign(this.snapshot, {
        persona: mood === 'night' ? 'night' : vb.persona, vibe: vb,
        hue: mood === 'night' ? this.snapshot.hue : Math.round(vb.score < 50 ? 10 + vb.score * .7 : vb.score < 85 ? 120 + (vb.score - 50) * 1.6 : 42),
        tempo: {thriving:2.4, happy:3.4, calm:5, tired:6.8, worried:3}[vb.persona] ?? this.snapshot.tempo,
        caption: mood === 'night' ? `${T('Home is resting')} · ${vb.score}` : `${vb.label} · ${vb.score}`,
      });
    }
    this.loadOrb(vb);
    const ai = this._orb;
    if (ai) this.snapshot.ai = ai;
    if (ai && mood !== 'alert' && mood !== 'night') Object.assign(this.snapshot, {persona: ai.mood, caption: ai.headline});

    const roomsOn = [...new Set(lightsOn.map(row=>row.roomName).filter(name=>name !== T('No room')))];
    const lightsBody = `<span class="value">${lights.some(available) ? `${lightsOn.length} ${T('on')}` : '—'}</span><small>${T('{n} in rooms',{n:plN(lights.length,'light','lights')})}</small>
      ${roomsOn.length ? `<div class="tags">${roomsOn.slice(0,4).map(name=>`<span class="tag">${escapeHTML(name)}</span>`).join('')}</div>` : ''}
      ${lightsOn.length ? `<button class="mini" data-act="all-off" ${this.pending.has('all-off') ? 'disabled' : ''}>${icon('power')}${T('Turn all off')}</button>` : ''}`;

    const pence = this.priceInPence(price);
    const cheap = this.config?.price_cheap ?? 15, dear = this.config?.price_expensive ?? 25;
    const priceLevel = pence != null && pence < cheap ? ['var(--good)',T('cheap')] : pence != null && pence < dear ? ['var(--warn)',T('average')] : ['var(--bad)',T('expensive')];
    const energyBody = `<span class="value">${escapeHTML(power || '—')}</span>${this.spark()}${this.hoenxRows()}${price && pence != null ? `<span class="price" style="color:${priceLevel[0]}"><i></i>${escapeHTML(format(pence,'c/kWh'))} · ${priceLevel[1]}</span>` : `<small>${escapeHTML(energy?.name || T('No power sensor'))}</small>`}`;

    const missing = security.filter(row=>!available(row));
    const openingsMissing = openings.filter(row=>!available(row)).length;
    const nameOf = row => this.labelFor(row);
    const securityNote = urgent.length ? urgent.map(nameOf).join(', ') : open.length ? `${T('Open')}: ${open.map(nameOf).join(', ')}`
      : !openings.length ? plN(security.length,'sensor','sensors') : T(!openingsMissing ? 'Windows closed' : openingsMissing < openings.length ? 'Other windows closed' : 'No window readings');
    const missingNote = missing.length ? `<small class="warn">${T('No reading')}: ${escapeHTML(missing.slice(0,3).map(nameOf).join(', '))}${missing.length > 3 ? ` ${T('and {n} more',{n:missing.length - 3})}` : ''}</small>` : '';
    const guard = this.row(this.securityConfig()?.guard);
    const guardName = guard && available(guard) ? this.securityConfig()?.guard_options?.[guard.state]?.name || guard.state : '';
    const securityValue = urgent.length ? 'Alarm!' : guardName || (alarm ? (alarmShort[alarm.state] ? T(alarmShort[alarm.state]) : this.stateText(alarm)) : security.length ? T('Security') : '—');
    const securityBody = `<span class="value">${escapeHTML(securityValue)}</span><small>${escapeHTML(securityNote)}</small>${missingNote}`;

    // tiles for tabs turned off (Settings → Menu tabs, or hidden_tabs) stay off the home screen too
    return [
      this.internetTile(true),
      ...this.agendaTiles(),
      this.tabVisible('rooms') && lights.length > 0 && this.card('lights',lightsOn.length > 0,lightsBody,drawing('light'),true),
      this.tabVisible('climate') && climateRow && this.card('climate',heating,this.climateBody(climateRow),'',false),
      this.tabVisible('energy') && this.card('energy',available(energy),energyBody,'',true,'hoenx'),
      this.tabVisible('security') && this.card('security',urgent.length > 0 || open.length > 0 || missing.length > 0,securityBody,drawing('shield'),true),
    ].filter(Boolean).join('');
  }

  // name from the config first, then friendly_name
  labelFor(row) {
    if (!row) return '';
    if (!this.nameMap) {
      this.nameMap = new Map();
      const put = list => listOf(list).forEach(item=>{ if (item.name && !this.nameMap.has(item.entity)) this.nameMap.set(item.entity,item.name); });
      for (const room of this.getModel().roomsCfg) for (const key of ['lights','climate','media','sensors','cameras']) put(room[key]);
      const sec = this.securityConfig() || {};
      for (const key of ['windows','motion','leaks','co','batteries']) put(sec[key]);
      put(this.config?.climate);
    }
    return this.nameMap.get(row.id) || row.name;
  }

  card(group,active,body,artwork,clickable,gearTile = '') {
    const {glyph} = groups[group], label = escapeHTML((gearTile && this.tcfg(gearTile).title) || T(groups[group].label));
    return `<article class="tile card${active ? ' active' : ''}"${clickable ? ` data-card="${group}"` : ''}><span class="label">${icon(glyph)}${label}</span>${gearTile ? this.gear(gearTile) : ''}<button class="arrow" data-group="${group}" aria-label="${T('Show')}: ${label}">${icon('arrow')}</button><div class="card-body">${body}</div>${artwork}</article>`;
  }

  climateBody(row) {
    if (!row) return `<span class="value">—</span><small>${T('No thermostat')}</small>`;
    const a = row.attrs, unit = this.tempUnit();
    const pending = this.targets.get(row.id);
    if (pending && (pending.value === a.temperature || Date.now() - pending.at > 8000)) this.targets.delete(row.id);
    const target = this.targets.get(row.id)?.value ?? a.temperature;
    const current = Number(a.current_temperature);
    const min = unit === '°F' ? 59 : 15, max = unit === '°F' ? 82 : 28;
    const f = v => Math.min(1,Math.max(0,(v - min) / (max - min)));
    const len = 2 * Math.PI * 48 * .75;
    const off = row.state === 'off' || target == null;
    const action = stateLabels[a.hvac_action] ? stl(a.hvac_action) : stl(row.state);
    const id = escapeHTML(row.id);
    return `<div class="climate-row">
      <button class="round" data-act="temp" data-step="-1" data-id="${id}" aria-label="${T('Lower temperature')}" ${off ? 'disabled' : ''}>−</button>
      <div class="dial"><svg viewBox="0 0 118 100" fill="none" stroke-linecap="round" aria-hidden="true">
        <defs><linearGradient id="dial-heat" x1="0" x2="1"><stop offset="0" stop-color="#7aa7e0"/><stop offset=".55" stop-color="#e9a56b"/><stop offset="1" stop-color="#e9643f"/></linearGradient></defs>
        <circle cx="59" cy="59" r="48" class="trk" stroke-width="8" stroke-dasharray="${len.toFixed(1)} 999" transform="rotate(135 59 59)"/>
        <circle cx="59" cy="59" r="48" class="val" stroke="url(#dial-heat)" stroke-width="8" stroke-dasharray="${len.toFixed(1)} 999" stroke-dashoffset="${(len * (1 - f(current))).toFixed(1)}" transform="rotate(135 59 59)"/>
        ${off ? '' : `<circle cx="107" cy="59" r="6" class="knob" style="transform:rotate(${(135 + f(target) * 270).toFixed(1)}deg)"/>`}
      </svg><div class="mid"><b>${format(current,'°')}</b><span>${off ? T('off') : `${T('target')} ${format(target,'°')}`}</span></div></div>
      <button class="round" data-act="temp" data-step="1" data-id="${id}" aria-label="${T('Raise temperature')}" ${off ? 'disabled' : ''}>+</button>
    </div><small>${escapeHTML(this.labelFor(row))} · ${escapeHTML(action)}</small>`;
  }

  presets(rows) {
    const configured = Array.isArray(this.config?.scenes) ? this.config.scenes.map(item=>typeof item === 'string' ? {entity:item} : item) : rows.filter(row=>row.domain === 'scene').slice(0,6).map(row=>({entity:row.id}));
    const list = configured.map(item=>{
      const row = this.row(item.entity);
      if (!row) return null;
      const name = item.name || row.name;
      return {id:row.id,name,glyph:item.icon || presetIcon(name),at:Date.parse(row.state) || 0};
    }).filter(Boolean);
    const recent = list.filter(item=>Date.now() - item.at < 4 * 3600e3).sort((a,b)=>b.at - a.at)[0];
    const active = this.lastPreset && Date.now() - this.lastPreset.at < 5000 ? this.lastPreset.id : recent?.id;
    return list.map(item=>`<button class="preset" data-act="scene" data-id="${escapeHTML(item.id)}" aria-pressed="${item.id === active}">${icon(item.glyph)}${escapeHTML(item.name)}</button>`).join('');
  }

  roomStatus(room) {
    const lights = this.roomLights(room);
    const on = lights.filter(row=>row.state === 'on').length;
    const temp = this.roomTemp(room);
    const status = [];
    if (lights.length) status.push(on ? plN(on,'light','lights') : T('All off'));
    if (temp != null) status.push(format(temp,this.tempUnit()));
    if (!status.length && room.cfg?.devices?.length) {
      const device = room.cfg.devices.find(d=>this.row(d.status)) || room.cfg.devices[0];
      const st = this.row(device.status);
      status.push(st ? `${device.name}: ${this.stateText(st)}` : device.name);
    }
    return {lights,on,text:status.join(' · ') || (room.cfg ? T('No devices') : plN(room.rows.length,'entity','entities'))};
  }

  roomTiles(rooms) {
    if (!rooms.length) return `<p class="empty">${T('No rooms. Add a “rooms” list to the card configuration.')}</p>`;
    return rooms.map(room=>{
      const {lights,on,text} = this.roomStatus(room);
      const note = room.cfg?.subtitle || '';
      const glyph = roomIcon(room.name);
      const ig = this.igniteAt?.id === room.id && on > 0 ? this.igniteAt : null;
      if (ig) this.igniteAt = null;
      const cls = `tile room${on ? ' active' : ''}${ig ? ' ignite' : ''}`;
      const style = ig ? ` style="--cx:${ig.x}px;--cy:${ig.y}px"` : '';
      const id = escapeHTML(room.id), name = escapeHTML(room.name);
      const inner = `<span class="label">${icon(glyph)}${name}</span><span><span class="value">${escapeHTML(text)}</span>${note ? `<span class="note">${escapeHTML(note)}</span>` : ''}</span>${drawing(glyph,true)}`;
      if (!lights.length) return `<button class="${cls}" data-room="${id}">${inner}<span class="arrow">${icon('arrow')}</span></button>`;
      return `<article class="${cls}"${style}><button class="room-hit" data-room="${id}" aria-label="${T('Open')}: ${name}"></button>${inner}<button class="bulb" data-act="room" data-id="${id}" aria-pressed="${on > 0}" aria-label="${T(on ? 'Turn off lights' : 'Turn on lights')}: ${name}" ${this.pending.has(`room:${room.id}`) ? 'disabled' : ''}>${icon('light')}</button></article>`;
    }).join('');
  }

  roomSignals(rooms) {
    const shown = rooms.slice(0,18);
    return shown.map((room,index)=>{
      const angle = (index / shown.length - .25) * Math.PI * 2;
      const active = room.rows.some(row=>this.isLight(row) && row.state === 'on');
      return `<circle class="room-signal${active ? ' active' : ''}" cx="${(180 + 153 * Math.cos(angle)).toFixed(1)}" cy="${(180 + 153 * Math.sin(angle)).toFixed(1)}" r="${active ? 4 : 2.8}"/>`;
    }).join('');
  }

  // does the tab have data in HA (hidden otherwise)
  tabAvailable(key) {
    switch (key) {
      case 'rooms': { const m = this.getModel(); return m.rooms.some(r=>r.id !== '__unassigned') || (this._hass && Object.keys(this._hass.states).some(id=>id.startsWith('light.'))); }
      case 'climate': return Boolean(this.config?.climate_entity || this.config?.climate || (this._hass && Object.keys(this._hass.states).some(id=>id.startsWith('climate.'))));
      case 'heating': return Boolean(this.heatCfg());
      case 'weather': return Boolean(this.weatherRow());
      case 'bins': return Boolean(this.binSource());
      case 'car': return Boolean(this._hass?.states[this.tcfg('car').odometer]);
      case 'battery': return Boolean(((this._hearthData || {}).care?.packs || []).some(p => p.configured));
      case 'sports': return Boolean(this._hearthData || this.row(this.f1E().next));
      case 'security': return Boolean(this.securityConfig());
      case 'energy': return Boolean(this.config?.energy_page || this.config?.energy || this.config?.power_entity);
      default: return true;
    }
  }
  // hidden tabs: `hidden_tabs` in the config is the default, and the toggles in Settings
  // save this device's choice in localStorage (like the theme); the card never writes the dashboard config
  tabPrefs() { try { return JSON.parse(localStorage.getItem('hearth-home:tabs') || '{}') || {}; } catch { return {}; } }
  hiddenTabs() {
    const base = Array.isArray(this.config?.hidden_tabs) ? this.config.hidden_tabs : [], prefs = this.tabPrefs();
    return Object.keys(tabNames).filter(key=>typeof prefs[key] === 'boolean' ? prefs[key] : base.includes(key));
  }
  toggleTab(key) {
    const prefs = this.tabPrefs();
    prefs[key] = !this.hiddenTabs().includes(key);
    try { localStorage.setItem('hearth-home:tabs',JSON.stringify(prefs)); } catch {}
    this.queue();
  }
  tabVisible(key) { return this.tabAvailable(key) && !this.hiddenTabs().includes(key); }

  render() {
    this.nameMap = null;
    const {rows,rooms} = this.getModel();
    const tabKey = this.ui.page === 'room' ? 'rooms' : this.ui.page;
    if (tabNames[tabKey] && !this.tabVisible(tabKey)) Object.assign(this.ui,{page:'home',area:''});
    const {page} = this.ui;
    this.theme = this.themeMode === 'auto' ? (this.darkQuery.matches ? 'dark' : 'light') : this.themeMode;
    this.root.dataset.theme = this.theme;
    this.look = LOOKS.some(l => l.id === this.lookPick) ? this.lookPick : (LOOKS.some(l => l.id === this.config?.look) ? this.config.look : 'liquid');
    this.root.dataset.look = this.look;
    this._studio?.setAttribute('data-theme', this.theme);
    this._studio?.setAttribute('data-look', this.look);
    { const mb = this.$('.ax-hamenu'); if (mb) mb.hidden = !(this.config?.embedded && this._narrow); }
    this.$('#brand').textContent = this.config?.title || 'Home';
    const online = Boolean(this._hass && this._hass.connected !== false);
    this.$('#connection').toggleAttribute('data-offline',!online);
    this.setHTML('#connection',`<span class="led"></span>${T(this.config?.demo ? 'Demo data' : online ? 'Connected to HA' : 'Offline')}`);
    this.setHTML('[data-act=theme] .mi',icon(this.theme === 'dark' ? 'sun' : 'moon'));
    this.setHTML('[data-act=theme] .ml',T(this.theme === 'dark' ? 'Light theme' : 'Dark theme'));
    const tab = page === 'room' ? 'rooms' : page;
    this.shadowRoot.querySelectorAll('.nav [data-go]').forEach(button=>button.dataset.go === tab ? button.setAttribute('aria-current','page') : button.removeAttribute('aria-current'));
    for (const section of ['home','rooms','room','climate','heating','weather','energy','security','bins','car','battery','sports','settings']) this.$(`#${section}`).hidden = section !== page;
    for (const key of Object.keys(tabNames)) this.$(`.nav [data-go=${key}]`).hidden = !this.tabVisible(key);
    { const cb = this.$('.nav [data-go=car]'); if (cb) cb.textContent = this.tcfg('charge').name || 'Car'; }
    const named = rooms.filter(room=>room.id !== '__unassigned');
    if (page === 'home') {
      this.setHTML('.overview',this.overview(rows,named));
      this.setHTML('#home-chores',this.choresHTML());
      this.setHTML('#home-week',this.hearth() ? this.hearthSolarWeek(this.hearth()) : '');
      const presets = this.presets(rows);
      this.$('#presets').hidden = !presets;
      this.setHTML('#presets',presets);
      this.$('#home-rooms-section').hidden = !this.tabVisible('rooms');
      if (this.tabVisible('rooms')) this.setHTML('#home-rooms',this.roomTiles(named.length ? named : rooms));
      this.setHTML('#ax-advice',this.hearthHome());
      this.orbMark();
      this.planShow();
      this.setHTML('#room-signals',this.roomSignals(named));
      this.$('#activity').hidden = this.events.length === 0;
      this.setHTML('.activity',this.events.slice(0,6).map((event,i)=>`<button data-index="${i}"><span class="led"></span><span class="entry">${escapeHTML(event.title)}</span><time>${escapeHTML(this.time(event.at))}</time></button>`).join(''));
      this.renderStage();
    } else {
      this.overview(rows,named); // refreshes the snapshot and power history
    }
    if (page === 'rooms') {
      const lightsOn = rows.filter(row=>this.isLight(row) && row.state === 'on').length;
      this.$('#rooms-intro').textContent = `${plN(named.length,'room','rooms')} · ${lightsOn ? T('{n} lights on',{n:lightsOn}) : T('all lights off')}`;
      this.setHTML('#all-rooms',this.roomTiles(rooms));
    }
    if (page === 'room') this.renderRoom(rooms);
    if (page === 'settings') this.renderSettings(named,rows);
    if (page === 'heating') { if (this.heatCfg()) this.renderHeating(); else this.navigate('climate'); }
    if (page === 'climate') this.renderClimate(named);
    if (page === 'energy') this.renderEnergy(rows);
    if (page === 'security') this.renderSecurity();
    if (page === 'weather') this.renderWeather();
    if (page === 'bins') this.renderBins();
    if (page === 'car') this.renderCar();
    if (page === 'battery') this.renderBattery();
    if (page === 'sports') this.renderSports();
    this.applyLayout(page);
    this.versionCheck();
    if (this.playEnter) { this.playEnter = false; this.playSectionEnter(page); }
    this.revealTab();
  }

  // keep the active tab visible in the scrolling bar (also after rotating the screen)
  revealTab() {
    const nav = this.$('.nav'), cur = nav?.querySelector('[aria-current=page]');
    if (!cur || nav.scrollWidth <= nav.clientWidth) return;
    const left = cur.offsetLeft - nav.scrollLeft, right = left + cur.offsetWidth;
    if (left < 8 || right > nav.clientWidth - 8) nav.scrollLeft = cur.offsetLeft - (nav.clientWidth - cur.offsetWidth) / 2;
  }

  time(at) { return new Intl.DateTimeFormat(loc(),{hour:'2-digit',minute:'2-digit',timeZone:this._hass?.config?.time_zone}).format(at); }

  /* House "vibe" 0–100 → the orb's personality. Each part scores 0..1; missing parts drop out. */
  vibe() {
    const h = this._hass; if (!h) return null;
    const S = h.states, c = this.tcfg('vibe',this.config?.vibe || {}), on = k => this.shown('vibe',k);
    const num = id => { const v = parseFloat(S[id]?.state); return isFinite(v) ? v : null; };
    const find = re => Object.keys(S).find(id => re.test(id) && num(id) != null);
    const clamp = v => Math.max(0, Math.min(1, v));
    const parts = [];
    const ess = num(c.ess), ev = num(c.ev);
    if (on('Batteries') && (ess != null || ev != null)) parts.push({k:'Batteries', w:30, v:clamp(((ess ?? ev) * 2 + (ev ?? ess)) / 300 * 1.15), t:`${this.tcfg('neoess').name || 'Battery'} ${ess != null ? Math.round(ess) + '%' : '—'} · ${this.tcfg('charge').name || 'EV'} ${ev != null ? Math.round(ev) + '%' : '—'}`});
    const fc = num(c.forecast), made = num(c.produced);
    if (on('Solar') && fc != null) parts.push({k:'Solar', w:20, v:clamp(fc / (c.good_solar_kwh || 45)), t:`${Math.round(made ?? 0)} of ${Math.round(fc)} kWh`});
    const w = this.weatherRow();
    if (w && on('Weather')) {
      const good = {sunny:1,'clear-night':1,partlycloudy:.75,cloudy:.5,windy:.5,'windy-variant':.45,fog:.4,rainy:.3,snowy:.3,'snowy-rainy':.25,pouring:.1,hail:.05,lightning:.05,'lightning-rainy':0,exceptional:0}[w.state] ?? .5;
      const t = Number(w.attrs.temperature), comfy = isFinite(t) ? clamp(1 - Math.max(0, Math.abs(t - 23) - 5) / 12) : 1;
      parts.push({k:'Weather', w:15, v:good * .7 + comfy * .3, t:`${T(weatherLabels[w.state] || w.state)}${isFinite(t) ? ` ${Math.round(t)}°` : ''}`});
    }
    const ic = this.tcfg('internet'), dl = num(ic.download ?? c.download), ping = num(ic.ping ?? c.ping), drop = num(ic.drop);
    const offline = ic.online && S[ic.online]?.state === 'off', blocked = ic.obstructed && S[ic.obstructed]?.state === 'on';
    if (on('Internet') && (dl != null || ic.online)) parts.push({k:'Internet', w:15,
      v: clamp((dl ?? (ic.good_mbps || 100)) / (ic.good_mbps || 100)) * (ping != null && ping > 60 ? .7 : 1) * (drop != null && drop > 2 ? .6 : 1) * (blocked ? .6 : 1),
      t: `${offline ? 'offline · ' : ''}${dl != null ? Math.round(dl) + ' Mbps' : 'online'}${ping != null ? ` · ${Math.round(ping)} ms` : ''}${blocked ? ' · obstructed' : ''}`});
    const ids = Object.keys(S).filter(id => /^(sensor|binary_sensor|switch|light|climate|camera)\./.test(id));
    const down = ids.filter(id => S[id].state === 'unavailable').length, issues = (this._hearthData?.health || []).length;
    if (on('Health') && ids.length) parts.push({k:'Health', w:20, v:clamp(1 - down / Math.max(ids.length * .08, 1)) * (issues ? Math.max(.3, 1 - issues * .25) : 1), t:`${down} offline${issues ? ` · ${issues} issue${issues > 1 ? 's' : ''}` : ''}`});
    if (!parts.length) return null;
    const tw = parts.reduce((a, p) => a + p.w, 0), score = Math.round(parts.reduce((a, p) => a + p.v * p.w, 0) / tw * 100);
    const persona = score >= 85 ? ['thriving','Thriving'] : score >= 70 ? ['happy','Happy'] : score >= 50 ? ['calm','All calm'] : score >= 30 ? ['tired','A bit tired'] : ['worried','Worried'];
    const best = [...parts].sort((a, b) => b.v - a.v)[0], worst = [...parts].sort((a, b) => a.v - b.v)[0];
    return {score, persona:persona[0], label:persona[1], parts, best, worst,
      why: worst.v < .5 ? `${worst.k} low · ${worst.t}` : `${best.k} · ${best.t}`};
  }
  renderStage() {
    const evt = this.ui.event;
    const stage = this.$('.stage');
    const awake = Boolean(evt);
    const s = this.snapshot;
    stage.dataset.awake = awake;
    stage.dataset.kind = evt?.kind || (awake ? 'status' : 'idle');
    stage.dataset.mood = s.mood;
    stage.dataset.persona = s.persona || '';
    this.petSync(stage, s);
    this.$('.orb').title = s.vibe ? `${s.vibe.label} ${s.vibe.score}/100\n${s.vibe.parts.map(p=>`${p.k}: ${Math.round(p.v * 100)} — ${p.t}`).join('\n')}` : '';
    const vc = this.$('.orb-caption'); if (vc) vc.dataset.why = s.vibe ? s.vibe.why : '';
    stage.style.setProperty('--orb-hue',s.hue);
    stage.style.setProperty('--orb-tempo',`${s.tempo}s`);
    this.$('.orb').setAttribute('aria-pressed',String(awake));
    this.$('.orb').setAttribute('aria-label',T(awake ? 'Close event preview' : 'Show event or home status'));
    this.$('.orb-caption').textContent = s.caption;
    this.$('.stage-copy').classList.toggle('is-event',awake);
    this.$('.stage-foot [data-act=close-event]').hidden = !awake;
    this.$('[data-act=power]').hidden = awake || !s.power;
    this.$('[data-act=power]').textContent = this.tcfg('hoenx').title || T('Power draw');
    this.$('.headline').textContent = evt?.livePower ? s.power || T('No reading') : evt?.title || this.greeting();
    const status = evt?.text || (this._hass?.connected === false ? T('No connection to Home Assistant') : '');
    const chips = s.chips.map(([glyph,text,html])=>html ? `<span class="state-chip ax-binchip">${escapeHTML(text)}${html}</span>` : `<span class="state-chip">${icon(glyph)}${escapeHTML(text)}</span>`).join('');
    this.setHTML('#summary',status ? escapeHTML(status) : chips || escapeHTML(s.ai ? s.ai.headline : s.vibe ? `${s.vibe.label} · ${s.vibe.why}` : s.brief));
    { const ring = this.planRing(); this.setHTML('#plan-ring', ring); delete stage.dataset.ring; stage.dataset.note = status ? '1' : ''; this.planShow(); }
    this.setHTML('#stage-weather',s.weather ? `${icon('weather')}${escapeHTML(s.weather)}` : '');
    { const box = this.$('#orb-wx'), w = this.weatherRow();
      if (box) {
        const night = this.isNight(), t = w?.attrs?.temperature, tx = t != null && Number.isFinite(Number(t)) ? format(Math.round(toC(t, w.attrs.temperature_unit)), '°') : '', key = w ? `${w.state}|${night ? 1 : 0}|${tx}` : '';
        if (box.dataset.k !== key) {
          box.dataset.k = key; box.hidden = !w;
          if (w) { const label = T(weatherLabels[w.state] || w.state); box.setAttribute('role', 'img'); box.setAttribute('aria-label', tx ? `${label}, ${tx}` : label); box.title = label; box.innerHTML = weatherIconSVG(w.state, night) + (tx ? `<b>${escapeHTML(tx)}</b>` : ''); } else box.innerHTML = '';
        }
      }
    }
    if (evt) this.$('.date').textContent = evt.at ? `${T('Event')} · ${this.time(evt.at)}` : T(evt.kind === 'energy' ? 'Energy · live' : 'Home status');
    const progress = this.$('.signal-progress');
    progress.hidden = !awake;
    if (evt !== this.visibleEvent) {
      progress.classList.remove('run');
      if (evt) { void progress.offsetWidth; progress.classList.add('run'); }
      this.visibleEvent = evt;
    }
    this.tick();
  }

  /* ---------- shared building blocks ---------- */
  block(title,glyph,body,head = '') {
    if (!body) return '';
    return `<section class="block"><div class="block-head"><h2>${icon(glyph)}${escapeHTML(T(title))}</h2>${head}</div>${body}</section>`;
  }

  entityTile(row,item = {},extra = '') {
    if (!row) return item.entity ? `<article class="entity" data-warn="true"><div class="entity-main"><span class="entity-icon">${icon('device')}</span><span class="entity-text"><span class="entity-name">${escapeHTML(item.name || item.entity)}</span><span class="entity-state">${T('Entity not found in HA')}</span></span></div></article>` : '';
    const id = escapeHTML(row.id);
    const label = escapeHTML(item.name || this.labelFor(row));
    const isOn = row.state === 'on' || row.state === 'playing' || ['heating','cooling'].includes(row.attrs.hvac_action);
    const canToggle = item.toggle !== false && toggleDomains.has(row.domain) && ['on','off'].includes(row.state);
    const dimmable = row.domain === 'light' && row.state === 'on' && row.attrs.brightness != null && !(row.attrs.supported_color_modes || []).every(mode=>mode === 'onoff');
    const warn = item.warn ?? (!available(row) || (row.domain === 'binary_sensor' && row.state === 'on' && (criticalClasses.has(row.attrs.device_class) || row.attrs.device_class === 'problem')));
    const off = !available(row), old = stale(row);
    const glyph = item.glyph || (item.type && sensorGlyph[item.type]) || glyphFor[row.domain];
    return `<article class="entity${dimmable ? ' has-dim' : ''}" data-on="${isOn}" data-warn="${Boolean(warn)}" data-off="${off}"><button class="entity-main" data-act="details" data-id="${id}" title="${id}">
      <span class="entity-icon">${icon(glyph)}</span><span class="entity-text"><span class="entity-name">${label}</span><span class="entity-state">${escapeHTML(item.state || this.stateText(row))}${old ? ` <span class="entity-stale">${T('stale')}</span>` : ''}</span></span></button>
      ${extra}${canToggle ? `<button class="toggle" data-act="toggle" data-id="${id}" aria-label="${T('Power')} · ${label}" aria-pressed="${row.state === 'on'}" ${this.pending.has(row.id) ? 'disabled' : ''}>${icon('power')}</button>` : ''}
      ${dimmable ? `<input class="dim" type="range" min="1" max="100" value="${Math.round(row.attrs.brightness / 2.55)}" data-id="${id}" aria-label="${T('Brightness')} · ${label}">` : ''}</article>`;
  }

  // preview refreshes every 30 s (the entity_picture token rotates itself); tap opens HA's live view
  cameraTile(item,note = '',alert = false) {
    const row = this.row(item.entity);
    if (!row) return this.entityTile(null,item);
    const name = escapeHTML(item.name || this.labelFor(row));
    const pic = available(row) && row.attrs.entity_picture ? `${row.attrs.entity_picture}${String(row.attrs.entity_picture).includes('?') ? '&' : '?'}t=${Math.floor(Date.now() / 30000)}` : '';
    const off = !available(row) || row.state === 'off';
    return `<button class="tile cam" data-act="details" data-id="${escapeHTML(row.id)}" data-alert="${alert}">${pic && !off ? `<img src="${escapeHTML(pic)}" alt="" loading="lazy" onerror="this.remove()">` : `<span class="cam-off">${icon('shield')}${escapeHTML(T(off ? 'Camera off' : 'No preview'))}</span>`}<span class="cam-label">${icon('shield')}${name}<small>${escapeHTML(note || (row.state === 'idle' ? '' : this.stateText(row)))}</small></span></button>`;
  }
  cams(items) { const html = items.map(item=>this.cameraTile(item)).join(''); return html ? `<div class="cams">${html}</div>` : ''; }

  grid(items,map) { const html = items.map(map).join(''); return html ? `<div class="entity-grid">${html}</div>` : ''; }

  /* ---------- room view ---------- */
  renderRoom(rooms) {
    const room = rooms.find(item=>item.id === this.ui.area);
    if (!room) { this.navigate('rooms'); return; }
    const cfg = room.cfg || {};
    const {lights,on} = this.roomStatus(room);
    const temp = this.roomTemp(room);
    const humidity = this.reading(cfg.humidity);
    const chips = [
      temp != null && ['thermo',format(temp,this.tempUnit())],
      humidity != null && ['water',`${format(humidity)}%`],
      lights.length && ['light',on ? T('{on} of {n} on',{on,n:lights.length}) : T('All off')],
    ].filter(Boolean).map(([g,t])=>`<span class="state-chip">${icon(g)}${escapeHTML(t)}</span>`).join('');
    this.setHTML('.room-banner',`<button class="quiet back" data-go="rooms">← ${T('Rooms')}</button><h1 class="page-title">${escapeHTML(room.name)}</h1><p>${escapeHTML(cfg.subtitle || '')}</p><div class="chips">${chips}</div>${drawing(roomIcon(room.name),true)}`);

    let body = '';
    if (room.cfg) {
      const lightItems = listOf(cfg.lights);
      const allBtn = lights.length ? `<button class="mini" data-act="room" data-id="${escapeHTML(room.id)}" aria-pressed="${on > 0}" ${this.pending.has(`room:${room.id}`) ? 'disabled' : ''}>${icon('power')}${T(on ? 'Turn all off' : 'Turn all on')}</button>` : '';
      body += this.block('Lights','light',this.grid(lightItems,item=>this.entityTile(this.row(item.entity),{...item,glyph:item.type === 'fan' ? 'fan' : 'light'})),allBtn);
      body += this.block('Climate','thermo',this.climateCards(listOf(cfg.climate)));
      body += this.block('Media','film',this.grid(listOf(cfg.media),item=>this.mediaTile(item)));
      body += this.block('Sensors','sensor',this.grid(listOf(cfg.sensors),item=>this.entityTile(this.row(item.entity),item)));
      body += this.block('Cameras','shield',this.cams(listOf(cfg.cameras)));
      const devices = (cfg.devices || []).map(device=>this.deviceCard(device)).join('');
      body += this.block('Devices','device',devices ? `<div class="cards">${devices}</div>` : '');
      if (!body) body = `<p class="empty">${T('This room has no devices assigned in the card configuration yet.')}</p>`;
    } else {
      // no-config mode: only the area's lights and climate, not thousands of diagnostic entities
      body += this.block('Lights','light',this.grid(lights,row=>this.entityTile(row)));
      body += this.block('Climate','thermo',this.climateCards(room.rows.filter(row=>row.domain === 'climate').map(row=>({entity:row.id}))));
      body += this.block('Cameras','shield',this.cams(room.rows.filter(row=>row.domain === 'camera').map(row=>({entity:row.id}))));
      if (!body) body = `<p class="empty">${T('Add a “rooms” list to the card configuration to choose this room’s devices.')}</p>`;
    }
    this.setHTML('#room-body',body);
    this.setHTML('.room-strip',rooms.filter(r=>r.id !== '__unassigned').map(r=>{
      const lit = r.rows.some(row=>this.isLight(row) && row.state === 'on');
      return `<button data-room="${escapeHTML(r.id)}" data-on="${lit}"${r.id === room.id ? ' aria-current="page"' : ''}>${icon(roomIcon(r.name))}${escapeHTML(r.name)}</button>`;
    }).join(''));
  }

  // tab tiles grow out of the sunken circle in turn; only on entry, not on every state change
  playSectionEnter(page) {
    const section = this.$(`#${page}`);
    if (!section || page === 'home') return;
    section.classList.remove('enter');
    void section.offsetWidth;
    [...section.querySelectorAll('.page-title, .intro, .heat-top, .block-head, .entity, .tile, .hour, .day, .bin-row')].forEach((el,i)=>el.style.setProperty('--i',Math.min(i,16)));
    section.classList.add('enter');
    clearTimeout(this.enterTimer);
    this.enterTimer = setTimeout(()=>section.classList.remove('enter'),2200);
  }

  climateCards(items) {
    const html = items.map(item=>{
      const row = this.row(item.entity);
      if (!row) return '';
      const heating = row.attrs.hvac_action === 'heating' || row.attrs.hvac_action === 'cooling';
      return `<article class="tile${heating ? ' active' : ''}"><span class="label">${icon('thermo')}${escapeHTML(item.name || this.labelFor(row))}</span><div class="card-body">${available(row) ? this.climateBody(row) : `<span class="value">—</span><small>${T('Unavailable')}</small>`}${item.note ? `<p class="note-line">${escapeHTML(item.note)}</p>` : ''}</div></article>`;
    }).join('');
    return html ? `<div class="cards">${html}</div>` : '';
  }

  mediaTile(item) {
    const row = this.row(item.entity);
    if (!row) return this.entityTile(null,item);
    const vol = this.row(item.volume_entity) || row;
    const id = escapeHTML(row.id), vid = escapeHTML(vol.id);
    const live = available(row) && !['off','standby'].includes(row.state);
    const extra = live ? `<span class="entity-extra">
        ${item.speaker || row.attrs.supported_features == null || row.attrs.supported_features & 1 ? `<button class="round" data-act="media" data-cmd="media_play_pause" data-id="${id}" aria-label="${T('Play / pause')}">${row.state === 'playing' ? '❚❚' : '▶'}</button>` : ''}
        <button class="round" data-act="media" data-cmd="volume_down" data-id="${vid}" aria-label="${T('Volume down')}">−</button><button class="round" data-act="media" data-cmd="volume_up" data-id="${vid}" aria-label="${T('Volume up')}">+</button></span>` : '';
    return this.entityTile(row,{...item,glyph:'film',toggle:false},extra);
  }

  deviceCard(device) {
    const status = this.row(device.status) || this.row(device.entity);
    const main = this.row(device.entity);
    const rowsHTML = Object.entries(device).filter(([key,value])=>!deviceSkip.has(key) && key !== 'status' && key !== 'entity' && !deviceActions[key] && typeof value === 'string').map(([key,id])=>{
      const row = this.row(id);
      if (!row || ['button','switch','light'].includes(row.domain)) return '';
      const text = row.domain === 'binary_sensor' ? T(row.state === 'on' ? (key === 'bin_full' ? 'Full' : key === 'water_full' ? 'Full' : 'Yes') : (key === 'bin_full' || key === 'water_full') ? 'OK' : 'Nie') : this.stateText(row);
      return `<div><span>${escapeHTML(deviceLabels[key] ? T(deviceLabels[key]) : key)}</span><b>${escapeHTML(text)}</b></div>`;
    }).join('');
    const problems = listOf(device.problems).map(item=>this.row(item.entity)).filter(row=>row?.state === 'on');
    const actions = [
      ...(main && toggleDomains.has(main.domain) ? [{key:'entity',row:main,name:T('Power')}] : []),
      ...Object.entries(device).filter(([key,value])=>deviceActions[key] && typeof value === 'string').map(([key,id])=>({key,row:this.row(id),name:T(deviceActions[key])})),
      ...listOf(device.switches).map(item=>({key:'switch',row:this.row(item.entity),name:item.name})),
    ].filter(a=>a.row).map(({row,name})=>{
      const id = escapeHTML(row.id);
      if (row.domain === 'button') return `<button class="mini" data-act="press" data-id="${id}" ${!available(row) || this.pending.has(row.id) ? 'disabled' : ''}>${icon('arrow')}${escapeHTML(name)}</button>`;
      if (toggleDomains.has(row.domain)) return `<button class="mini" data-act="toggle" data-id="${id}" aria-pressed="${row.state === 'on'}" ${!['on','off'].includes(row.state) || this.pending.has(row.id) ? 'disabled' : ''}>${icon('power')}${escapeHTML(name)}</button>`;
      return '';
    }).join('');
    const busy = status && available(status) && !/^(off|idle|standby|finished|zakonczony|gotowa|gotowy|ready|none|unknown)$/i.test(fold(status.state));
    const glyph = deviceGlyph[device.type] || 'device';
    return `<article class="tile${busy ? ' active' : ''}"><span class="label">${icon(glyph)}${escapeHTML(device.name || T('Device'))}</span>
      <div class="card-body"><span class="big-value">${escapeHTML(status ? this.stateText(status) : '—')}</span>${problems.length ? `<small class="warn">Problem: ${escapeHTML(problems.map(r=>this.labelFor(r)).join(', '))}</small>` : ''}
      ${rowsHTML ? `<div class="device-rows">${rowsHTML}</div>` : ''}${actions ? `<div class="device-actions">${actions}</div>` : ''}</div></article>`;
  }

  /* ---------- Climate tab ---------- */
  renderClimate(rooms) {
    const unit = this.tempUnit();
    const tiles = rooms.map(room=>{
      const temp = this.roomTemp(room);
      const humidity = this.reading(room.cfg?.humidity);
      if (temp == null && humidity == null) return '';
      const windows = listOf(room.cfg?.sensors).filter(item=>item.type === 'window').map(item=>this.row(item.entity)).filter(Boolean);
      const open = windows.filter(row=>row.state === 'on');
      const climates = listOf(room.cfg?.climate).map(item=>this.row(item.entity)).filter(available);
      const heating = climates.some(row=>row.attrs.hvac_action === 'heating');
      const note = [humidity != null && `${T('humidity')} ${format(humidity)}%`,heating && T('heating'),open.length && T('window open')].filter(Boolean).join(' · ');
      return `<button class="tile room${heating ? ' active' : ''}" data-room="${escapeHTML(room.id)}"><span class="label">${icon(roomIcon(room.name))}${escapeHTML(room.name)}</span><span><span class="value">${temp != null ? escapeHTML(format(temp,unit)) : '—'}</span>${note ? `<span class="note">${escapeHTML(note)}</span>` : ''}</span><span class="arrow">${icon('arrow')}</span></button>`;
    }).join('');
    const seen = new Set();
    const items = [...listOf(this.config?.climate),...rooms.flatMap(room=>listOf(room.cfg?.climate))].filter(item=>!seen.has(item.entity) && seen.add(item.entity));
    if (!items.length && !this.getModel().configured) this.getModel().rows.filter(row=>row.domain === 'climate').forEach(row=>items.push({entity:row.id}));
    const temps = rooms.map(room=>this.roomTemp(room)).filter(Number.isFinite);
    this.$('#climate-intro').textContent = temps.length ? T('Average {t} across {n}',{t:format(temps.reduce((a,b)=>a + b,0) / temps.length,unit),n:plN(temps.length,'room','rooms')}) : T('No temperature readings');
    const weather = this.getModel().rows.find(row=>row.domain === 'weather' && available(row) && (!this.config?.weather_entity || row.id === this.config.weather_entity));
    const head = weather ? `<span class="state-chip">${icon('weather')}${T('Outside')} · ${escapeHTML(this.stateText(weather))}</span>` : '';
    this.setHTML('#climate-body',this.block('Rooms','rooms',tiles ? `<div class="rooms">${tiles}</div>` : '',head) + this.block('Thermostats and air conditioning','thermo',this.climateCards(items)));
  }

  /* ---------- Energy tab ---------- */
  renderEnergy(rows) {
    const e = this.config?.energy_page || this.config?.energy || {};
    const r = key => this.row(e[key]);
    const energy = this.powerRow(rows);
    const price = this.hearthPrice() || r('el_rate') || this.row(this.config?.price_entity);
    const pence = this.priceInPence(price), next = this.priceInPence(r('el_next'));
    const tile = (glyph,label,value,lines,active = false,extra = '') => `<article class="tile${active ? ' active' : ''}"><span class="label">${icon(glyph)}${escapeHTML(T(label))}</span><div class="card-body"><span class="big-value">${escapeHTML(value)}</span>${extra}${lines.filter(Boolean).length ? `<div class="device-rows">${lines.filter(Boolean).map(([k,v])=>`<div><span>${escapeHTML(T(k))}</span><b>${escapeHTML(v)}</b></div>`).join('')}</div>` : ''}</div></article>`;
    const val = key => r(key) ? this.stateText(r(key)) : null;
    const cards = [
      energy && tile('bolt','Power now',available(energy) ? this.stateText(energy) : '—',[],available(energy),this.spark()),
      r('el_today') && tile('power','Electricity today',val('el_today'),[r('el_cost') && ['Cost',money(r('el_cost'))],r('el_yday_cost') && ['Yesterday',money(r('el_yday_cost'))],r('el_standing') && ['Standing charge',money(r('el_standing'))]]),
      price && tile('spark','Electricity price',pence != null ? format(pence,'c/kWh') : '—',[next != null && ['Next',format(next,'c/kWh')],r('cheap_heating') && ['Cheap heating',this.stateText(r('cheap_heating'))]]),
      r('gas_today_kwh') && tile('thermo','Gas today',val('gas_today_kwh'),[r('gas_today_m3') && ['Volume',val('gas_today_m3')],r('gas_cost') && ['Cost',money(r('gas_cost'))],r('gas_rate') && ['Rate',(()=>{ const p = this.priceInPence(r('gas_rate')); return p != null ? format(p,'c/kWh') : '—'; })()]]),
      r('water_yday') && tile('water','Water yesterday',val('water_yday'),[r('water_cost') && ['Water',money(r('water_cost'))],r('sewer_cost') && ['Sewerage',money(r('sewer_cost'))],r('water_reading') && ['Reading',val('water_reading')]]),
    ].filter(Boolean).join('');
    const devices = (e.devices || []).map(d=>{
      const today = this.row(d.today), power = this.row(d.power);
      if (!today && !power) return '';
      const row = today || power;
      return this.entityTile(row,{name:d.name,glyph:'bolt',toggle:false,state:[today && `${T('today')} ${this.stateText(today)}`,power && this.stateText(power)].filter(Boolean).join(' · ')});
    }).join('');
    const spike = this.hearth()?.household?.spike;
    this.$('#energy-intro').textContent = spike?.summary || '';
    const ax = this.hearthBlocks() + '<div id="ax-now-fallback"></div>';
    const body = ax || (this.block('Meters','bolt',cards ? `<div class="cards">${cards}</div>` : '') + this.block('Devices','device',devices ? `<div class="entity-grid">${devices}</div>` : ''));
    this.energyView();
    this.setHTML('#energy-alerts',this.hearth() ? this.hearthAlerts(this.hearth()) : '');
    this.setHTML('#energy-body',body || `<p class="empty">${T(this.config?.energy_page || this.config?.energy ? 'None of the entities in “energy_page” were found in Home Assistant.' : 'Add an “energy_page” section to the card configuration.')}</p>`);
    this.placeNow();
  }

  /* ---------- Security tab ---------- */
  renderSecurity() {
    const cfg = this.securityConfig() || {};
    const groupOf = key => listOf(cfg[key]).map(item=>({item,row:this.row(item.entity)}));
    const windows = groupOf('windows'), motion = groupOf('motion'), leaks = groupOf('leaks'), co = groupOf('co'), batteries = groupOf('batteries');
    const alerts = [...leaks,...co].filter(({row})=>row?.state === 'on');
    const open = windows.filter(({row})=>row?.state === 'on');
    const lowBattery = batteries.filter(({row})=>available(row) && Number(row.state) < (cfg.battery_low ?? 20));
    const panel = this.row(cfg.alarm), triggered = panel?.state === 'triggered';
    const offline = [...windows,...motion,...leaks,...co,...(cfg.alarm ? [{item:{entity:cfg.alarm},row:panel}] : [])].filter(({row})=>!available(row));
    const bad = triggered || alerts.length > 0;
    const names = list => list.map(({item,row})=>item.name || this.labelFor(row)).join(', ');
    const title = triggered ? `${T('Alarm!')} ${this.labelFor(panel)}${alerts.length ? ` · ${names(alerts)}` : ''}` : bad ? `${T('Attention')}: ${names(alerts)}`
      : open.length ? `${T('Open')}: ${names(open)}` : offline.length ? T('Incomplete data') : T('All good');
    const warn = !bad && (open.length > 0 || offline.length > 0);
    const sub = [offline.length && T('{n} without a reading',{n:offline.length}),lowBattery.length && plN(lowBattery.length,'low battery','low batteries')].filter(Boolean).join(' · ')
      || (bad || open.length ? '' : T('Sensors are working, no alarms'));
    let body = `<div class="status-banner" data-bad="${bad}" data-warn="${warn}">${icon('shield')}<div><b>${escapeHTML(title)}</b><span>${escapeHTML(sub)}</span></div></div>`;
    const guard = this.row(cfg.guard);
    if (guard) {
      const options = cfg.guard_options ? Object.keys(cfg.guard_options) : guard.attrs.options || [];
      const modes = options.map(option=>{
        const meta = cfg.guard_options?.[option] || {};
        return `<button class="preset" data-act="select" data-id="${escapeHTML(guard.id)}" data-option="${escapeHTML(option)}" aria-pressed="${guard.state === option}" ${this.pending.has(guard.id) ? 'disabled' : ''}>${icon(option === 'Disarmed' ? 'power' : 'shield')}<span>${escapeHTML(meta.name || option)}${meta.desc ? `<small>${escapeHTML(meta.desc)}</small>` : ''}</span></button>`;
      }).join('');
      body += this.block('Security mode','shield',`<div class="modes">${modes}</div>`);
    }
    const sensorGrid = list => this.grid(list,({item,row,type})=>this.entityTile(row,{...item,type}));
    const typed = (list,type) => list.map(x=>({...x,type}));
    body += this.block('Windows','door',sensorGrid(typed(windows,'window')));
    body += this.block('Leaks and CO','water',sensorGrid([...typed(leaks,'leak'),...typed(co,'co')]));
    body += this.block('Motion and presence','sensor',sensorGrid(typed(motion,'motion')));
    const cams = (cfg.cameras || []).map(cam=>{
      const states = [['ring','Doorbell'],['person','Person'],['motion','Motion']].map(([key,label])=>{ const row = this.row(cam[key]); return row?.state === 'on' ? T(label) : null; }).filter(Boolean);
      const enabled = this.row(cam.enabled);
      const note = states.length ? `${T('Detected')}: ${states.join(', ')}` : enabled?.state === 'off' ? T('Camera off') : '';
      if (this.row(cam.entity)) return this.cameraTile({entity:cam.entity,name:cam.name},note,states.length > 0);
      const row = this.row(cam.motion) || this.row(cam.person) || enabled;
      if (!row) return '';
      return this.entityTile(row,{name:cam.name,glyph:'shield',toggle:false,state:states.length ? `${T('Detected')}: ${states.join(', ')}` : T(enabled?.state === 'off' ? 'Camera off' : 'Quiet')});
    }).join('');
    body += this.block('Cameras','shield',cams ? `<div class="${(cfg.cameras || []).some(c=>this.row(c.entity)) ? 'cams' : 'entity-grid'}">${cams}</div>` : '');
    body += this.block('Sensor batteries','bolt',this.grid(batteries.sort((a,b)=>Number(a.row?.state ?? 999) - Number(b.row?.state ?? 999)),({item,row})=>this.entityTile(row,{...item,type:'battery',warn:!available(row) || Number(row?.state) < (cfg.battery_low ?? 20)})));
    if (!this.securityConfig()) body += `<p class="empty">${T('Add a “security_page” section to the card configuration.')}</p>`;
    this.setHTML('#security-body',body);
  }

  /* ---------- F1 tab (F1 Sensor integration; read only) ---------- */
  f1E() { return {...F1_DEF,...(this.config?.f1 || {})}; }
  f1Sessions(A) {
    const now = Date.now();
    const list = F1_SES.map(([k,n,g,dur])=>A[k] ? {k,n:T(n),g,t:Date.parse(A[k]),end:Date.parse(A[k]) + dur * 60e3} : null).filter(s=>s && !Number.isNaN(s.t)).sort((a,b)=>a.t - b.t);
    list.forEach(s=>{ s.st = now >= s.end ? 'done' : now >= s.t ? 'now' : 'todo'; });
    const nx = list.find(s=>s.st !== 'done');
    if (nx) nx.next = true;
    return list;
  }
  f1Live() { const s = this.row(this.f1E().status), v = available(s) ? String(s.state).toLowerCase() : ''; return {live:['live','suspended','started'].includes(v),pre:v === 'pre'}; }
  f1Track() { const s = this.row(this.f1E().track); if (!available(s)) return null; const tr = F1_TRACK[String(s.state).toUpperCase().replace(/\s+/g,'_')]; return tr ? [tr[0],T(tr[1]),T(tr[2])] : ['warn',s.state,T('track status')]; }
  f1Until(ms) { if (ms <= 0) return ''; const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5), m = Math.round(ms / 6e4); return d >= 1 ? T('in {x}',{x:plN(d,'day','days')}) : h >= 1 ? T('in {n} h',{n:h}) : T('in {n} min',{n:Math.max(1,m)}); }
  f1Day(t,long = false) { return new Date(t).toLocaleDateString(loc(),long ? {weekday:'long',day:'numeric',month:'long',timeZone:this._hass?.config?.time_zone} : {weekday:'short',day:'numeric',month:'short',timeZone:this._hass?.config?.time_zone}).replace(/\./g,''); }
  f1SessionName(s) { const k = F1_SNAME[String(s || '').toLowerCase()]; return k ? T(k) : s || T('Session'); }
  // short note for the home screen: in race week and live
  f1Chip() {
    { const p = this.tabPrefs().f1, off = this.config?.hidden_tabs; if (!this.row(this.f1E().next) || (typeof p === 'boolean' ? p : Array.isArray(off) ? off.includes('f1') : true)) return null; }
    const E = this.f1E(), nr = this.row(E.next), lv = this.f1Live(), wk = this.row(E.week);
    if (!nr || (!lv.live && !lv.pre && wk?.state !== 'on')) return null;
    if (lv.live) return `${T('Live')} · ${this.f1SessionName(this.row(E.session)?.state)}${this.f1Track() ? ` · ${this.f1Track()[1]}` : ''}`;
    const nx = this.f1Sessions(nr.attrs).find(s=>s.next);
    return `${String(nr.attrs.race_name || 'F1').replace(/ Grand Prix$/,' GP')}${nx ? ` · ${nx.st === 'now' ? T('{s} is on',{s:nx.n}) : `${nx.n} ${this.f1Until(nx.t - Date.now())}`}` : ''}`;
  }

  /* ---- Sports: followed teams first, then live, next and results ---- */
  spView() {
    if (!this._sp) { let v = {}; try { v = JSON.parse(localStorage.getItem('hearth-sports') || '{}') || {}; } catch (e) { /* private mode */ } this._sp = {v: SP_VIEWS.some(x => x[0] === v.v) ? v.v : 'you', c: String(v.c || '')}; }
    return this._sp;
  }
  spGo(v, c) {
    this._sp = {v, c};
    try { localStorage.setItem('hearth-sports', JSON.stringify(this._sp)); } catch (e) { /* private mode */ }
    this.queue();
  }
  loadSports() {
    const h = this._hass, live = (this._sports?.events || []).some(e => e.state === 'in');
    if (!h || this._spBusy || (this._spAt && Date.now() - this._spAt < (this._spErr ? 6e4 : live ? 6e4 : 3e5))) return;
    this._spBusy = true;
    h.callWS({type:'hearth/sports'}).then(d => { this._sports = d; this._spErr = ''; }).catch(e => { this._spErr = e.message || String(e); })
      .finally(() => { this._spBusy = false; this._spAt = Date.now(); if (this.ui.page === 'sports') this.renderSports(); });
  }
  loadTable(key) {
    const m = this._spTables || (this._spTables = {}), t = m[key];
    if (!this._hass || (t && (t.busy || Date.now() - t.at < (t.err ? 6e4 : 36e5)))) return;
    m[key] = {...t, busy: true, at: Date.now()};
    this._hass.callWS({type:'hearth/sports_table', key}).then(d => { m[key] = {rows: d.rows || [], at: Date.now()}; }).catch(() => { m[key] = {rows: t?.rows, err: true, at: Date.now()}; })
      .finally(() => { if (this.ui.page === 'sports') this.renderSports(); });
  }
  async setTeams(raw) {
    const list = String(raw).split(/[,;]/).map(v => v.trim()).filter(Boolean).slice(0, 20);
    try { await this._hass.callWS({type:'hearth/set_options', options: {sports_teams: list}}); this._spAt = 0; this._sports = null; this._spTables = {}; this.toast('Saved.'); }
    catch (e) { this.toast(e.message || String(e)); }
    this.renderSports();
  }
  spWhen(iso) {
    const t = Date.parse(iso), tz = this._hass?.config?.time_zone, key = x => new Intl.DateTimeFormat('en-CA', {timeZone: tz}).format(x);
    const gap = Math.round((Date.parse(key(t)) - Date.parse(key(Date.now()))) / 864e5);
    const day = gap === 0 ? 'Today' : gap === 1 ? 'Tomorrow' : gap === -1 ? 'Yesterday' : new Intl.DateTimeFormat(loc(), {weekday:'short', day:'numeric', month:'short', timeZone: tz}).format(t);
    return {day, time: this.time(t), gap};
  }
  spMatch(e) {
    const w = this.spWhen(e.start), live = e.state === 'in', logo = s => /^https:\/\//.test(s.logo || '') ? `<img src="${escapeHTML(s.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<i>${escapeHTML((s.name || '?').slice(0, 1))}</i>`;
    const top = live ? '<span class="sp-live"><i></i>Live</span>' : e.state === 'post' ? `<span>${escapeHTML(w.day)}</span>` : `<span><b>${escapeHTML(w.day)}</b> ${escapeHTML(w.time)}</span>`;
    const side = s => `<div class="sp-side${e.state === 'post' && !s.winner && e.sides.some(x => x.winner) ? ' lost' : ''}">${logo(s)}<b>${escapeHTML(s.name)}${s.mine ? '<em aria-label="Team you follow">★</em>' : ''}</b><strong>${escapeHTML(s.score || '')}</strong></div>`;
    const foot = [e.detail, e.note, e.venue].filter((x, i, a) => x && a.indexOf(x) === i);
    return `<article class="sp-m${live ? ' on' : ''}${e.mine ? ' mine' : ''}"><header><span class="sp-c">${escapeHTML(e.comp)}</span>${top}</header>${e.sides.map(side).join('')}${foot.length ? `<footer>${foot.map(x => `<span>${escapeHTML(x)}</span>`).join('')}</footer>` : ''}</article>`;
  }
  spGroups(list, limit = 12) {
    const block = (title, rows, n) => rows.length ? `<section class="sp-g"><h2>${title}</h2><div class="sp-list">${rows.slice(0, n).map(e => this.spMatch(e)).join('')}</div>${rows.length > n ? `<p class="note-line">${rows.length - n} more not shown.</p>` : ''}</section>` : '';
    return block('Live now', list.filter(e => e.state === 'in'), 20) + block('Coming up', list.filter(e => e.state === 'pre'), limit) + block('Results', list.filter(e => e.state === 'post'), limit);
  }
  spTable(key, title) {
    this.loadTable(key);
    const t = (this._spTables || {})[key] || {}, rows = t.rows;
    if (!rows?.length) return `<section class="sp-g"><h2>${escapeHTML(title)}</h2><p class="empty">${t.err ? 'The table did not load. Trying again in a minute.' : rows ? 'No table yet.' : 'Loading…'}</p></section>`;
    const drawn = rows.some(r => r.drawn && r.drawn !== '0');
    return `<section class="sp-g"><h2>${escapeHTML(title)}</h2><div class="sp-tw"><table class="sp-t"><thead><tr><th>#</th><th>Team</th><th>P</th><th>W</th>${drawn ? '<th>D</th>' : ''}<th>L</th><th>${key === 'afl' ? '%' : 'GD'}</th><th>Pts</th></tr></thead><tbody>
      ${rows.slice(0, 40).map((r, i) => `<tr${r.mine ? ' class="mine"' : ''}${r.zone ? ` title="${escapeHTML(r.zone)}"` : ''}><td>${escapeHTML(r.rank || String(i + 1))}</td><td>${/^https:\/\//.test(r.logo || '') ? `<img src="${escapeHTML(r.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}${escapeHTML(r.name)}</td><td>${escapeHTML(r.played)}</td><td>${escapeHTML(r.won)}</td>${drawn ? `<td>${escapeHTML(r.drawn)}</td>` : ''}<td>${escapeHTML(r.lost)}</td><td>${escapeHTML(r.diff)}</td><td><b>${escapeHTML(r.points)}</b></td></tr>`).join('')}</tbody></table></div></section>`;
  }
  spRace(r) {
    if (!r) return '<p class="empty">No race weekend found.</p>';
    const rows = r.sessions.map(x => { const w = this.spWhen(x.start), past = Date.parse(x.start) < Date.now() && x.state !== 'in'; return `<div class="sp-side${past ? ' lost' : ''}"><b>${escapeHTML({Qual:'Qualifying',SS:'Sprint qualifying',SR:'Sprint'}[x.name] || x.name)}</b><strong>${x.state === 'in' ? 'Live' : `${escapeHTML(w.day)} ${escapeHTML(w.time)}`}</strong></div>`; }).join('');
    return `<section class="sp-g"><h2>${r.done ? 'Last race' : 'Next race'}</h2><div class="sp-list"><article class="sp-m"><header><span class="sp-c">Formula 1</span></header><h3>${escapeHTML(r.name)}</h3>${rows}</article></div></section>`;
  }
  /* What to watch: live and followed teams first, then finals and derbies the feed marks, soonest first. */
  spPicks(ev) {
    const now = Date.now(), soon = ev.filter(e => e.state === 'in' || (e.state === 'pre' && Date.parse(e.start) - now < 7 * 864e5));
    const val = e => (e.mine ? 50 : 0) + (e.state === 'in' ? 30 : 0) + (/\bfinal|semi|derby|\btest\b|knockout/i.test(e.note || '') ? 15 : 0) + (e.key === 'ucl' ? 10 : e.key === 'epl' ? 4 : 0) - Math.max(Date.parse(e.start) - now, 0) / 864e5 * 3;
    return [...soon].sort((a, b) => val(b) - val(a)).slice(0, 4);
  }
  renderSports() {
    this.loadSports();
    const sp = this.spView(), d = this._sports, race = !!this.row(this.f1E().next), f1 = sp.v === 'f1' && race;
    this.setHTML('.sp-views', SP_VIEWS.map(([k, l]) => `<button type="button" data-act="sp-view" data-v="${k}" aria-pressed="${sp.v === k}">${l}</button>`).join(''));
    this.$('#f1-wrap').hidden = !f1; this.$('#sports-body').hidden = f1;
    if (f1) { this.renderF1(); return; }
    if (!d) { this.setHTML('#sports-body', `<p class="empty">${this._spErr ? `Scores did not load: ${escapeHTML(this._spErr)}` : 'Loading scores…'}</p>`); return; }
    const all = d.events || [], of = k => all.filter(e => e.sport === k);
    let body = '';
    if (sp.v === 'you') {
      const picks = this.spPicks(all), ids = new Set(picks.map(e => e.id)), mine = all.filter(e => e.mine && !ids.has(e.id));
      body = (picks.length ? `<section class="sp-g"><h2>Worth watching</h2><div class="sp-list">${picks.map(e => this.spMatch(e)).join('')}</div></section>` : '')
        + (mine.length ? `<section class="sp-g"><h2>Your teams</h2><div class="sp-list">${mine.slice(0, 8).map(e => this.spMatch(e)).join('')}</div></section>` : '')
        + (all.some(e => e.mine) ? '' : `<p class="empty">No match for ${escapeHTML((d.teams || []).join(' or '))} in the next few days.</p>`)
        + (d.race && !d.race.done && Date.parse(d.race.start) - Date.now() < 14 * 864e5 ? this.spRace(d.race) : '')
        + `<section class="sp-g"><h2>Teams you follow</h2><label class="sp-f">Separate names with commas. Countries include their women’s and youth sides.<input class="sp-teams" value="${escapeHTML((d.teams || []).join(', '))}"></label></section>`;
    } else if (sp.v === 'football') {
      const cs = (d.comps || []).filter(c => c.sport === 'football'), cur = cs.find(c => c.key === sp.c);
      body = `<div class="sp-sub" role="group" aria-label="Competition">${[{key:'', name:'All'}, ...cs].map(c => `<button type="button" data-act="sp-view" data-v="football" data-c="${c.key}" aria-pressed="${(cur?.key || '') === c.key}">${escapeHTML(c.name)}</button>`).join('')}</div>`
        + (this.spGroups(cur ? of('football').filter(e => e.key === cur.key) : of('football')) || '<p class="empty">No matches in the next few days.</p>') + (cur ? this.spTable(cur.key, `${cur.name} table`) : '');
    } else if (sp.v === 'f1') body = this.spRace(d.race);
    else {
      body = this.spGroups(of(sp.v)) || `<p class="empty">${sp.v === 'cricket' ? `Nothing on for ${escapeHTML((d.teams || []).join(' or '))} right now.` : 'No matches listed right now.'}</p>`;
      if (sp.v === 'afl') body += this.spTable('afl', 'AFL ladder');
    }
    const at = Date.parse(d.at), foot = `<p class="sp-foot">Scores from ESPN${at ? ` · updated ${escapeHTML(this.time(at))}` : ''}${(d.failed || []).length ? ` · not answering: ${escapeHTML(d.failed.join(', '))}` : ''}</p>`;
    this.setHTML('#sports-body', body + foot);
  }
  renderF1() {
    const E = this.f1E(), nr = this.row(E.next), A = nr?.attrs || {}, S = this.f1Sessions(A), lv = this.f1Live(), spoil = this.row(E.nospoil)?.state === 'on';
    const num = x => { const v = parseFloat(x); return Number.isNaN(v) ? null : v; };
    const tile = (g,title,sub,body,cls = '') => `<article class="tile${cls ? ` ${cls}` : ''}"><span class="label">${icon(g)}${escapeHTML(T(title))}${sub ? `<small style="font-weight:400;color:var(--muted);margin-left:4px">${escapeHTML(T(sub))}</small>` : ''}</span><div class="card-body">${body}</div></article>`;
    const muted = x => `<p class="note-line">${escapeHTML(T(x))}</p>`;
    // pills at the top
    const season = this.row(E.season), wk = this.row(E.week), ds = this.row(E.drivers), L = ds?.attrs.driver_standings || [];
    const chip = (g,t) => `<span class="state-chip">${icon(g)}${escapeHTML(t)}</span>`;
    const pills = [];
    if (A.round) pills.push(chip('flag',`${T('Round')} ${A.round}${Array.isArray(season?.attrs.races) ? ` ${T('of')} ${season.attrs.races.length}` : ''}`));
    if (lv.live) pills.push(chip('bolt',`${T('Live')} · ${this.f1SessionName(this.row(E.session)?.state)}`));
    else if (wk?.state === 'on') pills.push(chip('spark',T('Race week')));
    else if (S[0]) { const d = Math.floor((S[0].t - Date.now()) / 864e5); pills.push(chip('clock',d <= 0 ? T('First practice is close') : T('First practice in {x}',{x:plN(d,'day','days')}))); }
    if (!spoil && L.length > 1) pills.push(chip('trophy',T('Leader {n} +{p} pts',{n:L[0].Driver?.familyName || L[0].Driver?.code || '',p:Math.round((num(L[0].points) || 0) - (num(L[1].points) || 0))})));
    this.setHTML('#f1-pills',pills.join(''));
    if (!nr) { this.setHTML('#f1-body',`<p class="empty">${T('The F1 Sensor integration was not found in Home Assistant.')}</p>`); return; }

    // top: countdown or live state
    let top;
    if (lv.live) {
      const tk = this.f1Track() || ['ok',T('No data'),T('waiting for track status')], col = {ok:'#3fcf7a',warn:'#ffae42',bad:'#ff5a4a'}[tk[0]];
      const lap = this.row(E.laps), tot = lap?.attrs.total_laps, rem = this.row(E.remain);
      const remTxt = available(rem) ? (/^\d+(\.\d+)?$/.test(rem.state) ? (s=>`${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s % 3600 / 60)).padStart(Math.floor(s / 3600) ? 2 : 1,'0')}:${String(s % 60).padStart(2,'0')}`)(Math.round(+rem.state)) : rem.state) : null;
      const tw = this.row(E.tw), twA = available(tw) ? tw.attrs : null, air = twA ? num(twA.air_temperature ?? twA.air_temp) : null, trk = twA ? num(twA.track_temperature ?? twA.track_temp) : null;
      const asList = x => Array.isArray(x) ? x : x && typeof x === 'object' ? Object.entries(x).map(([k,v])=>v && typeof v === 'object' ? {_k:k,...v} : null).filter(Boolean) : [];
      const D = new Map(asList(this.row(E.list)?.attrs.drivers).map(d=>[String(d.racing_number ?? d._k ?? '').trim(),d]));
      const rows = asList(this.row(E.positions)?.attrs.drivers).map(p=>{ const rn = String(p.racing_number ?? (String(p._k || '').match(/\d+/) || [''])[0]).trim(), d = D.get(rn) || {}; const pos = parseInt(p.current_position ?? p.position ?? d.position,10); const c = String(d.team_color || p.team_color || '').replace(/^#?/,'#');
        return {pos:Number.isNaN(pos) ? null : pos,tla:p.tla || d.tla || rn,name:d.last_name || d.full_name || '',team:d.team || d.team_name || '',col:/^#[0-9a-f]{6}$/i.test(c) ? c : '',gap:pos === 1 ? T('leader') : String(p.gap_to_leader ?? p.interval ?? '').replace('.','.')}; }).filter(r=>r.pos != null).sort((a,b)=>a.pos - b.pos);
      const rc = this.row(E.rc), msgs = available(rc) ? (Array.isArray(rc.attrs.history) && rc.attrs.history.length ? rc.attrs.history.slice(-4).reverse() : [{message:rc.attrs.message || rc.state,utc:rc.attrs.utc}]) : [];
      const led = this.row(E.led), tvRoom = this.getModel().roomsCfg.find(r=>listOf(r.media).length);
      top = `<div class="f1-grid">
        ${tile('flag','On track',A.race_name || '',`<div class="flag-ring" style="--fc:${col}"><svg viewBox="0 0 300 300"><circle class="r0" cx="150" cy="150" r="140"/><circle class="r1" cx="150" cy="150" r="118"/><circle class="r0" cx="150" cy="150" r="98"/></svg><div><small>${T('Track status')}</small><b>${escapeHTML(tk[1])}</b><small>${escapeHTML(tk[2])}</small></div></div>
          <div class="device-rows">${available(lap) ? `<div><span>${T('Lap')}</span><b>${escapeHTML(lap.state)}${tot ? ` / ${escapeHTML(tot)}` : ''}</b></div>` : ''}${remTxt ? `<div><span>${T('Remaining')}</span><b>${escapeHTML(remTxt)}</b></div>` : ''}${air != null ? `<div><span>${T('At the track')}</span><b>${format(air,'°C')}${trk != null ? ` · ${T('track')} ${format(trk,'°')}` : ''}</b></div>` : ''}</div>`,'active')}
        ${tile('trophy','Positions','',rows.length ? `<div class="std">${rows.slice(0,10).map(r=>`<div class="std-row"><span class="p">${r.pos}</span><span class="cd" style="--tc:${r.col || 'var(--hot)'}">${escapeHTML(r.tla)}</span><span class="n">${escapeHTML(r.name)}${r.team ? `<small>${escapeHTML(r.team)}</small>` : ''}</span><span class="pt">${escapeHTML(r.gap)}</span></div>`).join('')}</div>` : muted('Positions appear once the session starts.'))}
        ${tile('bell','Race control','',msgs.filter(m=>m?.message).length ? `<div class="rc">${msgs.filter(m=>m?.message).map(m=>`<div><time>${m.utc ? this.time(Date.parse(m.utc)) : ''}</time><span>${escapeHTML(m.message)}</span></div>`).join('')}</div>` : muted('No messages.'))}
        ${led || tvRoom ? tile('home','Home during the race','view only',`${led ? `<div class="f1-row"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45"><path d="${glyphs.light}"/></svg><div><b>${escapeHTML(led.attrs.friendly_name || T('F1 automation'))}</b><small>${T(led.state === 'on' ? 'automation on' : 'automation off')}</small></div></div>` : ''}${tvRoom ? `<button class="f1-row" data-room="${escapeHTML(tvRoom.id)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45"><path d="${glyphs.film}"/></svg><div><b>${escapeHTML(tvRoom.name)}</b><small>${T('open the TV room')}</small></div></button>` : ''}`) : ''}</div>`;
    } else {
      const rs = Date.parse(A.race_start), left = rs - Date.now(), nx = S.find(s=>s.next);
      const badge = lv.pre ? `${T('Session about to start')}${nx ? ` · ${nx.n}` : ''}` : wk?.state === 'on' && nx ? `${T('Race week')} · ${T(nx.st === 'now' ? 'now' : 'next')} ${nx.n}` : '';
      const cd = left > 0 ? `<div class="f1-cd" aria-label="${T('Until the race')}"><div><b>${Math.floor(left / 864e5)}</b><small>${(Math.floor(left / 864e5) === 1 ? 'day' : 'days')}</small></div><div><b>${Math.floor(left % 864e5 / 36e5)}</b><small>${Math.floor(left % 864e5 / 36e5) === 1 ? 'hr' : 'hrs'}</small></div><div><b>${Math.floor(left % 36e5 / 6e4)}</b><small>min</small></div></div>` : '';
      const sub = [Number.isNaN(rs) ? '' : T('Race {d} at {h}',{d:this.f1Day(rs,true),h:this.time(rs)}),num(A.scheduled_laps) ? T('{n} laps',{n:A.scheduled_laps}) : '',A.sprint_start ? T('sprint weekend') : ''].filter(Boolean).join(' · ');
      top = `<div class="f1-hero"><div class="f1-copy">${badge ? `<span class="f1-badge"><i></i>${escapeHTML(badge)}</span>` : ''}<span class="f1-eye">${A.country_flag_url ? `<img src="${escapeHTML(A.country_flag_url)}" alt="" onerror="this.remove()">` : ''}${T('Round')} ${escapeHTML(A.round || '—')} · ${escapeHTML(A.circuit_name || '')}</span>
        <span class="f1-name">${escapeHTML(A.race_name || T('Next race'))}</span><span class="f1-sub">${escapeHTML(sub)}</span>${cd}</div>${f1Scene()}</div>`;
    }
    // plan weekendu
    const plan = tile('clock','Weekend schedule','your time',S.length ? S.map(s=>{ const rel = s.st === 'now' ? T('now') : s.st === 'done' ? T('finished') : s.next ? this.f1Until(s.t - Date.now()) : '';
      return `<div class="f1-row ${s.st}${s.next ? ' next' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[s.g]}"/></svg><div><b>${escapeHTML(s.n)}</b><small>${escapeHTML(this.f1Day(s.t))}</small></div><div class="t">${escapeHTML(this.time(s.t))}${rel ? `<small>${escapeHTML(rel)}</small>` : ''}</div></div>`; }).join('') : muted('No session schedule.'));
    // last race
    const last = this.row(E.last), LA = last?.attrs || {}, R = Array.isArray(LA.results) ? LA.results : [];
    const where = `${(LA.circuit_country && country(LA.circuit_country)) || LA.race_name || ''}${LA.round ? ` · ${T('round')} ${LA.round}` : ''}`;
    const podium = !available(last) ? muted('No results.') : spoil ? muted('Results hidden: no-spoiler mode is on.')
      : `<div class="podium">${[[R[1],'p2'],[R[0],'p1'],[R[2],'p3']].map(([r,c])=>r ? `<div class="${c}"><b>${escapeHTML(r.driver?.code || '')}</b><small>${escapeHTML(r.constructor?.name || '')}</small><em>${escapeHTML(String(r.time || r.status || '').replace('.','.'))}</em><span class="step">${escapeHTML(r.position)}</span></div>` : '<div></div>').join('')}</div>`;
    // klasyfikacje
    const standings = kind => {
      const s = this.row(kind === 'd' ? E.drivers : E.teams), title = kind === 'd' ? 'Drivers' : 'Teams';
      if (!available(s)) return tile('trophy',title,'',muted('No standings.'));
      const list = (kind === 'd' ? s.attrs.driver_standings : s.attrs.constructor_standings) || [];
      const sub = s.attrs.round ? T('after {x}',{x:plN(+s.attrs.round,'round','rounds')}) : '';
      if (spoil) return tile('trophy',title,sub,muted('Standings hidden: no-spoiler mode is on.'));
      const max = num(list[0]?.points) || 1;
      return tile('trophy',title,sub,`<div class="std">${list.slice(0,5).map(r=>{ const pts = num(r.points) || 0, team = kind === 'd' ? r.Constructors?.[0] : r.Constructor;
        const code = kind === 'd' ? r.Driver?.code : F1_TEAM[team?.constructorId] || (team?.name || '').slice(0,3).toUpperCase();
        return `<div class="std-row"><span class="p">${escapeHTML(r.position)}</span><span class="cd" style="--tc:${F1_TEAM_COL[team?.constructorId] || 'var(--hot)'}">${escapeHTML(code || '')}</span><span class="n">${escapeHTML(kind === 'd' ? r.Driver?.familyName || '' : team?.name || '')}${kind === 'd' && team?.name ? `<small>${escapeHTML(team.name)}</small>` : ''}<span class="bar"><i style="width:${Math.max(2,pts / max * 100).toFixed(1)}%"></i></span></span><span class="pt">${escapeHTML(r.points)}</span></div>`; }).join('')}</div>`);
    };
    // o torze
    const facts = [];
    if (A.defending_winner?.driver_name) facts.push(`<div><small>${T('Defending winner')}</small><b>${escapeHTML(A.defending_winner.driver_name)}</b> · ${escapeHTML(A.defending_winner.constructor_name || '')}${A.defending_winner.grid ? `, ${T('started')} P${escapeHTML(A.defending_winner.grid)}` : ''}</div>`);
    if (Array.isArray(A.last_5_winners) && A.last_5_winners.length) facts.push(`<div><small>${T('Recent winners')}</small><span class="wins">${A.last_5_winners.map(w=>`<span>${escapeHTML(w.season)} ${escapeHTML(w.driver_code || '')}</span>`).join('')}</span></div>`);
    if (num(A.pole_to_win_conversion_last_5) != null) facts.push(`<div><small>${T('Pole position → win')}</small><b>${format(A.pole_to_win_conversion_last_5)}%</b> ${T('in recent races here')}</div>`);
    if (num(A.dnf_rate_last_5) != null) facts.push(`<div><small>${T('Did not finish')}</small><b>${format(A.dnf_rate_last_5)}%</b> ${T('of drivers in recent years')}</div>`);
    const held = num(A.races_held_here);
    const about = tile('flag','About the circuit',[A.circuit_locality,held ? plN(held,'race','races') : ''].filter(Boolean).join(' · '),`<div class="track-about">${A.circuit_outline_url ? `<img src="${escapeHTML(A.circuit_outline_url)}" alt="${T('Track outline')} ${escapeHTML(A.circuit_name || '')}" onerror="this.remove()">` : ''}<div class="facts">${facts.join('') || muted('No circuit data.')}</div></div>`,'wide');
    // race weather
    const fw = this.row(E.weather), FW = fw?.attrs || {}, rt = num(FW.race_temperature);
    const wmo = k => { k = +k; return k === 0 ? 'clear' : k <= 2 ? 'mostly clear' : k === 3 ? 'cloudy' : k === 45 || k === 48 ? 'fog' : k >= 51 && k <= 57 ? 'drizzle' : k >= 61 && k <= 67 ? 'rain' : k >= 71 && k <= 77 ? 'snow' : k >= 80 && k <= 82 ? 'showers' : k >= 95 ? 'thunderstorm' : ''; };
    const fwGlyph = +FW.race_weather_code >= 51 ? 'rain' : +FW.race_weather_code >= 2 ? 'weather' : 'sun';
    const wx = tile(fwGlyph,'Race weather',FW.circuit_locality || '',rt == null ? muted('The forecast appears closer to the race.') : `<span class="big-value">${format(rt,'°C')}</span><small>${escapeHTML([T(wmo(FW.race_weather_code)),FW.race_precipitation_probability != null ? `${T('rain')} ${format(FW.race_precipitation_probability)}%` : '',num(FW.race_wind_speed) != null ? `${T('wind')} ${format(toKmh(FW.race_wind_speed,'m/s'),'km/h')}` : ''].filter(Boolean).join(' · '))}</small>`);
    const rest = `<div class="f1-grid">${lv.live ? plan : ''}${tile('trophy','Last race',where,podium)}${standings('d')}${standings('t')}${wx}${about}</div>`;
    this.setHTML('#f1-body',`${top}<div class="block">${lv.live ? '' : `<div class="f1-grid">${plan}${tile('flag','At a glance',`${A.circuit_country ? country(A.circuit_country) : ''}`,`<div class="device-rows"><div><span>${T('Qualifying')}</span><b>${A.qualifying_start ? `${escapeHTML(this.f1Day(Date.parse(A.qualifying_start)))} ${escapeHTML(this.time(Date.parse(A.qualifying_start)))}` : '—'}</b></div><div><span>${T('Race')}</span><b>${A.race_start ? `${escapeHTML(this.f1Day(Date.parse(A.race_start)))} ${escapeHTML(this.time(Date.parse(A.race_start)))}` : '—'}</b></div><div><span>${T('Laps')}</span><b>${escapeHTML(A.scheduled_laps || '—')}</b></div><div><span>${T('No-spoiler mode')}</span><b>${T(spoil ? 'on' : 'off')}</b></div></div>`)}</div>`}</div><div class="block">${rest}</div>`);
  }

  /* ---------- Bins tab (Waste Collection Schedule) ---------- */
  binSource() {
    const B = this.config?.bins || {}, S = this._hass?.states || {}, R = this._hass?.entities || {};
    const wcs = id => R[id]?.platform === 'waste_collection_schedule' || /waste_collection_schedule/.test(id);
    const calendar = B.calendar || Object.keys(S).find(id=>id.startsWith('calendar.') && wcs(id)) || '';
    const sensor = B.sensor || (S['sensor.waste_collection_schedule_bin'] ? 'sensor.waste_collection_schedule_bin' : '');
    const manual = Array.isArray(B.schedule) ? B.schedule.filter(x=>x && typeof x === 'object') : [];
    return (calendar && S[calendar]) || (sensor && S[sensor]) || manual.length ? {calendar:S[calendar] ? calendar : '',sensor:S[sensor] ? sensor : '',manual} : null;
  }
  binKind(text) {
    const txt = String(text || '').trim(), src = this.binSource();
    const types = this.config?.bins?.types || BIN_PRESETS.find(([re])=>re.test(src?.calendar || ''))?.[1] || {};
    const k = BIN_KIND.find(([re])=>re.test(txt));
    if (k) return {key:k[1],adj:T(k[1]),name:T('{c} bin',{c:cap(T(k[1]))}),col:k[2],type:T(types[k[1]] || '')};
    const w = BIN_BY_NAME.find(([re])=>re.test(txt));
    return {key:txt.toLowerCase(),adj:txt,name:txt,col:w ? w[2] : '#8a8a8a',type:w ? T(w[1]) : ''};
  }
  binManual(item,i) {
    const text = String(item.color || item.colour || item.name || '');
    const kind = this.binKind(text), known = BIN_KIND.some(([re])=>re.test(text));
    const hex = /^#[0-9a-f]{3,8}$/i.test(String(item.color || '')) ? item.color : null;
    const named = item.name ? String(item.name) : null;
    return {key:`manual-${i}`,adj:known ? kind.adj : named || kind.adj,name:named || kind.name,col:hex || kind.col,type:item.type != null ? String(item.type) : kind.type};
  }
  dayKey(d) { return new Date(d).toLocaleDateString('en-CA',{timeZone:this._hass?.config?.time_zone}); }
  dayDiff(k) { const n = s => { const [y,m,d] = s.split('-').map(Number); return Date.UTC(y,m - 1,d) / 864e5; }; return n(k) - n(this.dayKey(Date.now())); }
  async loadBinCalendar() {
    const src = this.binSource();
    if (!src?.calendar || !this._hass?.callApi || this.binBusy || (this.binCal && this.binCalFor === src.calendar && Date.now() - this.binCalAt < 30 * 60e3)) return;
    this.binBusy = true;
    try {
      const a = new Date(); a.setHours(0,0,0,0);
      const b = new Date(a.getTime() + 70 * 864e5);
      this.binCal = await this._hass.callApi('GET',`calendars/${src.calendar}?start=${encodeURIComponent(a.toISOString())}&end=${encodeURIComponent(b.toISOString())}`);
      this.binCalFor = src.calendar;
    } catch { this.binCal = this.binCal || []; }
    this.binCalAt = Date.now();
    this.binBusy = false;
    this.queue();
  }
  binCollections() {
    const src = this.binSource();
    if (!src) return [];
    void this.loadBinCalendar();
    const by = {};
    const add = (k,txt) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return; String(txt).split(',').map(x=>x.trim()).filter(Boolean).forEach(t=>{ const b = this.binKind(t); (by[k] ||= {})[b.key] = b; }); };
    const s = this.row(src.sensor);
    if (s) Object.entries(s.attrs).forEach(([k,v])=>add(k,v));
    if (Array.isArray(this.binCal) && this.binCalFor === src.calendar) this.binCal.forEach(ev=>{ const st = ev.start?.date || ev.start?.dateTime; if (st) add(String(st).slice(0,10),ev.summary || ''); });
    // own schedule (bins.schedule): colour, kind, first collection and every N days, or a list of dates
    src.manual.forEach((item,i)=>{
      const b = this.binManual(item,i), days = [];
      const ymd = v => { const m = String(v ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Date.UTC(+m[1],+m[2] - 1,+m[3]) : null; };
      const key = t => new Date(t).toISOString().slice(0,10);
      const step = Math.round(Number(item.every) || Number(item.weeks) * 7 || 0);
      const first = ymd(item.start), today = ymd(this.dayKey(Date.now()));
      if (first != null && step > 0) {
        const skip = Math.max(0,Math.ceil((today - first) / 864e5 / step));
        for (let n = skip; days.length < 12; n++) { const t = first + n * step * 864e5; if (t - today > 70 * 864e5) break; days.push(key(t)); }
      }
      (Array.isArray(item.dates) ? item.dates : []).map(ymd).filter(t=>t != null).forEach(t=>days.push(key(t)));
      days.forEach(k=>{ (by[k] ||= {})[b.key] = b; });
    });
    return Object.keys(by).filter(k=>this.dayDiff(k) >= 0).sort().map(k=>({k,n:this.dayDiff(k),bins:Object.values(by[k])}));
  }
  binRel(n) { return n === 0 ? T('today') : n === 1 ? T('tomorrow') : T('in {n} days',{n}); }
  binDate(k,opts) { const [y,m,d] = k.split('-').map(Number); return new Date(Date.UTC(y,m - 1,d,12)).toLocaleDateString(loc(),{...opts,timeZone:'UTC'}); }
  binWhat(bins) { return bins.length > 1 ? cap(andList(bins.map(b=>b.adj))) : bins[0].name; }
  binDots(bins) { return `<span class="bin-dots">${bins.map(b=>`<span class="bin-dot" style="--bin:${b.col}">${icon('bin')}</span>`).join('')}</span>`; }

  /* Hearth's short note about waste, one a day, from the AI when there is one. */
  binsNote() {
    if (!this.hearth() || !this.shown('bins','Waste note')) return '';
    if (this._hass && !this._wasteBusy && (!this._wasteAt || Date.now() - this._wasteAt > 6 * 3600e3)) {
      this._wasteBusy = true;
      this._hass.callWS({type:'hearth/bins_note'}).then(d => { this._waste = d; }).catch(() => {})
        .finally(() => { this._wasteBusy = false; this._wasteAt = Date.now(); this.invalidate?.(); this.queue?.(); });
    }
    const w = this._waste;
    if (!w?.note) return '';
    return `<div class="bin-row bins-note"><span class="bins-orb"></span><div><b>Hearth on waste</b><p>${escapeHTML(w.note)}</p></div></div>`;
  }
  renderBins() {
    const src = this.binSource(), list = this.binCollections(), x = list[0];
    const sourceName = !src?.calendar && !src?.sensor ? T('Your own schedule') : String(this.row(src?.calendar)?.attrs.friendly_name || 'Waste Collection Schedule').replace(/^Waste Collection Schedule\s*/i,'') || 'Waste Collection Schedule';
    this.$('#bins-intro').textContent = x ? `${T('Next collection {r}',{r:this.binRel(x.n)})} · ${sourceName}` : sourceName;
    if (!x) { this.setHTML('#bins-body',`<p class="empty">${T(src?.calendar && (this.binBusy || !this.binCalAt) ? 'Loading the collection schedule…' : 'The calendar has no upcoming collections.')}</p>`); return; }
    const types = bins => cap(andList(bins.map(b=>b.type).filter(Boolean)));
    const [y,m,d] = x.k.split('-').map(Number);
    const eve = new Date(Date.UTC(y,m - 1,d - 1,12)).toLocaleDateString(loc(),{weekday:'long',timeZone:'UTC'});
    const tip = x.n === 0 ? T('Collection is today. The bins should already be out.') : x.n === 1 ? T('Put them out this evening.') : `Put them out on ${eve} evening.`;
    const next = `<article class="tile bins-next${x.n <= 1 ? ' active' : ''}"><div class="bin-art">${x.bins.map((b,i)=>binArt(b,i)).join('')}</div><div class="card-body">
      <span class="label">${icon('bin')}${T('What goes out next')} · ${escapeHTML(this.binRel(x.n))}</span>
      <span class="big-value">${escapeHTML(this.binWhat(x.bins))}</span>${types(x.bins) ? `<span class="bin-type">${escapeHTML(types(x.bins))}</span>` : ''}
      <small>${escapeHTML(cap(this.binDate(x.k,{weekday:'long',day:'numeric',month:'long'})))}</small><span class="bin-tip">${icon('clock')}${escapeHTML(tip)}</span></div></article>`;
    const kinds = {};
    list.forEach(d=>d.bins.forEach(b=>{ if (!kinds[b.key]) kinds[b.key] = {b,d}; }));
    const per = `<div class="bin-rows">${Object.values(kinds).map(({b,d})=>`<div class="bin-row${d.n <= 1 ? ' soon' : ''}">${this.binDots([b])}<div><b>${escapeHTML(b.name)}</b><small>${escapeHTML([b.type ? cap(b.type) : '',cap(this.binDate(d.k,{weekday:'long',day:'numeric',month:'long'}))].filter(Boolean).join(' · '))}</small></div><span class="when">${escapeHTML(this.binRel(d.n))}</span></div>`).join('')}</div>`;
    const later = list.slice(1,9);
    const upcoming = later.length ? `<div class="bin-rows">${later.map(d=>`<div class="bin-row"><span class="bin-date"><b>${escapeHTML(this.binDate(d.k,{day:'numeric'}))}</b><small>${escapeHTML(this.binDate(d.k,{month:'short'}).replace('.',''))}</small></span>${this.binDots(d.bins)}<div><b>${escapeHTML(this.binWhat(d.bins))}</b><small>${escapeHTML([types(d.bins),cap(this.binDate(d.k,{weekday:'long'})),this.binRel(d.n)].filter(Boolean).join(' · '))}</small></div></div>`).join('')}</div>` : `<p class="empty">${T('More dates will appear once the council publishes them.')}</p>`;
    this.setHTML('#bins-body',`${next}${this.block('Next date for each bin','bin',per.replace(/<\/div>$/, this.binsNote() + '</div>'))}${this.block('Upcoming collections','clock',upcoming)}<p class="note-line">${T('Source')}: ${escapeHTML(sourceName)}</p>`);
  }

  /* ---------- Weather tab ---------- */
  weatherRow() {
    const r = this.row(this.config?.weather_entity);
    return r?.domain === 'weather' ? r : this.getModel().rows.find(x=>x.domain === 'weather' && available(x));
  }
  isNight() {
    const sun = this.row('sun.sun');
    if (sun && available(sun)) return sun.state === 'below_horizon';
    const h = this.hour();
    return h < 7 || h >= 19;
  }
  subscribeForecast(w) {
    const conn = this._hass?.connection;
    if (!w || !conn?.subscribeMessage || this.fcFor === w.id) return;
    this.unsubscribeForecast();
    this.fcFor = w.id;
    this.forecast = {};
    const sf = Number(w.attrs.supported_features) || 0;
    this.fcUnsubs = [sf & 2 && 'hourly',sf & 1 && 'daily'].filter(Boolean).map(type=>
      Promise.resolve(conn.subscribeMessage(ev=>{ this.forecast[type] = ev?.forecast || []; this.queue(); },{type:'weather/subscribe_forecast',entity_id:w.id,forecast_type:type})).catch(()=>null));
  }
  unsubscribeForecast() {
    (this.fcUnsubs || []).forEach(p=>p.then(u=>{ if (typeof u === 'function') u(); }).catch(()=>{}));
    this.fcUnsubs = [];
    this.fcFor = null;
  }

  renderWeather() {
    const w = this.weatherRow();
    if (!w) { this.setHTML('#weather-body',`<p class="empty">${T('No weather entity in Home Assistant.')}</p>`); return; }
    this.subscribeForecast(w);
    const a = w.attrs, unit = a.temperature_unit || this.tempUnit(), night = this.isNight();
    const tz = this._hass?.config?.time_zone;
    const now = Date.now();
    const daily = this.forecast?.daily || [], hourly = (this.forecast?.hourly || []).filter(h=>Date.parse(h.datetime) + 3600e3 > now).slice(0,24);
    // met.no works out the main state differently from the hourly forecast; when this hour has rain and the state doesn't, the scene shows the forecast rain
    const wet = new Set(['rainy','pouring','snowy','snowy-rainy','hail','lightning','lightning-rainy']);
    const hourNow = hourly.find(h=>Date.parse(h.datetime) <= now);
    const fromHour = Boolean(hourNow && wet.has(hourNow.condition) && !wet.has(w.state));
    const base = fromHour ? hourNow.condition : w.state;
    const cond = base === 'sunny' && night ? 'clear-night' : base;
    const label = weatherLabels[cond] ? T(weatherLabels[cond]) : stl(cond);
    const today = daily[0];
    const deg = v => { const c = toC(v, a.temperature_unit); return c == null ? '—' : `${format(c)}°`; };
    const dir = Number.isFinite(Number(a.wind_bearing)) ? windDirs[Math.round(Number(a.wind_bearing) / 45) % 8] : '';
    const chip = (g,t) => `<span class="state-chip">${icon(g)}${escapeHTML(t)}</span>`;
    const date = new Intl.DateTimeFormat(loc(),{weekday:'long',day:'numeric',month:'long',timeZone:tz}).format(new Date());
    this.$('#weather-intro').textContent = `${label}, ${format(toC(a.temperature,a.temperature_unit),tempU())}${a.wind_speed != null ? ` · ${T('wind')} ${format(toKmh(a.wind_speed,a.wind_speed_unit),windU())}${dir ? ` ${T('from {d}',{d:dir})}` : ''}` : ''}`;
    const hero = `<div class="weather-hero" data-night="${night}"><div class="wx-copy"><span class="date">${escapeHTML(date)}</span><span class="wx-temp">${deg(a.temperature)}</span><span class="wx-cond">${escapeHTML(label)}</span>${fromHour ? `<small class="note-line">${escapeHTML(`${T('from the forecast for this hour')}${Number(hourNow.precipitation) > 0 ? ` · ${format(hourNow.precipitation,'mm')}` : ''}`)}</small>` : ''}
      <div class="chips">${today ? chip('thermo',`${deg(today.temperature)} / ${deg(today.templow)}`) : ''}${a.humidity != null ? chip('water',`${format(a.humidity)}%`) : ''}${a.wind_speed != null ? chip('wind',`${format(toKmh(a.wind_speed,a.wind_speed_unit),windU())}`) : ''}</div></div>
      ${weatherScene(cond,night,Number(a.temperature))}</div>`;
    const row = (k,v) => `<div><span>${escapeHTML(k)}</span><b>${escapeHTML(v)}</b></div>`;
    const tile = (g,title,value,rows,extra = '') => `<article class="tile"><span class="label">${icon(g)}${escapeHTML(T(title))}</span>${extra}<div class="card-body"><span class="big-value">${escapeHTML(value)}</span>${rows ? `<div class="device-rows">${rows}</div>` : ''}</div></article>`;
    const sun = this.row('sun.sun'), at = v => v && !Number.isNaN(Date.parse(v)) ? this.time(Date.parse(v)) : '—';
    const compass = Number.isFinite(Number(a.wind_bearing)) ? `<svg class="compass" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="22" fill="none" stroke="currentColor" stroke-width="1"/><path d="M26 6v4M26 42v4M6 26h4M42 26h4" stroke="currentColor" stroke-width="1"/><path class="needle" style="transform:rotate(${(Number(a.wind_bearing) + 180).toFixed(0)}deg)" d="M26 10l5 16h-10z"/></svg>` : '';
    const stats = `<div class="wx-stats">
      ${tile('wind','Wind',a.wind_speed != null ? format(toKmh(a.wind_speed,a.wind_speed_unit),windU()) : '—',dir ? row(T('Direction'),`${T('from {d}',{d:dir})} (${format(a.wind_bearing)}°)`) : '',compass)}
      ${tile('water','Humidity',a.humidity != null ? `${format(a.humidity)}%` : '—',a.dew_point != null ? row(T('Dew point'),deg(a.dew_point)) : '')}
      ${tile('sensor','Pressure',a.pressure != null ? format(a.pressure,a.pressure_unit || 'hPa') : '—',[a.cloud_coverage != null && row(T('Cloud cover'),`${format(a.cloud_coverage)}%`),a.uv_index != null && row(T('UV index'),format(a.uv_index)),a.visibility != null && row(T('Visibility'),format(a.visibility,a.visibility_unit || 'km'))].filter(Boolean).join(''))}
      ${tile(night ? 'moon' : 'sun','Sun',sun ? (night ? `${T('sunrise')} ${at(sun.attrs.next_rising)}` : `${T('sunset')} ${at(sun.attrs.next_setting)}`) : '—',sun ? row(T('Sunrise'),at(sun.attrs.next_rising)) + row(T('Sunset'),at(sun.attrs.next_setting)) : '')}</div>`;
    let hours = '';
    if (hourly.length) {
      const temps = hourly.map(h=>Number(h.temperature)), min = Math.min(...temps), span = (Math.max(...temps) - min) || 1, step = 84;
      const pts = temps.map((t,i)=>[i * step + 37,52 - (t - min) / span * 40]);
      const d = pts.map(([x,y],i)=>`${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
      const fmt = new Intl.DateTimeFormat(loc(),{hour:'2-digit',minute:'2-digit',timeZone:tz});
      hours = `<div class="hours"><div class="hours-track" style="width:${hourly.length * step - 10}px"><svg class="temp-curve" width="${hourly.length * step - 10}" viewBox="0 0 ${hourly.length * step - 10} 64"><path class="line" d="${d}"/>${pts.map(([x,y])=>`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6"/>`).join('')}</svg>
        <div class="hour-row">${hourly.map((h,i)=>`<div class="hour${i === 0 ? ' now' : ''}"><time>${i === 0 ? T('Now') : fmt.format(new Date(h.datetime))}</time>${icon(weatherGlyph[h.condition] || 'weather')}<b>${deg(h.temperature)}</b><small>${Number(h.precipitation) > 0 ? format(h.precipitation,'mm') : Number(h.precipitation_probability) > 0 ? `${format(h.precipitation_probability)}%` : ''}</small></div>`).join('')}</div></div></div>`;
    }
    let days = '';
    if (daily.length) {
      const list = daily.slice(0,7), lo = Math.min(...list.map(d=>Number(d.templow ?? d.temperature))), hi = Math.max(...list.map(d=>Number(d.temperature))), span = (hi - lo) || 1;
      const name = (d,i) => i === 0 ? T('Today') : i === 1 ? T('Tomorrow') : new Intl.DateTimeFormat(loc(),{weekday:'long',timeZone:tz}).format(new Date(d.datetime)).replace(/^./,ch=>ch.toUpperCase());
      days = `<div class="days">${list.map((d,i)=>{ const l = Number(d.templow ?? d.temperature), h = Number(d.temperature);
        return `<div class="day"><b>${escapeHTML(name(d,i))}</b>${icon(weatherGlyph[d.condition] || 'weather')}<span class="muted label-col">${escapeHTML(weatherLabels[d.condition] ? T(weatherLabels[d.condition]) : d.condition || '')}</span><span class="rain">${Number(d.precipitation) > 0 ? format(d.precipitation,'mm') : ''}</span><span class="lo">${deg(d.templow)}</span><span class="range"><i style="left:${((l - lo) / span * 100).toFixed(1)}%;right:${(100 - (h - lo) / span * 100).toFixed(1)}%"></i></span><b>${deg(d.temperature)}</b></div>`; }).join('')}</div>`;
    }
    const wait = `<p class="empty">${T('Waiting for the forecast from Home Assistant…')}</p>`;
    this.setHTML('#weather-body',`${hero}<div class="block">${stats}</div>${this.block('Next hours','clock',hours || wait)}${this.block('Next days','weather',days || wait)}<p class="note-line">${escapeHTML(a.attribution || '')}</p>`);
  }

  /* ---------- Heating tab (boiler, circuits, modes, run time) ---------- */
  heatCfg() { const p = this.config?.heating_page || (this.getModel() && this.auto?.heating_page); return p && p.source ? p : null; }
  heatRooms() { return Array.isArray(this.heatCfg()?.rooms) ? this.heatCfg().rooms : []; }
  heatBoilerId() { const p = this.heatCfg(); return p.boiler && this.row(p.boiler) ? p.boiler : p.source; }
  heatOnState(domain,state,attrs = {}) {
    if (['unknown','unavailable','',undefined,null].includes(state)) return false;
    if (domain === 'climate' || domain === 'water_heater') return attrs.hvac_action === 'heating';
    if (domain === 'sensor' || domain === 'number') { const n = Number(state); return Number.isFinite(n) ? n > 0 : /^(on|heating|burning|true)$/i.test(state); }
    return state === 'on';
  }
  heatOn() { const r = this.row(this.heatBoilerId()); return Boolean(r) && this.heatOnState(r.domain,r.state,r.attrs); }
  heatUnknown() { const r = this.row(this.heatBoilerId()); return !available(r); }
  heatRoomState(r) {
    const p = this.heatCfg(), row = this.row(r.climate), a = row?.attrs || {}, main = r.climate === p.source;
    const valve = a.valve_open_percent != null ? Number(a.valve_open_percent) : null;
    const wants = Boolean(row) && row.state !== 'off' && (main ? a.hvac_action === 'heating' : a.hvac_action === 'heating' || valve > 0);
    const boiler = this.heatOn(), flow = boiler && (main || wants), v = valve != null ? `${valve}% ` : '';
    const note = !available(row) ? T('offline') : row.state === 'off' ? T('off') : main ? T(boiler ? 'heating – boiler on' : 'temperature reached')
      : wants && boiler ? T('valve {v}open – heating',{v}) : wants ? T('valve {v}open – waiting for the boiler',{v}) : T('valve closed');
    return {row,main,wants,flow,note};
  }
  heatModesCfg() { const p = this.heatCfg(); return {comfort:{main:22,rooms:21,...p.comfort},eco:{main:18,rooms:18,...p.eco},boost:Number(p.boost) || 1}; }
  heatPresets(id) { return this.row(id)?.attrs.preset_modes || []; }
  heatModes() {
    const pr = this.heatPresets(this.heatCfg().source);
    return [['auto','Auto','clock'],['comfort','Comfort','sun'],['eco','Eco','moon'],['boost','Boost','fire']].filter(([k])=>k !== 'auto' || (pr.includes('none') && pr.includes('eco')));
  }
  heatCurrent() {
    const p = this.heatCfg(), M = this.heatModesCfg(), n = this.row(p.source);
    if (!n) return null;
    const near = (a,b) => Math.abs(Number(a) - Number(b)) < .05;
    const others = this.heatRooms().filter(r=>r.climate !== p.source).map(r=>this.row(r.climate)).filter(Boolean);
    const all = t => others.length && others.every(row=>near(row.attrs.temperature,t));
    const pr = this.heatPresets(p.source);
    const ecoMain = pr.includes('eco') ? n.attrs.preset_mode === 'eco' : near(n.attrs.temperature,M.eco.main);
    if (ecoMain && all(M.eco.rooms)) return 'eco';
    if (near(n.attrs.temperature,M.comfort.main) && all(M.comfort.rooms) && n.attrs.preset_mode !== 'eco') return 'comfort';
    if (pr.includes('none') && n.attrs.preset_mode !== 'eco') return 'auto';
    return null;
  }
  heatPlan(k) {
    const p = this.heatCfg(), M = this.heatModesCfg(), src = p.source, srcN = p.source_name || T('main thermostat');
    const others = this.heatRooms().filter(r=>r.climate !== src), pr = this.heatPresets(src);
    const none = pr.includes('none') ? [['set_preset_mode',{entity_id:src,preset_mode:'none'}]] : [];
    const set = (id,t) => ['set_temperature',{entity_id:id,temperature:t}];
    if (k === 'auto') return [T('Auto: {s} returns to its own schedule. Rooms unchanged.',{s:srcN}),none];
    if (k === 'comfort') return [T('Comfort: {s} {a}°, other rooms {b}°.',{s:srcN,a:M.comfort.main,b:M.comfort.rooms}),[...none,set(src,M.comfort.main),...others.map(r=>set(r.climate,M.comfort.rooms))]];
    if (k === 'eco') return [T('Eco: {s} economy, other rooms {b}°.',{s:srcN,b:M.eco.rooms}),[pr.includes('eco') ? ['set_preset_mode',{entity_id:src,preset_mode:'eco'}] : set(src,M.eco.main),...others.map(r=>set(r.climate,M.eco.rooms))]];
    return [T('Boost: all rooms +{b}° above their current target, no automatic return.',{b:M.boost}),[...none,...this.heatRooms().map(r=>{ const t = this.row(r.climate)?.attrs.temperature; return t != null ? set(r.climate,Math.round((Number(t) + M.boost) * 2) / 2) : null; }).filter(Boolean)]];
  }
  // a mode changes the thermostats only on the second tap
  async heatMode(k) {
    if (this.heatArm !== k) {
      this.heatArm = k;
      clearTimeout(this.heatArmTimer);
      this.heatArmTimer = setTimeout(()=>{ this.heatArm = null; this.queue(); },6000);
      return this.queue();
    }
    this.heatArm = null;
    clearTimeout(this.heatArmTimer);
    const [text,calls] = this.heatPlan(k);
    let ok = true;
    for (const [service,data] of calls) ok = await this.call(`heat:${k}`,'climate',service,data,'The thermostat rejected the change.') && ok;
    if (ok) this.toast(T('{m} set',{m:text.split(':')[0]}));
  }
  async heatHistory() {
    if (!this._hass?.callWS || Date.now() - (this.heatHistAt || 0) < 300000) return;
    this.heatHistAt = Date.now();
    const id = this.heatBoilerId(), domain = id.split('.')[0];
    const start = new Date(); start.setHours(0,0,0,0);
    try {
      const res = await this._hass.callWS({type:'history/history_during_period',start_time:start.toISOString(),entity_ids:[id],minimal_response:false,no_attributes:false,significant_changes_only:false});
      const list = res?.[id] || [];
      let ms = 0;
      list.forEach((p,i)=>{
        const t0 = Math.max(start.getTime(),(p.lu ?? p.lc) * 1000), t1 = i + 1 < list.length ? (list[i + 1].lu ?? list[i + 1].lc) * 1000 : Date.now();
        if (this.heatOnState(domain,p.s,p.a || {})) ms += Math.max(0,t1 - t0);
      });
      this.heatRunMs = list.length ? ms : null;
      this.queue();
    } catch { this.heatRunMs = null; }
  }

  renderHeating() {
    const unk = this.heatUnknown();
    const p = this.heatCfg(), on = this.heatOn(), src = this.row(p.source), sa = src?.attrs || {}, srcN = p.source_name || src?.name || T('Thermostat');
    void this.heatHistory();
    const unit = this.tempUnit();
    const weather = this.getModel().rows.find(row=>row.domain === 'weather' && available(row) && (!this.config?.weather_entity || row.id === this.config.weather_entity));
    const out = p.outdoor ? this.reading(p.outdoor) : weather ? Number(weather.attrs.temperature) : null;
    const mode = !src ? '—' : T(src.state === 'off' ? 'Off' : sa.preset_mode === 'eco' ? 'Eco' : 'Heating');
    const chip = (g,t) => `<span class="state-chip">${icon(g)}${escapeHTML(t)}</span>`;
    this.$('#heating-intro').textContent = [p.boiler_name,srcN].filter(Boolean).join(' · ') + ` · ${T('live system')}`;
    const rooms = this.heatRooms(), states = rooms.map(r=>this.heatRoomState(r)), open = states.filter(x=>x.flow).length;
    const row = (k,v) => `<div><span>${escapeHTML(k)}</span><b>${escapeHTML(v)}</b></div>`;
    const boiler = `<article class="tile boiler${on ? ' heating active' : ''}"><span class="label">${icon('fire')}${escapeHTML(p.boiler_name || T('Boiler'))}</span><div class="card-body">
      ${boilerArt}<span class="big-value">${T(unk ? 'No reading' : on ? 'Heating' : 'Standby')}</span>${p.boiler && this.row(p.boiler) ? '' : `<small>${escapeHTML(T('status from: {s}',{s:srcN}))}</small>`}
      <div class="device-rows">${row(srcN,`${src ? format(sa.current_temperature,'°') : '—'} → ${src && sa.temperature != null ? format(sa.temperature,'°') : '—'}`)}${row(T('Heat demand'),unk ? '—' : T(on ? 'YES – heating' : 'No – standby'))}${row(T('Active circuits'),`${open} / ${rooms.length}`)}${row(T('Rooms calling for heat'),`${states.filter(x=>x.wants).length} / ${rooms.length}`)}${(()=>{ const pump = this.row(p.pump); return pump ? row(T('Circulation pump'),available(pump) ? T(this.heatOnState(pump.domain,pump.state,pump.attrs) ? 'running' : 'stopped') : '—') : row(T('Circulation pump'),T(on ? 'running' : 'stopped')); })()}</div></div></article>`;
    const roomTiles = rooms.map((r,i)=>{
      const x = states[i], fl = this.row(r.floor_climate), flOn = Boolean(fl) && available(fl) && fl.state !== 'off';
      const ft = r.floor ? this.reading(r.floor) : fl?.attrs.current_temperature != null ? Number(fl.attrs.current_temperature) : null;
      const hum = this.reading(r.humidity) ?? (x.row?.attrs.current_humidity != null ? Number(x.row.attrs.current_humidity) : null);
      const sub = r.sub ?? (x.main ? p.source_name || T('main thermostat') : T('radiator'));
      return `<article class="tile heat-room${x.flow ? ' flow active' : ''}${x.wants && !x.flow ? ' wait' : ''}"><span class="label">${icon(roomIcon(r.name))}${escapeHTML(r.name)}<small>${escapeHTML(sub)}</small></span><div class="card-body">
        ${available(x.row) ? this.climateBody(x.row) : '<span class="value">—</span>'}
        <span class="heat-note">${escapeHTML(x.note)}${hum != null ? ` · ${T('humidity')} ${format(hum)}%` : ''}</span>
        ${ft != null || fl ? `<span class="floor${flOn ? ' on' : ''}">${icon('thermo')}${T('Floor heating')}${ft != null ? ` ${escapeHTML(format(ft,unit))}` : ''} · ${T(flOn ? 'on' : 'off')}</span>` : ''}</div></article>`;
    }).join('') || `<p class="empty">${T('Add rooms under “heating_page → rooms”.')}</p>`;
    const gasKwh = this.row(p.gas_kwh || this.config?.energy_page?.gas_today_kwh), gasCost = this.row(p.gas_cost || this.config?.energy_page?.gas_cost);
    const cur = this.heatCurrent();
    const modes = this.heatModes().map(([k,n,g])=>`<button class="preset${this.heatArm === k ? ' arm' : ''}" data-act="heat-mode" data-mode="${k}" aria-pressed="${cur === k}" ${this.pending.has(`heat:${k}`) ? 'disabled' : ''}>${icon(g)}${T(n)}</button>`).join('');
    const note = this.heatArm ? `${this.heatPlan(this.heatArm)[0]} ${T('Tap again to apply.')}` : T('A mode changes the thermostats only on the second tap.');
    const m = this.heatRunMs != null ? Math.round(this.heatRunMs / 60000) : null;
    const foot = `<div class="heat-foot">
      <article class="tile"><span class="label">${icon('fire')}${T('Gas today')}</span><div class="card-body"><span class="big-value">${gasKwh ? escapeHTML(this.stateText(gasKwh)) : '—'}</span>${gasCost ? `<small>${T('cost')} ${escapeHTML(money(gasCost))}</small>` : ''}</div></article>
      <article class="tile"><span class="label">${icon('thermo')}${T('Heating mode')}</span><div class="card-body"><div class="modes">${modes}</div><p class="note-line">${escapeHTML(note)}</p></div></article>
      <article class="tile"><span class="label">${icon('clock')}${T('Boiler runtime today')}</span><div class="card-body"><span class="big-value">${m == null ? '—' : `${Math.floor(m / 60)} h ${m % 60} min`}</span><small>${T(p.boiler && this.row(p.boiler) ? 'from the boiler' : 'from thermostat demand')}</small></div></article></div>`;
    const top = `<div class="heat-top">${chip('weather',`${T('Outside')} ${out != null && Number.isFinite(out) ? format(out,unit) : '—'}`)}${chip('thermo',`${T('System mode')}: ${mode}`)}${chip('fire',`${T('Boiler')}: ${T(unk ? 'no reading' : on ? 'heating' : 'standby')}`)}</div>`;
    this.setHTML('#heating-body',`${top}<div class="heat-grid">${boiler}<div class="heat-rooms">${roomTiles}</div></div>${foot}`);
  }

  /* ---------- Settings tab (the only way out to HA) ---------- */
  renderSettings(rooms,rows) {
    const user = this._hass?.user;
    const admin = Boolean(user?.is_admin);
    const online = Boolean(this._hass && this._hass.connected !== false);
    const lights = rows.filter(row=>this.isLight(row)).length;
    const devices = rooms.reduce((n,room)=>n + (room.cfg?.devices?.length || 0),0);
    const here = location.pathname;
    const mode = (key,label,glyph) => `<button class="preset" data-act="theme-mode" data-mode="${key}" aria-pressed="${this.themeMode === key}">${icon(glyph)}${T(label)}</button>`;
    const row = (k,v) => `<div><span>${escapeHTML(T(k))}</span><b>${escapeHTML(v)}</b></div>`;
    const tile = (glyph,title,body) => `<article class="tile"><span class="label">${icon(glyph)}${escapeHTML(T(title))}</span><div class="card-body">${body}</div></article>`;
    const looks = LOOKS.map(l => `<button class="preset look-pick" data-act="look" data-look="${l.id}" aria-pressed="${(this.look || 'liquid') === l.id}"><span class="look-sw" aria-hidden="true">${(this.theme === 'dark' ? l.sd : l.sw).map(c => `<i style="background:${c}"></i>`).join('')}</span>${escapeHTML(T(l.name))}<small>${escapeHTML(T(this.theme === 'dark' ? l.dark : l.light))}</small></button>`).join('');
    const screen = tile('sun','This screen',`<p class="note-line">Look and theme are remembered on this device. Other screens keep their own choice.</p><div class="modes">${mode('light','Light','sun')}${mode('dark','Dark','moon')}${mode('auto','System','spark')}</div><p class="note-line">${T('Look')}</p><div class="modes looks">${looks}</div><p class="note-line">${escapeHTML(T((LOOKS.find(l => l.id === (this.look || 'liquid')) || LOOKS[0]).note))}</p>`);
    const dash = tile('rooms','Dashboard',`<div class="device-rows">${row('Rooms',String(rooms.length))}${row('Lights',String(lights))}${row('Devices',String(devices))}</div>
      <p class="note-line">${T(admin ? 'Rooms and devices are set in the card configuration (the “rooms” list).' : 'Only an administrator can change the dashboard.')}</p>
      <div class="device-actions">${admin ? `<button class="mini" data-act="ha-nav" data-to="${escapeHTML(here)}?disable_km&edit=1">${icon('arrow')}${T('Edit dashboard')}</button>` : ''}<button class="mini" data-act="ha-nav" data-to="${escapeHTML(here)}?disable_km">${icon('arrow')}${T('Show HA menu')}</button></div>`);
    const ha = tile('settings','Home Assistant',`<div class="device-rows">${row('Account',`${user?.name || '—'} · ${T(admin ? 'administrator' : 'user')}`)}${row('Connection',T(online ? 'Connected' : 'Offline'))}${row('HA version',this._hass?.config?.version || '—')}</div>
      <p class="note-line">${T('Devices, integrations, users and other dashboards are managed in Home Assistant.')}</p>
      <div class="device-actions"><button class="mini" data-act="ha-nav" data-to="/config/dashboard">${icon('settings')}${T('Open Home Assistant settings')}</button></div>`);
    const hidden = this.hiddenTabs();
    const toggles = Object.entries(tabNames).map(([key,name])=>{
      const avail = this.tabAvailable(key), on = avail && !hidden.includes(key);
      return `<div class="f1-row${on ? '' : ' done'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[{rooms:'rooms',climate:'thermo',heating:'fire',weather:'weather',energy:'bolt',security:'shield',bins:'bin',car:'car',battery:'batt',sports:'trophy'}[key]]}"/></svg><div><b>${escapeHTML(T(name))}</b><small>${T(avail ? (on ? 'shown in the menu' : 'hidden') : 'no data in Home Assistant')}</small></div>
        <button class="toggle" data-act="tab-toggle" data-tab="${key}" aria-pressed="${on}" aria-label="${T(on ? 'Hide the {n} tab' : 'Show the {n} tab',{n:escapeHTML(T(name))})}" ${!avail ? 'disabled' : ''}>${icon('power')}</button></div>`;
    }).join('');
    const tabs = `<article class="tile wide-tile"><span class="label">${icon('rooms')}${T('Menu tabs')}</span><div class="card-body"><p class="note-line">${T('Choose which tabs are shown on this device. The browser remembers the choice, like the theme. To set it for every device, use <code>hidden_tabs</code> in the card configuration. Home and Settings are always shown.')}</p><div class="tab-toggles">${toggles}</div></div></article>`;
    // ready config: what the card shows now, as YAML to copy (the card never saves the dashboard itself)
    const eff = this.effective(), m = this.getModel();
    const yaml = `type: custom:hearth-home\n${toYaml(eff)}`;
    const autoParts = [m.autoRooms && T('rooms'), !this.config?.security_page && !this.config?.security && eff.security_page && T('security'), !this.config?.heating_page && eff.heating_page && T('heating')].filter(Boolean);
    const count = eff.rooms.reduce((n,r)=>n + ['lights','climate','media','sensors','cameras'].reduce((k,key)=>k + listOf(r[key]).length,0),0);
    const gen = `<article class="tile wide-tile"><span class="label">${icon('spark')}${T('Ready-made configuration')}</span><div class="card-body">
      <p class="note-line">${autoParts.length ? T('The card picked these from your Home Assistant areas: {parts} ({rooms}, {ents}). Copy the YAML and paste it in the dashboard editor (⋮ → Edit dashboard → ⋮ → Raw configuration editor) in place of this card, then rename things and add devices.',{parts:escapeHTML(andList(autoParts)),rooms:plN(eff.rooms.length,'room','rooms'),ents:plN(count,'entity','entities')}) : T('The dashboard uses your configuration. Below is what the card read from it.')}</p>
      <div class="device-actions"><button class="mini" data-act="gen-toggle" aria-pressed="${Boolean(this.showGen)}">${icon('arrow')}${T(this.showGen ? 'Hide YAML' : 'Show YAML')}</button><button class="mini" data-act="gen-copy">${icon('spark')}${T('Copy')}</button></div>
      ${this.showGen ? `<pre class="gen-yaml">${escapeHTML(yaml)}</pre>` : ''}</div></article>`;
    this.genYaml = yaml;
    this.setHTML('#settings-body',`<div class="cards">${screen}${dash}${ha}${tabs}${gen}</div>`);
  }

  async copyText(text) {
    try { await navigator.clipboard.writeText(text); this.toast(T('YAML copied to the clipboard')); }
    catch {
      // plain http: the clipboard may be blocked, so show the YAML to select
      this.showGen = true; this.queue();
      this.toast(T('The browser blocks the clipboard. Select the YAML below and copy it manually.'));
    }
  }

  // full navigation: kiosk-mode leaves HA's menu hidden after a navigation without reload,
  // and after a reload HA settings open with the normal sidebar
  haNav(path) {
    if (path) location.assign(path);
  }

  /* ---------- navigation ---------- */
  fromHash(initial = false) {
    const hash = decodeURIComponent(location.hash.replace(/^#/,''));
    const [head,sub] = hash.split('/');
    let page = pageOfHash[head] ?? (initial ? 'home' : null);
    if (page == null) return;
    let area = '';
    if (page === 'rooms' && sub) { page = 'room'; area = sub; }
    if (page === this.ui.page && area === this.ui.area) return;
    this.playEnter = true;
    Object.assign(this.ui,{page,area,event:null});
    if (!initial) this.render();
  }

  navigate(page,area = '') {
    this.resetTileLight();
    this.playEnter = true;
    Object.assign(this.ui,{page,area,event:null});
    clearTimeout(this.eventTimer);
    const hash = page === 'room' ? `#rooms/${encodeURIComponent(area)}` : pages[page] ? `#${pages[page]}` : '';
    if (location.hash !== hash) history.pushState(null,'',hash || location.pathname + location.search);
    this.render();
    this.scrollToCard();
  }

  // after a tab change show the top of the card, but not under Home Assistant's bar
  // (without kiosk-mode HA's bar is 56 px and covered the card menu, so the next tab couldn't be picked)
  scrollToCard() {
    const head = parseFloat(getComputedStyle(this).getPropertyValue('--header-height')) || 0;
    if (this.getBoundingClientRect().top >= head) return;
    this.root.style.scrollMarginTop = `${head}px`;
    this.root.scrollIntoView({block:'start',behavior:'instant'});
  }

  click(ev) {
    const g = ev.target.closest('[data-gear]');
    if (g) { ev.stopPropagation(); ev.preventDefault(); this.openSettings(g.dataset.gear); return; }
    const sum = ev.target.closest('.ax-al-sum > summary'); if (sum) { this._alOpen = !sum.parentElement.open; return; }
    const lsum = ev.target.closest('.ax-logic-d > summary'); if (lsum) { this._logicOpen = !lsum.parentElement.open; return; }
    const rsum = ev.target.closest('.ax-rules > summary'); if (rsum) { this._rulesOpen = !rsum.parentElement.open; return; }
    const button = ev.target.closest('button') || this.hitDuringEnter(ev);
    if (!button) {
      const card = ev.target.closest('[data-card]');
      if (card) this.openGroup(card.dataset.card);
      return;
    }
    const {go,room,group,index,act,id,step} = button.dataset;
    if (go) this.navigate(go);
    if (room) this.navigate('room',room);
    if (group) this.openGroup(group);
    if (index != null && this.events[index]) this.showEvent(this.events[index]);
    if (button.dataset.plan) { this.planAct(button); return; }
    if (button.hasAttribute('data-approve-plan')) { void this.approvePlan(button); return; }
    if (act === 'evt-pick') { const p = this._evPick || (this._evPick = {minutes:60,target:80}); p[button.dataset.k] = Number(button.dataset.v); this.renderCar(); return; }
    if (act && act.startsWith('pr-')) { void this.priceRulesAct(act, button); return; }
    if (act && act.startsWith('gd-')) { void this.guardAct(act, button); return; }
    if (act === 'evt-start' || act === 'evt-stop') { void this.evTimer(act === 'evt-start' ? 'start' : 'stop'); return; }
    if (act === 'sp-view') { this.spGo(button.dataset.v, button.dataset.c || ''); return; }
    if (act === 'care-ask') { void this.careAsk_(button.dataset.pack, !!((this._careAI || {})[button.dataset.pack] || {}).text); return; }
    if (act === 'setup') { this.openSetup(); return; }
    if (act === 'menu') { this.toggleMenu(); return; }
    if (act && act !== 'menu' && ['ambient','builder','hub','theme'].includes(act) && button.closest('.ax-menu')) this.toggleMenu(false);
    if (act === 'chore') { void this.choreTick(id, button.getAttribute('aria-pressed') !== 'true'); return; }
    if (act === 'ambient') { this.openAmbient(); return; }
    if (act === 'flow-reset') { void this.resetFlowOverrides(); return; }
    if (act === 'setup-check') { void this.setupCheck(); return; }
    if (act === 'setup-pick') { void this.setupPick(button.dataset.k, button.dataset.id); return; }
    if (act === 'ha-menu') { this.dispatchEvent(new Event('hass-toggle-menu', {bubbles: true, composed: true})); return; }
    if (button.dataset.eview) { this._eview = button.dataset.egroup ? (this._eview?.startsWith('devices/') ? this._eview : (this._lastDev || button.dataset.eview)) : button.dataset.eview; if (this._eview.startsWith('devices/')) this._lastDev = this._eview; try { localStorage.setItem('hearth-eview', this._eview); } catch (e) { /* private mode */ } this.energyView(); return; }
    if (act === 'hub') { this.openHub(); return; }
    if (act === 'reload') { this._reloaded = true; try { location.reload(true); } catch (e) { location.reload(); } return; }
    if (act === 'builder') { this.openBuilder(); return; }
    if (act === 'hist') { this._histDays = Number(button.dataset.step) || 7; this.render(); return; }
    if (act === 'unsnooze') { try { localStorage.removeItem('hearth-alert-snooze'); } catch (e) { /* storage blocked */ } this.queue(); return; }
    if (act === 'snooze') { try { const m = JSON.parse(localStorage.getItem('hearth-alert-snooze') || '{}'); m[button.dataset.id] = Date.now() + 4 * 3600e3; localStorage.setItem('hearth-alert-snooze', JSON.stringify(m)); } catch (e) { /* storage blocked: hide until reload */ this._snoozeMem = {...(this._snoozeMem || {}), [button.dataset.id]: 1}; button.closest('.ax-al')?.remove(); } this.invalidate?.(); this.render(); return; }
    if (act === 'look') {
      this.lookPick = LOOKS.some(l => l.id === button.dataset.look) ? button.dataset.look : 'liquid';
      try { localStorage.setItem('hearth-look',this.lookPick); } catch {}
      this.queue();
      return;
    }
    if (act === 'theme' || act === 'theme-mode') {
      this.themeMode = act === 'theme' ? (this.theme === 'dark' ? 'light' : 'dark') : button.dataset.mode;
      try { localStorage.setItem('hearth-home:theme',this.themeMode); } catch {}
      this.queue();
    }
    if (act === 'ha-nav') this.haNav(button.dataset.to);
    if (act === 'heat-mode') void this.heatMode(button.dataset.mode);
    if (act === 'gen-toggle') { this.showGen = !this.showGen; this.queue(); }
    if (act === 'gen-copy') void this.copyText(this.genYaml);
    if (act === 'tab-toggle') this.toggleTab(button.dataset.tab);
    if (act === 'orb-fix') { this.openMind(); return; }
    if (act === 'pet') { this.petRun(); return; }
    if (act === 'orb') {
      if (this.ui.event) { this.showEvent(null); return; }
      // the orb opens its AI mind: its AI read of the home, the vibe parts and an ask box (a fresh event still wins)
      const fresh0 = this.events[0] && Date.now() - (this.events[0].at || this.events[0].time || 0) < 15 * 60000;
      if (!fresh0 && this.hearth()) { this.openMind(); return; }
      const vb = this.vibe(), fresh = this.events[0] && Date.now() - (this.events[0].at || this.events[0].time || 0) < 15 * 60000 ? this.events[0] : null;
      if (fresh || !vb) { this.showEvent(fresh || this.events[0] || {title:T('Home status'),text:this.snapshot.brief,kind:'status'}); return; }
      const parts = vb.parts.map(p => `${p.k} ${Math.round(p.v * 100)}`).join(' · ');
      const note = vb.worst.v < .6 ? `Holding it back: ${vb.worst.k.toLowerCase()} — ${vb.worst.t}.` : `Best: ${vb.best.k.toLowerCase()} — ${vb.best.t}.`;
      this.showEvent({title:`${vb.label} · ${vb.score}/100`, text:`${parts}. ${note}`, kind:'status'});
    }
    if (act === 'power' && this.snapshot.power) this.showEvent({text:this.hoenxLine() || T('Current power draw of the house'),kind:'energy',livePower:true});
    if (act === 'close-event') this.showEvent(null);
    if (act === 'details') this.details(id);
    if (act === 'toggle') void this.toggle(id);
    if (act === 'room') void this.toggleRoom(id,ev);
    if (act === 'all-off') void this.allOff();
    if (act === 'temp') this.stepTemp(id,Number(step));
    if (act === 'scene') void this.activateScene(id);
    if (act === 'press') void this.call(id,'button','press',{entity_id:id},'The device rejected the command.');
    if (act === 'media') void this.call(`${id}:${button.dataset.cmd}`,'media_player',button.dataset.cmd,{entity_id:id},'The player rejected the command.');
    if (act === 'select') void this.call(id,'select','select_option',{entity_id:id,option:button.dataset.option},'Could not change the mode.');
  }

  // during the animation the tile is clipped (clip-path), so a click hits the background: find the button under the pointer
  hitDuringEnter(ev) {
    const section = ev.target.closest?.('.enter') || (ev.target.querySelector?.('.enter') ? ev.target : null);
    if (!section) return null;
    const {clientX:x,clientY:y} = ev;
    const hits = [...section.querySelectorAll('button:not([disabled])')].filter(b=>{ const r = b.getBoundingClientRect(); return r.width && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
    return hits.sort((a,b)=>{ const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); return A.width * A.height - B.width * B.height; })[0] || null;
  }

  openGroup(group) {
    const ha = {calendar:'/calendar', todo:'/todo'}[group];
    if (ha) { history.pushState(null,'',ha); window.dispatchEvent(new CustomEvent('location-changed',{detail:{replace:false}})); return; }
    this.navigate({weather:this.tabVisible('weather') ? 'weather' : 'home',lights:'rooms',climate:'climate',energy:'energy',security:'security',solar:'energy'}[group] || 'home');
  }

  details(id) {
    if (this.config?.demo) {
      const row = this.row(id);
      if (!row) return;
      this.$('.demo-dialog h2').textContent = row.name;
      this.$('.demo-dialog p').textContent = `${this.stateText(row)} · ${row.id}`;
      this.$('.demo-dialog').showModal();
      return;
    }
    this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:id},bubbles:true,composed:true}));
  }

  async call(key,domain,service,data,error) {
    this.pending.add(key);
    this.queue();
    try { await this._hass.callService(domain,service,data); return true; }
    catch { this.toast(T(error)); return false; }
    finally { this.pending.delete(key); this.queue(); }
  }

  async toggle(id) {
    const entity = this._hass?.states?.[id];
    const domain = id.split('.')[0];
    if (!toggleDomains.has(domain) || !['on','off'].includes(entity?.state) || this.pending.has(id)) return;
    await this.call(id,domain,entity.state === 'on' ? 'turn_off' : 'turn_on',{entity_id:id},'Home Assistant rejected the command.');
  }

  async dim(id,pct) {
    if (!id || !Number.isFinite(pct)) return;
    await this.call(id,'light','turn_on',{entity_id:id,brightness_pct:Math.max(1,Math.min(100,Math.round(pct)))},'Could not change the brightness.');
  }

  async toggleRoom(id,ev) {
    const room = this.getModel().rooms.find(item=>item.id === id);
    const key = `room:${id}`;
    if (!room || this.pending.has(key)) return;
    const lights = this.roomLights(room);
    if (!lights.length) return this.navigate('room',id);
    const turnOn = !lights.some(row=>row.state === 'on');
    const ids = (turnOn ? lights : lights.filter(row=>row.state === 'on')).map(row=>row.id);
    const tile = ev?.target.closest('.room');
    if (turnOn && tile) {
      const box = tile.getBoundingClientRect();
      this.igniteAt = {id,x:Math.round(ev.clientX - box.left),y:Math.round(ev.clientY - box.top)};
      setTimeout(()=>{ if (this.igniteAt?.id === id) this.igniteAt = null; },4000);
    }
    await this.call(key,'homeassistant',turnOn ? 'turn_on' : 'turn_off',{entity_id:ids},`${T(turnOn ? 'Could not turn on the lights' : 'Could not turn off the lights')}: ${room.name}.`);
  }

  async allOff() {
    const ids = this.getModel().rows.filter(row=>this.isLight(row) && row.state === 'on').map(row=>row.id);
    if (!ids.length || this.pending.has('all-off')) return;
    if (await this.call('all-off','homeassistant','turn_off',{entity_id:ids},'Could not turn off the lights.')) this.toast(T('Turned off {n}',{n:plN(ids.length,'light','lights')}));
  }

  stepTemp(id,dir) {
    const entity = this._hass?.states?.[id];
    if (!entity || !dir || ['off','unavailable','unknown'].includes(entity.state)) return;
    const a = entity.attributes || {};
    const step = a.target_temp_step || (this.tempUnit() === '°F' ? 1 : .5);
    const current = this.targets.get(id)?.value ?? a.temperature;
    if (current == null) return;
    const value = Math.min(a.max_temp ?? 35,Math.max(a.min_temp ?? 7,Math.round((Number(current) + dir * step) / step) * step));
    this.targets.set(id,{value,at:Date.now()});
    this.queue();
    // each thermostat has its own countdown: tapping two quickly doesn't lose the first setting
    this.tempTimers ||= new Map();
    clearTimeout(this.tempTimers.get(id));
    this.tempTimers.set(id,setTimeout(async ()=>{
      this.tempTimers.delete(id);
      if (!await this.call(`temp:${id}`,'climate','set_temperature',{entity_id:id,temperature:value},'The thermostat rejected the temperature.')) { this.targets.delete(id); this.queue(); }
    },650));
  }

  async activateScene(id) {
    if (this.pending.has(id)) return;
    this.lastPreset = {id,at:Date.now()};
    this.queue();
    await this.call(id,'scene','turn_on',{entity_id:id},'Could not activate the scene.');
  }

  toast(message) {
    const toast = this.$('.toast');
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(()=>{toast.hidden = true;},3200);
  }

  showEvent(event) {
    this.ui.event = event;
    clearTimeout(this.eventTimer);
    this.queue();
    if (event) this.eventTimer = setTimeout(()=>this.showEvent(null),12000);
  }

  observeEvents(previous,current) {
    const next = [];
    for (const [id,state] of Object.entries(current)) {
      const before = previous[id];
      if (!before || before === state || before.state === state.state || !available(state)) continue;
      const domain = id.split('.')[0];
      const {device_class:deviceClass,friendly_name:name = id} = state.attributes || {};
      const custom = this.config?.event_entities?.[id];
      const detected = domain === 'binary_sensor' && state.state === 'on';
      const priority = (detected && criticalClasses.has(deviceClass)) || domain === 'alarm_control_panel' && state.state === 'triggered';
      const doorbell = (deviceClass === 'doorbell' || /doorbell|dzwonek/.test(fold(id))) && (domain === 'event' || detected);
      const matched = typeof custom?.to === 'string' && fold(state.state) === fold(custom.to);
      const laundry = domain === 'sensor' && /pralka|washer|suszarka|dryer/.test(fold(`${id} ${name}`)) && /(?:^|[_. ])(?:status|state|stan|phase|faza|job_state)(?:[_. ]|$)/.test(fold(`${id} ${name}`)) && /^(finished|complete|completed|program_finished|end|ended|zakonczono|koniec)$/.test(fold(state.state));
      if ((!available(before) && !priority && !(domain === 'event' && doorbell)) || (!priority && !doorbell && !matched && !laundry)) continue;
      const at = Date.parse(state.last_changed) || Date.now();
      const laundryTitle = T(/dryer|suszarka/.test(fold(`${id} ${name}`)) ? 'Drying finished' : 'Washing finished');
      const title = custom?.title || (doorbell ? T('Doorbell') : laundry ? laundryTitle : name);
      const details = priority ? T('A sensor detected an alarm event') : doorbell ? T('The doorbell was pressed') : laundry ? T('The program has finished') : `${name} · ${stl(state.state)}`;
      const kind = priority ? 'alert' : doorbell ? 'bell' : laundry || custom?.kind === 'laundry' ? 'laundry' : custom?.kind === 'energy' ? 'energy' : 'status';
      next.push({title,text:custom?.text || details,at,priority,kind});
    }
    if (!next.length) return;
    next.sort((a,b)=>b.at-a.at);
    this.events = [...next,...this.events].slice(0,24);
    if (this.ui.page === 'home') this.showEvent(next.find(event=>event.priority) || next[0]);
  }
}

console.info('%c HEARTH %c home ','background:#e68768;color:#fff;border-radius:3px 0 0 3px','background:#20252a;color:#fff;border-radius:0 3px 3px 0');
if (!customElements.get('hearth-home')) {
  customElements.define('hearth-home',HearthHome);
  // saved dashboards from before the rename still say custom:ampx-home
  if (!customElements.get("ampx-home")) customElements.define("ampx-home", class extends HearthHome {});
  window.customCards = window.customCards || [];
  window.customCards.push({type:'hearth-home',name:'Hearth Home',description:'Full-screen dashboard: rooms, climate, heating, weather, energy, security, bins and EV.'});
}
