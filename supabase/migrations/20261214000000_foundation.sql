-- ALLWARD — Migration 0001: account + Phase 1 foundation (habits, goals, planner)
-- Target: Supabase (PostgreSQL 15+). Every table is owned by a user and
-- protected by row-level security (RLS): a user can only ever read or write
-- their own rows. Group sharing (Phase 6) will be added through explicit
-- share grants, never by loosening these policies.

create extension if not exists pgcrypto;

-- ───────────────────────── helpers ─────────────────────────
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ───────────────────────── accounts ─────────────────────────
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null check (char_length(display_name) between 1 and 40),
  birth_year    smallint check (birth_year between 1900 and 2100), -- for age-appropriate defaults; optional
  timezone      text not null default 'Australia/Sydney',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Preferences are stored as validated JSON documents: they are read and
-- written as a whole, are per-user, and their shape evolves quickly.
create table public.user_preferences (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  enabled_features text[] not null default array['habits','goals','calendar'],
  appearance       jsonb  not null default '{"mode":"dark","accent":"#39F58B"}',
  dashboard        jsonb  not null default '[]',
  ai_permissions   jsonb  not null default '{}',   -- { featureId: boolean } — all false by default
  schedule         jsonb  not null default '{"sleepStart":1350,"wake":420,"minSlotMin":30,"protectedFreeMin":60,"meals":[]}',
  notifications    jsonb  not null default '{}',
  updated_at       timestamptz not null default now(),
  constraint appearance_is_object check (jsonb_typeof(appearance) = 'object'),
  constraint dashboard_is_array  check (jsonb_typeof(dashboard) = 'array')
);

-- Server-maintained subscription state (written only by the subscription
-- webhook using the service role — never by the client).
create table public.entitlements (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  plan         text not null default 'free' check (plan in ('free','trial','premium')),
  expires_at   timestamptz,
  trial_used   boolean not null default false,
  source       text,              -- 'app_store' | 'play_store' | 'promo'
  updated_at   timestamptz not null default now()
);

-- ───────────────────────── habits ─────────────────────────
create table public.habits (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 60),
  color         text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  frequency     jsonb not null,  -- {"type":"daily"} | {"type":"weekdays","days":[1,3,5]} | {"type":"timesPerWeek","count":3}
  routine       text not null default 'anytime' check (routine in ('morning','afternoon','evening','anytime')),
  reminder_min  smallint check (reminder_min between 0 and 1439),
  start_date    date not null,
  archived      boolean not null default false,
  notes         text check (char_length(notes) <= 2000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint frequency_type check (frequency->>'type' in ('daily','weekdays','timesPerWeek'))
);
create index habits_user_idx on public.habits (user_id) where not archived;

-- One row per habit per day. The (habit_id, day) key makes completion
-- idempotent: completing twice can never double count.
create table public.habit_completions (
  habit_id    uuid not null references public.habits (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  day         date not null,
  status      text not null check (status in ('done','rest')),
  created_at  timestamptz not null default now(),
  primary key (habit_id, day)
);
create index habit_completions_user_day_idx on public.habit_completions (user_id, day);

-- ───────────────────────── goals ─────────────────────────
create table public.goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 80),
  why           text check (char_length(why) <= 500),
  color         text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  horizon       text not null check (horizon in ('short','long')),
  measure_type  text not null check (measure_type in ('milestones','numeric','habit')),
  unit          text check (char_length(unit) <= 12),
  start_value   numeric,
  target_value  numeric,
  habit_id      uuid references public.habits (id) on delete set null,
  target_count  integer check (target_count > 0),
  start_date    date not null,
  deadline      date,
  completed_at  timestamptz,
  archived      boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint numeric_fields check (measure_type <> 'numeric' or (start_value is not null and target_value is not null and start_value <> target_value)),
  constraint habit_fields   check (measure_type <> 'habit' or target_count is not null),
  constraint deadline_after_start check (deadline is null or deadline >= start_date)
);
create index goals_user_idx on public.goals (user_id);

create table public.goal_milestones (
  id            uuid primary key default gen_random_uuid(),
  goal_id       uuid not null references public.goals (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 120),
  position      integer not null default 0,
  completed_at  timestamptz,
  created_at    timestamptz not null default now()
);
create index goal_milestones_goal_idx on public.goal_milestones (goal_id);

-- Progress entries are the source of truth for numeric goals (current value
-- = start_value + sum(amount)). Deleting an entry corrects progress.
create table public.goal_entries (
  id          uuid primary key default gen_random_uuid(),
  goal_id     uuid not null references public.goals (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  day         date not null,
  amount      numeric not null check (amount <> 0),
  note        text check (char_length(note) <= 500),
  created_at  timestamptz not null default now()
);
create index goal_entries_goal_idx on public.goal_entries (goal_id);

-- ───────────────────────── planner ─────────────────────────
create table public.calendar_events (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  title              text not null check (char_length(title) between 1 and 80),
  category           text not null check (category in ('school','study','training','match','gym','work','meal','social','personal','other')),
  kind               text not null default 'fixed' check (kind in ('fixed','flexible')),
  first_date         date not null,
  start_min          smallint not null check (start_min between 0 and 1439),
  end_min            smallint not null check (end_min between 1 and 1440),
  recurrence         jsonb not null default '{"type":"none"}',
  until_date         date,
  travel_before_min  smallint not null default 0 check (travel_before_min between 0 and 240),
  travel_after_min   smallint not null default 0 check (travel_after_min between 0 and 240),
  notes              text check (char_length(notes) <= 2000),
  source             text not null default 'manual', -- 'manual' | 'ai_proposal' | 'calendar_import' | 'sports' | 'study'
  source_ref         uuid,                            -- e.g. the sports fixture or exam that created it
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint end_after_start check (end_min > start_min),
  constraint until_after_first check (until_date is null or until_date >= first_date),
  constraint recurrence_type check (recurrence->>'type' in ('none','daily','weekly'))
);
create index calendar_events_user_idx on public.calendar_events (user_id, first_date);

create table public.tasks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 120),
  due_date      date,
  priority      text not null default 'normal' check (priority in ('low','normal','high')),
  goal_id       uuid references public.goals (id) on delete set null,
  estimate_min  integer check (estimate_min between 1 and 1440),
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index tasks_user_due_idx on public.tasks (user_id, due_date);

-- ───────────────────────── updated_at triggers ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array['profiles','user_preferences','entitlements','habits','goals','calendar_events','tasks'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- ───────────────────────── row-level security ─────────────────────────
-- Owner-only access for every user-data table.
do $$
declare t text;
begin
  foreach t in array array['user_preferences','habits','habit_completions','goals','goal_milestones','goal_entries','calendar_events','tasks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || '_owner', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
create policy profiles_owner on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Entitlements: users may READ their own plan; only the service role writes.
alter table public.entitlements enable row level security;
create policy entitlements_read_own on public.entitlements for select to authenticated
  using (user_id = (select auth.uid()));

-- Child rows must belong to a parent owned by the same user (prevents
-- attaching a completion to someone else's habit even with a forged user_id).
create or replace function public.assert_same_owner() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if tg_table_name = 'habit_completions' then
    select user_id into owner from public.habits where id = new.habit_id;
  elsif tg_table_name in ('goal_milestones','goal_entries') then
    select user_id into owner from public.goals where id = new.goal_id;
  elsif tg_table_name = 'tasks' and new.goal_id is not null then
    select user_id into owner from public.goals where id = new.goal_id;
  elsif tg_table_name = 'goals' and new.habit_id is not null then
    select user_id into owner from public.habits where id = new.habit_id;
  else
    return new;
  end if;
  if owner is distinct from new.user_id then
    raise exception 'parent record belongs to a different user' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger habit_completions_owner before insert or update on public.habit_completions for each row execute function public.assert_same_owner();
create trigger goal_milestones_owner  before insert or update on public.goal_milestones  for each row execute function public.assert_same_owner();
create trigger goal_entries_owner     before insert or update on public.goal_entries     for each row execute function public.assert_same_owner();
create trigger tasks_goal_owner       before insert or update on public.tasks            for each row execute function public.assert_same_owner();
create trigger goals_habit_owner      before insert or update on public.goals            for each row execute function public.assert_same_owner();

-- New sign-ups get a profile, preferences and a free entitlement row.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
    values (new.id, coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), 'ALLWARD user'));
  insert into public.user_preferences (user_id) values (new.id);
  insert into public.entitlements (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
