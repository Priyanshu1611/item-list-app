-- shops, customers and bills come from an older experiment (created 2026-05-31) that this app
-- never used. They had RLS off, so anyone with the public key could read and change them.
-- Lock them without deleting anything: RLS on with no policies, and no API grants.
-- To undo: alter table ... disable row level security; and grant the old privileges back.
do $$
declare t text;
begin
  foreach t in array array['shops', 'customers', 'bills'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('revoke all on public.%I from anon, authenticated', t);
    end if;
  end loop;
end $$;
