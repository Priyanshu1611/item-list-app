-- Add 'demo_open' to the journey_events kind check, so the demo-shop step is counted.
-- Additive and safe: it only widens the allowed set. Until applied, a 'demo_open'
-- insert is rejected by the DB and swallowed client-side (no user impact).
alter table public.journey_events drop constraint if exists journey_events_kind_check;
alter table public.journey_events add constraint journey_events_kind_check
  check (kind in ('page_view', 'signup_click', 'signin_done', 'first_bill', 'lead_open', 'lead_sent', 'tool_use', 'demo_open'));
