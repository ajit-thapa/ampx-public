-- Hearth Cloud billing: one row per user, written only by the backend from Stripe webhooks.

create table if not exists public.subscriptions (
  user_id                uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id     text unique,
  stripe_subscription_id text,
  status                 text not null default 'none',   -- Stripe status: active, trialing, past_due, canceled, ...
  price_id               text,
  plan                   text not null default 'free' check (plan in ('free', 'pro')),
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  last_event_at          bigint not null default 0,      -- created time of the last Stripe event applied
  updated_at             timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

-- Users can see their own plan, never change it.
drop policy if exists "Users view own subscription" on public.subscriptions;
drop policy if exists "Service manages subscriptions" on public.subscriptions;
create policy "Users view own subscription" on public.subscriptions
  for select to authenticated using (auth.uid() = user_id);
create policy "Service manages subscriptions" on public.subscriptions
  for all to service_role using (true) with check (true);

-- Stripe event ids already handled, so retries are applied once.
create table if not exists public.billing_events (
  id          text primary key,
  type        text not null,
  received_at timestamptz not null default now()
);

alter table public.billing_events enable row level security;
drop policy if exists "Service manages billing events" on public.billing_events;
create policy "Service manages billing events" on public.billing_events
  for all to service_role using (true) with check (true);
