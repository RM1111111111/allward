-- ALLWARD — Migration 0002: accounts go live + cloud backup
--
-- 1. Explicit API grants. Supabase is making automatic Data API grants opt-in,
--    and the ALLWARD project was created with them off. Signed-in users get
--    exactly the privileges below; signed-out (anon) requests get nothing.
-- 2. Hardening: fixed search_path on helper functions, and internal trigger
--    functions can't be called through the API.
-- 3. Cloud backup: one row per user per app store (habits, gym, journal, ...),
--    holding that store's saved data. Owner-only, size-limited, and limited to
--    a fixed list of stores. Progress photos are never backed up here.

-- ───────────────────────── hardening ─────────────────────────
alter function public.set_updated_at() set search_path = '';

-- A sign-up must never fail because of the optional display name: trim it
-- and cut it to the 40 characters profiles allow.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
    values (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data->>'display_name'), 40), ''), 'ALLWARD user'));
  insert into public.user_preferences (user_id) values (new.id);
  insert into public.entitlements (user_id) values (new.id);
  return new;
end $$;

revoke execute on function public.assert_same_owner() from public, anon, authenticated;
revoke execute on function public.handle_new_user()  from public, anon, authenticated;

-- ───────────────────────── cloud backup ─────────────────────────
create table public.backups (
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  store           text not null,
  data            jsonb not null,
  schema_version  integer not null default 0 check (schema_version >= 0),
  device_id       text check (char_length(device_id) <= 64),
  updated_at      timestamptz not null default now(),
  primary key (user_id, store),
  -- Only ALLWARD's own stores. 'allward.photos' is deliberately absent:
  -- progress photos stay on the device.
  constraint backup_store_known check (store in (
    'allward.preferences', 'allward.habits', 'allward.goals', 'allward.planner',
    'allward.study', 'allward.focus', 'allward.journal', 'allward.gym',
    'allward.sleep', 'allward.recovery', 'allward.sports', 'allward.nutrition',
    'allward.finances', 'allward.business', 'allward.trackers',
    'allward.challenges', 'allward.templates'
  )),
  constraint backup_data_is_object check (jsonb_typeof(data) = 'object'),
  -- About 4 MB per store is far above real use and stops runaway uploads.
  constraint backup_size_limit check (octet_length(data::text) <= 4000000)
);

create trigger backups_updated_at before update on public.backups
  for each row execute function public.set_updated_at();

alter table public.backups enable row level security;
create policy backups_owner on public.backups for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ───────────────────────── API grants ─────────────────────────
-- Start from nothing, then grant exactly what the app needs.
revoke all on all tables in schema public from anon, authenticated;

grant select, update                 on public.profiles          to authenticated;
grant select, insert, update         on public.user_preferences  to authenticated;
grant select                         on public.entitlements      to authenticated;
grant select, insert, update, delete on public.habits, public.habit_completions,
                                        public.goals, public.goal_milestones, public.goal_entries,
                                        public.calendar_events, public.tasks,
                                        public.backups            to authenticated;
