import { useState, useEffect, useRef } from 'react';
import { ArrowRight, ChevronLeft, Check, Zap, RefreshCw } from 'lucide-react';
import { T, DTYPE } from '../constants';
import { Btn, Input, Select } from '../components/UI';
import { upsertSettings, upsertDevice, markSetupComplete } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

// ─── Connection test types ────────────────────────────────────

function isPrivateIP(host: string): boolean {
  return (
    /^192\.168\./.test(host) ||
    /^10\./.test(host) ||
    /^172\.(1[6-9]|2[0-9]|3[01])\./.test(host) ||
    host === 'localhost' ||
    /^127\./.test(host)
  );
}

interface TestResult {
  status: 'idle' | 'testing' | 'online' | 'offline';
  // battery (Neovolt/ByteWatt) — values in kW / % / °C
  soc?: number;
  soh?: number;
  power?: number;
  temp?: number;
  voltage?: number;
  cycles?: number;
  solar_power?: number;
  // inverter (Sungrow) — power values in Watts
  pv_power?: number;
  load_power?: number;
  battery_power?: number;
  battery_soc?: number;
  export_power?: number;
  error?: string;
  browserAttempted?: boolean;
}

// Try fetching directly from the browser (bypasses Railway backend).
// Works only if: device serves HTTP + browser grants local-network-access permission.
// Modbus TCP devices (port 502) are never reachable from a browser — skip them.
async function runBrowserLocalTest(host: string, port: string, api_key: string): Promise<TestResult & { browserAttempted: boolean }> {
  // Ask for Private Network Access permission (Chrome 98+)
  try {
    type PNA = { request: (o: { name: string }) => Promise<{ state: string }> };
    const perm = await (navigator.permissions as unknown as PNA).request({ name: 'local-network-access' });
    if (perm.state === 'denied') return { status: 'offline', browserAttempted: true };
  } catch { /* API not supported — proceed anyway */ }

  try {
    const hdrs: Record<string, string> = {};
    if (api_key) hdrs['Authorization'] = `Bearer ${api_key}`;
    const res = await fetch(`http://${host}:${port}/api/v1/status`, {
      headers: hdrs,
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return { status: 'offline', browserAttempted: true, error: `HTTP ${res.status}` };
    const d = await res.json() as Record<string, number>;
    return {
      status:  'online',
      browserAttempted: true,
      soc:     d['soc']         ?? d['batterySOC'] ?? 0,
      power:   d['batteryPower'] ?? 0,
      temp:    d['batteryTemp']  ?? 0,
      soh:     d['batterySOH']  ?? d['soh'] ?? 0,
      cycles:  d['cycleCount']  ?? 0,
      voltage: d['batteryVoltage'] ?? 0,
    };
  } catch {
    // Mixed-content block, CORS reject, or device unreachable
    return { status: 'offline', browserAttempted: true };
  }
}

async function runDeviceTest(
  host: string, port: string, protocol: string, api_key: string,
  device_type: 'battery' | 'inverter',
): Promise<TestResult> {
  if (!host) return { status: 'idle' };

  if (isPrivateIP(host)) {
    // Modbus TCP (port 502 / protocol contains "Modbus") cannot be spoken by a browser
    const isModbus = protocol.toLowerCase().includes('modbus') || port === '502';
    if (device_type === 'battery' && !isModbus) {
      return runBrowserLocalTest(host, port, api_key);
    }
    return { status: 'offline' };
  }

  try {
    const res = await apiFetch('/api/test-device', {
      method: 'POST',
      body: JSON.stringify({
        host,
        port: parseInt(port) || (device_type === 'battery' ? 8080 : 502),
        protocol,
        api_key,
        device_type,
      }),
    });
    if (!res.ok) return { status: 'offline', error: `HTTP ${res.status}` };
    const d = await res.json() as TestResult & { status: string };
    if (d.status === 'online') return { ...d, status: 'online' };
    return { status: 'offline', error: (d as unknown as Record<string, string>).error || d.status };
  } catch (e) {
    return { status: 'offline', error: (e as Error).message };
  }
}

// ─── Signal strength bars ─────────────────────────────────────

function SignalBars({ status }: { status: TestResult['status'] }) {
  const heights = [5, 9, 13, 17];
  const litCount = status === 'online' ? 4 : status === 'testing' ? 2 : status === 'offline' ? 1 : 0;
  const col = status === 'online' ? T.green : status === 'offline' ? T.red : status === 'testing' ? T.amber : T.border;
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, flexShrink: 0 }}>
      {heights.map((h, i) => (
        <div key={i} style={{
          width: 4, height: h, borderRadius: 1,
          background: i < litCount ? col : T.border,
          animation: status === 'testing' ? `pulse 1s ${i * 0.15}s infinite` : 'none',
          transition: 'background .3s',
        }} />
      ))}
    </div>
  );
}

// ─── Single stat pill ─────────────────────────────────────────

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 44 }}>
      <span style={{ color: T.muted, fontSize: 8, fontFamily: T.font, letterSpacing: '.08em', textTransform: 'uppercase' }}>{label}</span>
      <span style={{ color: color || T.text, fontSize: 12, fontFamily: T.font, fontWeight: 700 }}>{value}</span>
    </div>
  );
}

// ─── Connection result panel ──────────────────────────────────

function ConnectionPanel({ result, deviceType, host }: { result: TestResult; deviceType: 'battery' | 'inverter'; host: string }) {
  if (result.status === 'idle') return null;

  const local = isPrivateIP(host);
  const col   = result.status === 'online' ? T.green : result.status === 'offline' ? T.red : T.amber;
  const bg    = result.status === 'online' ? T.greenDim : result.status === 'offline' ? T.redDim : T.amberDim;
  const label = result.status === 'testing' ? 'Connecting…' : result.status === 'online' ? 'Online' : 'Offline';

  return (
    <div style={{
      border: `1px solid ${col}40`,
      background: bg,
      borderRadius: 10,
      padding: '10px 14px',
      marginBottom: 14,
      animation: 'fadeIn .2s ease',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: result.status === 'online' ? 10 : 0 }}>
        <SignalBars status={result.status} />
        <span style={{ color: col, fontSize: 11, fontWeight: 700, fontFamily: T.font }}>{label}</span>
        {result.error && !local && (
          <span style={{ color: T.muted, fontSize: 10, fontFamily: T.font, marginLeft: 2 }}>
            — {result.error}
          </span>
        )}
      </div>

      {/* Local network help — shown when Railway backend can't reach home LAN */}
      {result.status === 'offline' && local && (
        <div style={{ marginTop: 6, paddingTop: 8, borderTop: `1px solid ${T.border}` }}>
          <div style={{ color: T.text, fontSize: 11, fontFamily: T.sans, fontWeight: 600, marginBottom: 4 }}>
            Local network device
          </div>
          {result.browserAttempted ? (
            <div style={{ color: T.muted, fontSize: 11, fontFamily: T.sans, lineHeight: 1.6 }}>
              Browser direct access was attempted for <span style={{ color: T.amber, fontFamily: T.font }}>{host}</span> but was blocked — browsers can't make plain HTTP requests from an HTTPS page (mixed-content policy) or the device didn't allow cross-origin access.
            </div>
          ) : (
            <div style={{ color: T.muted, fontSize: 11, fontFamily: T.sans, lineHeight: 1.6 }}>
              Modbus TCP devices can't be reached from a browser — the protocol only works over a direct TCP connection.
            </div>
          )}
          <div style={{ color: T.muted, fontSize: 11, fontFamily: T.sans, lineHeight: 1.6, marginTop: 6 }}>
            To enable live readings, run <span style={{ color: T.cyan, fontFamily: T.font }}>mac-setup.sh</span> on your Mac Mini, then add the Cloudflare Tunnel URL under <strong>Settings → Backend URL</strong> after setup completes.
          </div>
          <div style={{ marginTop: 6, color: T.muted, fontSize: 10, fontFamily: T.font }}>
            You can still continue — your IP is saved and Hearth will connect once the local backend is running.
          </div>
        </div>
      )}

      {result.status === 'online' && deviceType === 'battery' && (
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          {result.soc     !== undefined                    && <Stat label="SoC"    value={`${result.soc.toFixed(0)}%`}           color={T.green} />}
          {result.power   !== undefined                    && <Stat label="Power"  value={`${result.power > 0 ? '+' : ''}${result.power.toFixed(1)} kW`} />}
          {result.temp    !== undefined && result.temp > 0 && <Stat label="Temp"   value={`${result.temp.toFixed(0)}°C`} />}
          {result.voltage !== undefined && result.voltage > 0 && <Stat label="Volts" value={`${result.voltage.toFixed(1)} V`} />}
          {result.soh     !== undefined && result.soh > 0  && <Stat label="SoH"    value={`${result.soh.toFixed(0)}%`} />}
          {result.cycles  !== undefined && result.cycles > 0 && <Stat label="Cycles" value={`${result.cycles}`} />}
        </div>
      )}

      {result.status === 'online' && deviceType === 'inverter' && (
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          {result.pv_power      !== undefined && <Stat label="Solar"   value={`${(result.pv_power / 1000).toFixed(1)} kW`}    color={T.amber} />}
          {result.load_power    !== undefined && <Stat label="Load"    value={`${(result.load_power / 1000).toFixed(1)} kW`} />}
          {result.export_power  !== undefined && <Stat label="Export"  value={`${(result.export_power / 1000).toFixed(1)} kW`} color={T.green} />}
          {result.battery_soc   !== undefined && <Stat label="Bat SoC" value={`${result.battery_soc.toFixed(0)}%`}            color={T.cyan} />}
          {result.battery_power !== undefined && <Stat label="Bat"     value={`${(result.battery_power / 1000).toFixed(1)} kW`} />}
        </div>
      )}
    </div>
  );
}

// ─── Progress bar ─────────────────────────────────────────────

function Progress({ step, total }: { step: number; total: number }) {
  return (
    <div style={{ display: 'flex', gap: 4, marginBottom: 32 }}>
      {Array.from({ length: total }, (_, i) => (
        <div key={i} style={{ flex: 1, height: 3, borderRadius: 2, background: i < step ? T.amber : i === step ? T.amber + '60' : T.border, transition: 'background .3s' }} />
      ))}
    </div>
  );
}

const STEPS = ['Retailer', 'Battery', 'Inverter', 'Strategy', 'Done'];

interface DeviceForm {
  name: string;
  type: string;
  protocol: string;
  host: string;
  port: string;
  api_key: string;
}

interface SetupProps {
  onComplete: () => void;
}

export default function Setup({ onComplete }: SetupProps) {
  const { user, refreshProfile } = useAuth();
  const [step, setStep]     = useState(0);
  const [saving, setSaving] = useState(false);
  const [setupError, setSetupError] = useState('');

  const [retailer, setRetailer] = useState('aemo');
  const [amberKey, setAmberKey] = useState('');
  const [siteId, setSiteId]     = useState('auto');
  const [lvKey, setLvKey]       = useState('');
  const [nmi, setNmi]           = useState('');
  const [pid, setPid]           = useState('');
  const [region, setRegion]     = useState('NSW1');
  const [battery, setBattery]   = useState<DeviceForm>({ name: 'Neovolt 50kWh', type: 'battery', protocol: 'ByteWatt / Neovolt API', host: '', port: '8080', api_key: '' });
  const [inverter, setInverter] = useState<DeviceForm>({ name: 'Sungrow Inverter', type: 'inverter', protocol: 'Sungrow SH-RT Modbus', host: '', port: '502', api_key: '' });
  const [strategy, setStrategy] = useState('balanced');

  const [battResult, setBattResult]   = useState<TestResult>({ status: 'idle' });
  const [invResult,  setInvResult]    = useState<TestResult>({ status: 'idle' });
  const battTimer = useRef<ReturnType<typeof setTimeout>>();
  const invTimer  = useRef<ReturnType<typeof setTimeout>>();

  // Auto-test battery when host/port/protocol/key changes (debounced 900 ms)
  useEffect(() => {
    if (!battery.host) { setBattResult({ status: 'idle' }); return; }
    setBattResult({ status: 'testing' });
    clearTimeout(battTimer.current);
    battTimer.current = setTimeout(async () => {
      setBattResult(await runDeviceTest(battery.host, battery.port, battery.protocol, battery.api_key, 'battery'));
    }, 900);
    return () => clearTimeout(battTimer.current);
  }, [battery.host, battery.port, battery.protocol, battery.api_key]);

  // Auto-test inverter when host/port/protocol changes
  useEffect(() => {
    if (!inverter.host) { setInvResult({ status: 'idle' }); return; }
    setInvResult({ status: 'testing' });
    clearTimeout(invTimer.current);
    invTimer.current = setTimeout(async () => {
      setInvResult(await runDeviceTest(inverter.host, inverter.port, inverter.protocol, '', 'inverter'));
    }, 900);
    return () => clearTimeout(invTimer.current);
  }, [inverter.host, inverter.port, inverter.protocol]);

  const retestBattery = async () => {
    clearTimeout(battTimer.current);
    setBattResult({ status: 'testing' });
    setBattResult(await runDeviceTest(battery.host, battery.port, battery.protocol, battery.api_key, 'battery'));
  };

  const retestInverter = async () => {
    clearTimeout(invTimer.current);
    setInvResult({ status: 'testing' });
    setInvResult(await runDeviceTest(inverter.host, inverter.port, inverter.protocol, '', 'inverter'));
  };

  const next = () => setStep(s => s + 1);
  const back = () => setStep(s => s - 1);

  const finish = async () => {
    if (!user) return;
    setSaving(true);
    setSetupError('');
    try {
      const { error: sErr } = await upsertSettings(user.id, {
        retailer, amber_api_key: amberKey, amber_site_id: siteId || 'auto',
        localvolts_key: lvKey, localvolts_nmi: nmi, localvolts_partner_id: pid,
        aemo_region: region, sungrow_host: inverter.host, sungrow_port: parseInt(inverter.port) || 502,
        neovolt_host: battery.host, neovolt_port: parseInt(battery.port) || 8080, neovolt_api_key: battery.api_key,
        poll_interval: 15, min_soc: 10, max_soc: 100, reserve_soc: 5,
        charge_below_import: 5, discharge_above_fit: 40, curtail_below_fit: 0,
      });
      if (sErr) {
        setSetupError(`Database error: ${sErr.message}. Have you run the schema in Supabase?`);
        return;
      }
      if (battery.host) await upsertDevice(user.id, { ...battery, enabled: true, status: 'unknown' });
      if (inverter.host) await upsertDevice(user.id, { ...inverter, enabled: true, status: 'unknown' });
      await markSetupComplete(user.id, retailer);
      await refreshProfile();
      onComplete();
    } catch (e) {
      setSetupError(`Unexpected error: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ position: 'fixed', inset: 0, backgroundImage: `linear-gradient(${T.border}22 1px,transparent 1px),linear-gradient(90deg,${T.border}22 1px,transparent 1px)`, backgroundSize: '40px 40px', pointerEvents: 'none' }} />
      <div style={{ position: 'relative', width: '100%', maxWidth: 520, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 20, padding: '36px 40px', boxShadow: '0 40px 80px #00000080' }}>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 28 }}>
          <div style={{ width: 28, height: 28, borderRadius: 7, background: T.amber, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Zap size={14} color="#000" />
          </div>
          <span style={{ color: T.amber, fontSize: 12, fontWeight: 700, fontFamily: T.font }}>HEARTH SETUP</span>
          <span style={{ marginLeft: 'auto', color: T.muted, fontSize: 11, fontFamily: T.font }}>{step + 1}/{STEPS.length}</span>
        </div>
        <Progress step={step} total={STEPS.length} />

        {/* Step 0 — Retailer */}
        {step === 0 && (
          <div style={{ animation: 'fadeIn .3s ease' }}>
            <div style={{ color: T.text, fontSize: 16, fontWeight: 700, marginBottom: 6, fontFamily: T.sans }}>Connect your electricity retailer</div>
            <div style={{ color: T.muted, fontSize: 12, marginBottom: 24, fontFamily: T.sans, lineHeight: 1.7 }}>Hearth uses real-time wholesale prices to control your devices automatically.</div>
            <Select label="RETAILER" value={retailer} onChange={setRetailer} options={[
              { value: 'aemo',       label: 'AEMO Spot Price (free, no account needed)' },
              { value: 'amber',      label: 'Amber Electric — 5-min wholesale billing' },
              { value: 'localvolts', label: 'Localvolts — true 5-min wholesale' },
            ]} />
            {retailer === 'amber' && <>
              <Input label="AMBER API KEY" value={amberKey} onChange={setAmberKey} type="password" placeholder="eyJhbGciOiJSUzI1NiIs..." hint="app.amber.com.au/developers → Generate Token" />
              <Input label="SITE ID" value={siteId} onChange={setSiteId} placeholder="auto" hint="Leave as 'auto' to detect automatically" />
            </>}
            {retailer === 'localvolts' && <>
              <Input label="LOCALVOLTS API KEY" value={lvKey} onChange={setLvKey} type="password" />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <Input label="NMI" value={nmi} onChange={setNmi} placeholder="1234567890" />
                <Input label="PARTNER ID" value={pid} onChange={setPid} placeholder="12345" />
              </div>
            </>}
            {retailer === 'aemo' && (
              <Select label="YOUR STATE" value={region} onChange={setRegion} options={[
                { value: 'NSW1', label: 'New South Wales' }, { value: 'VIC1', label: 'Victoria' },
                { value: 'QLD1', label: 'Queensland' }, { value: 'SA1', label: 'South Australia' }, { value: 'TAS1', label: 'Tasmania' },
              ]} />
            )}
            <Btn onClick={next} full icon={<ArrowRight size={14} />}>Continue</Btn>
          </div>
        )}

        {/* Step 1 — Battery */}
        {step === 1 && (
          <div style={{ animation: 'fadeIn .3s ease' }}>
            <div style={{ color: T.text, fontSize: 16, fontWeight: 700, marginBottom: 6, fontFamily: T.sans }}>Connect your battery</div>
            <div style={{ color: T.muted, fontSize: 12, marginBottom: 24, fontFamily: T.sans, lineHeight: 1.7 }}>Hearth controls charge/discharge based on live prices. Find the IP in your router's DHCP list.</div>
            <Input label="DEVICE NAME" value={battery.name} onChange={v => setBattery({ ...battery, name: v })} placeholder="e.g. Neovolt 50kWh" />
            <Select label="PROTOCOL" value={battery.protocol} onChange={v => setBattery({ ...battery, protocol: v })} options={[{ value: '', label: 'Select...' }, ...(DTYPE.find(d => d.type === 'battery')?.protocols || []).map(p => ({ value: p, label: p }))]} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Input label="IP ADDRESS" value={battery.host} onChange={v => setBattery({ ...battery, host: v })} placeholder="192.168.1.100" />
              <Input label="PORT" value={battery.port} onChange={v => setBattery({ ...battery, port: v })} placeholder="8080" />
            </div>
            <Input label="API KEY" value={battery.api_key} onChange={v => setBattery({ ...battery, api_key: v })} type="password" hint="Neovolt app → Settings → Developer (firmware ≥ 2.1)" />

            {/* Connection status */}
            {battery.host && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ color: T.muted, fontSize: 10, fontFamily: T.font, letterSpacing: '.06em' }}>CONNECTION TEST</span>
                {battResult.status !== 'testing' && (
                  <button onClick={retestBattery} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T.muted, display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, fontFamily: T.font, padding: '2px 6px', borderRadius: 4 }}>
                    <RefreshCw size={10} /> Retest
                  </button>
                )}
              </div>
            )}
            <ConnectionPanel result={battResult} deviceType="battery" host={battery.host} />

            <div style={{ display: 'flex', gap: 10 }}>
              <Btn variant="secondary" onClick={back} icon={<ChevronLeft size={14} />}>Back</Btn>
              <Btn variant="ghost" onClick={next}>Skip</Btn>
              <Btn onClick={next} full icon={<ArrowRight size={14} />}>Continue</Btn>
            </div>
          </div>
        )}

        {/* Step 2 — Inverter */}
        {step === 2 && (
          <div style={{ animation: 'fadeIn .3s ease' }}>
            <div style={{ color: T.text, fontSize: 16, fontWeight: 700, marginBottom: 6, fontFamily: T.sans }}>Connect your solar inverter</div>
            <div style={{ color: T.muted, fontSize: 12, marginBottom: 20, fontFamily: T.sans, lineHeight: 1.7 }}>Plug ethernet into the LAN port behind the WiNet-S dongle. Enable in iSolarCloud: Settings → Communication → Inverter ETH port ON.</div>
            <Input label="DEVICE NAME" value={inverter.name} onChange={v => setInverter({ ...inverter, name: v })} placeholder="e.g. Sungrow 13kW" />
            <Select label="PROTOCOL" value={inverter.protocol} onChange={v => setInverter({ ...inverter, protocol: v })} options={[{ value: '', label: 'Select...' }, ...(DTYPE.find(d => d.type === 'inverter')?.protocols || []).map(p => ({ value: p, label: p }))]} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Input label="IP ADDRESS" value={inverter.host} onChange={v => setInverter({ ...inverter, host: v })} placeholder="192.168.1.101" />
              <Input label="PORT" value={inverter.port} onChange={v => setInverter({ ...inverter, port: v })} placeholder="502" hint="Modbus default" />
            </div>

            {/* Connection status */}
            {inverter.host && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ color: T.muted, fontSize: 10, fontFamily: T.font, letterSpacing: '.06em' }}>CONNECTION TEST</span>
                {invResult.status !== 'testing' && (
                  <button onClick={retestInverter} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T.muted, display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, fontFamily: T.font, padding: '2px 6px', borderRadius: 4 }}>
                    <RefreshCw size={10} /> Retest
                  </button>
                )}
              </div>
            )}
            <ConnectionPanel result={invResult} deviceType="inverter" host={inverter.host} />

            <div style={{ display: 'flex', gap: 10 }}>
              <Btn variant="secondary" onClick={back} icon={<ChevronLeft size={14} />}>Back</Btn>
              <Btn variant="ghost" onClick={next}>Skip</Btn>
              <Btn onClick={next} full icon={<ArrowRight size={14} />}>Continue</Btn>
            </div>
          </div>
        )}

        {/* Step 3 — Strategy */}
        {step === 3 && (
          <div style={{ animation: 'fadeIn .3s ease' }}>
            <div style={{ color: T.text, fontSize: 16, fontWeight: 700, marginBottom: 6, fontFamily: T.sans }}>Choose your automation strategy</div>
            <div style={{ color: T.muted, fontSize: 12, marginBottom: 20, fontFamily: T.sans }}>You can customise every rule in the Automations tab later.</div>
            {[
              { id: 'earnings', icon: '💰', label: 'Maximum Earnings',       desc: 'Discharge on every spike. Charge on negative import. Zero export on negative feed-in.' },
              { id: 'balanced', icon: '⚖️', label: 'Balanced (Recommended)', desc: 'Earns well during spikes while keeping battery reserve for home use.' },
              { id: 'selfuse',  icon: '🏠', label: 'Self-Sufficiency',       desc: 'Minimise grid use. Prioritise covering home load over selling.' },
              { id: 'none',     icon: '🔧', label: 'Manual only',            desc: 'No preset rules. Control everything yourself.' },
            ].map(p => (
              <div key={p.id} onClick={() => setStrategy(p.id)} style={{ background: strategy === p.id ? T.amberDim : T.bg, border: `2px solid ${strategy === p.id ? T.amber : T.border}`, borderRadius: 10, padding: '12px 14px', cursor: 'pointer', marginBottom: 8, display: 'flex', gap: 12, alignItems: 'center', transition: 'background-color .15s, border-color .15s, color .15s, opacity .15s' }}>
                <span style={{ fontSize: 20 }}>{p.icon}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ color: strategy === p.id ? T.amber : T.text, fontSize: 13, fontWeight: 700, fontFamily: T.sans }}>{p.label}</div>
                  <div style={{ color: T.muted, fontSize: 11, fontFamily: T.sans, marginTop: 2 }}>{p.desc}</div>
                </div>
                <div style={{ width: 18, height: 18, borderRadius: '50%', border: `2px solid ${strategy === p.id ? T.amber : T.border}`, background: strategy === p.id ? T.amber : 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {strategy === p.id && <Check size={10} color="#000" />}
                </div>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <Btn variant="secondary" onClick={back} icon={<ChevronLeft size={14} />}>Back</Btn>
              <Btn onClick={next} full icon={<ArrowRight size={14} />}>Finish Setup</Btn>
            </div>
          </div>
        )}

        {/* Step 4 — Done */}
        {step === 4 && (
          <div style={{ textAlign: 'center', animation: 'fadeIn .3s ease' }}>
            <div style={{ fontSize: 52, marginBottom: 16 }}>🚀</div>
            <div style={{ color: T.text, fontSize: 20, fontWeight: 700, fontFamily: T.sans, marginBottom: 8 }}>You're all set!</div>
            <div style={{ color: T.muted, fontSize: 13, fontFamily: T.sans, marginBottom: 24, lineHeight: 1.7 }}>
              Configuration saved. Hearth is polling prices and reading your devices every 15 seconds.
            </div>
            {setupError && (
              <div style={{ background: `${T.red}15`, border: `1px solid ${T.red}40`, borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: T.red, fontSize: 12, fontFamily: T.sans, textAlign: 'left' }}>
                {setupError}
              </div>
            )}
            <Btn onClick={finish} disabled={saving} full icon={saving ? undefined : <Zap size={14} />}>
              {saving ? 'Saving configuration…' : 'Launch Dashboard'}
            </Btn>
          </div>
        )}
      </div>
    </div>
  );
}
