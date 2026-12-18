import { useState, useEffect, useRef } from 'react';
import { Sun, Moon, Zap, Eye, EyeOff, ExternalLink } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider, useApp } from './context/AppContext';
import Auth from './pages/Auth';
import { isDbConfigured } from './lib/db';
import Setup from './pages/Setup';
import Sidebar from './components/Sidebar';
import Dashboard from './tabs/Dashboard';
import Forecast from './tabs/Forecast';
import Devices from './tabs/Devices';
import Automations from './tabs/Automations';
import { Earnings, Alerts, AIAdvisor, SettingsTab, Help } from './tabs/Tabs';
import Billing from './tabs/Billing';
import ResetPassword from './pages/ResetPassword';
import { Spinner } from './components/UI';
import { T, fp, getTier } from './constants';

// ─── Appwrite connection form (shown when env vars are not set) ──────────────

function DbConfig() {
  const [url, setUrl]       = useState(localStorage.getItem('aw_endpoint') || '');
  const [key, setKey]       = useState(localStorage.getItem('aw_project') || '');
  const [showKey, setShowKey] = useState(false);
  const [error, setError]   = useState('');
  const urlRef = useRef<HTMLInputElement>(null);

  useEffect(() => { urlRef.current?.focus(); }, []);

  const connect = () => {
    const u = url.trim(); const k = key.trim();
    if (!u.startsWith('http')) { setError('URL must start with https://'); return; }
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{3,35}$/.test(k)) { setError('Project ID looks wrong. Copy it from Appwrite console → Settings.'); return; }
    localStorage.setItem('aw_endpoint', u);
    localStorage.setItem('aw_project', k);
    window.location.reload();
  };

  const C = { bg: '#060810', surface: '#0b0d1a', border: '#1e2235', borderHi: '#2a2d42', text: '#e8eaf0', muted: '#4a5068', amber: '#f5a623', red: '#ff4d6a', green: '#00c896', cyan: '#00d4ff', font: '"IBM Plex Mono", monospace', sans: '"DM Sans", sans-serif' };

  return (
    <div style={{ minHeight: '100vh', background: C.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: C.sans }}>
      <div style={{ position: 'fixed', inset: 0, backgroundImage: `linear-gradient(${C.border} 1px,transparent 1px),linear-gradient(90deg,${C.border} 1px,transparent 1px)`, backgroundSize: '40px 40px', pointerEvents: 'none', opacity: .4 }} />

      <div style={{ position: 'relative', width: '100%', maxWidth: 440 }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 32 }}>
          <div style={{ width: 36, height: 36, borderRadius: 9, background: C.amber, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 20px ${C.amber}50` }}>
            <Zap size={18} color="#000" />
          </div>
          <div>
            <div style={{ color: C.amber, fontSize: 15, fontWeight: 800, fontFamily: C.font, letterSpacing: '.05em' }}>AMPX</div>
            <div style={{ color: C.muted, fontSize: 10, fontFamily: C.font }}>Energy Manager</div>
          </div>
        </div>

        {/* Card */}
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 20, padding: '32px 32px 28px' }}>
          <div style={{ color: C.text, fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Connect Appwrite</div>
          <div style={{ color: C.muted, fontSize: 13, lineHeight: 1.6, marginBottom: 24 }}>
            Enter your Appwrite endpoint and project ID to enable sign-in and live data.
          </div>

          {/* URL field */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ color: C.muted, fontSize: 10, fontFamily: C.font, letterSpacing: '.08em', marginBottom: 6 }}>APPWRITE ENDPOINT</div>
            <input
              ref={urlRef}
              value={url}
              onChange={e => { setUrl(e.target.value); setError(''); }}
              onKeyDown={e => e.key === 'Enter' && connect()}
              placeholder="https://appwrite.example.com/v1"
              style={{ width: '100%', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, padding: '11px 14px', color: C.text, fontSize: 13, fontFamily: C.font, outline: 'none', boxSizing: 'border-box', transition: 'border .15s' }}
              onFocus={e => { e.target.style.borderColor = C.amber; }}
              onBlur={e => { e.target.style.borderColor = C.border; }}
            />
            <div style={{ color: C.muted, fontSize: 11, marginTop: 4 }}>Appwrite console → Settings → API endpoint</div>
          </div>

          {/* Project ID field */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ color: C.muted, fontSize: 10, fontFamily: C.font, letterSpacing: '.08em', marginBottom: 6 }}>PROJECT ID</div>
            <div style={{ position: 'relative' }}>
              <input
                value={key}
                onChange={e => { setKey(e.target.value); setError(''); }}
                onKeyDown={e => e.key === 'Enter' && connect()}
                type={showKey ? 'text' : 'password'}
                placeholder="6b25011400…"
                style={{ width: '100%', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, padding: '11px 42px 11px 14px', color: C.text, fontSize: 13, fontFamily: C.font, outline: 'none', boxSizing: 'border-box', transition: 'border .15s' }}
                onFocus={e => { e.target.style.borderColor = C.amber; }}
                onBlur={e => { e.target.style.borderColor = C.border; }}
              />
              <button onClick={() => setShowKey(s => !s)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: C.muted }}>
                {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <div style={{ color: C.muted, fontSize: 11, marginTop: 4 }}>Appwrite console → Settings → Project ID (never an API key)</div>
          </div>

          {/* Error */}
          {error && (
            <div style={{ background: `${C.red}15`, border: `1px solid ${C.red}40`, borderRadius: 8, padding: '9px 14px', marginBottom: 16, color: C.red, fontSize: 12 }}>
              {error}
            </div>
          )}

          {/* Connect button */}
          <button onClick={connect} style={{ width: '100%', background: C.amber, color: '#000', border: 'none', borderRadius: 10, padding: '13px', cursor: 'pointer', fontWeight: 700, fontFamily: C.font, fontSize: 13, letterSpacing: '.03em' }}>
            Connect →
          </button>

          {/* Clear saved */}
          {(localStorage.getItem('aw_endpoint') || localStorage.getItem('aw_project')) && (
            <button onClick={() => { localStorage.removeItem('aw_endpoint'); localStorage.removeItem('aw_project'); setUrl(''); setKey(''); }} style={{ width: '100%', marginTop: 8, background: 'none', border: 'none', cursor: 'pointer', color: C.muted, fontSize: 11, fontFamily: C.font, padding: '6px 0' }}>
              Clear saved credentials
            </button>
          )}
        </div>

        {/* Footer links */}
        <div style={{ marginTop: 20, display: 'flex', gap: 20, justifyContent: 'center' }}>
          <a href="https://appwrite.io/docs/advanced/self-hosting" target="_blank" rel="noreferrer" style={{ color: C.muted, fontSize: 12, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}>
            <ExternalLink size={11} /> Self-host Appwrite
          </a>
          <a href="https://appwrite.io/docs" target="_blank" rel="noreferrer" style={{ color: C.muted, fontSize: 12, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}>
            <ExternalLink size={11} /> Appwrite docs
          </a>
        </div>
        <div style={{ marginTop: 12, color: C.muted, fontSize: 11, textAlign: 'center', lineHeight: 1.6 }}>
          Credentials are stored in your browser only. For permanent config,<br />set <span style={{ color: C.green, fontFamily: C.font }}>VITE_APPWRITE_ENDPOINT</span> and <span style={{ color: C.green, fontFamily: C.font }}>VITE_APPWRITE_PROJECT_ID</span> as env vars.
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

const NAV_LABEL: Record<string, string> = {
  dashboard:   'Dashboard',
  forecast:    'Price History',
  devices:     'Devices',
  automations: 'Automation Rules',
  earnings:    'Earnings',
  alerts:      'Alerts',
  ai:          'AI Advisor',
  plan:        'Plan & Billing',
  help:        'Help & Docs',
  settings:    'Settings',
};

function AppShell() {
  const { user, profile, loading: authLoading, recovery } = useAuth();
  const { systemState, alerts, loading: appLoading } = useApp();
  // Coming back from Stripe checkout opens the plan page.
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).has('billing') ? 'plan' : 'dashboard');
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('theme');
    return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  if (!isDbConfigured) return <DbConfig />;

  if (authLoading) return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 16 }}>
      <div style={{ width: 44, height: 44, borderRadius: 11, background: T.amber, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 24px ${T.amber}50`, animation: 'glow 2s infinite' }}>
        <span style={{ fontSize: 22 }}>⚡</span>
      </div>
      <Spinner size={24} color={T.amber} />
      <div style={{ color: T.muted, fontSize: 12, fontFamily: T.sans }}>Loading AmpX…</div>
    </div>
  );

  if (!user) return <Auth />;
  if (recovery) return <ResetPassword />;

  // Show setup wizard when profile is missing (trigger didn't fire / schema not applied)
  // or when setup hasn't been completed yet.
  if (!profile || !profile.setup_completed) return <Setup onComplete={() => window.location.reload()} />;

  if (appLoading && !systemState) return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 16 }}>
      <div style={{ width: 36, height: 36, borderRadius: 9, background: T.amber, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontSize: 18 }}>⚡</span>
      </div>
      <Spinner size={28} color={T.amber} />
      <div style={{ color: T.muted, fontSize: 13, fontFamily: T.sans }}>Loading your energy data…</div>
    </div>
  );

  const ip   = systemState?.import_price ?? null;
  const tier = getTier(ip ?? 0);

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: T.bg }}>
      {/* Mobile header — visible only on small screens via CSS */}
      <header className="mobile-header">
        <div style={{ width: 30, height: 30, borderRadius: 8, background: T.amber, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: `0 0 12px ${T.amber}50` }}>
          <Zap size={15} color="#000" />
        </div>
        <span style={{ color: T.amber, fontSize: 13, fontWeight: 800, fontFamily: T.font, letterSpacing: '.05em' }}>AMPX</span>
        {ip !== null && (
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginLeft: 8 }}>
            <span style={{ color: tier.color, fontSize: 15, fontWeight: 800, fontFamily: T.font }}>{fp(ip)}</span>
            <span style={{ color: T.muted, fontSize: 9, fontFamily: T.font }}>{tier.label}</span>
          </div>
        )}
        <button onClick={() => setDark(d => !d)} style={{ marginLeft: 'auto', background: 'none', border: `1px solid ${T.border}`, borderRadius: 8, padding: '6px 8px', cursor: 'pointer', color: T.muted, display: 'flex', alignItems: 'center', flexShrink: 0 }}>
          {dark ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </header>

      <Sidebar tab={tab} setTab={setTab} systemState={systemState} alertCount={alerts.length} dark={dark} onToggleDark={() => setDark(d => !d)} />

      <main className="main-content" style={{ flex: 1, overflowY: 'auto', padding: 24, minWidth: 0 }}>
        <div style={{ marginBottom: 20 }}>
          <div style={{ color: T.text, fontSize: 18, fontWeight: 700, fontFamily: T.sans }}>{NAV_LABEL[tab]}</div>
          <div style={{ color: T.muted, fontSize: 11, fontFamily: T.sans, marginTop: 3 }}>
            {tab === 'dashboard'   && `Real-time · ${new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' })}`}
            {tab === 'forecast'    && 'Live price history from your backend'}
            {tab === 'devices'     && 'All devices stored in your account'}
            {tab === 'automations' && 'Rules saved to your account, executed by backend'}
            {tab === 'earnings'    && 'Real earnings data from backend'}
            {tab === 'alerts'      && `${alerts.length} events — live updates`}
            {tab === 'ai'          && 'Claude-powered advice based on your live data'}
            {tab === 'plan'        && 'Your AmpX Cloud plan'}
            {tab === 'help'        && 'Setup guides and FAQs'}
            {tab === 'settings'    && 'Your account settings — saved to your account'}
          </div>
        </div>
        {tab === 'dashboard'   && <Dashboard />}
        {tab === 'forecast'    && <Forecast />}
        {tab === 'devices'     && <Devices />}
        {tab === 'automations' && <Automations />}
        {tab === 'earnings'    && <Earnings />}
        {tab === 'alerts'      && <Alerts />}
        {tab === 'ai'          && <AIAdvisor />}
        {tab === 'plan'        && <Billing />}
        {tab === 'help'        && <Help />}
        {tab === 'settings'    && <SettingsTab />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </AuthProvider>
  );
}
