import { useState } from 'react';
import { T } from '../constants';
import { Btn, Input } from '../components/UI';
import { finishRecovery } from '../lib/db';
import { useAuth } from '../context/AuthContext';

// Shown after the user opens a password reset link.
export default function ResetPassword() {
  const { clearRecovery, recovery } = useAuth();
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (pw.length < 8) { setError('Use at least 8 characters.'); return; }
    setBusy(true); setError('');
    if (!recovery) { clearRecovery(); return; }
    const { error: err } = await finishRecovery(recovery.userId, recovery.secret, pw);
    if (err) { setError(err.message); setBusy(false); return; }
    clearRecovery();   // back to sign-in with the new password
  };

  return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ width: '100%', maxWidth: 380, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 20, padding: 28, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ color: T.text, fontSize: 16, fontWeight: 700, fontFamily: T.sans }}>Choose a new password</div>
        <Input label="NEW PASSWORD" type="password" value={pw} onChange={setPw} />
        {error && <div style={{ color: T.red, fontSize: 12, fontFamily: T.sans }}>{error}</div>}
        <Btn disabled={busy} onClick={save} full>Save password</Btn>
      </div>
    </div>
  );
}
