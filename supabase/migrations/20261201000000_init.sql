-- AEGIS.OS initial schema.
-- Apply to the linked project with `npm run db:push` (supabase db push).

-- ---------------------------------------------------------------------------
-- hero_state: one JSON document per user, guarded by an optimistic-lock version.
-- ---------------------------------------------------------------------------
create table public.hero_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  version bigint not null default 0,
  updated_at timestamptz not null default now(),
  constraint hero_state_state_size check (pg_column_size(state) < 5000000)
);

alter table public.hero_state enable row level security;

revoke all on public.hero_state from anon, authenticated;
grant select, insert, update, delete on public.hero_state to authenticated;
grant all on public.hero_state to service_role;

-- The version column is owned by the database: every direct write (PostgREST
-- insert/update/upsert) gets version 1 on insert and old + 1 on update, whatever the
-- client sent, so a direct write can never fake or skip a version and defeat the
-- optimistic lock in save_hero_state.
create or replace function public.hero_state_enforce_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
  else
    new.version := old.version + 1;
  end if;
  return new;
end;
$$;

revoke all on function public.hero_state_enforce_version() from public, anon, authenticated;

create trigger hero_state_enforce_version_insert
  before insert on public.hero_state
  for each row execute function public.hero_state_enforce_version();

create trigger hero_state_enforce_version_update
  before update on public.hero_state
  for each row execute function public.hero_state_enforce_version();

create policy "own select" on public.hero_state
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "own insert" on public.hero_state
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own update" on public.hero_state
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "own delete" on public.hero_state
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- save_hero_state(p_state, p_expected_version) -> new version
--
-- Compare-and-swap write for the caller's own row (user id comes from auth.uid(),
-- never from a parameter). Runs as the caller, so the RLS policies above apply.
--   * row exists and version = p_expected_version -> update, version + 1
--   * no row and p_expected_version = 0           -> insert with version 1
--   * anything else                               -> raise 'version_conflict'
-- Clients match on the error message 'version_conflict' (SQLSTATE P0001).
-- ---------------------------------------------------------------------------
create or replace function public.save_hero_state(p_state jsonb, p_expected_version bigint)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_new_version bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_state is null or p_expected_version is null or p_expected_version < 0 then
    raise exception 'invalid_argument' using errcode = '22023';
  end if;

  update public.hero_state
     set state = p_state,
         version = version + 1,
         updated_at = now()
   where user_id = v_uid
     and version = p_expected_version
  returning version into v_new_version;

  if v_new_version is null and p_expected_version = 0 then
    insert into public.hero_state (user_id, state, version, updated_at)
    values (v_uid, p_state, 1, now())
    on conflict (user_id) do nothing
    returning version into v_new_version;
  end if;

  if v_new_version is null then
    raise exception 'version_conflict'
      using errcode = 'P0001',
            hint = 'hero_state was changed by another device; reload and retry.';
  end if;

  return v_new_version;
end;
$$;

revoke all on function public.save_hero_state(jsonb, bigint) from public, anon;
grant execute on function public.save_hero_state(jsonb, bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- delete_my_account(): deletes the caller's auth.users row. hero_state goes with it
-- via ON DELETE CASCADE. Storage files must be removed through the Storage API
-- (Supabase blocks direct SQL deletes on storage.objects) before calling this.
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: public `images` bucket. Anyone can read a file by its public URL
-- (public bucket); signed-in users can only write under `<their uid>/...`.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'images',
  'images',
  true,
  2097152, -- 2 MB
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Listing / metadata reads (needed for upsert) are limited to the owner's folder;
-- public downloads go through /storage/v1/object/public/images/... and need no policy.
create policy "images: owner can list" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "images: owner can upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "images: owner can update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "images: owner can delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
