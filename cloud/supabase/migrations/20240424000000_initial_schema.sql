-- ============================================================
--  Hearth — Supabase Database Schema
--  Run this in Supabase Dashboard → SQL Editor
-- ============================================================

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ── PROFILES ─────────────────────────────────────────────────
-- Extends auth.users automatically via trigger
create table if not exists public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  email           text,
  full_name       text,
  setup_completed boolean default false,
  retailer        text default 'aemo',
  created_at      timestamptz default now(),
  updated_at      timestamptz default now()
);
alter table public.profiles enable row level security;
drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can view own profile"   on public.profiles for select using (auth.uid() = id);
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);
create policy "Users can insert own profile" on public.profiles for insert with check (auth.uid() = id);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name');
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── SETTINGS ─────────────────────────────────────────────────
create table if not exists public.settings (
  id                    uuid primary key default uuid_generate_v4(),
  user_id               uuid references auth.users(id) on delete cascade not null,
  retailer              text default 'aemo',
  amber_api_key         text default '',
  amber_site_id         text default 'auto',
  localvolts_key        text default '',
  localvolts_nmi        text default '',
  localvolts_partner_id text default '',
  aemo_region           text default 'NSW1',
  poll_interval         integer default 15,
  sungrow_host          text default '',
  sungrow_port          integer default 502,
  sungrow_slave         integer default 1,
  neovolt_host          text default '',
  neovolt_port          integer default 8080,
  neovolt_api_key       text default '',
  min_soc               integer default 10,
  max_soc               integer default 100,
  reserve_soc           integer default 5,
  charge_below_import   numeric default 5,
  discharge_above_fit   numeric default 40,
  curtail_below_fit     numeric default 0,
  ntfy_topic            text default '',
  webhook_url           text default '',
  notify_email          text default '',
  notify_spike          boolean default true,
  notify_negative       boolean default true,
  notify_auto_fire      boolean default true,
  notify_soc_low        boolean default true,
  backend_url           text default 'http://localhost:8001',
  theme                 text default 'system',
  created_at            timestamptz default now(),
  updated_at            timestamptz default now(),
  unique(user_id)
);
alter table public.settings enable row level security;
drop policy if exists "Users manage own settings" on public.settings;
create policy "Users manage own settings" on public.settings using (auth.uid() = user_id);

-- ── DEVICES ──────────────────────────────────────────────────
create table if not exists public.devices (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid references auth.users(id) on delete cascade not null,
  name       text not null,
  type       text not null,
  protocol   text default '',
  host       text default '',
  port       text default '',
  api_key    text default '',
  enabled    boolean default true,
  status     text default 'unknown',
  last_seen  timestamptz,
  meta       jsonb default '{}',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.devices enable row level security;
drop policy if exists "Users manage own devices" on public.devices;
create policy "Users manage own devices" on public.devices using (auth.uid() = user_id);

-- ── AUTOMATIONS ──────────────────────────────────────────────
create table if not exists public.automations (
  id                uuid primary key default uuid_generate_v4(),
  user_id           uuid references auth.users(id) on delete cascade not null,
  name              text not null,
  enabled           boolean default true,
  trigger_type      text not null,
  trigger_value     numeric,
  action_device_id  uuid references public.devices(id) on delete set null,
  action_command    text not null,
  last_fired        timestamptz,
  fire_count        integer default 0,
  sort_order        integer default 0,
  created_at        timestamptz default now(),
  updated_at        timestamptz default now()
);
alter table public.automations enable row level security;
drop policy if exists "Users manage own automations" on public.automations;
create policy "Users manage own automations" on public.automations using (auth.uid() = user_id);

-- ── SYSTEM STATE (real-time, written by backend) ─────────────
create table if not exists public.system_state (
  id            uuid primary key default uuid_generate_v4(),
  user_id       uuid references auth.users(id) on delete cascade not null,
  import_price  numeric default 0,
  feedin_price  numeric default 0,
  renewables    numeric default 0,
  descriptor    text default 'neutral',
  spike         boolean default false,
  soc           numeric default 0,
  mode          text default 'self_consumption',
  solar_kw      numeric default 0,
  grid_kw       numeric default 0,
  load_kw       numeric default 0,
  battery_kw    numeric default 0,
  source        text default 'aemo',
  sungrow_status   text    default 'unknown',
  neovolt_status   text    default 'unknown',
  battery_soh      numeric default 0,          -- state of health %
  battery_temp     numeric default 0,          -- °C
  battery_voltage  numeric default 0,          -- V
  advisor_tips     jsonb   default '[]',       -- rule-based tips, written by advisor cron
  advisor_updated_at timestamptz,              -- when tips were last generated
  updated_at    timestamptz default now(),
  unique(user_id)
);
alter table public.system_state enable row level security;
drop policy if exists "Users view own system state" on public.system_state;
drop policy if exists "Service can upsert system_state" on public.system_state;
create policy "Users view own system state" on public.system_state using (auth.uid() = user_id);
-- Only the backend (service_role key) may write here; other users must never see these rows
create policy "Service can upsert system_state" on public.system_state for all to service_role using (true);

-- ── PRICE HISTORY ────────────────────────────────────────────
create table if not exists public.price_history (
  id            uuid primary key default uuid_generate_v4(),
  user_id       uuid references auth.users(id) on delete cascade not null,
  import_price  numeric not null,
  feedin_price  numeric not null,
  renewables    numeric default 0,
  descriptor    text default 'neutral',
  spike         boolean default false,
  source        text default 'aemo',
  recorded_at   timestamptz default now()
);
alter table public.price_history enable row level security;
drop policy if exists "Users view own price history" on public.price_history;
drop policy if exists "Service can insert price history" on public.price_history;
create policy "Users view own price history" on public.price_history using (auth.uid() = user_id);
create policy "Service can insert price history" on public.price_history for insert to service_role with check (true);
-- Keep 90 days of data
create index if not exists price_history_user_time on public.price_history(user_id, recorded_at desc);

-- ── EARNINGS ─────────────────────────────────────────────────
create table if not exists public.earnings (
  id              uuid primary key default uuid_generate_v4(),
  user_id         uuid references auth.users(id) on delete cascade not null,
  date            date not null,
  earned_dollars  numeric default 0,
  cost_dollars    numeric default 0,
  solar_kwh       numeric default 0,
  exported_kwh    numeric default 0,
  imported_kwh    numeric default 0,
  updated_at      timestamptz default now(),
  unique(user_id, date)
);
alter table public.earnings enable row level security;
drop policy if exists "Users view own earnings" on public.earnings;
drop policy if exists "Service can upsert earnings" on public.earnings;
create policy "Users view own earnings" on public.earnings using (auth.uid() = user_id);
create policy "Service can upsert earnings" on public.earnings for all to service_role using (true);

-- ── ALERTS ───────────────────────────────────────────────────
create table if not exists public.alerts (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid references auth.users(id) on delete cascade not null,
  level      text not null,
  message    text not null,
  rule_name  text,
  created_at timestamptz default now()
);
alter table public.alerts enable row level security;
drop policy if exists "Users view own alerts" on public.alerts;
drop policy if exists "Service can insert alerts" on public.alerts;
create policy "Users view own alerts" on public.alerts using (auth.uid() = user_id);
create policy "Service can insert alerts" on public.alerts for insert to service_role with check (true);
create index if not exists alerts_user_time on public.alerts(user_id, created_at desc);

-- ── ENABLE REALTIME ──────────────────────────────────────────
-- Run these in Supabase Dashboard → Database → Replication
-- NOTE: If you run this script multiple times, these lines will error. 
-- You only need to run them once.
-- alter publication supabase_realtime add table public.system_state;
-- alter publication supabase_realtime add table public.alerts;
-- alter publication supabase_realtime add table public.price_history;

-- ── MIGRATIONS (run if upgrading an existing deployment) ─────
-- Add rule-based advisor columns to system_state (added in v2.1)
alter table public.system_state
  add column if not exists advisor_tips       jsonb   default '[]',
  add column if not exists advisor_updated_at timestamptz,
  add column if not exists battery_soh        numeric default 0,
  add column if not exists battery_temp       numeric default 0,
  add column if not exists battery_voltage    numeric default 0;
