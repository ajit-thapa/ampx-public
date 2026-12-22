import { useState } from 'react';
import { Home, TrendingUp, Cpu, Zap, Activity, Bell, Globe, BookOpen, Settings, Pin, PinOff, LogOut, Sun, Moon, CreditCard } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { T, fp, getTier, NAV_ITEMS } from '../constants';
import { signOut } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import type { SystemState } from '../types';

const ICONS: Record<string, LucideIcon> = {
  dashboard: Home, forecast: TrendingUp, devices: Cpu, automations: Zap,
  earnings: Activity, alerts: Bell, ai: Globe, plan: CreditCard, help: BookOpen, settings: Settings,
};

const BOTTOM_NAV = [
  { k: 'dashboard',   l: 'Home',     Icon: Home },
  { k: 'forecast',    l: 'Forecast', Icon: TrendingUp },
  { k: 'devices',     l: 'Devices',  Icon: Cpu },
  { k: 'alerts',      l: 'Alerts',   Icon: Bell },
  { k: 'settings',    l: 'Settings', Icon: Settings },
];

interface SidebarProps {
  tab: string;
  setTab: (tab: string) => void;
  systemState: SystemState | null;
  alertCount: number;
  dark: boolean;
  onToggleDark: () => void;
}

export default function Sidebar({ tab, setTab, systemState, alertCount, dark, onToggleDark }: SidebarProps) {
  const [pinned, setPinned] = useState(false);
  const { user } = useAuth();

  const ip    = systemState?.import_price ?? null;
  const fip   = systemState?.feedin_price ?? null;
  const soc   = systemState?.soc ?? null;
  const solar = systemState?.solar_kw ?? null;
  const mode  = systemState?.mode ?? 'self_consumption';
  const tier  = getTier(ip ?? 0);

  const modeLabel = ({ self_consumption: 'Self Consume', feed_in: 'Max Export', forced_charge: 'Force Charge', hold: 'Hold SoC' } as Record<string, string>)[mode] || mode;

  const handleNav = (k: string) => { setTab(k); };

  return (
    <>
      {/* ── Bottom nav (mobile only, shown via CSS) ── */}
      <nav className="bottom-nav">
        {BOTTOM_NAV.map(({ k, l, Icon }) => {
          const active = tab === k;
          return (
            <button key={k} className={`bottom-nav-btn${active ? ' active' : ''}`} onClick={() => handleNav(k)}>
              <Icon size={20} />
              <span className="bnav-label">{l}</span>
              {k === 'alerts' && alertCount > 0 && <span className="bnav-dot" />}
            </button>
          );
        })}
      </nav>

      {/* ── Desktop sidebar ── */}
      <div className={`sidebar${pinned ? ' pinned' : ''}`} style={{ background: T.surface, borderRight: `1px solid ${T.border}`, display: 'flex', flexDirection: 'column', height: '100vh' }}>
        {/* Logo */}
        <div style={{ padding: '16px 10px', borderBottom: `1px solid ${T.border}`, display: 'flex', alignItems: 'center', gap: 10, minHeight: 60, justifyContent: 'center' }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: T.amber, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: `0 0 14px ${T.amber}50` }}>
            <Zap size={17} color="#000" />
          </div>
          <div className="logo-text" style={{ overflow: 'hidden' }}>
            <div style={{ color: T.amber, fontSize: 13, fontWeight: 800, fontFamily: T.font, letterSpacing: '.05em', whiteSpace: 'nowrap' }}>HEARTH</div>
            <div style={{ color: T.muted, fontSize: 9, fontFamily: T.font, whiteSpace: 'nowrap' }}>Energy Manager</div>
          </div>
          <button onClick={() => setPinned(p => !p)} className="label" style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: pinned ? T.amber : T.muted, padding: 4, display: 'flex', flexShrink: 0 }} title={pinned ? 'Unpin' : 'Pin sidebar'}>
            {pinned ? <PinOff size={13} /> : <Pin size={13} />}
          </button>
        </div>

        {/* Price block */}
        {ip !== null && (
          <div className="price-block" style={{ padding: '12px 14px', borderBottom: `1px solid ${T.border}` }}>
            <div style={{ color: T.muted, fontSize: 9, fontFamily: T.font, marginBottom: 4, letterSpacing: '.08em' }}>LIVE IMPORT</div>
            <div style={{ color: tier.color, fontSize: 26, fontWeight: 800, fontFamily: T.font, letterSpacing: '-1.5px', lineHeight: 1 }}>{fp(ip)}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
              <div style={{ flex: 1, height: 2, background: T.border, borderRadius: 1 }}><div style={{ height: '100%', borderRadius: 1, background: tier.color, width: `${Math.min(100, Math.max(2, Math.abs(ip) / 400 * 100))}%`, transition: 'width .6s' }} /></div>
              <span style={{ color: tier.color, fontSize: 9, fontFamily: T.font, fontWeight: 700, flexShrink: 0 }}>{tier.label}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
              <span style={{ color: T.muted, fontSize: 9, fontFamily: T.font }}>Feed-in</span>
              <span style={{ color: (fip ?? 0) < 0 ? T.red : T.green, fontSize: 9, fontFamily: T.font, fontWeight: 700 }}>{fp(fip)}</span>
            </div>
          </div>
        )}

        {/* Nav */}
        <nav style={{ flex: 1, padding: '6px 0', overflowY: 'auto', overflowX: 'hidden' }}>
          {NAV_ITEMS.map(({ k, l }) => {
            const Icon = ICONS[k] || Home;
            const active = tab === k;
            return (
              <button key={k} onClick={() => handleNav(k)} title={l} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px', justifyContent: 'flex-start', background: active ? T.amberDim : 'none', border: 'none', cursor: 'pointer', borderLeft: `3px solid ${active ? T.amber : 'transparent'}`, color: active ? T.amber : T.muted, fontSize: 12, fontFamily: T.sans, fontWeight: active ? 600 : 400, transition: 'background-color .15s, border-color .15s, color .15s, opacity .15s', whiteSpace: 'nowrap' }}>
                <Icon size={16} style={{ flexShrink: 0 }} />
                <span className="label">{l}</span>
                {k === 'alerts' && alertCount > 0 && <span className="label" style={{ marginLeft: 'auto', background: T.red, color: '#fff', fontSize: 9, borderRadius: 10, padding: '1px 7px', fontFamily: T.font, flexShrink: 0 }}>{alertCount}</span>}
              </button>
            );
          })}
        </nav>

        {/* Footer */}
        <div style={{ padding: '10px', borderTop: `1px solid ${T.border}`, overflow: 'hidden' }}>
          {soc !== null && (
            <div style={{ height: 3, background: T.border, borderRadius: 2, marginBottom: 6 }}>
              <div style={{ height: '100%', background: tier.color, borderRadius: 2, width: `${Math.min(100, soc)}%`, transition: 'width .5s' }} />
            </div>
          )}
          <div className="footer-detail">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              {soc !== null && <span style={{ color: T.muted, fontSize: 9, fontFamily: T.font }}>SoC <span style={{ color: tier.color }}>{soc.toFixed(0)}%</span></span>}
              {solar !== null && <span style={{ color: T.amber, fontSize: 9, fontFamily: T.font }}>☀️ {solar.toFixed(1)}kW</span>}
            </div>
            {systemState && <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ color: T.muted, fontSize: 9, fontFamily: T.font }}>{modeLabel}</span>
              <span style={{ color: T.muted, fontSize: 9, fontFamily: T.font }}>
                <span style={{ display: 'inline-block', width: 5, height: 5, borderRadius: '50%', background: T.green, animation: 'pulse 2s infinite', marginRight: 4, verticalAlign: 'middle' }} />Live
              </span>
            </div>}
            <button onClick={onToggleDark} className="label" style={{ display: 'flex', alignItems: 'center', gap: 7, background: 'none', border: 'none', cursor: 'pointer', color: T.muted, fontSize: 11, fontFamily: T.sans, padding: '4px 0', width: '100%' }}>
              {dark ? <Sun size={13} /> : <Moon size={13} />}{dark ? 'Light mode' : 'Dark mode'}
            </button>
            {user && (
              <button onClick={() => signOut()} className="label" style={{ display: 'flex', alignItems: 'center', gap: 7, background: 'none', border: 'none', cursor: 'pointer', color: T.muted, fontSize: 11, fontFamily: T.sans, padding: '4px 0', width: '100%' }}>
                <LogOut size={13} /> Sign out
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
