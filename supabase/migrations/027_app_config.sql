-- 027 App config (small key/value table for runtime settings).
-- First use: the UPI ID for paid-service payments, so the /pay/ page can read it
-- at runtime instead of it living in the public repo or on the /services/ page.
--
-- PRIVACY: this migration creates ONLY the table, RLS and grant. It does NOT
-- contain any value — the UPI ID (which includes a personal phone number) is set
-- separately by SQL in the Supabase editor and is NEVER committed to this public
-- repo. anon can read ONLY the 'services_upi' key (RLS predicate below), so no
-- other config key is exposed to the public, and the UPI only surfaces on the
-- /pay/ link we send a customer after their order is delivered.

create table if not exists public.app_config (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.app_config enable row level security;

-- Public can read only the one key the pay page needs; nothing else.
drop policy if exists app_config_read_services_upi on public.app_config;
create policy app_config_read_services_upi on public.app_config
  for select to anon, authenticated using (key = 'services_upi');

grant select on public.app_config to anon, authenticated;

-- The value is set out of band, e.g.:
--   insert into public.app_config (key, value) values ('services_upi', '<upi-id>')
--   on conflict (key) do update set value = excluded.value, updated_at = now();
