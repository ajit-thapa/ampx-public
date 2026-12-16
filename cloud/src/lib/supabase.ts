import { createClient } from '@supabase/supabase-js';

// Env vars baked at build time — fall back to localStorage for runtime config
const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL ||
  localStorage.getItem('sb_url') || '';
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  localStorage.getItem('sb_key') || '';

export const isSupabaseConfigured: boolean =
  SUPABASE_URL.startsWith('http') && SUPABASE_ANON_KEY.length > 20;

export const supabase = createClient(
  SUPABASE_URL || 'https://placeholder.supabase.co',
  SUPABASE_ANON_KEY || 'placeholder-key',
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
    realtime: {
      params: { eventsPerSecond: 10 },
    },
  }
);

// ── AUTH HELPERS ──────────────────────────────────────────────
export const signUp = (email: string, password: string, fullName: string) =>
  supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });

export const signIn = (email: string, password: string) =>
  supabase.auth.signInWithPassword({ email, password });

export const signOut = () => supabase.auth.signOut();

export const getSession = () => supabase.auth.getSession();

// ── PROFILE ───────────────────────────────────────────────────
export const getProfile = async (userId: string) => {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();
  return { data, error };
};

export const markSetupComplete = async (userId: string, retailer: string) => {
  return supabase
    .from('profiles')
    .upsert({ id: userId, setup_completed: true, retailer, updated_at: new Date().toISOString() }, { onConflict: 'id' });
};

// ── SETTINGS ─────────────────────────────────────────────────
export const getSettings = async (userId: string) => {
  const { data, error } = await supabase
    .from('settings')
    .select('*')
    .eq('user_id', userId)
    .single();
  return { data, error };
};

export const upsertSettings = async (userId: string, settings: Record<string, unknown>) => {
  return supabase.from('settings').upsert(
    { ...settings, user_id: userId, updated_at: new Date().toISOString() },
    { onConflict: 'user_id' }
  );
};

// ── DEVICES ───────────────────────────────────────────────────
export const getDevices = async (userId: string) => {
  return supabase
    .from('devices')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
};

export const upsertDevice = async (userId: string, device: Record<string, unknown>) => {
  const { id, ...rest } = device as { id?: string; [key: string]: unknown };
  if (id && !String(id).startsWith('temp_')) {
    return supabase.from('devices').update({ ...rest, updated_at: new Date().toISOString() }).eq('id', id);
  }
  return supabase.from('devices').insert({ ...rest, user_id: userId });
};

export const deleteDevice = async (deviceId: string) => {
  return supabase.from('devices').delete().eq('id', deviceId);
};

// ── AUTOMATIONS ───────────────────────────────────────────────
export const getAutomations = async (userId: string) => {
  return supabase
    .from('automations')
    .select('*, devices(name, type)')
    .eq('user_id', userId)
    .order('sort_order', { ascending: true });
};

export const upsertAutomation = async (userId: string, automation: Record<string, unknown>) => {
  const { id, devices: _d, ...rest } = automation as { id?: string; devices?: unknown; [key: string]: unknown };
  if (id && !String(id).startsWith('temp_')) {
    return supabase.from('automations').update({ ...rest, updated_at: new Date().toISOString() }).eq('id', id);
  }
  return supabase.from('automations').insert({ ...rest, user_id: userId });
};

export const deleteAutomation = async (autoId: string) => {
  return supabase.from('automations').delete().eq('id', autoId);
};

// ── SYSTEM STATE ─────────────────────────────────────────────
export const getSystemState = async (userId: string) => {
  return supabase.from('system_state').select('*').eq('user_id', userId).single();
};

// ── PRICE HISTORY ────────────────────────────────────────────
export const getPriceHistory = async (userId: string, hours = 4) => {
  const since = new Date(Date.now() - hours * 3600 * 1000).toISOString();
  return supabase
    .from('price_history')
    .select('*')
    .eq('user_id', userId)
    .gte('recorded_at', since)
    .order('recorded_at', { ascending: true });
};

// ── EARNINGS ─────────────────────────────────────────────────
export const getEarnings = async (userId: string, days = 7) => {
  const since = new Date(Date.now() - days * 86400 * 1000).toISOString().split('T')[0];
  return supabase
    .from('earnings')
    .select('*')
    .eq('user_id', userId)
    .gte('date', since)
    .order('date', { ascending: true });
};

// ── ALERTS ───────────────────────────────────────────────────
export const getAlerts = async (userId: string, limit = 50) => {
  return supabase
    .from('alerts')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
};

export const clearAlerts = async (userId: string) => {
  return supabase.from('alerts').delete().eq('user_id', userId);
};
