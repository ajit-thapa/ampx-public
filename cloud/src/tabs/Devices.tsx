import { useState } from 'react';
import { Plus, X, Settings } from 'lucide-react';
import { T, fp, getTier, DTYPE, DACTIONS } from '../constants';
import { Card, Modal, Input, Select, Btn, StatusDot } from '../components/UI';
import { useApp } from '../context/AppContext';
import { upsertDevice, deleteDevice } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import type { Device, SystemState } from '../types';

interface DeviceCardProps {
  d: Device;
  systemState: SystemState | null;
  onToggle: (d: Device) => void;
  onRemove: (d: Device) => void;
  onManual: (d: Device) => void;
}

function DeviceCard({ d, systemState, onToggle, onRemove, onManual }: DeviceCardProps) {
  const ip   = Number(systemState?.import_price) || 0;
  const fip  = Number(systemState?.feedin_price) || 0;
  const soc  = Number(systemState?.soc) || 0;
  const tier = getTier(ip);
  const dt   = DTYPE.find(x => x.type === d.type);

  return (
    <Card accent={d.enabled ? tier.color : undefined} style={{ animation: 'fadeIn .3s ease' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: d.enabled ? (dt?.color || T.amber) + '18' : T.dim, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background .3s' }}>
            <span style={{ fontSize: 18 }}>
              {d.type === 'battery' ? '🔋' : d.type === 'inverter' ? '☀️' : d.type === 'ev' ? '🚗' : d.type === 'hotwater' ? '🚿' : d.type === 'pool' ? '🏊' : d.type === 'ac' ? '❄️' : d.type === 'plug' ? '🔌' : '⚡'}
            </span>
          </div>
          <div>
            <div style={{ color: T.text, fontSize: 13, fontWeight: 700, fontFamily: T.sans }}>{d.name}</div>
            <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, marginTop: 2 }}>{d.protocol || dt?.label}</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <StatusDot online={d.status === 'online'} />
          <span style={{ color: T.muted, fontSize: 9, fontFamily: T.font }}>{d.status}</span>
          <button onClick={() => onToggle(d)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: d.enabled ? tier.color : T.muted, fontSize: 11, fontFamily: T.font, fontWeight: 700 }}>{d.enabled ? 'ON' : 'OFF'}</button>
          <button onClick={() => onManual(d)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T.muted }}><Settings size={13} /></button>
          <button onClick={() => onRemove(d)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T.muted }}><X size={13} /></button>
        </div>
      </div>
      {d.type === 'battery' && soc > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
            <span style={{ color: T.muted, fontSize: 10, fontFamily: T.font }}>STATE OF CHARGE</span>
            <span style={{ color: tier.color, fontSize: 11, fontFamily: T.font, fontWeight: 700 }}>{soc.toFixed(0)}%</span>
          </div>
          <div style={{ height: 4, background: T.border, borderRadius: 2 }}>
            <div style={{ height: '100%', width: `${soc}%`, background: tier.color, borderRadius: 2, transition: 'width .5s' }} />
          </div>
        </div>
      )}
      {d.type === 'inverter' && (
        <div style={{ display: 'flex', gap: 16, marginBottom: 12 }}>
          <div><div style={{ color: T.muted, fontSize: 9, fontFamily: T.font }}>Feed-in</div><div style={{ color: fip < 0 ? T.red : T.green, fontSize: 14, fontFamily: T.font, fontWeight: 700 }}>{fp(fip)}</div></div>
          <div><div style={{ color: T.muted, fontSize: 9, fontFamily: T.font }}>Import</div><div style={{ color: tier.color, fontSize: 14, fontFamily: T.font, fontWeight: 700 }}>{fp(ip)}</div></div>
        </div>
      )}
      {d.host && <div style={{ marginTop: 8, color: T.dim, fontSize: 9, fontFamily: T.font }}>📍 {d.host}{d.port ? ':' + d.port : ''}</div>}
      {d.last_seen && <div style={{ color: T.muted, fontSize: 9, fontFamily: T.font, marginTop: 3 }}>Last seen: {new Date(d.last_seen).toLocaleString()}</div>}
    </Card>
  );
}

type NewDeviceForm = Partial<Device> & { type: string; status: string; enabled: boolean };

export default function Devices() {
  const { devices, setDevices, systemState, sendControl } = useApp();
  const { user } = useAuth();
  const [addModal, setAddModal]   = useState(false);
  const [manualDev, setManualDev] = useState<Device | null>(null);
  const [newDev, setNewDev]       = useState<NewDeviceForm>({ type: 'battery', status: 'unknown', enabled: true });
  const [saving, setSaving]       = useState(false);
  const [cmdResult, setCmdResult] = useState('');

  const handleToggle = async (d: Device) => {
    const updated = { ...d, enabled: !d.enabled };
    await upsertDevice(user!.id, updated as Record<string, unknown>);
    setDevices(prev => prev.map(x => x.id === d.id ? updated : x));
  };

  const handleRemove = async (d: Device) => {
    if (!window.confirm(`Remove ${d.name}?`)) return;
    await deleteDevice(d.id);
    setDevices(prev => prev.filter(x => x.id !== d.id));
  };

  const handleAdd = async () => {
    if (!newDev.name) return;
    setSaving(true);
    await upsertDevice(user!.id, newDev as Record<string, unknown>);
    const { getDevices } = await import('../lib/supabase');
    const { data: fresh } = await getDevices(user!.id);
    if (fresh) setDevices(fresh as Device[]);
    setSaving(false);
    setAddModal(false);
    setNewDev({ type: 'battery', status: 'unknown', enabled: true });
  };

  const sendCmd = async (d: Device, action: string) => {
    setCmdResult('Sending…');
    const devKey = d.type === 'battery' ? 'neovolt' : d.type === 'inverter' ? 'sungrow' : d.type;
    const res = await sendControl(devKey, action.toLowerCase().replace(/ /g, '_'));
    setCmdResult(res.ok ? `✓ ${action} sent` : `✗ ${res.error || 'failed'}`);
    setTimeout(() => setCmdResult(''), 3000);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ color: T.text, fontSize: 16, fontWeight: 700, fontFamily: T.sans }}>Connected Devices</div>
          <div style={{ color: T.muted, fontSize: 11, fontFamily: T.sans, marginTop: 3 }}>
            {devices.length} device{devices.length !== 1 ? 's' : ''} · {devices.filter(d => d.status === 'online').length} online
          </div>
        </div>
        <Btn onClick={() => setAddModal(true)} icon={<Plus size={14} />}>Add Device</Btn>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px,1fr))', gap: 14 }}>
        {devices.map(d => (
          <DeviceCard key={d.id} d={d} systemState={systemState} onToggle={handleToggle} onRemove={handleRemove} onManual={setManualDev} />
        ))}
        {devices.length === 0 && <div style={{ gridColumn: '1/-1', color: T.muted, fontSize: 13, fontFamily: T.sans, padding: '60px 0', textAlign: 'center' }}>No devices connected. Click "Add Device" to start.</div>}
      </div>

      {addModal && (
        <Modal title="Add New Device" sub="Connect via local network protocol" onClose={() => setAddModal(false)}>
          <Input label="DEVICE NAME" value={newDev.name} onChange={v => setNewDev({ ...newDev, name: v })} placeholder="e.g. Pool Pump, Neovolt 50kWh" />
          <Select label="DEVICE TYPE" value={newDev.type} onChange={v => setNewDev({ ...newDev, type: v, protocol: '' })} options={DTYPE.map(d => ({ value: d.type, label: d.label }))} />
          <Select label="PROTOCOL / BRAND" value={newDev.protocol || ''} onChange={v => setNewDev({ ...newDev, protocol: v })} options={[{ value: '', label: 'Select protocol...' }, ...(DTYPE.find(d => d.type === newDev.type)?.protocols || []).map(p => ({ value: p, label: p }))]} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Input label="HOST / IP" value={newDev.host} onChange={v => setNewDev({ ...newDev, host: v })} placeholder="192.168.1.x" />
            <Input label="PORT" value={String(newDev.port ?? '')} onChange={v => setNewDev({ ...newDev, port: v })} placeholder="502" />
          </div>
          <Input label="API KEY (if required)" value={newDev.api_key} onChange={v => setNewDev({ ...newDev, api_key: v })} type="password" />
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <Btn variant="secondary" onClick={() => setAddModal(false)} full>Cancel</Btn>
            <Btn onClick={handleAdd} disabled={saving} full>{saving ? 'Saving…' : 'Add Device'}</Btn>
          </div>
        </Modal>
      )}

      {manualDev && (
        <Modal title={manualDev.name} sub={`${manualDev.protocol} · ${manualDev.host || 'No host'}${manualDev.port ? ':' + manualDev.port : ''}`} onClose={() => { setManualDev(null); setCmdResult(''); }}>
          <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, marginBottom: 12 }}>SEND COMMAND</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            {(DACTIONS[manualDev.type] || []).map(a => (
              <Btn key={a} variant="secondary" small onClick={() => sendCmd(manualDev, a)}>{a}</Btn>
            ))}
          </div>
          {cmdResult && <div style={{ background: T.bg, border: `1px solid ${T.border}`, borderRadius: 8, padding: '8px 12px', color: T.text, fontSize: 12, fontFamily: T.font }}>{cmdResult}</div>}
        </Modal>
      )}
    </div>
  );
}
