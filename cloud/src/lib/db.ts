import { Account, Channel, Client, ID, Query, Realtime, TablesDB } from 'appwrite';
import type { Models } from 'appwrite';

// AmpX Cloud talks to Appwrite for sign-in, the user's own rows and live updates.
// Build-time env vars win; a self-hoster can also enter them on the sign-in page (kept in localStorage).
const ENDPOINT =
  import.meta.env.VITE_APPWRITE_ENDPOINT ||
  localStorage.getItem('aw_endpoint') || '';
const PROJECT =
  import.meta.env.VITE_APPWRITE_PROJECT_ID ||
  localStorage.getItem('aw_project') || '';
export const DB = import.meta.env.VITE_APPWRITE_DATABASE_ID || 'ampx';

export const isDbConfigured: boolean = ENDPOINT.startsWith('http') && PROJECT.length > 3;

export const client = new Client()
  .setEndpoint(ENDPOINT || 'https://placeholder.invalid/v1')
  .setProject(PROJECT || 'placeholder');
export const account = new Account(client);
const tables = new TablesDB(client);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type Result<T> = { data: T | null; error: Error | null };

const JSON_COLUMNS: Record<string, string[]> = { system_state: ['advisor_tips'], devices: ['meta'] };
const SYSTEM = new Set(['id', 'created_at', 'updated_at', 'user_id']);

// Appwrite row → the shape the app uses (id, created_at, updated_at; JSON columns decoded).
export function fromRow(table: string, r: Models.Row | Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(r)) if (!k.startsWith('$')) out[k] = v;
  const row = r as Row;
  out.id = row.$id; out.created_at = row.$createdAt; out.updated_at = row.$updatedAt;
  for (const c of JSON_COLUMNS[table] ?? []) {
    if (typeof out[c] === 'string') { try { out[c] = JSON.parse(out[c] as string); } catch { /* keep text */ } }
  }
  return out;
}

function toData(table: string, data: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(data)) {
    if (SYSTEM.has(k) || k === 'devices') continue;
    out[k] = (JSON_COLUMNS[table] ?? []).includes(k) && v !== null && typeof v !== 'string' ? JSON.stringify(v) : v;
  }
  return out;
}

async function wrap<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try { return { data: await fn(), error: null }; }
  catch (e) { return { data: null, error: e as Error }; }
}

async function list(table: string, queries: string[]): Promise<Result<Row[]>> {
  return wrap(async () => {
    const r = await tables.listRows({ databaseId: DB, tableId: table, queries: [...queries, Query.limit(1000)] });
    return r.rows.map(x => fromRow(table, x));
  });
}

async function one(table: string, rowId: string): Promise<Result<Row>> {
  return wrap(async () => fromRow(table, await tables.getRow({ databaseId: DB, tableId: table, rowId })));
}

async function update(table: string, rowId: string, data: Row): Promise<Result<Row>> {
  return wrap(async () => fromRow(table, await tables.updateRow({ databaseId: DB, tableId: table, rowId, data: toData(table, data) })));
}

// ── AUTH ──────────────────────────────────────────────────────
const announce = <T,>(v: T): T => { window.dispatchEvent(new Event('ampx-auth')); return v; };

export const signUp = (email: string, password: string, fullName: string) =>
  wrap(async () => {
    await account.create({ userId: ID.unique(), email, password, name: fullName });
    return announce(await account.createEmailPasswordSession({ email, password }));
  });

export const signIn = (email: string, password: string) =>
  wrap(async () => announce(await account.createEmailPasswordSession({ email, password })));

export const signOut = async () => {
  jwtCache = null;
  try { await account.deleteSession({ sessionId: 'current' }); } catch { /* already signed out */ }
  window.dispatchEvent(new Event('ampx-auth'));
};

export const currentUser = async (): Promise<Models.User | null> => {
  try { return await account.get(); } catch { return null; }
};

// Password reset: Appwrite emails a link back to this app with ?userId=…&secret=….
export const sendRecovery = (email: string) =>
  wrap(() => account.createRecovery({ email, url: `${window.location.origin}/` }));

export const finishRecovery = (userId: string, secret: string, password: string) =>
  wrap(() => account.updateRecovery({ userId, secret, password }));

// A short-lived JWT the backend checks with Appwrite. Appwrite JWTs last 15 minutes; renew early.
let jwtCache: { jwt: string; until: number } | null = null;
export async function getJwt(): Promise<string | null> {
  if (jwtCache && jwtCache.until > Date.now()) return jwtCache.jwt;
  try {
    const { jwt } = await account.createJWT();
    jwtCache = { jwt, until: Date.now() + 10 * 60 * 1000 };
    return jwt;
  } catch {
    jwtCache = null;
    return null;
  }
}

// ── PROFILE (the backend creates it on first sign-in) ────────
export const getProfile = (userId: string) => one('profiles', userId);

export const markSetupComplete = (userId: string, retailer: string) =>
  update('profiles', userId, { setup_completed: true, retailer });

// ── SETTINGS (created by the backend; the user may update their own) ──
export const getSettings = (userId: string) => one('settings', userId);

export const upsertSettings = (userId: string, settings: Row) => update('settings', userId, settings);

// ── DEVICES ───────────────────────────────────────────────────
export const getDevices = (userId: string) =>
  list('devices', [Query.equal('user_id', userId), Query.orderAsc('$createdAt')]);

export const upsertDevice = async (userId: string, device: Row) => {
  const { id, ...rest } = device as { id?: string; [key: string]: unknown };
  if (id && !String(id).startsWith('temp_')) return update('devices', id, rest);
  return wrap(async () => fromRow('devices', await tables.createRow({
    databaseId: DB, tableId: 'devices', rowId: ID.unique(), data: toData('devices', { ...rest, user_id: userId }) as never,
  })));
};

export const deleteDevice = (deviceId: string) =>
  wrap(() => tables.deleteRow({ databaseId: DB, tableId: 'devices', rowId: deviceId }));

// ── AUTOMATIONS ───────────────────────────────────────────────
export const getAutomations = async (userId: string) => {
  const [autos, devs] = await Promise.all([
    list('automations', [Query.equal('user_id', userId), Query.orderAsc('sort_order')]),
    list('devices', [Query.equal('user_id', userId)]),
  ]);
  if (autos.error || !autos.data) return autos;
  const byId = new Map((devs.data ?? []).map(d => [d.id as string, d]));
  return {
    data: autos.data.map(a => {
      const d = byId.get(a.action_device_id as string);
      return { ...a, devices: d ? { name: d.name, type: d.type } : null };
    }),
    error: null,
  };
};

export const upsertAutomation = async (userId: string, automation: Row) => {
  const { id, ...rest } = automation as { id?: string; [key: string]: unknown };
  if (id && !String(id).startsWith('temp_')) return update('automations', id, rest);
  return wrap(async () => fromRow('automations', await tables.createRow({
    databaseId: DB, tableId: 'automations', rowId: ID.unique(), data: toData('automations', { ...rest, user_id: userId }) as never,
  })));
};

export const deleteAutomation = (autoId: string) =>
  wrap(() => tables.deleteRow({ databaseId: DB, tableId: 'automations', rowId: autoId }));

// ── SYSTEM STATE ─────────────────────────────────────────────
export const getSystemState = (userId: string) => one('system_state', userId);

// ── PRICE HISTORY ────────────────────────────────────────────
export const getPriceHistory = (userId: string, hours = 4) => {
  const since = new Date(Date.now() - hours * 3600 * 1000).toISOString();
  return list('price_history', [Query.equal('user_id', userId), Query.greaterThanEqual('recorded_at', since),
    Query.orderAsc('recorded_at')]);
};

// ── EARNINGS ─────────────────────────────────────────────────
export const getEarnings = (userId: string, days = 7) => {
  const since = new Date(Date.now() - days * 86400 * 1000).toISOString().split('T')[0];
  return list('earnings', [Query.equal('user_id', userId), Query.greaterThanEqual('date', since), Query.orderAsc('date')]);
};

// ── ALERTS ───────────────────────────────────────────────────
export const getAlerts = (userId: string, limit = 50) =>
  wrap(async () => {
    const r = await tables.listRows({ databaseId: DB, tableId: 'alerts',
      queries: [Query.equal('user_id', userId), Query.orderDesc('$createdAt'), Query.limit(limit)] });
    return r.rows.map(x => fromRow('alerts', x));
  });

// ── LIVE UPDATES ─────────────────────────────────────────────
// Appwrite only sends rows the signed-in user may read, so no user filter is needed here.
export type RowEvent = { table: string; row: Row; created: boolean; deleted: boolean };

export function subscribeRows(tableIds: string[], onEvent: (e: RowEvent) => void): () => void {
  const realtime = new Realtime(client);
  const channels = tableIds.map(t => Channel.tablesdb(DB).table(t).row());
  let sub: { close: () => Promise<void> } | null = null;
  let stopped = false;
  realtime.subscribe(channels, (msg) => {
    const table = tableIds.find(t => msg.channels.some(c => c.includes(`.tables.${t}.`)));
    if (!table) return;
    onEvent({
      table,
      row: fromRow(table, msg.payload as Row),
      created: msg.events.some(ev => ev.endsWith('.create')),
      deleted: msg.events.some(ev => ev.endsWith('.delete')),
    });
  }).then(s => { if (stopped) s.close(); else sub = s; }).catch(e => console.error('realtime:', e));
  return () => { stopped = true; sub?.close(); };
}
