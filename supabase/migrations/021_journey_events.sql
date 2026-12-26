-- Anonymous visitor journeys: group a browser's steps into sessions, WITHOUT
-- storing any IP address or fingerprint. session_id is a random id kept in the
-- browser's sessionStorage (one per tab session); visitor_id is a random id kept
-- in localStorage (first-seen, stable per browser). Both are generated client
-- side with crypto.randomUUID and mean nothing outside this site. Insert-only
-- for anon/authenticated; the owner reads aggregates through private.journeys.
create table if not exists public.journey_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  session_id uuid,
  visitor_id uuid,
  kind text not null check (kind in ('page_view', 'signup_click', 'signin_done', 'first_bill', 'lead_open', 'lead_sent', 'tool_use')),
  path text,
  referrer_host text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  lang text,
  mobile boolean
);
create index if not exists journey_events_session on public.journey_events (session_id);
create index if not exists journey_events_created_at on public.journey_events (created_at);
alter table public.journey_events enable row level security;
revoke all on public.journey_events from anon, authenticated;
grant insert (session_id, visitor_id, kind, path, referrer_host, utm_source, utm_medium, utm_campaign, lang, mobile) on public.journey_events to anon, authenticated;
drop policy if exists journey_events_insert on public.journey_events;
create policy journey_events_insert on public.journey_events for insert to anon, authenticated with check (true);

-- Owner-only funnel: each session's steps in order, with its first utm source.
create or replace view private.journeys as
select
  session_id,
  min(created_at) as started_at,
  max(created_at) as last_seen_at,
  (array_agg(utm_source order by created_at) filter (where utm_source is not null))[1] as utm_source,
  (array_agg(utm_medium order by created_at) filter (where utm_medium is not null))[1] as utm_medium,
  (array_agg(utm_campaign order by created_at) filter (where utm_campaign is not null))[1] as utm_campaign,
  array_agg(kind order by created_at) as steps,
  bool_or(kind = 'signup_click') as clicked_signup,
  bool_or(kind = 'signin_done')  as signed_in,
  bool_or(kind = 'first_bill')   as made_bill,
  bool_or(kind = 'lead_sent')    as sent_lead,
  count(*) as events,
  bool_or(mobile) as any_mobile
from public.journey_events
where session_id is not null
group by session_id
order by max(created_at) desc;
revoke all on private.journeys from public, anon, authenticated;
