-- Digital business cards for team members.
-- Members of an organisation publish cards; anyone with the link can read a
-- published card, and nothing else. Turning a card off hides it at once.
begin;

create table if not exists public.team_cards (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default private.organization(),
  member_id text not null check (length(member_id) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 80),
  name text not null check (length(name) between 1 and 160),
  role text not null default '' check (length(role) <= 160),
  company text not null default '' check (length(company) <= 160),
  email text not null default '' check (length(email) <= 320),
  phone text not null default '' check (length(phone) <= 80),
  website text not null default '' check (length(website) <= 300),
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, member_id)
);

alter table public.team_cards enable row level security;

drop policy if exists team_cards_public_read on public.team_cards;
create policy team_cards_public_read on public.team_cards
for select to anon
using (published);

drop policy if exists team_cards_member_read on public.team_cards;
create policy team_cards_member_read on public.team_cards
for select to authenticated
using (published or organization_id = (select private.organization()));

drop policy if exists team_cards_insert on public.team_cards;
create policy team_cards_insert on public.team_cards
for insert to authenticated
with check (organization_id = (select private.organization()));

drop policy if exists team_cards_update on public.team_cards;
create policy team_cards_update on public.team_cards
for update to authenticated
using (organization_id = (select private.organization()))
with check (organization_id = (select private.organization()));

drop policy if exists team_cards_delete on public.team_cards;
create policy team_cards_delete on public.team_cards
for delete to authenticated
using (organization_id = (select private.organization()));

revoke all on public.team_cards from public, anon, authenticated;
grant select (slug, name, role, company, email, phone, website, published) on public.team_cards to anon;
grant select, insert, update, delete on public.team_cards to authenticated;

drop trigger if exists touch_team_cards on public.team_cards;
create trigger touch_team_cards before update on public.team_cards
for each row execute function private.touch();

create index if not exists team_cards_org_idx on public.team_cards (organization_id);

commit;
