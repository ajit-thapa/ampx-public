import { useState, useEffect, useRef } from 'react';
import { Zap, Mail, Lock, User, Eye, EyeOff, AlertCircle, ChevronDown, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { signIn, signUp, sendRecovery } from '../lib/db';
import { T } from '../constants';

// ─── Helpers ──────────────────────────────────────────────────

function getSaved() {
  return {
    url: import.meta.env.VITE_APPWRITE_ENDPOINT || localStorage.getItem('aw_endpoint') || '',
    key: import.meta.env.VITE_APPWRITE_PROJECT_ID || localStorage.getItem('aw_project') || '',
  };
}

// A hosted build has the database baked in, so customers never see the connection panel.
const HOSTED = !!(import.meta.env.VITE_APPWRITE_ENDPOINT && import.meta.env.VITE_APPWRITE_PROJECT_ID);
const PRICE_MONTH = import.meta.env.VITE_PRO_PRICE_MONTHLY as string | undefined;
const TERMS_URL = import.meta.env.VITE_TERMS_URL as string | undefined;
const PRIVACY_URL = import.meta.env.VITE_PRIVACY_URL as string | undefined;

type ConnStatus = 'idle' | 'testing' | 'connected' | 'failed';

async function testConnection(url: string, key: string): Promise<{ status: ConnStatus; error?: string }> {
  const u = url.trim(); const k = key.trim();
  if (!u.startsWith('http') || k.length < 4) return { status: 'idle' };
  try {
    // Signed out, /account answers 401 for a real project and 404 for an unknown one.
    const res = await fetch(`${u.replace(/\/$/, '')}/account`, {
      headers: { 'X-Appwrite-Project': k },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok || res.status === 401) return { status: 'connected' };
    if (res.status === 404) return { status: 'failed', error: 'Project ID not found' };
    return { status: 'failed', error: `HTTP ${res.status}` };
  } catch {
    return { status: 'failed', error: 'Cannot reach project — check URL' };
  }
}

// ─── Shared input ─────────────────────────────────────────────

interface FieldProps {
  icon: LucideIcon;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  disabled?: boolean;
}

function Field({ icon: Icon, placeholder, value, onChange, type = 'text', disabled = false }: FieldProps) {
  const [show, setShow] = useState(false);
  const isPass = type === 'password';
  return (
    <div style={{ position: 'relative', marginBottom: 10 }}>
      <Icon size={14} color={disabled ? T.borderHi : T.muted} style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
      <input
        type={isPass && !show ? 'password' : 'text'}
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        disabled={disabled}
        style={{ width: '100%', background: disabled ? T.bg + '80' : T.bg, border: `1px solid ${T.border}`, borderRadius: 10, padding: isPass ? '11px 40px 11px 40px' : '11px 14px 11px 40px', color: disabled ? T.muted : T.text, fontSize: 13, fontFamily: T.sans, outline: 'none', transition: 'border .15s', boxSizing: 'border-box', cursor: disabled ? 'not-allowed' : 'text' }}
        onFocus={e => { if (!disabled) e.target.style.borderColor = T.amber; }}
        onBlur={e => { e.target.style.borderColor = T.border; }}
      />
      {isPass && !disabled && (
        <button type="button" onClick={() => setShow(s => !s)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: T.muted }}>
          {show ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
      )}
    </div>
  );
}

// ─── Database section ─────────────────────────────────────────

interface DbSectionProps {
  onConnected: (url: string, key: string) => void;
}

function DbSection({ onConnected }: DbSectionProps) {
  const saved = getSaved();
  const isEnvConfigured = !!(import.meta.env.VITE_APPWRITE_ENDPOINT && import.meta.env.VITE_APPWRITE_PROJECT_ID);

  const [url, setUrl]         = useState(saved.url);
  const [key, setKey]         = useState(saved.key);
  const [showKey, setShowKey] = useState(false);
  const [expanded, setExpanded] = useState(!saved.url);
  const [status, setStatus]   = useState<ConnStatus>('idle');
  const [errMsg, setErrMsg]   = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>();

  // Test on mount if credentials already exist
  useEffect(() => {
    if (saved.url && saved.key) {
      setStatus('testing');
      testConnection(saved.url, saved.key).then(r => {
        setStatus(r.status);
        setErrMsg(r.error || '');
        if (r.status === 'connected') onConnected(saved.url, saved.key);
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-test 700 ms after typing
  useEffect(() => {
    clearTimeout(timer.current);
    if (!url || !key) { setStatus('idle'); return; }
    setStatus('testing');
    setErrMsg('');
    timer.current = setTimeout(async () => {
      const r = await testConnection(url, key);
      setStatus(r.status);
      setErrMsg(r.error || '');
      if (r.status === 'connected') {
        const changed = localStorage.getItem('aw_endpoint') !== url.trim() || localStorage.getItem('aw_project') !== key.trim();
        localStorage.setItem('aw_endpoint', url.trim());
        localStorage.setItem('aw_project', key.trim());
        if (changed && !isEnvConfigured) { window.location.reload(); return; }
        onConnected(url.trim(), key.trim());
        setExpanded(false);
      }
    }, 700);
    return () => clearTimeout(timer.current);
  }, [url, key, onConnected]);

  const statusColor = status === 'connected' ? T.green : status === 'failed' ? T.red : status === 'testing' ? T.amber : T.muted;
  const projectName = key ? key.trim() : '';

  return (
    <div style={{ marginBottom: 20 }}>
      {/* Status / collapse row */}
      <button
        type="button"
        onClick={() => setExpanded(e => !e)}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, background: `${statusColor}0d`, border: `1px solid ${statusColor}30`, borderRadius: expanded ? '10px 10px 0 0' : 10, padding: '9px 12px', cursor: 'pointer', transition: 'all .2s' }}
      >
        {/* Status icon */}
        {status === 'testing' && <Loader2 size={14} color={T.amber} style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }} />}
        {status === 'connected' && <CheckCircle2 size={14} color={T.green} style={{ flexShrink: 0 }} />}
        {status === 'failed'    && <XCircle size={14} color={T.red} style={{ flexShrink: 0 }} />}
        {status === 'idle'      && <div style={{ width: 8, height: 8, borderRadius: '50%', background: T.muted, flexShrink: 0, margin: '0 3px' }} />}

        <span style={{ fontSize: 10, fontFamily: T.font, letterSpacing: '.07em', color: statusColor, flex: 1, textAlign: 'left' }}>
          {status === 'connected' ? `CONNECTED  ${projectName}` :
           status === 'testing'   ? 'CONNECTING…' :
           status === 'failed'    ? `FAILED — ${errMsg}` : 'DATABASE — enter credentials below'}
        </span>

        {!isEnvConfigured && <ChevronDown size={13} color={T.muted} style={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform .2s', flexShrink: 0 }} />}
      </button>

      {/* Expanded inputs */}
      {expanded && !isEnvConfigured && (
        <div style={{ border: `1px solid ${statusColor}30`, borderTop: 'none', borderRadius: '0 0 10px 10px', padding: '14px 12px 12px', background: `${statusColor}06` }}>
          {/* URL */}
          <div style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 9, fontFamily: T.font, color: T.muted, letterSpacing: '.08em', marginBottom: 5 }}>APPWRITE ENDPOINT</div>
            <input
              value={url}
              onChange={e => { setUrl(e.target.value); setErrMsg(''); }}
              placeholder="https://appwrite.example.com/v1"
              style={{ width: '100%', background: T.bg, border: `1px solid ${status === 'connected' ? T.green + '50' : status === 'failed' ? T.red + '50' : T.border}`, borderRadius: 8, padding: '9px 12px', color: T.text, fontSize: 12, fontFamily: T.font, outline: 'none', boxSizing: 'border-box', transition: 'border .2s' }}
              onFocus={e => { e.target.style.borderColor = T.amber; }}
              onBlur={e => { e.target.style.borderColor = status === 'connected' ? T.green + '50' : status === 'failed' ? T.red + '50' : T.border; }}
            />
            <div style={{ fontSize: 10, color: T.muted, marginTop: 3 }}>Appwrite console → Settings → API endpoint</div>
          </div>

          {/* Key */}
          <div>
            <div style={{ fontSize: 9, fontFamily: T.font, color: T.muted, letterSpacing: '.08em', marginBottom: 5 }}>PROJECT ID</div>
            <div style={{ position: 'relative' }}>
              <input
                value={key}
                onChange={e => { setKey(e.target.value); setErrMsg(''); }}
                type={showKey ? 'text' : 'password'}
                placeholder="6b25011400…"
                style={{ width: '100%', background: T.bg, border: `1px solid ${status === 'connected' ? T.green + '50' : status === 'failed' ? T.red + '50' : T.border}`, borderRadius: 8, padding: '9px 36px 9px 12px', color: T.text, fontSize: 12, fontFamily: T.font, outline: 'none', boxSizing: 'border-box', transition: 'border .2s' }}
                onFocus={e => { e.target.style.borderColor = T.amber; }}
                onBlur={e => { e.target.style.borderColor = status === 'connected' ? T.green + '50' : status === 'failed' ? T.red + '50' : T.border; }}
              />
              <button type="button" onClick={() => setShowKey(s => !s)} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: T.muted }}>
                {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            </div>
            <div style={{ fontSize: 10, color: T.muted, marginTop: 3 }}>Appwrite console → Settings → Project ID (never an API key)</div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Auth page ────────────────────────────────────────────────

export default function Auth() {
  const [mode, setMode]         = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [done, setDone]         = useState(false);
  const [notice, setNotice]     = useState('');
  const [dbReady, setDbReady]   = useState(() => {
    const saved = getSaved();
    return !!(saved.url && saved.key);
  });

  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;
    const params = new URLSearchParams(hash.slice(1));
    const errCode = params.get('error_code');
    const errDesc = params.get('error_description');
    if (errCode === 'otp_expired') {
      setError('Your confirmation link has expired. Please sign up again.');
    } else if (errCode === 'access_denied' || errDesc) {
      setError(decodeURIComponent((errDesc || 'Authentication failed').replace(/\+/g, ' ')));
    }
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const forgot = async () => {
    setError(''); setNotice('');
    if (!email.includes('@')) { setError('Enter your email address first.'); return; }
    const { error: err } = await sendRecovery(email);
    if (err) setError(err.message); else setNotice('If that email has an account, a reset link is on its way.');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dbReady) return;
    setError(''); setLoading(true);
    try {
      if (mode === 'signup') {
        if (!fullName.trim()) { setError('Full name required'); setLoading(false); return; }
        if (password.length < 8) { setError('Password must be at least 8 characters'); setLoading(false); return; }
        const { error: err } = await signUp(email, password, fullName);
        if (err) throw err;
      } else {
        const { error: err } = await signIn(email, password);
        if (err) throw err;
      }
    } catch (err) {
      const msg = (err as Error).message || 'Authentication failed';
      if (/already exists/i.test(msg)) {
        setError('An account with that email already exists. Sign in instead.');
      } else if (/invalid credentials|password|email/i.test(msg) && mode === 'login') {
        setError('Invalid email or password.');
      } else {
        setError(msg);
      }
    }
    setLoading(false);
  };

  if (done) return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: T.sans }}>
      <div style={{ textAlign: 'center', maxWidth: 380, padding: 20 }}>
        <div style={{ fontSize: 52, marginBottom: 16 }}>📧</div>
        <div style={{ color: T.text, fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Check your email</div>
        <div style={{ color: T.muted, fontSize: 14, lineHeight: 1.7 }}>
          We sent a confirmation link to <strong style={{ color: T.amber }}>{email}</strong>.<br />
          Click it to activate your account, then come back to sign in.
        </div>
        <button onClick={() => { setMode('login'); setDone(false); }} style={{ marginTop: 24, background: T.amber, color: '#000', border: 'none', borderRadius: 8, padding: '10px 24px', cursor: 'pointer', fontWeight: 700, fontFamily: T.font, fontSize: 13 }}>
          Back to Sign In
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: T.sans }}>
      <div style={{ position: 'fixed', inset: 0, backgroundImage: `linear-gradient(${T.border}30 1px,transparent 1px),linear-gradient(90deg,${T.border}30 1px,transparent 1px)`, backgroundSize: '40px 40px', pointerEvents: 'none' }} />

      <div style={{ position: 'relative', width: '100%', maxWidth: 400 }}>
        <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 20, padding: '32px 32px 28px', boxShadow: '0 40px 80px #00000080' }}>

          {/* Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 28 }}>
            <div style={{ width: 34, height: 34, borderRadius: 9, background: T.amber, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 18px ${T.amber}50` }}>
              <Zap size={17} color="#000" />
            </div>
            <div>
              <div style={{ color: T.amber, fontSize: 15, fontWeight: 800, fontFamily: T.font, letterSpacing: '.05em' }}>AMPX</div>
              <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font }}>Energy Manager</div>
            </div>
          </div>

          {/* Database connection — self-hosted builds only */}
          {!HOSTED && <DbSection onConnected={() => setDbReady(true)} />}

          {/* Divider */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
            <div style={{ flex: 1, height: 1, background: T.border }} />
            <span style={{ color: T.muted, fontSize: 10, fontFamily: T.font, letterSpacing: '.06em' }}>
              {mode === 'login' ? 'SIGN IN' : 'CREATE ACCOUNT'}
            </span>
            <div style={{ flex: 1, height: 1, background: T.border }} />
          </div>

          {/* Auth form */}
          <form onSubmit={submit}>
            {mode === 'signup' && (
              <Field icon={User} placeholder="Full name" value={fullName} onChange={setFullName} disabled={!dbReady} />
            )}
            <Field icon={Mail} placeholder="Email address" value={email} onChange={setEmail} type="email" disabled={!dbReady} />
            <Field icon={Lock} placeholder="Password" value={password} onChange={setPassword} type="password" disabled={!dbReady} />

            {!dbReady && (
              <div style={{ fontSize: 11, color: T.muted, fontFamily: T.sans, textAlign: 'center', padding: '6px 0 10px', lineHeight: 1.5 }}>
                Connect your database above to enable sign in
              </div>
            )}

            {mode === 'login' && dbReady && (
              <div style={{ textAlign: 'right', marginBottom: 10 }}>
                <button type="button" onClick={forgot} style={{ background: 'none', border: 'none', color: T.muted, cursor: 'pointer', fontSize: 11, fontFamily: T.sans }}>Forgot password?</button>
              </div>
            )}
            {notice && <div style={{ color: T.green, fontSize: 12, fontFamily: T.sans, marginBottom: 10 }}>{notice}</div>}

            {error && (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, background: `${T.red}15`, border: `1px solid ${T.red}40`, borderRadius: 8, padding: '10px 14px', marginBottom: 12 }}>
                <AlertCircle size={14} color={T.red} style={{ flexShrink: 0, marginTop: 1 }} />
                <span style={{ color: T.red, fontSize: 12 }}>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !dbReady}
              style={{ width: '100%', background: loading || !dbReady ? T.borderHi : T.amber, color: loading || !dbReady ? T.muted : '#000', border: 'none', borderRadius: 10, padding: '13px', cursor: loading || !dbReady ? 'not-allowed' : 'pointer', fontWeight: 700, fontFamily: T.font, fontSize: 13, marginTop: 4, transition: 'all .2s', letterSpacing: '.03em' }}
            >
              {loading ? (mode === 'login' ? 'Signing in…' : 'Creating account…') : (mode === 'login' ? 'Sign In' : 'Create Account')}
            </button>
          </form>

          <div style={{ textAlign: 'center', marginTop: 20, color: T.muted, fontSize: 13 }}>
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <button type="button" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }} style={{ background: 'none', border: 'none', color: T.amber, cursor: 'pointer', fontWeight: 700, fontFamily: T.font, fontSize: 13 }}>
              {mode === 'login' ? 'Sign Up' : 'Sign In'}
            </button>
          </div>
        </div>

        {HOSTED && (
          <div style={{ marginTop: 16, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 16, padding: '18px 22px', color: T.muted, fontSize: 12, lineHeight: 1.6 }}>
            <div style={{ color: T.text, fontWeight: 700, fontSize: 13, marginBottom: 6 }}>Know what your power costs, live</div>
            <div><b style={{ color: T.text }}>Free:</b> live prices, dashboard, in-app alerts, 7 days of history, one linked Home Assistant.</div>
            <div><b style={{ color: T.amber }}>Pro{PRICE_MONTH ? ` ${PRICE_MONTH}/month` : ''}:</b> push, webhook and email alerts, advisor tips, 12 months of history, up to 5 homes, faster sync.</div>
            {(TERMS_URL || PRIVACY_URL) && (
              <div style={{ marginTop: 8, fontSize: 11 }}>
                {TERMS_URL && <a href={TERMS_URL} style={{ color: T.muted }}>Terms</a>}
                {TERMS_URL && PRIVACY_URL && ' · '}
                {PRIVACY_URL && <a href={PRIVACY_URL} style={{ color: T.muted }}>Privacy</a>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
