import { useState } from 'react';
import { Plus, X, ChevronRight } from 'lucide-react';
import { T, TRIGGERS, DACTIONS } from '../constants';
import { Badge, Modal, Input, Select, Btn } from '../components/UI';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { upsertAutomation, deleteAutomation } from '../lib/supabase';
import type { Automation } from '../types';
import { useBilling } from '../lib/api';

interface AutoCardProps {
  a: Automation;
  onToggle: (a: Automation) => void;
  onRemove: (a: Automation) => void;
}

function AutoCard({ a, onToggle, onRemove }: AutoCardProps) {
  const trig = TRIGGERS.find(t => t.value === a.trigger_type);
  const devName = a.devices?.name || 'Unknown device';

  return (
    <div style={{ background: T.card, border: `1px solid ${a.enabled ? T.amber + '44' : T.border}`, borderRadius: 12, padding: '14px 16px', animation: 'fadeIn .2s ease' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: a.enabled ? T.amber : T.muted, boxShadow: a.enabled ? `0 0 8px ${T.amber}` : undefined }} />
          <span style={{ color: T.text, fontSize: 13, fontWeight: 700, fontFamily: T.sans }}>{a.name}</span>
          {(a.fire_count ?? 0) > 0 && <Badge color={T.green}>Fired {a.fire_count}×</Badge>}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={() => onToggle(a)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: a.enabled ? T.amber : T.muted, fontSize: 9, fontFamily: T.font, fontWeight: 700 }}>
            {a.enabled ? 'ENABLED' : 'DISABLED'}
          </button>
          <button onClick={() => onRemove(a)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T.muted }}><X size={14} /></button>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ background: T.bg, color: T.muted, padding: '5px 12px', borderRadius: 20, fontSize: 10, fontFamily: T.font, border: `1px solid ${T.border}` }}>
          IF {trig?.label || a.trigger_type}{a.trigger_value != null ? ` ${a.trigger_value}${trig?.unit || ''}` : ''}
        </span>
        <ChevronRight size={13} color={T.muted} />
        <span style={{ background: T.amberDim, color: T.amber, padding: '5px 12px', borderRadius: 20, fontSize: 10, fontFamily: T.font, border: `1px solid ${T.amber}40` }}>
          {a.action_command} → {devName}
        </span>
      </div>
      {a.last_fired && <div style={{ color: T.muted, fontSize: 9, fontFamily: T.font, marginTop: 8 }}>Last fired: {new Date(a.last_fired).toLocaleString()}</div>}
    </div>
  );
}

interface AutoForm {
  name: string;
  trigger_type: string;
  trigger_value: number | null;
  action_device_id: string;
  action_command: string;
  enabled: boolean;
}

export default function Automations() {
  const { automations, setAutomations, devices, settings } = useApp();
  const { user } = useAuth();
  const { billing } = useBilling(settings?.backend_url?.replace(/\/$/, '') || '');
  const cap = billing?.enabled ? billing.limits.automations : null;
  const overCap = cap !== null && automations.filter(a => a.enabled).length > cap;

  const [show, setShow]   = useState(false);
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState<AutoForm>({
    name: '', trigger_type: 'spike', trigger_value: null,
    action_device_id: '', action_command: '', enabled: true,
  });

  const trig = TRIGGERS.find(t => t.value === f.trigger_type);
  const dev  = devices.find(d => d.id === f.action_device_id);
  const acts = DACTIONS[dev?.type ?? ''] || [];

  const handleToggle = async (a: Automation) => {
    const updated = { ...a, enabled: !a.enabled };
    await upsertAutomation(user!.id, updated as Record<string, unknown>);
    setAutomations(prev => prev.map(x => x.id === a.id ? { ...x, enabled: !x.enabled } : x));
  };

  const handleRemove = async (a: Automation) => {
    if (!window.confirm(`Delete rule "${a.name}"?`)) return;
    await deleteAutomation(a.id);
    setAutomations(prev => prev.filter(x => x.id !== a.id));
  };

  const handleSave = async () => {
    if (!f.name || !f.action_command) return;
    setSaving(true);
    const payload = { ...f, id: `temp_${Date.now()}` };
    const { data } = await upsertAutomation(user!.id, payload as Record<string, unknown>);
    if (data) {
      const savedRow = (Array.isArray(data) ? data[0] : data) as Automation;
      setAutomations(prev => {
        const exists = prev.some(x => x.id === savedRow.id);
        return exists ? prev.map(x => x.id === savedRow.id ? savedRow : x) : [savedRow, ...prev];
      });
    }
    const { getAutomations } = await import('../lib/supabase');
    const { data: fresh } = await getAutomations(user!.id);
    if (fresh) setAutomations(fresh as Automation[]);
    setSaving(false);
    setShow(false);
    setF({ name: '', trigger_type: 'spike', trigger_value: null, action_device_id: '', action_command: '', enabled: true });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ color: T.text, fontSize: 16, fontWeight: 700, fontFamily: T.sans }}>Automation Rules</div>
          <div style={{ color: T.muted, fontSize: 11, fontFamily: T.sans, marginTop: 3 }}>
            {automations.filter(a => a.enabled).length} active · {automations.length} total · All persisted to database
          </div>
        </div>
        <Btn onClick={() => setShow(true)} icon={<Plus size={14} />}>New Rule</Btn>
      </div>

      {overCap && (
        <div style={{ color: T.amber, fontSize: 12, fontFamily: T.sans }}>
          The Free plan runs your first {cap} enabled rule. Upgrade to Pro in Plan &amp; Billing to run them all.
        </div>
      )}
      {billing && !billing.device_access && (
        <div style={{ color: T.muted, fontSize: 12, fontFamily: T.sans }}>
          Rules act on your battery and inverter. On the hosted service they will run once your Home Assistant is linked.
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {automations.map(a => <AutoCard key={a.id} a={a} onToggle={handleToggle} onRemove={handleRemove} />)}
        {automations.length === 0 && <div style={{ color: T.muted, fontSize: 13, fontFamily: T.sans, padding: '40px 0', textAlign: 'center' }}>No rules yet. Click "New Rule" to create your first automation.</div>}
      </div>

      {show && (
        <Modal title="New Automation Rule" sub="Rule is saved to your account and runs on the backend" onClose={() => setShow(false)}>
          <Input label="RULE NAME" value={f.name} onChange={v => setF({ ...f, name: v })} placeholder="e.g. Max Export on Price Spike" />
          <Select label="TRIGGER CONDITION" value={f.trigger_type} onChange={v => {
            const nextTrig = TRIGGERS.find(x => x.value === v);
            setF({ ...f, trigger_type: v, trigger_value: nextTrig?.needsVal ? 0 : null });
          }} options={TRIGGERS.map(t => ({ value: t.value, label: t.label }))} />
          {trig?.needsVal && (
            <Input label={`THRESHOLD (${trig.unit})`} value={String(f.trigger_value ?? '')} onChange={v => setF({ ...f, trigger_value: +v })} placeholder="e.g. 300" />
          )}
          <Select label="TARGET DEVICE" value={f.action_device_id || ''} onChange={v => setF({ ...f, action_device_id: v, action_command: '' })} options={[{ value: '', label: 'Select device...' }, ...devices.map(d => ({ value: d.id, label: d.name }))]} />
          <Select label="ACTION" value={f.action_command || ''} onChange={v => setF({ ...f, action_command: v })} options={[{ value: '', label: 'Select action...' }, ...acts.map(a => ({ value: a, label: a }))]} />
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <Btn variant="secondary" onClick={() => setShow(false)} full>Cancel</Btn>
            <Btn onClick={handleSave} disabled={saving || !f.name || !f.action_command} full>{saving ? 'Saving…' : 'Save Rule'}</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}
