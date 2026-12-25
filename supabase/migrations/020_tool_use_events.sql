-- Count free-tool uses (printing or sharing a bill from the GST bill maker)
-- alongside visits, sign-up taps and installs. Insert-only, like the rest of
-- site_events. The anon insert grant already covers the 'kind' column, so only
-- the CHECK constraint and the owner funnel view need to learn the new kind.
alter table public.site_events drop constraint if exists site_events_kind_check;
alter table public.site_events add constraint site_events_kind_check check (kind in ('visit', 'signup_click', 'demo_submit', 'install', 'tool_use'));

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
  count(*) filter (where kind = 'install')       as installs,
  count(*) filter (where kind = 'tool_use')      as tool_uses
from ev group by day order by day desc;
revoke all on private.growth_daily from public, anon, authenticated;
