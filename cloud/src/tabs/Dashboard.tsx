import { T, fp, fkw, getTier } from '../constants';
import { Card, Stat, Btn, Spinner } from '../components/UI';
import PowerFlow from '../components/PowerFlow';
import { useApp } from '../context/AppContext';

const MODES = [
  { k: 'self_consumption', l: 'Self Consume' },
  { k: 'feed_in',          l: 'Max Export' },
  { k: 'forced_charge',    l: 'Force Charge' },
  { k: 'hold',             l: 'Hold SoC' },
];

export default function Dashboard() {
  const { systemState, earnings, sendControl, forceRefresh } = useApp();

  if (!systemState) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 300, gap: 16 }}>
      <Spinner size={32} />
      <div style={{ color: T.muted, fontSize: 13, fontFamily: T.sans }}>Waiting for live data from backend…</div>
      <div style={{ color: T.muted, fontSize: 11, fontFamily: T.sans }}>Make sure your backend service is running on Railway.</div>
      <Btn variant="secondary" onClick={forceRefresh} small>Retry</Btn>
    </div>
  );

  const ip    = Number(systemState.import_price)  || 0;
  const fip   = Number(systemState.feedin_price)  || 0;
  const ren   = Number(systemState.renewables)    || 0;
  const soc   = Number(systemState.soc)           || 0;
  const solar = Number(systemState.solar_kw)      || 0;
  const grid  = Number(systemState.grid_kw)       || 0;
  const load  = Number(systemState.load_kw)       || 0;
  const batt  = Number(systemState.battery_kw)    || 0;
  const mode  = systemState.mode || 'self_consumption';
  const tier  = getTier(ip);
  const ageMin = systemState.updated_at ? (Date.now() - new Date(systemState.updated_at).getTime()) / 60000 : 0;

  const today  = earnings?.find(e => e.date === new Date().toISOString().split('T')[0]);
  const earned = Number(today?.earned_dollars) || 0;
  const cost   = Number(today?.cost_dollars)   || 0;
  const net    = earned - cost;

  const setMode = async (m: string) => {
    await sendControl('neovolt', m === 'feed_in' ? 'forced_discharge' : m === 'forced_charge' ? 'forced_charge' : m === 'hold' ? 'hold' : 'self_consumption');
    await sendControl('sungrow', m === 'feed_in' ? 'feed_in' : m === 'forced_charge' ? 'forced_charge' : 'self_consumption');
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
      {/* Power flow */}
      <Card style={{ gridRow: '1/3' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span style={{ color: T.muted, fontSize: 10, fontFamily: T.font, letterSpacing: '.1em' }}>LIVE POWER FLOW</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ background: tier.bg, color: tier.color, border: `1px solid ${tier.color}40`, borderRadius: 20, padding: '3px 12px', fontSize: 10, fontFamily: T.font, fontWeight: 700 }}>{tier.emoji} {tier.label}</span>
            <span style={{ color: ageMin > 2 ? T.amber : T.muted, fontSize: 9, fontFamily: T.font }}>{systemState.updated_at ? `${ageMin > 2 ? 'Stale · ' : ''}Updated ${new Date(systemState.updated_at).toLocaleTimeString()}` : 'No update time'}</span>
          </div>
        </div>
        <PowerFlow solar={solar} batt={batt} grid={grid} home={load} soc={soc} tier={tier} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, marginTop: 12 }}>
          {[
            { l: 'Sungrow', v: systemState.sungrow_status },
            { l: 'Neovolt', v: systemState.neovolt_status },
            { l: 'Source',  v: systemState.source?.toUpperCase() },
            { l: 'Mode',    v: mode.replace('_', ' ') },
          ].map(({ l, v }) => (
            <div key={l} style={{ background: T.bg, borderRadius: 8, padding: '8px 10px' }}>
              <div style={{ color: T.muted, fontSize: 9, fontFamily: T.font }}>{l}</div>
              <div style={{ color: v === 'online' ? T.green : v === 'offline' ? T.red : T.muted, fontSize: 11, fontFamily: T.font, fontWeight: 600, marginTop: 2, textTransform: 'capitalize' }}>{v || '—'}</div>
            </div>
          ))}
        </div>
      </Card>

      {/* Prices + Mode */}
      <Card>
        <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, letterSpacing: '.1em', marginBottom: 16 }}>LIVE PRICES</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 20 }}>
          <Stat label="Import"     value={fp(ip)}              color={tier.color} />
          <Stat label="Feed-in"    value={fp(fip)}             color={fip < 0 ? T.red : T.green} />
          <Stat label="Renewables" value={`${ren.toFixed(0)}%`} color={T.lime} />
        </div>
        <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, marginBottom: 10 }}>BATTERY MODE</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {MODES.map(m => (
            <button key={m.k} onClick={() => setMode(m.k)} style={{ padding: '7px 14px', borderRadius: 20, fontSize: 10, cursor: 'pointer', border: `1px solid ${mode === m.k ? tier.color : T.border}`, background: mode === m.k ? tier.color + '22' : 'transparent', color: mode === m.k ? tier.color : T.muted, fontWeight: mode === m.k ? 700 : 400, fontFamily: T.font, transition: 'background-color .2s, border-color .2s, color .2s, opacity .2s' }}>{m.l}</button>
          ))}
        </div>
      </Card>

      {/* Today's earnings */}
      <Card>
        <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, letterSpacing: '.1em', marginBottom: 16 }}>TODAY'S PERFORMANCE</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 12 }}>
          <Stat label="Earned" value={`$${earned.toFixed(2)}`} color={T.green} />
          <Stat label="Spent"  value={`$${cost.toFixed(2)}`}   color={T.red} />
          <Stat label="Net"    value={`${net >= 0 ? '+' : ''}$${net.toFixed(2)}`} color={net >= 0 ? T.green : T.red} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div style={{ background: T.bg, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ color: T.muted, fontSize: 9, fontFamily: T.font }}>Solar</div>
            <div style={{ color: T.amber, fontSize: 18, fontWeight: 700, fontFamily: T.font, marginTop: 2 }}>{fkw(solar)}</div>
          </div>
          <div style={{ background: T.bg, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ color: T.muted, fontSize: 9, fontFamily: T.font }}>Battery SoC</div>
            <div style={{ color: tier.color, fontSize: 18, fontWeight: 700, fontFamily: T.font, marginTop: 2 }}>{soc.toFixed(0)}%</div>
          </div>
        </div>
      </Card>
    </div>
  );
}
