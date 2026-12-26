-- 026 Paid setup services (Google Maps listing ₹499, ready-made shop setup ₹299).
-- The public /services/ order forms save into the existing demo_requests leads
-- table with a new `service` column, and log a journey step 'service_order'.
-- Additive and safe: a new nullable column + one column-level insert grant for
-- anon (demo_requests gives anon only column-level insert, no table grant, so a
-- new column needs its own grant or the public insert is denied), and a WIDEN of
-- the journey_events kind CHECK (every existing row still satisfies it).

-- 1. Order form field on the leads table.
alter table public.demo_requests add column if not exists service text;
grant insert (service) on public.demo_requests to anon;

-- 2. New anonymous journey step for a service order.
alter table public.journey_events drop constraint if exists journey_events_kind_check;
alter table public.journey_events add constraint journey_events_kind_check
  check (kind in ('page_view', 'signup_click', 'signin_done', 'first_bill', 'lead_open', 'lead_sent', 'tool_use', 'demo_open', 'service_order'));
