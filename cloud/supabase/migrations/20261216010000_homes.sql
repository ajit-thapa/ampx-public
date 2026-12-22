-- Home Assistant installs linked to an Hearth Cloud account. The integration authenticates with a
-- per-home token; only its SHA-256 hash is stored. Rows are created and removed by the backend.

create table if not exists public.homes (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  name                text not null default 'Home',
  token_hash          text not null unique,
  token_prefix        text not null,           -- first characters, so the user can tell links apart
  integration_version text,
  created_at          timestamptz not null default now(),
  last_seen_at        timestamptz
);

create index if not exists homes_user_idx on public.homes (user_id);
create index if not exists homes_last_seen_idx on public.homes (last_seen_at);

alter table public.homes enable row level security;
drop policy if exists "Service manages homes" on public.homes;
create policy "Service manages homes" on public.homes
  for all to service_role using (true) with check (true);
-- No user policies: the web app lists and revokes links through the backend, so token hashes never reach a browser.
