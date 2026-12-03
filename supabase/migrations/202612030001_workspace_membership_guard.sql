-- Only active workspace members may read or write a browser workspace snapshot.
-- A deactivated profile (or an account with no profile) loses access straight away,
-- even with a valid session or the public anon key.
-- Snapshots are also capped at about 2 MB so one account cannot bloat the database.
begin;

drop policy if exists own_local_workspace on public.local_workspaces;
create policy own_local_workspace
on public.local_workspaces
for all
to authenticated
using (
  user_id = (select auth.uid())
  and (select private.organization()) is not null
)
with check (
  user_id = (select auth.uid())
  and (select private.organization()) is not null
);

alter table public.local_workspaces
  drop constraint if exists local_workspaces_data_size;
alter table public.local_workspaces
  add constraint local_workspaces_data_size
  check (pg_column_size(data) < 2000000) not valid;

commit;
