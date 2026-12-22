import { useState, useCallback } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { AlertTriangle, RefreshCw, ChevronDown, Search } from 'lucide-react';
import { T, fp, getTier } from '../constants';
import { Card, Badge, Btn, Input, Select, Spinner } from '../components/UI';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { HomeAssistantLink, AccountData } from '../components/AccountCards';

// ─── EARNINGS ─────────────────────────────────────────────────
export function Earnings() {
  const { earnings } = useApp();
  if (!earnings?.length) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 200, gap: 12 }}>
      <Spinner size={24} />
      <div style={{ color: T.muted, fontSize: 13, fontFamily: T.sans }}>No earnings data yet. Data accumulates as the backend runs.</div>
    </div>
  );
  const today = earnings.find(e => e.date === new Date().toISOString().split('T')[0]);
  const weekly = earnings.reduce((a, e) => a + Number(e.earned_dollars || 0) - Number(e.cost_dollars || 0), 0);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
        {[
          { l: "Today's Net", v: `${(Number(today?.earned_dollars || 0) - Number(today?.cost_dollars || 0)) >= 0 ? '+' : ''}$${(Number(today?.earned_dollars || 0) - Number(today?.cost_dollars || 0)).toFixed(2)}`, s: `$${Number(today?.earned_dollars || 0).toFixed(2)} earned · $${Number(today?.cost_dollars || 0).toFixed(2)} spent`, c: Number(today?.earned_dollars || 0) > Number(today?.cost_dollars || 0) ? T.green : T.red },
          { l: '7-Day Net',    v: `$${weekly.toFixed(2)}`,           s: 'This week total',       c: T.amber },
          { l: 'Est. Monthly', v: `$${(weekly * 4.3).toFixed(2)}`,  s: 'Based on 7-day avg',    c: T.cyan },
        ].map((s, i) => (
          <Card key={i}><div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, marginBottom: 8 }}>{s.l}</div><div style={{ color: s.c, fontSize: 28, fontWeight: 700, fontFamily: T.font, letterSpacing: '-1px' }}>{s.v}</div><div style={{ color: T.muted, fontSize: 11, marginTop: 6, fontFamily: T.sans }}>{s.s}</div></Card>
        ))}
      </div>
      <Card title={`DAILY EARNINGS vs COST — ${earnings.length} DAYS`}>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={earnings.map(e => ({ d: e.date?.slice(5), e: Number(e.earned_dollars || 0), c: Number(e.cost_dollars || 0) }))} barGap={3}>
            <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
            <XAxis dataKey="d" tick={{ fill: T.muted, fontSize: 11, fontFamily: T.font }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fill: T.muted, fontSize: 11, fontFamily: T.font }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `$${v.toFixed(0)}`} />
            <Tooltip contentStyle={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 11, fontFamily: T.font }} formatter={(v: number, n: string) => [`$${v.toFixed(2)}`, n === 'e' ? 'Earnings' : 'Cost']} />
            <Bar dataKey="e" fill={T.green} radius={[4, 4, 0, 0]} name="e" />
            <Bar dataKey="c" fill={T.red}   radius={[4, 4, 0, 0]} name="c" />
          </BarChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
}

// ─── ALERTS ───────────────────────────────────────────────────
export function Alerts() {
  const { alerts, clearAlertsLocal } = useApp();
  const lc = (l?: string) => l === 'spike' ? T.purple : l === 'negative' ? T.cyan : l === 'automation' ? T.amber : l === 'high' ? T.orange : T.muted;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card title={`ALERT LOG — ${alerts.length} EVENTS`} noPad>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 16px', borderBottom: `1px solid ${T.border}` }}>
          <div style={{ color: T.muted, fontSize: 11, fontFamily: T.sans }}>Real-time alerts from your automation engine</div>
          <Btn variant="ghost" small onClick={clearAlertsLocal}>Clear all</Btn>
        </div>
        {alerts.length === 0 ? (
          <div style={{ color: T.muted, fontSize: 12, fontFamily: T.sans, textAlign: 'center', padding: '40px 0' }}>No alerts yet — monitoring active</div>
        ) : alerts.map((a, i) => (
          <div key={a.id || i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '12px 16px', borderBottom: `1px solid ${T.border}` }}>
            <AlertTriangle size={13} color={lc(a.level)} style={{ marginTop: 2, flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <div style={{ color: T.text, fontSize: 12, fontFamily: T.sans }}>{a.message}</div>
              {a.rule_name && <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, marginTop: 2 }}>Rule: {a.rule_name}</div>}
              <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, marginTop: 2 }}>{new Date(a.created_at ?? '').toLocaleString()}</div>
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

// ─── ENERGY ADVISOR ───────────────────────────────────────────
function _relTime(iso?: string): string | null {
  if (!iso) return null;
  const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 60)   return `${secs}s ago`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  return `${Math.floor(secs / 3600)}h ago`;
}

export function AIAdvisor() {
  const { systemState, earnings, settings } = useApp();
  const [advice, setAdvice]   = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const tier = getTier(Number(systemState?.import_price) || 0);
  const today = earnings?.find(e => e.date === new Date().toISOString().split('T')[0]);

  // Cached rule-based tips from backend (always shown as fallback)
  const cachedTips = systemState?.advisor_tips || [];
  const updatedAt  = systemState?.advisor_updated_at;
  const apiBase    = settings?.backend_url?.replace(/\/$/, '') || '';

  const getClaudeAdvice = useCallback(async () => {
    if (!systemState) return;
    const apiKey = (settings as Record<string, unknown>)?.anthropic_api_key as string | undefined;
    if (!apiKey) {
      setError('Add your Anthropic API key in Settings → AI Advisor to use Claude.');
      return;
    }
    setLoading(true); setAdvice(''); setError('');
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-6',
          max_tokens: 700,
          messages: [{ role: 'user', content: `You are an expert Australian home energy advisor. Given live system data, provide 5 specific numbered recommendations to maximise earnings RIGHT NOW. Be concrete with exact numbers. Keep each 1-2 sentences.

Real-time data:
• Import: ${Number(systemState.import_price || 0).toFixed(1)}c/kWh — ${tier.label}
• Feed-in: ${Number(systemState.feedin_price || 0).toFixed(1)}c/kWh
• Battery SoC: ${Number(systemState.soc || 0).toFixed(0)}%
• Solar: ${Number(systemState.solar_kw || 0).toFixed(1)}kW
• Grid: ${Number(systemState.grid_kw || 0).toFixed(1)}kW (${(systemState.grid_kw ?? 0) < 0 ? 'exporting' : 'importing'})
• Renewables: ${Number(systemState.renewables || 0).toFixed(0)}%
• Source: ${systemState.source}
• Today earned: $${Number(today?.earned_dollars || 0).toFixed(2)}
• Today cost: $${Number(today?.cost_dollars || 0).toFixed(2)}` }],
        }),
      });
      const d = await res.json() as { content?: Array<{ text?: string }> };
      setAdvice(d.content?.map(c => c.text || '').join('') || 'No response.');
    } catch (e) { setError((e as Error).message); }
    setLoading(false);
  }, [systemState, today, tier.label, settings]);

  const runBackendAdvisor = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await apiFetch('/api/advisor/run', { method: 'POST', signal: AbortSignal.timeout(10000) }, apiBase);
      if (res.status === 402) throw new Error('The advisor is part of Hearth Pro. See Plan & Billing.');
      if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    } catch (e) { setError((e as Error).message); }
    setLoading(false);
  }, [apiBase]);

  const hasAnthropicKey = !!(settings as Record<string, unknown>)?.anthropic_api_key;

  if (!systemState) return (
    <div style={{ color: T.muted, fontSize: 13, fontFamily: T.sans, padding: '40px 0', textAlign: 'center' }}>Waiting for live data…</div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card accent={T.amber}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <div>
            <div style={{ color: T.amber, fontSize: 16, fontWeight: 700, fontFamily: T.sans }}>⚡ AI Energy Advisor</div>
            <div style={{ color: T.muted, fontSize: 12, fontFamily: T.sans, marginTop: 4 }}>
              {hasAnthropicKey ? 'Powered by Claude · Live analysis' : 'Rule-based · Add Anthropic API key for Claude'}
              {updatedAt && <span style={{ marginLeft: 8, color: T.dim }}>· {_relTime(updatedAt)}</span>}
            </div>
          </div>
          <Btn
            onClick={hasAnthropicKey ? getClaudeAdvice : runBackendAdvisor}
            disabled={loading}
            icon={loading ? <RefreshCw size={13} style={{ animation: 'spin 1s linear infinite' }} /> : undefined}
          >
            {loading ? 'Analyzing…' : hasAnthropicKey ? 'Ask Claude' : 'Run Now'}
          </Btn>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10, marginBottom: 20 }}>
          {[
            { l: 'Import',  v: fp(systemState.import_price),  c: tier.color },
            { l: 'Feed-in', v: fp(systemState.feedin_price),  c: (systemState.feedin_price ?? 0) < 0 ? T.red : T.green },
            { l: 'Solar',   v: `${Number(systemState.solar_kw || 0).toFixed(1)}kW`, c: T.amber },
            { l: 'Battery', v: `${Number(systemState.soc || 0).toFixed(0)}%`,       c: T.cyan },
          ].map(({ l, v, c }) => (
            <div key={l} style={{ background: T.bg, borderRadius: 8, padding: '10px 14px' }}>
              <div style={{ color: T.muted, fontSize: 9, fontFamily: T.font, marginBottom: 3 }}>{l}</div>
              <div style={{ color: c, fontSize: 18, fontWeight: 700, fontFamily: T.font }}>{v}</div>
            </div>
          ))}
        </div>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '36px 0' }}>
            <RefreshCw size={24} color={T.amber} style={{ animation: 'spin 1s linear infinite', margin: '0 auto' }} />
            <div style={{ color: T.muted, fontSize: 12, marginTop: 12, fontFamily: T.sans }}>Analyzing your energy data…</div>
          </div>
        ) : error ? (
          <div style={{ color: T.red, fontSize: 12, fontFamily: T.sans, padding: '12px 0' }}>{error}</div>
        ) : advice ? (
          <div style={{ color: T.text, fontSize: 13, fontFamily: T.sans, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{advice}</div>
        ) : cachedTips.length ? (
          <ol style={{ margin: 0, padding: '0 0 0 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {cachedTips.map((tip, i) => <li key={i} style={{ color: T.text, fontSize: 13, fontFamily: T.sans, lineHeight: 1.7 }}>{tip}</li>)}
          </ol>
        ) : (
          <div style={{ color: T.muted, fontSize: 12, textAlign: 'center', padding: '36px 0', fontFamily: T.sans }}>
            {hasAnthropicKey ? 'Click "Ask Claude" for live personalized advice.' : 'Click "Run Now" to generate rule-based tips, or add an Anthropic API key in Settings for Claude-powered advice.'}
          </div>
        )}
      </Card>
    </div>
  );
}

// ─── SETTINGS ─────────────────────────────────────────────────
export function SettingsTab() {
  const { settings, saveSettings, backendOnline, forceRefresh } = useApp();
  const [s, setS]       = useState<Record<string, unknown>>(settings || {});
  const [saved, setSaved]   = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    const ok = await saveSettings(s);
    if (ok) { setSaved(true); setTimeout(() => setSaved(false), 2000); }
    setSaving(false);
  };

  if (!settings) return <div style={{ color: T.muted, fontSize: 13, fontFamily: T.sans }}>Loading settings…</div>;

  const sv = (key: string) => String((s[key] ?? '') as string | number);
  const nv = (key: string, def: number) => String((s[key] ?? def) as number);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ color: T.text, fontSize: 16, fontWeight: 700, fontFamily: T.sans }}>Settings</div>
          <div style={{ color: T.muted, fontSize: 11, fontFamily: T.sans, marginTop: 3 }}>Changes are saved to your account and picked up by the backend automatically.</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Btn variant="secondary" small onClick={forceRefresh} icon={<RefreshCw size={12} />}>Force Refresh</Btn>
          <Btn onClick={handleSave} disabled={saving} small>{saved ? '✓ Saved' : saving ? 'Saving…' : 'Save Changes'}</Btn>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card title="DISPLAY & THEME">
            <Select label="THEME" value={sv('theme') || 'system'} onChange={v => setS({ ...s, theme: v })} options={[{ value: 'system', label: 'System Default' }, { value: 'light', label: 'Light Mode' }, { value: 'dark', label: 'Dark Mode' }]} hint="Glossy glass theme adapts automatically in system mode" />
          </Card>
          <Card title="ELECTRICITY RETAILER">
            <Select label="RETAILER" value={sv('retailer') || 'aemo'} onChange={v => setS({ ...s, retailer: v })} options={[{ value: 'aemo', label: 'AEMO Spot Price' }, { value: 'amber', label: 'Amber Electric (5-min)' }, { value: 'localvolts', label: 'Localvolts (5-min)' }]} />
            {s.retailer === 'amber' && <>
              <Input label="AMBER API KEY" value={sv('amber_api_key')} onChange={v => setS({ ...s, amber_api_key: v })} type="password" hint="app.amber.com.au/developers → Generate Token" />
              <Input label="SITE ID" value={sv('amber_site_id')} onChange={v => setS({ ...s, amber_site_id: v })} placeholder="auto" />
            </>}
            {s.retailer === 'localvolts' && <>
              <Input label="LOCALVOLTS API KEY" value={sv('localvolts_key')} onChange={v => setS({ ...s, localvolts_key: v })} type="password" />
              <Input label="NMI" value={sv('localvolts_nmi')} onChange={v => setS({ ...s, localvolts_nmi: v })} placeholder="1234567890" />
              <Input label="PARTNER ID" value={sv('localvolts_partner_id')} onChange={v => setS({ ...s, localvolts_partner_id: v })} placeholder="12345" />
            </>}
            {s.retailer === 'aemo' && <Select label="STATE" value={sv('aemo_region') || 'NSW1'} onChange={v => setS({ ...s, aemo_region: v })} options={['NSW1', 'VIC1', 'QLD1', 'SA1', 'TAS1'].map(r => ({ value: r, label: r }))} />}
            <Select label="POLL INTERVAL" value={nv('poll_interval', 15)} onChange={v => setS({ ...s, poll_interval: +v })} options={[{ value: '10', label: 'Every 10 seconds' }, { value: '15', label: 'Every 15 seconds' }, { value: '30', label: 'Every 30 seconds' }, { value: '60', label: 'Every 60 seconds' }]} />
          </Card>
          <Card title="NOTIFICATIONS">
            <Input label="NTFY.SH TOPIC" value={sv('ntfy_topic')} onChange={v => setS({ ...s, ntfy_topic: v })} placeholder="my-hearth-alerts" hint="Free push notifications via ntfy app" />
            <Input label="WEBHOOK URL" value={sv('webhook_url')} onChange={v => setS({ ...s, webhook_url: v })} placeholder="https://..." />
            <Input label="EMAIL" value={sv('notify_email')} onChange={v => setS({ ...s, notify_email: v })} mono={false} />
          </Card>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card title="SUNGROW INVERTER (MODBUS)">
            <Input label="IP ADDRESS" value={sv('sungrow_host')} onChange={v => setS({ ...s, sungrow_host: v })} placeholder="192.168.1.101" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Input label="PORT" value={nv('sungrow_port', 502)} onChange={v => setS({ ...s, sungrow_port: +v })} placeholder="502" />
              <Input label="SLAVE ID" value={nv('sungrow_slave', 1)} onChange={v => setS({ ...s, sungrow_slave: +v })} placeholder="1" />
            </div>
          </Card>
          <Card title="NEOVOLT / BYTEWATT BATTERY">
            <Input label="IP ADDRESS" value={sv('neovolt_host')} onChange={v => setS({ ...s, neovolt_host: v })} placeholder="192.168.1.100" />
            <Input label="PORT" value={nv('neovolt_port', 8080)} onChange={v => setS({ ...s, neovolt_port: +v })} placeholder="8080" />
            <Input label="API KEY" value={sv('neovolt_api_key')} onChange={v => setS({ ...s, neovolt_api_key: v })} type="password" hint="Neovolt app → Settings → Developer" />
          </Card>
          <Card title="BATTERY LIMITS">
            {[
              { k: 'min_soc', l: 'Minimum SoC', u: '%', d: 10 },
              { k: 'max_soc', l: 'Maximum SoC', u: '%', d: 100 },
              { k: 'reserve_soc', l: 'Emergency reserve', u: '%', d: 5 },
              { k: 'charge_below_import', l: 'Charge below import', u: 'c/kWh', d: 5 },
              { k: 'discharge_above_fit', l: 'Discharge above feed-in', u: 'c/kWh', d: 40 },
            ].map(field => (
              <div key={field.k} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <span style={{ flex: 1, color: T.muted, fontSize: 11, fontFamily: T.sans }}>{field.l}</span>
                <input type="number" value={Number(s[field.k] ?? field.d)} onChange={e => setS({ ...s, [field.k]: +e.target.value })} style={{ width: 72, background: T.bg, border: `1px solid ${T.border}`, borderRadius: 7, padding: '7px 10px', color: T.text, fontSize: 11, fontFamily: T.font, outline: 'none' }} />
                <span style={{ color: T.muted, fontSize: 10, fontFamily: T.font, width: 46 }}>{field.u}</span>
              </div>
            ))}
          </Card>
          <Card title="BACKEND SERVER">
            <Input label="BACKEND URL" value={sv('backend_url') || 'http://localhost:8001'} onChange={v => setS({ ...s, backend_url: v })} hint="URL of your local Hearth Python backend" />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: backendOnline ? T.green : T.red, boxShadow: backendOnline ? `0 0 6px ${T.green}` : undefined }} />
              <span style={{ color: backendOnline ? T.green : T.red, fontSize: 12, fontFamily: T.font }}>{backendOnline ? 'Backend online' : 'Backend offline'}</span>
            </div>
          </Card>
          <HomeAssistantLink base={sv('backend_url') ? String(sv('backend_url')).replace(/\/$/, '') : ''} />
          <AccountData base={sv('backend_url') ? String(sv('backend_url')).replace(/\/$/, '') : ''} />
        </div>
      </div>
    </div>
  );
}

// ─── HELP ─────────────────────────────────────────────────────
const FAQS = [
  { cat: 'Getting Started', q: 'What is Hearth?', a: 'Hearth is a self-hosted energy management platform. It connects to your battery, solar inverter, and smart devices, and automatically controls them based on live wholesale electricity prices — buying cheap, selling high, and shifting loads to save money.' },
  { cat: 'Getting Started', q: 'Is my data stored in the cloud?', a: 'Your price data, device states, automations, and earnings are stored in your Supabase database (which you own and control). No data is sent to Hearth servers. API keys are stored in your Supabase database, readable only by your own account and the backend (row-level security). They are not encrypted at rest beyond what Supabase provides.' },
  { cat: 'Getting Started', q: 'What hardware do I need?', a: 'A battery (Neovolt/ByteWatt recommended) and a solar inverter (Sungrow recommended). The Hearth backend runs in the cloud on Railway, so no local server is required.' },
  { cat: 'Devices', q: 'How do I connect my Neovolt battery?', a: 'Find the battery\'s IP in your router\'s DHCP client list (look for "ByteWatt"). Get the API key from the Neovolt app → Settings → Developer (requires firmware ≥ 2.1). Add it in Hearth: Devices → Battery → ByteWatt / Neovolt API.' },
  { cat: 'Devices', q: 'How do I connect my Sungrow inverter?', a: 'Plug an ethernet cable into the LAN port behind the WiNet-S dongle on your inverter. In iSolarCloud: Settings → Communication → enable "Inverter ETH port". Then add it in Hearth: Devices → Inverter → Sungrow SH-RT Modbus, port 502.' },
  { cat: 'Automations', q: 'What are the most important automations to set up?', a: '(1) Discharge on price spike >$3/kWh — earns most money. (2) Force charge when import goes negative — free energy. (3) Zero export when feed-in is negative — avoid being charged. (4) Pre-charge when price < 5c — prepare for evening peak. (5) Hold SoC when battery < 15% — protect battery.' },
  { cat: 'Automations', q: 'How are automations executed?', a: 'The Python backend evaluates your rules every poll cycle (every 15 seconds by default). When a trigger condition is met, it sends commands directly to your devices via Modbus or local API, then records the event in your Supabase database. The frontend updates in real-time via Supabase Realtime.' },
  { cat: 'Pricing', q: 'What does a price spike mean?', a: 'A spike occurs when the NEM spot price exceeds $300/MWh (roughly $3+/kWh on your bill). Spikes can reach $16,600/MWh for 5-30 minutes, typically 4-8pm on weekday evenings. With a 50kWh battery discharging at 10kW, a 5-minute spike at $5/kWh earns ~$4. Multiple spikes per week can add $50-200/month.' },
  { cat: 'Technical', q: 'How does Supabase Realtime work?', a: 'The Python backend writes live data to Supabase every poll cycle using your service key. The frontend subscribes to Supabase Realtime (WebSocket-based), receiving updates within milliseconds of the backend writing. No polling from the frontend — it\'s push-based.' },
  { cat: 'Technical', q: 'What happens if the backend is offline?', a: 'The frontend still shows the last known state from Supabase. Automations stop running (no backend = no polling), but your settings and history are safe. The backend resumes automatically when it restarts (systemd service).' },
];

const GUIDE_SECTIONS = [
  { id: 'start',   icon: '🚀', title: 'Getting Started', content: `# Getting Started\n\n## Prerequisites\n\n• Neovolt battery or any ByteWatt unit\n• Sungrow solar inverter (SH-RT or SH-RS series recommended)\n• Railway account for cloud backend\n• Supabase account for database\n\n## Quick setup order\n\n1. Create your Hearth account (already done)\n2. Complete the Setup wizard (one-time)\n3. Deploy the backend on Railway\n4. Set SUPABASE_URL and SUPABASE_SERVICE_KEY in Railway\n5. Watch the dashboard update in real-time\n\n## How it all connects\n\nFrontend → Supabase ← Backend (Railway)\n                    ↓\n           Sungrow / Neovolt / Devices` },
  { id: 'neovolt', icon: '🔋', title: 'Neovolt Setup',   content: `# Neovolt / ByteWatt Battery\n\n## Find the battery IP\n\n• Open your router admin page (usually 192.168.1.1)\n• Go to DHCP client list\n• Look for a device named "ByteWatt"\n• Assign a static IP reservation for reliability\n\n## Get your API key\n\n• Open the Neovolt or VoltX app\n• Settings → Account → Developer / API Access\n• Copy the API token shown\n• Requires firmware ≥ 2.1 — update via app if needed\n\n## Add to Hearth\n\n• Devices → Add Device → Battery\n• Protocol: ByteWatt / Neovolt API\n• Host: battery IP, Port: 8080\n• API Key: token from above\n\n## Troubleshooting\n\n• Can't connect: check battery and server are on same subnet\n• Auth error: regenerate token in app, update firmware\n• Test: curl http://192.168.1.100:8080/api/v1/status` },
  { id: 'sungrow', icon: '☀️', title: 'Sungrow Setup',   content: `# Sungrow Inverter\n\n## Physical connection\n\n• Unscrew the port cap behind WiNet-S dongle\n• Plug ethernet cable into inverter LAN port\n• Connect other end to your router\n\n## Enable Modbus in app\n\n• Open iSolarCloud\n• Device Settings → Communication Parameters\n• Enable "Inverter ETH port" → ON\n• Set IP to "Obtain automatically"\n\n## Add to Hearth\n\n• Devices → Add Device → Solar Inverter\n• Protocol: Sungrow SH-RT Modbus or SH-RS Modbus\n• Host: inverter IP, Port: 502\n\n## Supported models\n\nSH3K6–SH5K, SH3.RS–SH10.RS, SH5.RT–SH10.RT and V112/V122 variants` },
  { id: 'backend', icon: '⚙️', title: 'Backend Setup',   content: `# Railway Backend\n\n## Deploy to Railway\n\n1. Create a new service from your GitHub repo\n2. Set Root Directory to \`/backend\`\n\n## Required Variables\n\nAdd these in the Variables tab:\n• SUPABASE_URL=https://xxxxx.supabase.co\n• SUPABASE_SERVICE_KEY=your_service_key\n• SUNGROW_HOST=192.168.1.101\n• NEOVOLT_HOST=192.168.1.100\n\n## View Logs\n\nCheck the Railway dashboard logs to see the backend polling your devices every 15 seconds.` },
];

export function Help() {
  const [section, setSection] = useState('start');
  const [search, setSearch]   = useState('');
  const [openFaq, setOpenFaq] = useState<string | number | null>(null);
  const cats = [...new Set(FAQS.map(f => f.cat))];
  const filtered = FAQS.filter(f => !search || f.q.toLowerCase().includes(search.toLowerCase()) || f.a.toLowerCase().includes(search.toLowerCase()));
  const guide = GUIDE_SECTIONS.find(g => g.id === section);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ position: 'relative' }}>
        <Search size={14} color={T.muted} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search docs & FAQs…" style={{ width: '100%', background: T.card, border: `1px solid ${T.border}`, borderRadius: 10, padding: '10px 12px 10px 36px', color: T.text, fontSize: 13, fontFamily: T.sans, outline: 'none', boxSizing: 'border-box' }} />
      </div>
      {search ? (
        <div>
          <div style={{ color: T.muted, fontSize: 11, fontFamily: T.font, marginBottom: 12 }}>{filtered.length} RESULTS</div>
          {filtered.map((f, i) => (
            <div key={i} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 10, marginBottom: 8, overflow: 'hidden' }}>
              <div onClick={() => setOpenFaq(openFaq === i ? null : i)} style={{ padding: '14px 16px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div><Badge color={T.muted}>{f.cat}</Badge><div style={{ color: T.text, fontSize: 13, fontWeight: 600, fontFamily: T.sans, marginTop: 6 }}>{f.q}</div></div>
                <ChevronDown size={15} color={T.muted} style={{ transform: openFaq === i ? 'rotate(180deg)' : 'none', transition: 'transform .2s', flexShrink: 0 }} />
              </div>
              {openFaq === i && <div style={{ padding: '0 16px 16px', paddingTop: 12, color: T.muted, fontSize: 12, fontFamily: T.sans, lineHeight: 1.8, borderTop: `1px solid ${T.border}` }}>{f.a}</div>}
            </div>
          ))}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, letterSpacing: '.1em', padding: '0 8px', marginBottom: 8 }}>GUIDES</div>
            {GUIDE_SECTIONS.map(g => (
              <button key={g.id} onClick={() => setSection(g.id)} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '10px 12px', borderRadius: 8, background: section === g.id ? T.amberDim : 'transparent', border: `1px solid ${section === g.id ? T.amber + '44' : 'transparent'}`, cursor: 'pointer', textAlign: 'left', transition: 'background-color .15s, border-color .15s, color .15s, opacity .15s' }}>
                <span style={{ fontSize: 16 }}>{g.icon}</span>
                <div style={{ color: section === g.id ? T.amber : T.text, fontSize: 12, fontWeight: 600, fontFamily: T.sans }}>{g.title}</div>
              </button>
            ))}
            <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, letterSpacing: '.1em', padding: '16px 8px 8px' }}>FAQS BY TOPIC</div>
            {cats.map(c => (
              <button key={c} onClick={() => setSection('faq-' + c)} style={{ padding: '8px 12px', borderRadius: 8, background: section === 'faq-' + c ? T.amberDim : 'transparent', border: `1px solid ${section === 'faq-' + c ? T.amber + '44' : 'transparent'}`, cursor: 'pointer', color: section === 'faq-' + c ? T.amber : T.muted, fontSize: 12, fontFamily: T.sans, textAlign: 'left', transition: 'background-color .15s, border-color .15s, color .15s, opacity .15s' }}>{c}</button>
            ))}
          </div>
          <div>
            {section.startsWith('faq-') ? (
              <div>
                <div style={{ color: T.text, fontSize: 16, fontWeight: 700, fontFamily: T.sans, marginBottom: 16 }}>{section.replace('faq-', '')} — FAQs</div>
                {FAQS.filter(f => f.cat === section.replace('faq-', '')).map((f, i) => (
                  <div key={i} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 10, marginBottom: 10, overflow: 'hidden' }}>
                    <div onClick={() => setOpenFaq(openFaq === section + i ? null : section + i)} style={{ padding: '14px 16px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                      <div style={{ color: T.text, fontSize: 13, fontWeight: 600, fontFamily: T.sans }}>{f.q}</div>
                      <ChevronDown size={15} color={T.muted} style={{ transform: openFaq === section + i ? 'rotate(180deg)' : 'none', transition: 'transform .2s', flexShrink: 0 }} />
                    </div>
                    {openFaq === section + i && <div style={{ padding: '0 16px 16px', paddingTop: 12, color: T.muted, fontSize: 12, fontFamily: T.sans, lineHeight: 1.8, borderTop: `1px solid ${T.border}` }}>{f.a}</div>}
                  </div>
                ))}
              </div>
            ) : guide ? (
              <Card>
                {guide.content.split('\n').map((line, i) => {
                  if (line.startsWith('# '))  return <div key={i} style={{ color: T.amber, fontSize: 18, fontWeight: 700, fontFamily: T.sans, marginBottom: 16 }}>{line.slice(2)}</div>;
                  if (line.startsWith('## ')) return <div key={i} style={{ color: T.text, fontSize: 15, fontWeight: 700, fontFamily: T.sans, margin: '20px 0 10px', paddingBottom: 8, borderBottom: `1px solid ${T.border}` }}>{line.slice(3)}</div>;
                  if (line.startsWith('• ')) return <div key={i} style={{ color: T.muted, fontSize: 12, fontFamily: T.sans, paddingLeft: 16, margin: '3px 0' }}>• {line.slice(2)}</div>;
                  if (line === '') return <br key={i} />;
                  return <div key={i} style={{ color: line.match(/^[A-Z_]+=/) ? T.green : T.muted, fontSize: 12, fontFamily: T.font, margin: '2px 0' }}>{line}</div>;
                })}
              </Card>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
