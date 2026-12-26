-- 028: let the brand-Gmail Apps Script fetch new paid-service orders to send a
-- confirmation email, using only the PUBLIC anon key plus a secret token.
--
-- demo_requests is insert-only for anon (no SELECT), so the job cannot read
-- orders directly. Instead it calls a SECURITY DEFINER function gated by a
-- secret token kept in app_config (key 'order_email_token') and in the Apps
-- Script's Script Properties. The function returns unconfirmed service orders
-- and stamps confirmed_email_at so each order is emailed exactly once. The
-- token never reaches the repo (set by a separate, uncommitted SQL statement,
-- like the services UPI in 027). No service-role key lives in Google.
--
-- A fixed cutoff (the deploy time) means orders placed BEFORE this migration
-- are never emailed, so there is no backfill UPDATE and no re-email of the
-- existing test orders. New functions are EXECUTE-able by PUBLIC (incl. anon)
-- by default, so no GRANT is needed; the token is the real gate.

alter table public.demo_requests
  add column if not exists confirmed_email_at timestamptz;

create or replace function public.claim_service_orders_to_confirm(p_token text)
returns table (
  id bigint,
  email text,
  name text,
  service text,
  lang text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Wrong or missing token: reveal nothing.
  if p_token is null
     or p_token <> coalesce((select value from public.app_config
                             where key = 'order_email_token'), '~no-token~') then
    return;
  end if;

  return query
    update public.demo_requests d
      set confirmed_email_at = now()
      where d.service is not null
        and d.email is not null
        and d.confirmed_email_at is null
        and d.created_at >= timestamptz '2026-12-26 22:40:00+00'
      returning d.id, d.email, d.name, d.service, d.lang, d.created_at;
end;
$$;
