-- Leads and visit counts from the public home page.
-- Anyone may add rows; nobody can read them through the API. The platform owner
-- reads them in the Supabase dashboard (Table editor) or with SQL, for example:
--   select * from public.demo_requests order by id desc;
--   select * from private.growth_daily;

create table if not exists public.demo_requests (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  email text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or phone ~ '^[6-9][0-9]{9}$'),
  shop_name text check (shop_name is null or char_length(shop_name) <= 120),
  shop_type text check (shop_type is null or char_length(shop_type) <= 40),
  city text check (city is null or char_length(city) <= 80),
  question text check (question is null or char_length(question) <= 1000),
  lang text not null default 'en' check (lang in ('en', 'hi')),
  -- true only when the person ticked the consent box; opt_in_text is the exact wording they agreed to.
  email_opt_in boolean not null default false,
  opt_in_text text check (opt_in_text is null or char_length(opt_in_text) <= 300),
  utm_source text check (char_length(utm_source) <= 80),
  utm_campaign text check (char_length(utm_campaign) <= 80)
);
alter table public.demo_requests enable row level security;
revoke all on public.demo_requests from anon, authenticated;
grant insert (name, email, phone, shop_name, shop_type, city, question, lang, email_opt_in, opt_in_text, utm_source, utm_campaign)
  on public.demo_requests to anon, authenticated;
drop policy if exists demo_requests_insert on public.demo_requests;
create policy demo_requests_insert on public.demo_requests for insert to anon, authenticated with check (true);

-- One row per page visit or sign-up button tap. No IP address, cookie or user id is kept.
create table if not exists public.site_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('visit', 'signup_click', 'demo_submit')),
  path text check (char_length(path) <= 200),
  referrer_host text check (char_length(referrer_host) <= 200),
  utm_source text check (char_length(utm_source) <= 80),
  utm_medium text check (char_length(utm_medium) <= 80),
  utm_campaign text check (char_length(utm_campaign) <= 80),
  lang text check (lang in ('en', 'hi')),
  mobile boolean
);
create index if not exists site_events_created_at on public.site_events (created_at);
alter table public.site_events enable row level security;
revoke all on public.site_events from anon, authenticated;
grant insert (kind, path, referrer_host, utm_source, utm_medium, utm_campaign, lang, mobile) on public.site_events to anon, authenticated;
drop policy if exists site_events_insert on public.site_events;
create policy site_events_insert on public.site_events for insert to anon, authenticated with check (true);

-- Daily funnel for the owner: visits, sign-up taps, demo requests, new accounts and new shops (IST days).
create or replace view private.growth_daily as
with ev as (
  select (created_at at time zone 'Asia/Kolkata')::date as day, kind from public.site_events
  union all select (created_at at time zone 'Asia/Kolkata')::date, 'demo_request' from public.demo_requests
  union all select (created_at at time zone 'Asia/Kolkata')::date, 'new_account' from auth.users
  union all select (created_at at time zone 'Asia/Kolkata')::date, 'new_shop' from public.businesses
)
select day,
  count(*) filter (where kind = 'visit')         as visits,
  count(*) filter (where kind = 'signup_click')  as signup_clicks,
  count(*) filter (where kind = 'demo_request')  as demo_requests,
  count(*) filter (where kind = 'new_account')   as new_accounts,
  count(*) filter (where kind = 'new_shop')      as new_shops
from ev group by day order by day desc;
revoke all on private.growth_daily from public, anon, authenticated;
