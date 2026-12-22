import { useCallback, useEffect, useState } from 'react';
import { T } from '../constants';
import { Card, Btn, Input } from './UI';
import { apiFetch } from '../lib/api';
import { signOut } from '../lib/supabase';

interface Home { id: string; name: string; token_prefix: string; created_at: string; last_seen_at: string | null; integration_version: string | null }

const when = (iso: string | null) => iso ? new Date(iso).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'never';

// Link a Home Assistant install running the Hearth integration. The token is shown once.
export function HomeAssistantLink({ base }: { base: string }) {
  const [homes, setHomes] = useState<Home[] | null>(null);
  const [name, setName] = useState('Home');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const cloudUrl = base || window.location.origin;

  const load = useCallback(async () => {
    try {
      const r = await apiFetch('/api/homes', {}, base);
      setHomes(r.ok ? await r.json() as Home[] : []);
    } catch { setHomes([]); }
  }, [base]);
  useEffect(() => { load(); }, [load]);

  const create = async () => {
    setBusy(true); setError(''); setToken('');
    const r = await apiFetch('/api/homes', { method: 'POST', body: JSON.stringify({ name }) }, base);
    const d = await r.json() as { token?: string; detail?: string };
    if (r.ok && d.token) { setToken(d.token); load(); } else setError(d.detail || `Server returned ${r.status}`);
    setBusy(false);
  };

  const remove = async (h: Home) => {
    if (!window.confirm(`Unlink ${h.name}? Its Home Assistant will stop syncing.`)) return;
    await apiFetch(`/api/homes/${h.id}`, { method: 'DELETE' }, base);
    load();
  };

  return (
    <Card title="HOME ASSISTANT" sub="Link the Hearth integration">
      <div style={{ color: T.muted, fontSize: 12, fontFamily: T.sans, marginBottom: 12 }}>
        Your Home Assistant sends readings here over HTTPS. Nothing in your home is opened to the internet, and you can unlink at any time.
      </div>
      {(homes || []).map(h => (
        <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderTop: `1px solid ${T.border}` }}>
          <div style={{ fontFamily: T.sans }}>
            <div style={{ color: T.text, fontSize: 13 }}>{h.name} <span style={{ color: T.muted, fontFamily: T.font, fontSize: 11 }}>{h.token_prefix}…</span></div>
            <div style={{ color: T.muted, fontSize: 11 }}>Last sync {when(h.last_seen_at)}{h.integration_version ? ` · Hearth ${h.integration_version}` : ''}</div>
          </div>
          <Btn small variant="danger" onClick={() => remove(h)}>Unlink</Btn>
        </div>
      ))}
      {token ? (
        <div style={{ background: T.bg, border: `1px solid ${T.amber}`, borderRadius: 8, padding: 12, marginTop: 8 }}>
          <div style={{ color: T.text, fontSize: 12, fontFamily: T.sans, marginBottom: 6 }}>
            In Home Assistant open Hearth → Configure → Cloud sync, and paste these. The token is shown only now.
          </div>
          <div style={{ color: T.muted, fontSize: 11, fontFamily: T.font }}>URL</div>
          <div style={{ color: T.text, fontSize: 12, fontFamily: T.font, wordBreak: 'break-all', marginBottom: 6 }}>{cloudUrl}</div>
          <div style={{ color: T.muted, fontSize: 11, fontFamily: T.font }}>TOKEN</div>
          <div style={{ color: T.amber, fontSize: 12, fontFamily: T.font, wordBreak: 'break-all' }}>{token}</div>
          <div style={{ marginTop: 8 }}><Btn small variant="secondary" onClick={() => navigator.clipboard?.writeText(token)}>Copy token</Btn></div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginTop: 8 }}>
          <div style={{ flex: 1 }}><Input label="NAME" value={name} onChange={setName} mono={false} /></div>
          <Btn disabled={busy} onClick={create}>Link a home</Btn>
        </div>
      )}
      {error && <div style={{ color: T.red, fontSize: 12, fontFamily: T.sans, marginTop: 8 }}>{error}</div>}
    </Card>
  );
}

// Download everything we hold, or delete the account (cancels any subscription first).
export function AccountData({ base }: { base: string }) {
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const exportData = async () => {
    setError('');
    const r = await apiFetch('/api/account/export', {}, base);
    if (!r.ok) { setError(`Export failed (${r.status})`); return; }
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement('a'); a.href = url; a.download = 'hearth-cloud-export.json'; a.click();
    URL.revokeObjectURL(url);
  };

  const remove = async () => {
    setBusy(true); setError('');
    const r = await apiFetch('/api/account/delete', { method: 'POST', body: JSON.stringify({ confirm }) }, base);
    if (r.ok) { await signOut(); window.location.assign('/'); return; }
    const d = await r.json() as { detail?: string };
    setError(d.detail || `Delete failed (${r.status})`); setBusy(false);
  };

  return (
    <Card title="YOUR DATA" sub="Export or delete your account">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div><Btn variant="secondary" onClick={exportData}>Download my data</Btn></div>
        <div style={{ color: T.muted, fontSize: 12, fontFamily: T.sans }}>
          Deleting cancels any subscription straight away and removes your account, settings, history and linked homes. It can't be undone.
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}><Input label='TYPE "DELETE" TO CONFIRM' value={confirm} onChange={setConfirm} /></div>
          <Btn variant="danger" disabled={busy || confirm !== 'DELETE'} onClick={remove}>Delete account</Btn>
        </div>
        {error && <div style={{ color: T.red, fontSize: 12, fontFamily: T.sans }}>{error}</div>}
      </div>
    </Card>
  );
}
