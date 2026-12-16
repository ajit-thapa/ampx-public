import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import {
  supabase,
  getSystemState,
  getDevices,
  getAutomations,
  getAlerts,
  getEarnings,
  getPriceHistory,
  getSettings,
  upsertSettings,
} from '../lib/supabase';
import { useAuth } from './AuthContext';
import { apiFetch } from '../lib/api';
import type { SystemState, Device, Automation, Alert, Earning, PricePoint, Settings } from '../types';

interface ControlResult {
  ok: boolean;
  error?: string;
  [key: string]: unknown;
}

interface AppContextValue {
  systemState: SystemState | null;
  prices: PricePoint[];
  devices: Device[];
  setDevices: Dispatch<SetStateAction<Device[]>>;
  automations: Automation[];
  setAutomations: Dispatch<SetStateAction<Automation[]>>;
  alerts: Alert[];
  setAlerts: Dispatch<SetStateAction<Alert[]>>;
  clearAlertsLocal: () => Promise<void>;
  earnings: Earning[];
  settings: Settings | null;
  saveSettings: (newSettings: Partial<Settings>) => Promise<boolean>;
  loading: boolean;
  backendOnline: boolean;
  sendControl: (device: string, command: string, power?: number, value?: number) => Promise<ControlResult>;
  forceRefresh: () => Promise<void>;
  loadAll: () => Promise<void>;
}

const AppContext = createContext<AppContextValue>({} as AppContextValue);

// API calls use relative paths (/api/*) — same origin in production.
// In development, Vite proxies /api → localhost:8001 (see vite.config.ts).
function resolveApiBase(backendUrl?: string | null): string {
  return backendUrl?.replace(/\/$/, '') ?? '';
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  const [systemState, setSystemState] = useState<SystemState | null>(null);
  const [prices, setPrices]           = useState<PricePoint[]>([]);
  const [devices, setDevices]         = useState<Device[]>([]);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [alerts, setAlerts]           = useState<Alert[]>([]);
  const [earnings, setEarnings]       = useState<Earning[]>([]);
  const [settings, setSettings]       = useState<Settings | null>(null);
  const [loading, setLoading]         = useState(true);
  const [backendOnline, setBackendOnline] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user) return;

    setLoading(true);

    const [ss, devs, autos, alrt, earn, priceH, sett] = await Promise.all([
      getSystemState(user.id),
      getDevices(user.id),
      getAutomations(user.id),
      getAlerts(user.id, 50),
      getEarnings(user.id, 7),
      getPriceHistory(user.id, 6),
      getSettings(user.id),
    ]);

    if (ss.data)    setSystemState(ss.data as SystemState);
    if (devs.data)  setDevices(devs.data as Device[]);
    if (autos.data) setAutomations(autos.data as Automation[]);
    if (alrt.data)  setAlerts(alrt.data as Alert[]);
    if (earn.data)  setEarnings(earn.data as Earning[]);
    if (priceH.data) setPrices(priceH.data as PricePoint[]);
    if (sett.data)  setSettings(sett.data as Settings);

    setLoading(false);
  }, [user]);

  useEffect(() => {
    if (user) loadAll();
    else setLoading(false);
  }, [user, loadAll]);

  useEffect(() => {
    if (!user) return;

    const stateChannel = supabase
      .channel(`system_state:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'system_state', filter: `user_id=eq.${user.id}` },
        (payload) => { if (payload.new) setSystemState(payload.new as SystemState); })
      .subscribe();

    const alertChannel = supabase
      .channel(`alerts:${user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'alerts', filter: `user_id=eq.${user.id}` },
        (payload) => { if (payload.new) setAlerts((prev) => [payload.new as Alert, ...prev.slice(0, 49)]); })
      .subscribe();

    const priceChannel = supabase
      .channel(`prices:${user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'price_history', filter: `user_id=eq.${user.id}` },
        (payload) => {
          if (payload.new) {
            setPrices((prev) => {
              const updated = [...prev, payload.new as PricePoint];
              const cutoff = Date.now() - 6 * 3600 * 1000;
              return updated.filter((p) => new Date(p.recorded_at).getTime() > cutoff);
            });
          }
        })
      .subscribe();

    return () => {
      supabase.removeChannel(stateChannel);
      supabase.removeChannel(alertChannel);
      supabase.removeChannel(priceChannel);
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const apiBase = resolveApiBase(settings?.backend_url);

    const check = async () => {
      try {
        const r = await fetch(`${apiBase}/api/health`, { signal: AbortSignal.timeout(3000) });
        setBackendOnline(r.ok);
      } catch {
        setBackendOnline(false);
      }
    };

    check();
    const iv = setInterval(check, 30000);
    return () => clearInterval(iv);
  }, [user, settings?.backend_url]);

  useEffect(() => {
    const t = settings?.theme || 'system';
    const apply = () => {
      const isDark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.classList.toggle('dark', isDark);
    };
    apply();
    if (t === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [settings?.theme]);

  const sendControl = useCallback(
    async (device: string, command: string, power = 0, value = 0): Promise<ControlResult> => {
      const apiBase = resolveApiBase(settings?.backend_url);
      try {
        const r = await apiFetch('/api/control', {
          method: 'POST',
          body: JSON.stringify({ device, command, power, value }),
          signal: AbortSignal.timeout(8000),
        }, apiBase);
        if (!r.ok) return { ok: false, error: ((await r.json()) as { detail?: string }).detail || `Server returned ${r.status}` };
        return await r.json() as ControlResult;
      } catch (e) {
        return { ok: false, error: (e as Error).message };
      }
    },
    [settings]
  );

  const forceRefresh = useCallback(async () => {
    const apiBase = settings?.backend_url?.replace(/\/$/, '') || '';
    try {
      await apiFetch('/api/refresh', { method: 'POST', signal: AbortSignal.timeout(5000) }, apiBase);
    } catch { /* backend offline */ }
  }, [settings]);

  const saveSettings = useCallback(
    async (newSettings: Partial<Settings>): Promise<boolean> => {
      if (!user) return false;
      const { error } = await upsertSettings(user.id, newSettings as Record<string, unknown>);
      if (!error) setSettings((prev) => ({ ...prev, ...newSettings } as Settings));
      return !error;
    },
    [user, settings] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const clearAlertsLocal = useCallback(async () => {
    if (!user) return;
    const { clearAlerts } = await import('../lib/supabase');
    await clearAlerts(user.id);
    setAlerts([]);
  }, [user]);

  return (
    <AppContext.Provider value={{
      systemState, prices, devices, setDevices, automations, setAutomations,
      alerts, setAlerts, clearAlertsLocal, earnings, settings, saveSettings,
      loading, backendOnline, sendControl, forceRefresh, loadAll,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);
