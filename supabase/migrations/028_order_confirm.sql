-- 028: order-confirmation emails.
--
-- Design: a Supabase Database Webhook fires on INSERT into demo_requests and
-- POSTs the new row to a Google Apps Script Web App (in the brand Gmail), which
-- emails the customer. Customer emails are therefore NEVER readable through the
-- public anon key — the push is server-side and gated by a shared secret in the
-- webhook URL. No anon-callable function returns PII, and no Supabase service-
-- role key is stored in Google.
--
-- The webhook itself is created in the Supabase dashboard (Database > Webhooks),
-- not here. This migration only adds a column reserved for marking that a
-- confirmation was sent, for future reporting.

alter table public.demo_requests
  add column if not exists confirmed_email_at timestamptz;
