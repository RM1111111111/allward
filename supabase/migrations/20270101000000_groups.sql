-- ALLWARD — Migration 0006: Groups (Phase 6)
--
-- Private, invite-only groups with per-metric sharing, shared goals, an
-- optional leaderboard and a group chat with safety tools.
--
-- Founder decisions (Jan 2027; a lawyer must confirm before release):
-- * Accounts and groups are 13+ (by birth year). The minimum is a setting
--   (app_settings.groups_min_age) so it can be raised without an app update.
-- * Anyone who might be under 18 gets extra safety: groups are invite-only for
--   everyone (there is no search or directory, so nobody can be found by a
--   stranger), and in any group with a possible under-18 member, chat messages
--   with links, email addresses or phone numbers are blocked.
-- * Chat has safety tools: a word filter, report, block, admin mute and admin
--   remove (with an optional ban). Reports go to a queue only the founder can
--   read (service role / dashboard), with a copy of the reported message.
--
-- Privacy rules:
-- * Nothing is shared by joining. A member shares a metric with one group by
--   turning it on (share_grants). Only these non-sensitive weekly totals can
--   ever be shared: study minutes, focus minutes, workouts, sport sessions and
--   habit check-ins. Finances, journal, nutrition, sleep, recovery, body data,
--   documents and health data can't be shared: the check constraint has no
--   value for them.
-- * Admins manage the group. They never get access to members' records.
-- * Every change goes through the functions below (security definer, checked
--   against auth.uid()). Clients can read only what their memberships allow
--   and can't write the tables directly, except their own blocks.

-- ───────────────────────── settings ─────────────────────────
create table public.app_settings (
  key    text primary key check (key ~ '^[a-z_]{1,40}$'),
  value  jsonb not null
);
insert into public.app_settings (key, value) values
  ('groups_enabled',     'true'),
  ('groups_min_age',     '13'),
  ('group_max_members',  '50');
alter table public.app_settings enable row level security;
create policy "anyone signed in can read app settings" on public.app_settings
  for select to authenticated using (true);

create or replace function public.setting_int(p_key text, p_default integer) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::integer from public.app_settings where key = p_key), p_default)
$$;

-- Age from the birth year alone (the exact birthday isn't asked). "years" is
-- this year minus the birth year: the person is that age or one less.
--   unknown   no birth year yet
--   too_young years below the minimum (13)
--   minor     years 18 or less: might be under 18, so gets the extra safety
--   adult     definitely 18 or over
create or replace function public.age_band_for(p_birth_year integer) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_birth_year is null then 'unknown'
    when extract(year from now() at time zone 'Australia/Sydney')::integer - p_birth_year < public.setting_int('groups_min_age', 13) then 'too_young'
    when extract(year from now() at time zone 'Australia/Sydney')::integer - p_birth_year <= 18 then 'minor'
    else 'adult'
  end
$$;

create or replace function public.age_band(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select public.age_band_for((select birth_year from public.profiles where id = p_user))
$$;

-- Sign-up keeps the birth year the app sends and refuses anyone under the
-- minimum age. (The app checks first; this is the server's backstop.) The
-- display name is trimmed and cut to 40 characters, as before.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_year integer;
begin
  begin
    v_year := nullif(new.raw_user_meta_data->>'birth_year', '')::integer;
  exception when others then
    v_year := null;
  end;
  if v_year is not null and (v_year < 1900 or v_year > extract(year from now())::integer) then
    v_year := null;
  end if;
  if v_year is not null and public.age_band_for(v_year) = 'too_young' then
    raise exception 'too_young' using errcode = 'P0001';
  end if;
  insert into public.profiles (id, display_name, birth_year)
    values (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data->>'display_name'), 40), ''), 'ALLWARD user'), v_year);
  insert into public.user_preferences (user_id) values (new.id);
  insert into public.entitlements (user_id) values (new.id);
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ───────────────────────── tables ─────────────────────────
create table public.groups (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null check (char_length(btrim(name)) between 1 and 60),
  kind                 text not null check (kind in ('school','university','study','sport','fitness','business','friends','tutoring','custom')),
  description          text not null default '' check (char_length(description) <= 300),
  chat_enabled         boolean not null default true,
  leaderboard_enabled  boolean not null default false,
  created_by           uuid references auth.users (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table public.group_members (
  group_id     uuid not null references public.groups (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         text not null check (role in ('owner','admin','member')),
  joined_at    timestamptz not null default now(),
  muted_until  timestamptz,
  primary key (group_id, user_id)
);
create unique index group_members_one_owner on public.group_members (group_id) where role = 'owner';
create index group_members_user on public.group_members (user_id);

create table public.group_bans (
  group_id    uuid not null references public.groups (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  banned_by   uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- Codes use letters and digits that can't be confused (no I, O, 0, 1).
create table public.group_invites (
  code        text primary key check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  group_id    uuid not null references public.groups (id) on delete cascade,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  max_uses    integer not null check (max_uses between 1 and 50),
  uses        integer not null default 0 check (uses >= 0),
  revoked     boolean not null default false
);
create index group_invites_group on public.group_invites (group_id);

-- Failed and successful code look-ups, to slow down guessing.
create table public.invite_attempts (
  user_id  uuid not null references auth.users (id) on delete cascade,
  at       timestamptz not null default now()
);
create index invite_attempts_user_at on public.invite_attempts (user_id, at);

create table public.share_grants (
  group_id    uuid not null,
  user_id     uuid not null,
  metric      text not null check (metric in ('study_minutes','focus_minutes','workouts','sport_sessions','habit_checkins')),
  created_at  timestamptz not null default now(),
  primary key (group_id, user_id, metric),
  foreign key (group_id, user_id) references public.group_members (group_id, user_id) on delete cascade
);
create index share_grants_user on public.share_grants (user_id, metric);

-- Weekly totals a member publishes from their own records (worked out on the
-- phone). Kept only while the metric is shared with at least one group.
create table public.shared_metrics (
  user_id     uuid not null references auth.users (id) on delete cascade,
  metric      text not null check (metric in ('study_minutes','focus_minutes','workouts','sport_sessions','habit_checkins')),
  week_start  date not null check (extract(isodow from week_start) = 1),
  value       numeric not null check (value >= 0 and value <= 100000),
  updated_at  timestamptz not null default now(),
  primary key (user_id, metric, week_start)
);

create table public.group_goals (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.groups (id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 60),
  metric      text not null check (metric in ('study_minutes','focus_minutes','workouts','sport_sessions','habit_checkins')),
  target      numeric not null check (target > 0 and target <= 100000),
  mode        text not null check (mode in ('together','each')),
  starts_on   date not null,
  ends_on     date not null,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on <= 92)
);
create index group_goals_group on public.group_goals (group_id);

create table public.group_messages (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.groups (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  body        text not null,
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  deleted_by  uuid references auth.users (id) on delete set null,
  check ((deleted_at is null and char_length(body) between 1 and 1000) or (deleted_at is not null and body = ''))
);
create index group_messages_group_time on public.group_messages (group_id, created_at desc);
create index group_messages_user_time on public.group_messages (user_id, created_at desc);

create table public.user_blocks (
  blocker     uuid not null references auth.users (id) on delete cascade,
  blocked     uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);

create table public.reports (
  id              uuid primary key default gen_random_uuid(),
  reporter        uuid references auth.users (id) on delete set null,
  group_id        uuid references public.groups (id) on delete set null,
  group_name      text,
  message_id      uuid,
  message_body    text,
  reported_user   uuid references auth.users (id) on delete set null,
  reported_name   text,
  reason          text not null check (reason in ('bullying','harassment','hate','sexual','self_harm','violence','spam','scam','underage','other')),
  details         text not null default '' check (char_length(details) <= 500),
  status          text not null default 'open' check (status in ('open','reviewing','actioned','dismissed')),
  created_at      timestamptz not null default now(),
  reviewed_at     timestamptz,
  reviewer_notes  text
);
create index reports_open on public.reports (status, created_at);

-- What happened, for the founder's review. No client can read it.
create table public.moderation_log (
  id          bigserial primary key,
  group_id    uuid,
  actor       uuid,
  target      uuid,
  action      text not null,
  detail      jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index moderation_log_group on public.moderation_log (group_id, created_at);

-- Words and phrases refused in chat. Whole words, matched after lower-casing
-- and undoing common letter swaps (0→o, 1→i, 3→e, 4→a, 5→s, @→a, $→s).
-- The founder can add more in the dashboard.
create table public.blocked_terms (
  term  text primary key check (term = lower(term) and char_length(term) between 2 and 60)
);
insert into public.blocked_terms (term) values
  ('kys'), ('kill yourself'), ('kill urself'), ('go die'), ('hope you die'), ('neck yourself'),
  ('nigger'), ('nigga'), ('faggot'), ('fag'), ('retard'), ('tranny'), ('spastic'), ('chink'), ('coon'), ('wog'), ('abo'),
  ('slut'), ('whore'), ('cunt'), ('send nudes'), ('nudes');

create trigger groups_updated_at before update on public.groups for each row execute function public.set_updated_at();

-- ───────────────────────── helpers ─────────────────────────
create or replace function public.group_role(p_group uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.group_members where group_id = p_group and user_id = auth.uid()
$$;

create or replace function public.is_group_member(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members where group_id = p_group and user_id = auth.uid())
$$;

create or replace function public.group_has_minor(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m join public.profiles p on p.id = m.user_id
     where m.group_id = p_group and public.age_band_for(p.birth_year) in ('minor','unknown','too_young'))
$$;

create or replace function public.group_fail(p_code text) returns void
language plpgsql set search_path = '' as $$ begin raise exception '%', p_code using errcode = 'P0001'; end $$;

create or replace function public.require_user() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null then perform public.group_fail('not_signed_in'); end if;
  return v;
end $$;

-- Groups need a known age of at least the minimum, and groups switched on.
create or replace function public.require_group_age() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := public.require_user();
  b text := public.age_band(v);
begin
  if coalesce((select (value #>> '{}')::boolean from public.app_settings where key = 'groups_enabled'), true) is not true then
    perform public.group_fail('groups_off');
  end if;
  if b = 'unknown' then perform public.group_fail('age_required'); end if;
  if b = 'too_young' then perform public.group_fail('too_young'); end if;
  return v;
end $$;

create or replace function public.log_moderation(p_group uuid, p_target uuid, p_action text, p_detail jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.moderation_log (group_id, actor, target, action, detail) values (p_group, auth.uid(), p_target, p_action, coalesce(p_detail, '{}'))
$$;

-- Drops published totals for metrics the person no longer shares anywhere.
create or replace function public.prune_shared_metrics(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.shared_metrics s
   where s.user_id = p_user
     and not exists (select 1 from public.share_grants g where g.user_id = p_user and g.metric = s.metric)
$$;

-- When a member leaves or is removed: if the owner left, the longest-standing
-- admin (or member) becomes owner; an empty group is deleted.
create or replace function public.after_member_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_next uuid;
begin
  perform public.prune_shared_metrics(old.user_id);
  if not exists (select 1 from public.groups where id = old.group_id) then return null; end if;
  if old.role = 'owner' then
    select user_id into v_next from public.group_members
     where group_id = old.group_id
     order by case role when 'admin' then 0 else 1 end, joined_at
     limit 1;
    if v_next is null then
      delete from public.groups where id = old.group_id;
    else
      update public.group_members set role = 'owner', muted_until = null where group_id = old.group_id and user_id = v_next;
      insert into public.moderation_log (group_id, actor, target, action) values (old.group_id, null, v_next, 'owner_handed_on');
    end if;
  end if;
  return null;
end $$;
create trigger group_members_after_delete after delete on public.group_members
  for each row execute function public.after_member_removed();

create or replace function public.after_grant_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.prune_shared_metrics(old.user_id);
  return null;
end $$;
create trigger share_grants_after_delete after delete on public.share_grants
  for each row execute function public.after_grant_removed();

-- ───────────────────────── row level security ─────────────────────────
alter table public.groups          enable row level security;
alter table public.group_members   enable row level security;
alter table public.group_bans      enable row level security;
alter table public.group_invites   enable row level security;
alter table public.invite_attempts enable row level security;
alter table public.share_grants    enable row level security;
alter table public.shared_metrics  enable row level security;
alter table public.group_goals     enable row level security;
alter table public.group_messages  enable row level security;
alter table public.user_blocks     enable row level security;
alter table public.reports         enable row level security;
alter table public.moderation_log  enable row level security;
alter table public.blocked_terms   enable row level security;

create policy "members read their groups" on public.groups
  for select to authenticated using (public.is_group_member(id));
create policy "members read the member list" on public.group_members
  for select to authenticated using (public.is_group_member(group_id));
create policy "admins read invites" on public.group_invites
  for select to authenticated using (public.group_role(group_id) in ('owner','admin'));
create policy "members read what's shared in their groups" on public.share_grants
  for select to authenticated using (public.is_group_member(group_id));
create policy "people read their own published totals" on public.shared_metrics
  for select to authenticated using (user_id = (select auth.uid()));
create policy "members read group goals" on public.group_goals
  for select to authenticated using (public.is_group_member(group_id));
-- Messages from people you've blocked are hidden from you.
create policy "members read chat, minus people they blocked" on public.group_messages
  for select to authenticated using (
    public.is_group_member(group_id)
    and not exists (select 1 from public.user_blocks b where b.blocker = (select auth.uid()) and b.blocked = group_messages.user_id));
create policy "people manage their own blocks" on public.user_blocks
  for all to authenticated using (blocker = (select auth.uid())) with check (blocker = (select auth.uid()));
-- group_bans, invite_attempts, reports, moderation_log, blocked_terms: no client policies (server and founder only).

-- ───────────────────────── age ─────────────────────────
create or replace function public.my_group_status()
returns table (age_band text, birth_year integer, groups_enabled boolean, min_age integer, max_members integer)
language sql stable security definer set search_path = '' as $$
  select public.age_band(auth.uid()),
         (select p.birth_year::integer from public.profiles p where p.id = auth.uid()),
         coalesce((select (value #>> '{}')::boolean from public.app_settings where key = 'groups_enabled'), true),
         public.setting_int('groups_min_age', 13),
         public.setting_int('group_max_members', 50)
   where auth.uid() is not null
$$;

-- For accounts made before birth year was asked. Set once; a change goes
-- through support, so it can't be lowered to get past the age rules.
create or replace function public.set_birth_year(p_year integer) returns text
language plpgsql security definer set search_path = '' as $$
declare v uuid := public.require_user();
begin
  if p_year is null or p_year < 1900 or p_year > extract(year from now())::integer then perform public.group_fail('invalid_year'); end if;
  if (select birth_year from public.profiles where id = v) is not null then perform public.group_fail('year_already_set'); end if;
  update public.profiles set birth_year = p_year where id = v;
  return public.age_band(v);
end $$;

-- ───────────────────────── groups ─────────────────────────
create or replace function public.create_group(p_name text, p_kind text, p_description text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := public.require_group_age();
  g uuid;
begin
  if (select count(*) from public.group_members where user_id = v and role = 'owner') >= 10 then perform public.group_fail('too_many_owned'); end if;
  if (select count(*) from public.group_members where user_id = v) >= 30 then perform public.group_fail('too_many_groups'); end if;
  insert into public.groups (name, kind, description, created_by)
    values (btrim(p_name), p_kind, btrim(coalesce(p_description, '')), v) returning id into g;
  insert into public.group_members (group_id, user_id, role) values (g, v, 'owner');
  perform public.log_moderation(g, v, 'group_created');
  return g;
end $$;

create or replace function public.update_group(p_group uuid, p_name text, p_description text, p_chat boolean, p_leaderboard boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_user();
  if public.group_role(p_group) not in ('owner','admin') or public.group_role(p_group) is null then perform public.group_fail('not_allowed'); end if;
  update public.groups set name = btrim(p_name), description = btrim(coalesce(p_description, '')), chat_enabled = p_chat, leaderboard_enabled = p_leaderboard
   where id = p_group;
  perform public.log_moderation(p_group, null, 'group_updated', jsonb_build_object('chat', p_chat, 'leaderboard', p_leaderboard));
end $$;

create or replace function public.delete_group(p_group uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_user();
  if public.group_role(p_group) is distinct from 'owner' then perform public.group_fail('not_allowed'); end if;
  perform public.log_moderation(p_group, null, 'group_deleted', jsonb_build_object('name', (select name from public.groups where id = p_group)));
  delete from public.groups where id = p_group;
end $$;

create or replace function public.leave_group(p_group uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := public.require_user();
begin
  if not public.is_group_member(p_group) then perform public.group_fail('not_member'); end if;
  perform public.log_moderation(p_group, v, 'left');
  delete from public.group_members where group_id = p_group and user_id = v;
end $$;

-- ───────────────────────── invites ─────────────────────────
create or replace function public.create_invite(p_group uuid, p_days integer default 7, p_max_uses integer default 10)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v uuid := public.require_group_age();
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea;
  c text;
begin
  if public.group_role(p_group) not in ('owner','admin') or public.group_role(p_group) is null then perform public.group_fail('not_allowed'); end if;
  if p_days not between 1 and 30 or p_max_uses not between 1 and 50 then perform public.group_fail('invalid_request'); end if;
  if (select count(*) from public.group_invites where group_id = p_group and not revoked and expires_at > now()) >= 10 then perform public.group_fail('too_many_invites'); end if;
  loop
    b := uuid_send(gen_random_uuid());   -- 16 random bytes from a secure source
    c := '';
    -- bytes 0–5 and 10–11 are fully random (6 and 8 hold the UUID's version bits)
    for i in 0..7 loop c := c || substr(alphabet, 1 + (get_byte(b, case when i < 6 then i else i + 4 end) % 32), 1); end loop;
    exit when not exists (select 1 from public.group_invites where code = c);
  end loop;
  insert into public.group_invites (code, group_id, created_by, expires_at, max_uses)
    values (c, p_group, v, now() + make_interval(days => p_days), p_max_uses);
  perform public.log_moderation(p_group, null, 'invite_created', jsonb_build_object('code', c, 'days', p_days, 'max_uses', p_max_uses));
  return c;
end $$;

create or replace function public.revoke_invite(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  perform public.require_user();
  select group_id into g from public.group_invites where code = upper(p_code);
  if g is null or public.group_role(g) not in ('owner','admin') or public.group_role(g) is null then perform public.group_fail('not_allowed'); end if;
  update public.group_invites set revoked = true where code = upper(p_code);
  perform public.log_moderation(g, null, 'invite_revoked', jsonb_build_object('code', upper(p_code)));
end $$;

-- Every look-up counts as an attempt (20 per 10 minutes). A wrong code returns
-- nothing rather than an error, so the attempt is kept (an error would undo it).
create or replace function public.check_invite_attempts(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.invite_attempts where user_id = p_user and at > now() - interval '10 minutes') >= 20 then
    perform public.group_fail('too_many_attempts');
  end if;
  insert into public.invite_attempts (user_id) values (p_user);
  delete from public.invite_attempts where user_id = p_user and at < now() - interval '1 day';
end $$;

create or replace function public.preview_invite(p_code text)
returns table (group_id uuid, name text, kind text, description text, member_count integer, already_member boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := public.require_group_age();
  i public.group_invites;
begin
  perform public.check_invite_attempts(v);
  select * into i from public.group_invites where code = upper(btrim(p_code));
  if i.code is null or i.revoked or i.expires_at <= now() or i.uses >= i.max_uses then return; end if;
  return query
    select g.id, g.name, g.kind, g.description,
           (select count(*)::integer from public.group_members m where m.group_id = g.id),
           exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = v)
      from public.groups g where g.id = i.group_id;
end $$;

create or replace function public.join_group(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := public.require_group_age();
  i public.group_invites;
begin
  perform public.check_invite_attempts(v);
  select * into i from public.group_invites where code = upper(btrim(p_code)) for update;
  if i.code is null or i.revoked or i.expires_at <= now() or i.uses >= i.max_uses then return null; end if;   -- app shows "code not valid"
  if exists (select 1 from public.group_members where group_id = i.group_id and user_id = v) then return i.group_id; end if;
  if exists (select 1 from public.group_bans where group_id = i.group_id and user_id = v) then perform public.group_fail('banned'); end if;
  if (select count(*) from public.group_members where user_id = v) >= 30 then perform public.group_fail('too_many_groups'); end if;
  if (select count(*) from public.group_members where group_id = i.group_id) >= public.setting_int('group_max_members', 50) then perform public.group_fail('group_full'); end if;
  insert into public.group_members (group_id, user_id, role) values (i.group_id, v, 'member');
  update public.group_invites set uses = uses + 1 where code = i.code;
  perform public.log_moderation(i.group_id, v, 'joined', jsonb_build_object('code', i.code));
  return i.group_id;
end $$;

-- ───────────────────────── members ─────────────────────────
create or replace function public.group_member_list(p_group uuid)
returns table (user_id uuid, display_name text, role text, joined_at timestamptz, muted_until timestamptz, is_me boolean, shares text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_group_member(p_group) then perform public.group_fail('not_member'); end if;
  return query
    select m.user_id, p.display_name, m.role, m.joined_at,
           case when m.muted_until > now() then m.muted_until end,
           m.user_id = auth.uid(),
           coalesce((select array_agg(s.metric order by s.metric) from public.share_grants s where s.group_id = p_group and s.user_id = m.user_id), '{}')
      from public.group_members m join public.profiles p on p.id = m.user_id
     where m.group_id = p_group
     order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, p.display_name;
end $$;

-- Owners can act on anyone but themselves; admins only on members.
create or replace function public.can_moderate(p_group uuid, p_target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_target <> auth.uid() and (
    (public.group_role(p_group) = 'owner' and exists (select 1 from public.group_members where group_id = p_group and user_id = p_target))
    or (public.group_role(p_group) = 'admin' and exists (select 1 from public.group_members where group_id = p_group and user_id = p_target and role = 'member')))
$$;

create or replace function public.remove_member(p_group uuid, p_user uuid, p_ban boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_user();
  if not public.can_moderate(p_group, p_user) then perform public.group_fail('not_allowed'); end if;
  if p_ban then
    insert into public.group_bans (group_id, user_id, banned_by) values (p_group, p_user, auth.uid()) on conflict do nothing;
  end if;
  perform public.log_moderation(p_group, p_user, case when p_ban then 'removed_and_banned' else 'removed' end);
  delete from public.group_members where group_id = p_group and user_id = p_user;
end $$;

create or replace function public.set_member_role(p_group uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_user();
  if public.group_role(p_group) is distinct from 'owner' or p_user = auth.uid() then perform public.group_fail('not_allowed'); end if;
  if p_role not in ('admin','member','owner') then perform public.group_fail('invalid_request'); end if;
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = p_user) then perform public.group_fail('not_member'); end if;
  if p_role = 'owner' then
    update public.group_members set role = 'admin' where group_id = p_group and user_id = auth.uid();
  end if;
  update public.group_members set role = p_role, muted_until = case when p_role = 'member' then muted_until end
   where group_id = p_group and user_id = p_user;
  perform public.log_moderation(p_group, p_user, 'role_' || p_role);
end $$;

create or replace function public.mute_member(p_group uuid, p_user uuid, p_minutes integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_user();
  if not public.can_moderate(p_group, p_user) then perform public.group_fail('not_allowed'); end if;
  if p_minutes not between 0 and 10080 then perform public.group_fail('invalid_request'); end if;
  update public.group_members set muted_until = case when p_minutes = 0 then null else now() + make_interval(mins => p_minutes) end
   where group_id = p_group and user_id = p_user;
  perform public.log_moderation(p_group, p_user, case when p_minutes = 0 then 'unmuted' else 'muted' end, jsonb_build_object('minutes', p_minutes));
end $$;

-- ───────────────────────── chat ─────────────────────────
create or replace function public.normalise_chat(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(translate(lower(p), '0134@$5!', 'oieaassi'), '[^a-z ]+', ' ', 'g')
$$;

create or replace function public.chat_blocked_term(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocked_terms t
     where (' ' || regexp_replace(public.normalise_chat(p), '\s+', ' ', 'g') || ' ') like '% ' || t.term || ' %'
        or replace(public.normalise_chat(p), ' ', '') = replace(t.term, ' ', ''))
$$;

create or replace function public.chat_has_contact(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p ~* '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|au|io|me|co|app|gg|ly|tv)\M)'   -- links
      or p ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'                                       -- email
      or p ~ '(\+|\m0)[0-9](?:[ .()-]?[0-9]){6,}'                                          -- phone numbers: 0… or +…, 8+ digits
      or p ~* '\m(snap(chat)?|insta(gram)?|tiktok|discord|whatsapp|telegram|kik)\M\s*[:@]' -- "snap: name"
$$;

create or replace function public.send_message(p_group uuid, p_body text)
returns table (id uuid, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := public.require_group_age();
  b text := btrim(coalesce(p_body, ''));
  m public.group_members;
begin
  select * into m from public.group_members where group_id = p_group and user_id = v;
  if m.user_id is null then perform public.group_fail('not_member'); end if;
  if not (select chat_enabled from public.groups where groups.id = p_group) then perform public.group_fail('chat_off'); end if;
  if m.muted_until is not null and m.muted_until > now() then perform public.group_fail('muted'); end if;
  if char_length(b) = 0 then perform public.group_fail('empty_message'); end if;
  if char_length(b) > 1000 then perform public.group_fail('message_too_long'); end if;
  if (select count(*) from public.group_messages g where g.user_id = v and g.created_at > now() - interval '1 minute') >= 10 then
    perform public.group_fail('slow_down');
  end if;
  if public.chat_blocked_term(b) then
    perform public.group_fail('blocked_words');
  end if;
  if public.group_has_minor(p_group) and public.chat_has_contact(b) then
    perform public.group_fail('contact_details');
  end if;
  return query insert into public.group_messages as g (group_id, user_id, body) values (p_group, v, b) returning g.id, g.created_at;
end $$;

-- The sender, or an owner/admin (over members), can delete a message. A copy
-- stays in the moderation log for the founder.
create or replace function public.delete_message(p_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare msg public.group_messages;
begin
  perform public.require_user();
  select * into msg from public.group_messages where id = p_message and deleted_at is null;
  if msg.id is null then perform public.group_fail('not_found'); end if;
  if msg.user_id <> auth.uid() and not public.can_moderate(msg.group_id, msg.user_id) then perform public.group_fail('not_allowed'); end if;
  perform public.log_moderation(msg.group_id, msg.user_id, 'message_deleted', jsonb_build_object('message_id', msg.id, 'body', msg.body, 'by_sender', msg.user_id = auth.uid()));
  update public.group_messages set body = '', deleted_at = now(), deleted_by = auth.uid() where id = p_message;
end $$;

-- Messages newest first, with the sender's name. Blocked people's messages are left out.
create or replace function public.group_chat(p_group uuid, p_before timestamptz default null, p_limit integer default 50)
returns table (id uuid, user_id uuid, display_name text, body text, created_at timestamptz, deleted boolean, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_group_member(p_group) then perform public.group_fail('not_member'); end if;
  return query
    select g.id, g.user_id, p.display_name, g.body, g.created_at, g.deleted_at is not null, g.user_id = auth.uid()
      from public.group_messages g join public.profiles p on p.id = g.user_id
     where g.group_id = p_group
       and (p_before is null or g.created_at < p_before)
       and not exists (select 1 from public.user_blocks b where b.blocker = auth.uid() and b.blocked = g.user_id)
     order by g.created_at desc
     limit least(greatest(coalesce(p_limit, 50), 1), 100);
end $$;

-- ───────────────────────── reports and blocks ─────────────────────────
-- Report a message or a person you share a group with. Goes to the founder's
-- queue with a copy of the message, so deleting it doesn't lose the evidence.
create or replace function public.report_content(p_group uuid, p_message uuid, p_user uuid, p_reason text, p_details text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid := public.require_user();
  msg public.group_messages;
  target uuid := p_user;
  r uuid;
begin
  if (select count(*) from public.reports where reporter = v and created_at > now() - interval '1 day') >= 20 then perform public.group_fail('slow_down'); end if;
  if p_message is not null then
    select * into msg from public.group_messages where id = p_message;
    if msg.id is null then perform public.group_fail('not_found'); end if;
    target := msg.user_id;
    p_group := msg.group_id;
  end if;
  if p_group is null or not public.is_group_member(p_group) then perform public.group_fail('not_member'); end if;
  if target is not null and not exists (select 1 from public.group_members where group_id = p_group and user_id = target)
     and p_message is null then perform public.group_fail('not_member'); end if;
  if target = v then perform public.group_fail('invalid_request'); end if;
  insert into public.reports (reporter, group_id, group_name, message_id, message_body, reported_user, reported_name, reason, details)
    values (v, p_group, (select name from public.groups where id = p_group), msg.id, nullif(msg.body, ''),
            target, (select display_name from public.profiles where id = target), p_reason, btrim(coalesce(p_details, '')))
    returning id into r;
  perform public.log_moderation(p_group, target, 'reported', jsonb_build_object('report_id', r, 'reason', p_reason));
  return r;
end $$;

create or replace function public.blocked_people()
returns table (user_id uuid, display_name text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.blocked, coalesce(p.display_name, 'ALLWARD user'), b.created_at
    from public.user_blocks b left join public.profiles p on p.id = b.blocked
   where b.blocker = auth.uid()
   order by b.created_at desc
$$;

-- ───────────────────────── sharing ─────────────────────────
create or replace function public.set_share(p_group uuid, p_metric text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := public.require_user();
begin
  if not public.is_group_member(p_group) then perform public.group_fail('not_member'); end if;
  if p_on then
    insert into public.share_grants (group_id, user_id, metric) values (p_group, v, p_metric) on conflict do nothing;
  else
    delete from public.share_grants where group_id = p_group and user_id = v and metric = p_metric;
  end if;
end $$;

-- The phone publishes its weekly totals for shared metrics (this week and the
-- last). Anything not shared with a group is ignored.
create or replace function public.publish_metrics(p_rows jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := public.require_user();
  r jsonb;
  n integer := 0;
  wk date;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 20 then perform public.group_fail('invalid_request'); end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    wk := (r->>'week_start')::date;
    if wk < current_date - 15 or wk > current_date + 1 then continue; end if;
    if not exists (select 1 from public.share_grants g where g.user_id = v and g.metric = r->>'metric') then continue; end if;
    insert into public.shared_metrics (user_id, metric, week_start, value)
      values (v, r->>'metric', wk, (r->>'value')::numeric)
      on conflict (user_id, metric, week_start) do update set value = excluded.value, updated_at = now();
    n := n + 1;
  end loop;
  delete from public.shared_metrics where user_id = v and week_start < current_date - 100;
  return n;
end $$;

-- Each member's shared totals for one week (only metrics they share with this group).
create or replace function public.group_board(p_group uuid, p_week date)
returns table (user_id uuid, display_name text, metric text, value numeric, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_group_member(p_group) then perform public.group_fail('not_member'); end if;
  return query
    select g.user_id, p.display_name, g.metric, coalesce(s.value, 0), g.user_id = auth.uid()
      from public.share_grants g
      join public.profiles p on p.id = g.user_id
      left join public.shared_metrics s on s.user_id = g.user_id and s.metric = g.metric and s.week_start = p_week
     where g.group_id = p_group;
end $$;

-- ───────────────────────── group goals ─────────────────────────
create or replace function public.create_group_goal(p_group uuid, p_title text, p_metric text, p_target numeric, p_mode text, p_starts date, p_ends date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  perform public.require_group_age();
  if public.group_role(p_group) not in ('owner','admin') or public.group_role(p_group) is null then perform public.group_fail('not_allowed'); end if;
  if (select count(*) from public.group_goals where group_id = p_group and ends_on >= current_date) >= 10 then perform public.group_fail('too_many_goals'); end if;
  insert into public.group_goals (group_id, title, metric, target, mode, starts_on, ends_on, created_by)
    values (p_group, btrim(p_title), p_metric, p_target, p_mode, p_starts, p_ends, auth.uid()) returning id into g;
  perform public.log_moderation(p_group, null, 'goal_created', jsonb_build_object('goal_id', g));
  return g;
end $$;

create or replace function public.delete_group_goal(p_goal uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  perform public.require_user();
  select group_id into g from public.group_goals where id = p_goal;
  if g is null or public.group_role(g) not in ('owner','admin') or public.group_role(g) is null then perform public.group_fail('not_allowed'); end if;
  delete from public.group_goals where id = p_goal;
end $$;

-- Progress counts whole weeks: every week that starts on or after the Monday
-- of the start date and on or before the end date. Only members who share
-- the goal's metric with this group count.
create or replace function public.group_goal_progress(p_group uuid)
returns table (id uuid, title text, metric text, target numeric, mode text, starts_on date, ends_on date, total numeric, members_counted integer, members_done integer, my_value numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_group_member(p_group) then perform public.group_fail('not_member'); end if;
  return query
    with per_member as (
      select gg.id as goal_id, sg.user_id, coalesce(sum(s.value), 0) as v
        from public.group_goals gg
        join public.share_grants sg on sg.group_id = gg.group_id and sg.metric = gg.metric
        left join public.shared_metrics s on s.user_id = sg.user_id and s.metric = gg.metric
              and s.week_start >= date_trunc('week', gg.starts_on)::date and s.week_start <= gg.ends_on
       where gg.group_id = p_group
       group by gg.id, sg.user_id)
    select gg.id, gg.title, gg.metric, gg.target, gg.mode, gg.starts_on, gg.ends_on,
           coalesce((select sum(pm.v) from per_member pm where pm.goal_id = gg.id), 0),
           coalesce((select count(*)::integer from per_member pm where pm.goal_id = gg.id), 0),
           coalesce((select count(*)::integer from per_member pm where pm.goal_id = gg.id and pm.v >= gg.target), 0),
           (select pm.v from per_member pm where pm.goal_id = gg.id and pm.user_id = auth.uid())
      from public.group_goals gg
     where gg.group_id = p_group
     order by gg.ends_on < current_date, gg.ends_on, gg.created_at;
end $$;

-- ───────────────────────── founder's moderation queue ─────────────────────────
-- Open in the Supabase dashboard (Table editor or SQL): open reports first.
create or replace view public.moderation_queue with (security_invoker = true) as
  select r.created_at, r.status, r.reason, r.group_name, r.reported_name, r.message_body, r.details,
         (select display_name from public.profiles where id = r.reporter) as reporter_name,
         r.id as report_id, r.group_id, r.reported_user, r.reporter, r.message_id
    from public.reports r
   order by (r.status = 'open') desc, r.created_at;

-- ───────────────────────── privileges ─────────────────────────
revoke all on public.app_settings, public.groups, public.group_members, public.group_bans, public.group_invites,
              public.invite_attempts, public.share_grants, public.shared_metrics, public.group_goals,
              public.group_messages, public.user_blocks, public.reports, public.moderation_log, public.blocked_terms,
              public.moderation_queue
  from public, anon, authenticated;
grant select on public.app_settings, public.groups, public.group_members, public.group_invites, public.share_grants,
                public.shared_metrics, public.group_goals, public.group_messages to authenticated;
grant select, insert, delete on public.user_blocks to authenticated;

-- Internal helpers: not callable by the app.
revoke execute on function public.setting_int(text, integer), public.age_band_for(integer), public.age_band(uuid),
                           public.group_has_minor(uuid),
                           public.group_fail(text), public.require_user(), public.require_group_age(),
                           public.log_moderation(uuid, uuid, text, jsonb), public.prune_shared_metrics(uuid),
                           public.after_member_removed(), public.after_grant_removed(), public.check_invite_attempts(uuid),
                           public.can_moderate(uuid, uuid), public.normalise_chat(text), public.chat_blocked_term(text),
                           public.chat_has_contact(text)
  from public, anon, authenticated;

-- The row-level security policies call these as the signed-in user. They only
-- say what the caller's own role is.
revoke execute on function public.group_role(uuid), public.is_group_member(uuid) from public, anon;
grant  execute on function public.group_role(uuid), public.is_group_member(uuid) to authenticated;

-- What the app calls (signed-in users only).
revoke execute on function
  public.my_group_status(), public.set_birth_year(integer),
  public.create_group(text, text, text), public.update_group(uuid, text, text, boolean, boolean), public.delete_group(uuid), public.leave_group(uuid),
  public.create_invite(uuid, integer, integer), public.revoke_invite(text), public.preview_invite(text), public.join_group(text),
  public.group_member_list(uuid), public.remove_member(uuid, uuid, boolean), public.set_member_role(uuid, uuid, text), public.mute_member(uuid, uuid, integer),
  public.send_message(uuid, text), public.delete_message(uuid), public.group_chat(uuid, timestamptz, integer),
  public.report_content(uuid, uuid, uuid, text, text), public.blocked_people(),
  public.set_share(uuid, text, boolean), public.publish_metrics(jsonb), public.group_board(uuid, date),
  public.create_group_goal(uuid, text, text, numeric, text, date, date), public.delete_group_goal(uuid), public.group_goal_progress(uuid)
  from public, anon;
grant execute on function
  public.my_group_status(), public.set_birth_year(integer),
  public.create_group(text, text, text), public.update_group(uuid, text, text, boolean, boolean), public.delete_group(uuid), public.leave_group(uuid),
  public.create_invite(uuid, integer, integer), public.revoke_invite(text), public.preview_invite(text), public.join_group(text),
  public.group_member_list(uuid), public.remove_member(uuid, uuid, boolean), public.set_member_role(uuid, uuid, text), public.mute_member(uuid, uuid, integer),
  public.send_message(uuid, text), public.delete_message(uuid), public.group_chat(uuid, timestamptz, integer),
  public.report_content(uuid, uuid, uuid, text, text), public.blocked_people(),
  public.set_share(uuid, text, boolean), public.publish_metrics(jsonb), public.group_board(uuid, date),
  public.create_group_goal(uuid, text, text, numeric, text, date, date), public.delete_group_goal(uuid), public.group_goal_progress(uuid)
  to authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.app_settings, public.blocked_terms, public.reports, public.group_bans to service_role;
    grant select on public.moderation_log, public.moderation_queue, public.groups, public.group_members, public.group_messages to service_role;
  end if;
end $$;
