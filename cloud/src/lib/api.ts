import { useCallback, useEffect, useState } from 'react';
import { getJwt } from './db';

// Calls the AmpX Cloud backend with a short-lived Appwrite JWT for the signed-in user.
export async function apiFetch(path: string, init: RequestInit = {}, base = ''): Promise<Response> {
  const token = await getJwt();
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  return fetch(`${base.replace(/\/$/, '')}${path}`, { ...init, headers });
}

export interface PlanLimits {
  label: string;
  automations: number | null;
  notifications: boolean;
  advisor: boolean;
  history_days: number;
  homes: number;
  sync_seconds: number;
}

export interface BillingStatus {
  enabled: boolean;
  plan: 'free' | 'pro';
  limits: PlanLimits;
  status: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  has_customer: boolean;
  intervals: string[];
  device_access: boolean;
  trial_days: number;
}

// The user's plan, as the backend sees it. null until loaded or when the backend can't be reached.
export function useBilling(base = '') {
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const reload = useCallback(async () => {
    try {
      const r = await apiFetch('/api/billing/status', {}, base);
      setBilling(r.ok ? (await r.json() as BillingStatus) : null);
    } catch {
      setBilling(null);
    }
  }, [base]);
  useEffect(() => { reload(); }, [reload]);
  return { billing, reload };
}

// Sends the browser to Stripe (checkout or the billing portal). Returns an error message on failure.
export async function goToBilling(kind: 'checkout' | 'portal', interval = 'month', base = ''): Promise<string | null> {
  try {
    const r = await apiFetch(`/api/billing/${kind}`, {
      method: 'POST',
      body: kind === 'checkout' ? JSON.stringify({ interval }) : undefined,
    }, base);
    const d = await r.json() as { url?: string; detail?: string };
    if (r.ok && d.url) { window.location.assign(d.url); return null; }
    return d.detail || `Billing returned ${r.status}`;
  } catch (e) {
    return (e as Error).message;
  }
}
