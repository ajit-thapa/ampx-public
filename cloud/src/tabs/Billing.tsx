import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { T } from '../constants';
import { Card, Btn, Badge } from '../components/UI';
import { useApp } from '../context/AppContext';
import { useBilling, goToBilling } from '../lib/api';

// Shown on the plan cards. Set VITE_PRO_PRICE_MONTHLY / VITE_PRO_PRICE_YEARLY to match the Stripe prices.
const PRICE_MONTH = import.meta.env.VITE_PRO_PRICE_MONTHLY as string | undefined;
const PRICE_YEAR  = import.meta.env.VITE_PRO_PRICE_YEARLY as string | undefined;
const TERMS_URL   = import.meta.env.VITE_TERMS_URL as string | undefined;
const PRIVACY_URL = import.meta.env.VITE_PRIVACY_URL as string | undefined;

const FEATURES: Array<[string, boolean, boolean]> = [
  ['Live prices and dashboard', true, true],
  ['In-app alerts', true, true],
  ['Price history', true, true],
  ['Push, webhook and email alerts', false, true],
  ['Advisor tips every few minutes', false, true],
  ['Linked Home Assistant installs', true, true],
  ['Automation rules (self-hosted devices)', true, true],
];

// Per-plan wording for rows whose amount differs.
const DETAIL: Record<string, [string, string]> = {
  'Price history': ['Price history (7 days)', 'Price history (12 months)'],
  'Linked Home Assistant installs': ['1 Home Assistant, syncs every 5 minutes', 'Up to 5 Home Assistants, sync every 30 seconds'],
  'Automation rules (self-hosted devices)': ['Automation rules on self-hosted devices: 1', 'Automation rules on self-hosted devices: unlimited'],
};

function Row({ label, on }: { label: string; on: boolean }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', color: on ? T.text : T.muted, fontSize: 13, fontFamily: T.sans }}>
      {on ? <Check size={14} color={T.green} /> : <X size={14} color={T.muted} />} {label}
    </div>
  );
}

export default function Billing() {
  const { settings } = useApp();
  const base = settings?.backend_url?.replace(/\/$/, '') || '';
  const { billing } = useBilling(base);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const params = new URLSearchParams(window.location.search);
  const returned = params.get('billing');

  const go = async (kind: 'checkout' | 'portal', interval = 'month') => {
    setBusy(true); setError('');
    const err = await goToBilling(kind, interval, base);
    if (err) { setError(err); setBusy(false); }
  };

  if (!billing) return (
    <div style={{ color: T.muted, fontSize: 13, fontFamily: T.sans, padding: '40px 0', textAlign: 'center' }}>
      Can't reach the Hearth Cloud server to load your plan.
    </div>
  );

  if (!billing.enabled) return (
    <Card title="PLAN" sub="Self-hosted: everything is included">
      <div style={{ color: T.muted, fontSize: 13, fontFamily: T.sans }}>Billing is off on this server, so every account has all Pro features.</div>
    </Card>
  );

  const pro = billing.plan === 'pro';
  const renews = billing.current_period_end ? new Date(billing.current_period_end).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 820 }}>
      {returned === 'success' && <Card accent={T.green}><div style={{ color: T.green, fontSize: 13, fontFamily: T.sans }}>Thanks! Your upgrade is being confirmed and Pro turns on within a minute.</div></Card>}
      {returned === 'cancelled' && <Card><div style={{ color: T.muted, fontSize: 13, fontFamily: T.sans }}>Checkout was cancelled. Nothing was charged.</div></Card>}
      {billing.status === 'past_due' && <Card accent={T.red}><div style={{ color: T.red, fontSize: 13, fontFamily: T.sans }}>Your last payment didn't go through. Update your card to keep Pro.</div></Card>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        <Card title="FREE" sub="A$0" accent={pro ? undefined : T.amber}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {FEATURES.map(([l, free]) => <Row key={l} label={DETAIL[l]?.[0] ?? l} on={free} />)}
          </div>
          {!pro && <div style={{ marginTop: 16 }}><Badge color={T.amber}>Your plan</Badge></div>}
        </Card>

        <Card title="PRO" sub={[PRICE_MONTH && `${PRICE_MONTH}/month`, PRICE_YEAR && `${PRICE_YEAR}/year`].filter(Boolean).join(' or ') || 'Pro'} accent={pro ? T.amber : undefined}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {FEATURES.map(([l, , p]) => <Row key={l} label={DETAIL[l]?.[1] ?? l} on={p} />)}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
            {pro ? (
              <>
                <Badge color={T.amber}>Your plan</Badge>
                {renews && <span style={{ color: T.muted, fontSize: 12, fontFamily: T.sans }}>{billing.cancel_at_period_end ? `Ends ${renews}` : `Renews ${renews}`}</span>}
              </>
            ) : (
              <>
                {billing.trial_days > 0 && <div style={{ width: '100%', color: T.green, fontSize: 12, fontFamily: T.sans }}>Try Pro free for {billing.trial_days} days. Cancel before it ends and you pay nothing.</div>}
                {billing.intervals.includes('month') && <Btn disabled={busy} onClick={() => go('checkout', 'month')}>{billing.trial_days > 0 ? 'Start free trial' : 'Upgrade monthly'}</Btn>}
                {billing.intervals.includes('year') && <Btn variant="secondary" disabled={busy} onClick={() => go('checkout', 'year')}>Upgrade yearly</Btn>}
              </>
            )}
          </div>
        </Card>
      </div>

      {billing.has_customer && <div><Btn variant="secondary" disabled={busy} onClick={() => go('portal')}>Manage billing and invoices</Btn></div>}
      {error && <div style={{ color: T.red, fontSize: 12, fontFamily: T.sans }}>{error}</div>}
      <div style={{ color: T.muted, fontSize: 11, fontFamily: T.sans }}>
        Payments are handled by Stripe. Cancel any time from Manage billing.
        {TERMS_URL && <> · <a href={TERMS_URL} style={{ color: T.muted }}>Terms</a></>}
        {PRIVACY_URL && <> · <a href={PRIVACY_URL} style={{ color: T.muted }}>Privacy</a></>}
      </div>
    </div>
  );
}
