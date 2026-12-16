import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, Cell, AreaChart, Area, CartesianGrid } from 'recharts';
import { T, fp, getTier } from '../constants';
import { Card, Spinner } from '../components/UI';
import { useApp } from '../context/AppContext';

export default function Forecast() {
  const { prices, systemState } = useApp();

  const chartData = prices.map(p => ({
    label: new Date(p.recorded_at).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', hour12: false }),
    price: Number(p.import_price),
    feedIn: Number(p.feedin_price),
    renewables: Number(p.renewables),
  }));

  if (chartData.length === 0) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 300, gap: 12 }}>
      <Spinner size={28} />
      <div style={{ color: T.muted, fontSize: 13, fontFamily: T.sans }}>Collecting price data…</div>
      <div style={{ color: T.muted, fontSize: 11, fontFamily: T.sans }}>Price history builds up as the backend polls. Check back in a few minutes.</div>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card title={`PRICE HISTORY — LAST ${chartData.length} INTERVALS`}>
        <ResponsiveContainer width="100%" height={230}>
          <BarChart data={chartData} barSize={10}>
            <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
            <XAxis dataKey="label" tick={{ fill: T.muted, fontSize: 9, fontFamily: T.font }} tickLine={false} axisLine={false} interval={Math.floor(chartData.length / 8)} />
            <YAxis tick={{ fill: T.muted, fontSize: 9, fontFamily: T.font }} tickLine={false} axisLine={false} tickFormatter={(v: number) => v >= 100 ? `$${(v / 100).toFixed(0)}` : `${v}¢`} />
            <Tooltip contentStyle={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 11, fontFamily: T.font }} formatter={(v: number) => [fp(v), 'Import']} />
            <ReferenceLine y={0} stroke={T.border} />
            <ReferenceLine y={300} stroke={T.purple} strokeDasharray="4 4" label={{ value: 'Spike', fill: T.purple, fontSize: 9, position: 'insideTopRight' }} />
            <Bar dataKey="price" radius={[3, 3, 0, 0]}>
              {chartData.map((d, i) => <Cell key={i} fill={getTier(d.price).color} opacity={1} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Card>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <Card title="FEED-IN PRICE HISTORY">
          <ResponsiveContainer width="100%" height={150}>
            <AreaChart data={chartData}>
              <defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={T.green} stopOpacity={.3} /><stop offset="95%" stopColor={T.green} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: T.muted, fontSize: 9 }} tickLine={false} axisLine={false} interval={Math.floor(chartData.length / 6)} />
              <YAxis tick={{ fill: T.muted, fontSize: 9 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}¢`} />
              <Tooltip contentStyle={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 11 }} formatter={(v: number) => [fp(v), 'Feed-in']} />
              <ReferenceLine y={0} stroke={T.red} strokeDasharray="3 3" />
              <Area type="monotone" dataKey="feedIn" stroke={T.green} fill="url(#fg)" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </Card>
        <Card title="GRID RENEWABLES %">
          <ResponsiveContainer width="100%" height={150}>
            <AreaChart data={chartData}>
              <defs><linearGradient id="rg" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={T.lime} stopOpacity={.3} /><stop offset="95%" stopColor={T.lime} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: T.muted, fontSize: 9 }} tickLine={false} axisLine={false} interval={Math.floor(chartData.length / 6)} />
              <YAxis tick={{ fill: T.muted, fontSize: 9 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}%`} domain={[0, 100]} />
              <Tooltip contentStyle={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 11 }} formatter={(v: number) => [`${Number(v).toFixed(0)}%`, 'Renewables']} />
              <Area type="monotone" dataKey="renewables" stroke={T.lime} fill="url(#rg)" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </Card>
      </div>
      {systemState && (
        <Card title="CURRENT READINGS">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10 }}>
            {[
              { l: 'Import',  v: fp(systemState.import_price),  c: getTier(systemState.import_price).color },
              { l: 'Feed-in', v: fp(systemState.feedin_price),  c: (systemState.feedin_price ?? 0) < 0 ? T.red : T.green },
              { l: 'Solar',   v: `${Number(systemState.solar_kw || 0).toFixed(1)}kW`, c: T.amber },
              { l: 'SoC',     v: `${Number(systemState.soc || 0).toFixed(0)}%`,       c: T.cyan },
            ].map(({ l, v, c }) => (
              <div key={l} style={{ background: T.bg, borderRadius: 8, padding: '10px 12px' }}>
                <div style={{ color: T.muted, fontSize: 9, fontFamily: T.font }}>{l}</div>
                <div style={{ color: c, fontSize: 18, fontWeight: 700, fontFamily: T.font, marginTop: 2 }}>{v}</div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
