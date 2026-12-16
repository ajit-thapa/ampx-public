// ─── THEME ────────────────────────────────────────────────────
export const T = {
  bg: 'var(--bg)', surface: 'var(--surface)', card: 'var(--card)',
  border: 'var(--border)', borderHi: 'var(--borderHi)',
  text: 'var(--text)', muted: 'var(--muted)', dim: 'var(--dim)',
  amber: 'var(--amber)', amberDim: 'var(--amberDim)',
  cyan: 'var(--cyan)', cyanDim: 'var(--cyanDim)',
  green: 'var(--green)', greenDim: 'var(--greenDim)',
  red: 'var(--red)', redDim: 'var(--redDim)',
  purple: 'var(--purple)', purpleDim: 'var(--purpleDim)',
  orange: 'var(--orange)', lime: 'var(--lime)', yellow: 'var(--yellow)',
  font: '"IBM Plex Mono", "Courier New", monospace',
  sans: '"DM Sans", system-ui, sans-serif',
} as const;

export const fp = (p: number | null | undefined): string =>
  (p === null || p === undefined) ? '--' : Math.abs(p) >= 100 ? `$${(p / 100).toFixed(2)}` : `${Number(p).toFixed(1)}¢`;

export const fkw = (kw: number | null | undefined): string =>
  `${Math.abs(kw || 0).toFixed(1)}kW`;

export interface Tier {
  label: string;
  color: string;
  bg: string;
  emoji: string;
}

export function getTier(p: number | null | undefined): Tier {
  const n = Number(p) || 0;
  if (n < 0)   return { label: 'NEGATIVE', color: T.cyan,    bg: T.cyanDim,   emoji: '💎' };
  if (n < 5)   return { label: 'XTR LOW',  color: T.green,   bg: T.greenDim,  emoji: '🌿' };
  if (n < 15)  return { label: 'VERY LOW', color: 'color-mix(in srgb, var(--green) 80%, white)', bg: 'color-mix(in srgb, var(--green) 15%, transparent)', emoji: '✅' };
  if (n < 25)  return { label: 'LOW',      color: T.lime,    bg: 'color-mix(in srgb, var(--lime) 15%, transparent)', emoji: '🟢' };
  if (n < 40)  return { label: 'NEUTRAL',  color: T.yellow,  bg: 'color-mix(in srgb, var(--yellow) 15%, transparent)', emoji: '🟡' };
  if (n < 100) return { label: 'HIGH',     color: T.orange,  bg: 'color-mix(in srgb, var(--orange) 15%, transparent)', emoji: '🟠' };
  if (n < 300) return { label: 'V. HIGH',  color: T.red,     bg: T.redDim,    emoji: '🔴' };
  return        { label: '⚡ SPIKE',       color: T.purple,  bg: T.purpleDim, emoji: '⚡' };
}

// ─── DEVICE CATALOGUE ─────────────────────────────────────────
export interface DeviceType {
  type: string;
  label: string;
  color: string;
  protocols: string[];
}

export const DTYPE: DeviceType[] = [
  { type: 'battery',   label: 'Battery / Storage',     color: T.cyan,
    protocols: ['Neovolt Modbus TCP (port 502, slave 85)', 'ByteWatt / Neovolt REST API', 'Sungrow Battery Modbus', 'Tesla Powerwall API', 'BYD Battery-Box', 'AlphaESS Modbus', 'Pylontech RS485', 'Generic Modbus RTU'] },
  { type: 'inverter',  label: 'Solar Inverter',         color: T.amber,
    protocols: ['Sungrow ModbusTCP2MQTT (via MQTT)', 'Sungrow SH-RT Modbus', 'Sungrow SH-RS Modbus', 'Fronius Solar API', 'SolarEdge API', 'Enphase Envoy', 'GoodWe SEMS', 'SMA Modbus', 'Huawei SUN2000', 'Generic Modbus'] },
  { type: 'ev',        label: 'EV Charger',             color: T.green,
    protocols: ['OCPP 1.6 Central System', 'ZJ Beny Modbus', 'Zappi myenergi API', 'Tesla Wall Connector', 'Wallbox API', 'Easee API'] },
];

export const DACTIONS: Record<string, string[]> = {
  battery:  ['Force Charge', 'Force Charge to 80%', 'Force Charge to 100%', 'Force Discharge', 'Force Discharge to 20%', 'Dynamic Export', 'No Battery Charge', 'Stop Force', 'Self Consume', 'Feed-in Priority', 'Hold SoC', 'Set Min SoC 10%', 'Set Min SoC 20%'],
  inverter: ['Max Export', 'Limit Export 50%', 'Zero Export', 'Normal Mode'],
  ev:       ['Start Charging', 'Stop Charging', 'Set Rate 6A', 'Set Rate 16A', 'Set Rate 32A', 'Smart Solar Mode'],
};

export interface Trigger {
  value: string;
  label: string;
  needsVal: boolean;
  unit?: string;
}

export const TRIGGERS: Trigger[] = [
  { value: 'spike',            label: 'Price spike detected (>$3/kWh)', needsVal: false },
  { value: 'negative_import',  label: 'Import price goes negative',      needsVal: false },
  { value: 'negative_feedin',  label: 'Feed-in price goes negative',     needsVal: false },
  { value: 'import_above',     label: 'Import price rises above',        needsVal: true, unit: 'c/kWh' },
  { value: 'import_below',     label: 'Import price drops below',        needsVal: true, unit: 'c/kWh' },
  { value: 'feedin_above',     label: 'Feed-in price rises above',       needsVal: true, unit: 'c/kWh' },
  { value: 'feedin_below',     label: 'Feed-in price drops below',       needsVal: true, unit: 'c/kWh' },
  { value: 'soc_below',        label: 'Battery SoC drops below',         needsVal: true, unit: '%' },
  { value: 'soc_above',        label: 'Battery SoC rises above',         needsVal: true, unit: '%' },
  { value: 'solar_above',      label: 'Solar generation exceeds',        needsVal: true, unit: 'kW' },
  { value: 'solar_below',      label: 'Solar generation drops below',    needsVal: true, unit: 'kW' },
  { value: 'renewables_above', label: 'Grid renewables above',           needsVal: true, unit: '%' },
  { value: 'grid_import',      label: 'Grid import exceeds',             needsVal: true, unit: 'kW' },
  { value: 'grid_export',      label: 'Grid export exceeds',             needsVal: true, unit: 'kW' },
  { value: 'load_above',       label: 'Home load exceeds',               needsVal: true, unit: 'kW' },
  { value: 'time_after',       label: 'Time is after',                   needsVal: true, unit: 'HH:MM' },
  { value: 'time_before',      label: 'Time is before',                  needsVal: true, unit: 'HH:MM' },
  { value: 'manual',           label: 'Manual trigger (always fires once)', needsVal: false },
];

export interface NavItem {
  k: string;
  l: string;
}

export const NAV_ITEMS: NavItem[] = [
  { k: 'dashboard',   l: 'Dashboard' },
  { k: 'forecast',    l: 'Forecast' },
  { k: 'devices',     l: 'Devices' },
  { k: 'automations', l: 'Automations' },
  { k: 'earnings',    l: 'Earnings' },
  { k: 'alerts',      l: 'Alerts' },
  { k: 'ai',          l: 'AI Advisor' },
  { k: 'plan',        l: 'Plan & Billing' },
  { k: 'help',        l: 'Help & Docs' },
  { k: 'settings',    l: 'Settings' },
];
