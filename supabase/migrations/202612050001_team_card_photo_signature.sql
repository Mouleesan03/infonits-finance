-- Team cards: a portrait photo and a signature, stored as small image data URLs.
begin;

alter table public.team_cards
  add column if not exists photo text not null default ''
    check (length(photo) <= 300000),
  add column if not exists signature text not null default ''
    check (length(signature) <= 300000);

grant select (photo, signature) on public.team_cards to anon;

commit;
