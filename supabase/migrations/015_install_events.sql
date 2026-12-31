-- Count "Add to home screen" installs alongside visits and sign-up taps.
alter table public.site_events drop constraint if exists site_events_kind_check;
alter table public.site_events add constraint site_events_kind_check check (kind in ('visit', 'signup_click', 'demo_submit', 'install'));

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
  count(*) filter (where kind = 'new_shop')      as new_shops,
  count(*) filter (where kind = 'install')       as installs
from ev group by day order by day desc;
revoke all on private.growth_daily from public, anon, authenticated;
