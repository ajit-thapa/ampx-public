import { T, fkw } from '../constants';
import type { Tier } from '../constants';

interface PowerFlowProps {
  solar: number;
  batt: number;
  grid: number;
  home: number;
  soc: number;
  tier: Tier;
}

export default function PowerFlow({ solar, batt, grid, home, soc, tier }: PowerFlowProps) {
  const ex = grid < 0, bc = batt < 0;
  const active = (v: number) => Math.abs(v) > 0.05;
  return (
    <div style={{ position: 'relative', width: '100%', paddingTop: '72%' }}>
      <svg viewBox="0 0 520 380" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}>
        {/* Lines */}
        {active(solar) && <><line x1={140} y1={75} x2={255} y2={170} stroke={T.amber + '22'} strokeWidth={6} /><line x1={140} y1={75} x2={255} y2={170} stroke={T.amber} strokeWidth={2.5} strokeDasharray="12 8" style={{ animation: 'flow .9s linear infinite' }} /></>}
        {!active(solar) && <line x1={140} y1={75} x2={255} y2={170} stroke={T.border} strokeWidth={2} />}
        {active(grid) && <><line x1={380} y1={75} x2={265} y2={170} stroke={(ex ? T.green : T.red) + '22'} strokeWidth={6} /><line x1={380} y1={75} x2={265} y2={170} stroke={ex ? T.green : T.red} strokeWidth={2.5} strokeDasharray="12 8" style={{ animation: `flow .9s linear infinite ${ex ? 'reverse' : 'normal'}` }} /></>}
        {!active(grid) && <line x1={380} y1={75} x2={265} y2={170} stroke={T.border} strokeWidth={2} />}
        {active(batt) && <><line x1={260} y1={205} x2={260} y2={290} stroke={(bc ? T.cyan : T.lime) + '22'} strokeWidth={6} /><line x1={260} y1={205} x2={260} y2={290} stroke={bc ? T.cyan : T.lime} strokeWidth={2.5} strokeDasharray="12 8" style={{ animation: `flow .9s linear infinite ${!bc ? 'reverse' : 'normal'}` }} /></>}
        {!active(batt) && <line x1={260} y1={205} x2={260} y2={290} stroke={T.border} strokeWidth={2} />}
        {/* Solar */}
        <circle cx={140} cy={65} r={36} fill={T.surface} stroke={T.amber} strokeWidth={1.5} />
        <text x={140} y={72} textAnchor="middle" fontSize={22}>☀️</text>
        <text x={140} y={42} textAnchor="middle" fill={T.amber} fontSize={10} fontFamily={T.font} fontWeight="bold">{fkw(solar)}</text>
        <text x={140} y={112} textAnchor="middle" fill={T.muted} fontSize={9} fontFamily={T.font}>Solar</text>
        {/* Grid */}
        <circle cx={380} cy={65} r={36} fill={T.surface} stroke={ex ? T.green : T.red} strokeWidth={1.5} />
        <text x={380} y={72} textAnchor="middle" fontSize={22}>{ex ? '📤' : '📥'}</text>
        <text x={380} y={42} textAnchor="middle" fill={ex ? T.green : T.red} fontSize={10} fontFamily={T.font} fontWeight="bold">{fkw(grid)}</text>
        <text x={380} y={112} textAnchor="middle" fill={T.muted} fontSize={9} fontFamily={T.font}>{ex ? 'Exporting' : 'Importing'}</text>
        {/* Home */}
        <circle cx={260} cy={165} r={40} fill={T.surface} stroke={T.borderHi} strokeWidth={1.5} />
        <text x={260} y={173} textAnchor="middle" fontSize={24}>🏠</text>
        <text x={260} y={142} textAnchor="middle" fill={T.muted} fontSize={10} fontFamily={T.font}>{fkw(home)}</text>
        {/* Battery */}
        <rect x={216} y={292} width={88} height={52} rx={12} fill={T.surface} stroke={tier.color} strokeWidth={1.5} />
        <rect x={224} y={322} width={72} height={7} rx={3} fill={T.border} />
        <rect x={224} y={322} width={Math.max(0, Math.min(100, soc || 0) * .72)} height={7} rx={3} fill={tier.color} style={{ transition: 'width .6s' }} />
        <text x={260} y={313} textAnchor="middle" fill={tier.color} fontSize={12} fontFamily={T.font} fontWeight="bold">{(soc || 0).toFixed(0)}%</text>
        <text x={260} y={334} textAnchor="middle" fill={T.muted} fontSize={8} fontFamily={T.font}>{bc ? '▲ Charging' : active(batt) ? '▼ Discharging' : '— Idle'}</text>
        <text x={260} y={368} textAnchor="middle" fill={T.muted} fontSize={8} fontFamily={T.font}>Battery · {fkw(batt)}</text>
      </svg>
    </div>
  );
}
