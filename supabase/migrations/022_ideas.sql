-- Public "Suggest a feature" board. Shop owners can add an idea and upvote
-- others with no login. Insert-only for anon/authenticated; reads go through the
-- public.ideas_board view, which exposes only safe columns plus a vote count
-- (never a voter's id). One vote per browser per idea is enforced by the
-- idea_votes primary key on (idea_id, visitor_id); visitor_id is the same random
-- localStorage id used for journeys, not an account or an IP.

create extension if not exists pgcrypto;

create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text not null check (char_length(btrim(title)) between 3 and 140),
  name text check (name is null or char_length(name) <= 40),
  shop text check (shop is null or char_length(shop) <= 60),
  pinned boolean not null default false
);

create table if not exists public.idea_votes (
  idea_id uuid not null references public.ideas (id) on delete cascade,
  visitor_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (idea_id, visitor_id)
);

alter table public.ideas enable row level security;
alter table public.idea_votes enable row level security;

-- Nobody reads the raw tables directly; reads are via the view below.
revoke all on public.ideas from anon, authenticated;
revoke all on public.idea_votes from anon, authenticated;

-- Anyone may add an idea (title/name/shop only; the column CHECKs limit length).
grant insert (title, name, shop) on public.ideas to anon, authenticated;
drop policy if exists ideas_insert on public.ideas;
create policy ideas_insert on public.ideas for insert to anon, authenticated with check (true);

-- Anyone may cast a vote; the primary key stops a second vote from the same browser on the same idea.
grant insert (idea_id, visitor_id) on public.idea_votes to anon, authenticated;
drop policy if exists idea_votes_insert on public.idea_votes;
create policy idea_votes_insert on public.idea_votes for insert to anon, authenticated with check (true);

-- Public, read-only board: safe columns and a vote count only. No voter ids.
create or replace view public.ideas_board as
select i.id, i.created_at, i.title, i.name, i.shop, i.pinned,
  (select count(*) from public.idea_votes v where v.idea_id = i.id) as votes
from public.ideas i
order by i.pinned desc, votes desc, i.created_at desc;
grant select on public.ideas_board to anon, authenticated;

-- Seed the board with the real roadmap so it is never empty. Idempotent: only
-- seeds when there are no pinned items yet, so re-applying does not duplicate.
insert into public.ideas (title, pinned)
select title, true from (values
  ('Supplier khata — track what you owe your suppliers'),
  ('Stock / inventory — know how much is left'),
  ('Collection date on udhaar — a reminder for when money is due'),
  ('PDF khata statement on WhatsApp'),
  ('Full Hindi app, end to end')
) as v(title)
where not exists (select 1 from public.ideas where pinned = true);
