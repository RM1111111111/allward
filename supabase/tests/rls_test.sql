-- RLS + integrity tests. Run after the migrations. Any failed check raises.
-- Privileges come only from the migrations' own grants (nothing is granted here),
-- so a missing or over-broad grant fails these tests.

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', '{"display_name":"Alex"}'),
  ('00000000-0000-0000-0000-00000000000b', '{"display_name":"Blair"}'),
  ('00000000-0000-0000-0000-00000000000c', jsonb_build_object('display_name', repeat('n', 60)));

-- Signup trigger created profile, preferences and free entitlement
do $$ begin
  assert (select count(*) from public.profiles) = 3, 'profiles not created';
  assert (select char_length(display_name) from public.profiles where id = '00000000-0000-0000-0000-00000000000c') = 40, 'long name not trimmed';
  assert (select plan from public.entitlements where user_id = '00000000-0000-0000-0000-00000000000a') = 'free', 'entitlement not free';
end $$;

-- Act as Alex
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into public.habits (id, user_id, name, color, frequency, start_date)
  values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Read', '#39F58B', '{"type":"daily"}', '2026-12-01');
insert into public.habit_completions (habit_id, user_id, day, status)
  values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', '2026-12-14', 'done');
-- Idempotency: completing the same day again updates, never duplicates
insert into public.habit_completions (habit_id, user_id, day, status)
  values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', '2026-12-14', 'done')
  on conflict (habit_id, day) do update set status = excluded.status;
do $$ begin assert (select count(*) from public.habit_completions) = 1, 'duplicate completion'; end $$;

-- Alex cannot write rows owned by Blair
do $$ begin
  begin
    insert into public.habits (user_id, name, color, frequency, start_date)
      values ('00000000-0000-0000-0000-00000000000b', 'Hack', '#000000', '{"type":"daily"}', '2026-12-01');
    raise exception 'FAIL: wrote a habit for another user';
  exception when insufficient_privilege then null; end;
end $$;

-- Validation: end before start is rejected
do $$ begin
  begin
    insert into public.calendar_events (user_id, title, category, first_date, start_min, end_min)
      values ('00000000-0000-0000-0000-00000000000a', 'Bad', 'school', '2026-12-14', 600, 540);
    raise exception 'FAIL: accepted end before start';
  exception when check_violation then null; end;
end $$;

-- Act as Blair
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  assert (select count(*) from public.habits) = 0, 'FAIL: Blair can see Alex''s habits';
  assert (select count(*) from public.habit_completions) = 0, 'FAIL: Blair can see Alex''s completions';
  assert (select count(*) from public.profiles) = 1, 'FAIL: Blair can see other profiles';
end $$;

-- Blair cannot attach a completion to Alex's habit, even claiming it as her own row
do $$ begin
  begin
    insert into public.habit_completions (habit_id, user_id, day, status)
      values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', '2026-12-13', 'done');
    raise exception 'FAIL: attached completion to another user''s habit';
  exception when insufficient_privilege then null; end;
end $$;

-- Blair cannot grant herself premium (no UPDATE privilege at all)
do $$ begin
  begin
    update public.entitlements set plan = 'premium';
    raise exception 'FAIL: client could update entitlements';
  exception when insufficient_privilege then null; end;
  assert (select plan from public.entitlements) = 'free', 'FAIL: client changed entitlement';
end $$;

-- ───────── cloud backup ─────────
-- Blair backs up her habits (user_id filled in from her session)
insert into public.backups (store, data, schema_version) values ('allward.habits', '{"state":{"habits":[]},"version":1}', 1);
-- Upsert replaces, never duplicates
insert into public.backups (store, data, schema_version) values ('allward.habits', '{"state":{"habits":[1]},"version":1}', 1)
  on conflict (user_id, store) do update set data = excluded.data;
do $$ begin
  assert (select count(*) from public.backups) = 1, 'FAIL: duplicate backup row';
  assert (select data->'state'->'habits'->>0 from public.backups) = '1', 'FAIL: backup not replaced';
end $$;

-- Unknown stores (and progress photos) are refused
do $$ begin
  begin
    insert into public.backups (store, data) values ('allward.photos', '{}');
    raise exception 'FAIL: accepted a photos backup';
  exception when check_violation then null; end;
  begin
    insert into public.backups (store, data) values ('anything.else', '{}');
    raise exception 'FAIL: accepted an unknown store';
  exception when check_violation then null; end;
end $$;

-- Oversized backups are refused
do $$ begin
  begin
    insert into public.backups (store, data) values ('allward.journal', jsonb_build_object('big', repeat('x', 4100000)));
    raise exception 'FAIL: accepted an oversized backup';
  exception when check_violation then null; end;
end $$;

-- Blair cannot write a backup into Alex's account
do $$ begin
  begin
    insert into public.backups (user_id, store, data) values ('00000000-0000-0000-0000-00000000000a', 'allward.goals', '{}');
    raise exception 'FAIL: wrote a backup for another user';
  exception when insufficient_privilege then null; end;
end $$;

-- Alex cannot see or change Blair's backup
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin
  assert (select count(*) from public.backups) = 0, 'FAIL: Alex can see Blair''s backup';
end $$;
update public.backups set data = '{}' where store = 'allward.habits';
delete from public.backups;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  assert (select data->'state'->'habits'->>0 from public.backups) = '1', 'FAIL: another user changed the backup';
end $$;

-- Internal trigger functions can't be called by app users
do $$ begin
  assert not has_function_privilege('authenticated', 'public.handle_new_user()', 'execute'), 'FAIL: app users may run handle_new_user';
  assert not has_function_privilege('authenticated', 'public.assert_same_owner()', 'execute'), 'FAIL: app users may run assert_same_owner';
end $$;

-- Blair cannot delete Alex's data
delete from public.habits where id = '10000000-0000-0000-0000-000000000001';
reset role;
do $$ begin assert (select count(*) from public.habits) = 1, 'FAIL: cross-user delete'; end $$;

-- Signed-out (anon) requests can read nothing at all
set role anon;
do $$ begin
  begin
    perform 1 from public.backups;
    raise exception 'FAIL: anon could read backups';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.profiles;
    raise exception 'FAIL: anon could read profiles';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ───────────── ALLWARD AI usage limits ─────────────
-- Free plan: 10 a day. The 11th is refused and not counted.
set role service_role;
do $$
declare r record; i int;
begin
  for i in 1..10 loop
    select * into r from public.ai_consume('00000000-0000-0000-0000-00000000000b');
    assert r.allowed, 'FAIL: free message ' || i || ' refused';
  end loop;
  select * into r from public.ai_consume('00000000-0000-0000-0000-00000000000b');
  assert not r.allowed and r.used = 10 and r.daily_limit = 10, 'FAIL: 11th free message allowed';
  -- A failed call hands the message back and still records tokens
  perform public.ai_finish('00000000-0000-0000-0000-00000000000b', false, 100, 0);
  perform public.ai_finish('00000000-0000-0000-0000-00000000000b', true, 50, 20);
  assert (select requests from public.ai_usage where user_id = '00000000-0000-0000-0000-00000000000b') = 9, 'FAIL: failed call not refunded';
  assert (select input_tokens from public.ai_usage where user_id = '00000000-0000-0000-0000-00000000000b') = 150, 'FAIL: tokens not recorded';
end $$;
reset role;

-- Premium gets 100; an expired premium plan counts as free
update public.entitlements set plan = 'premium', expires_at = now() + interval '1 day' where user_id = '00000000-0000-0000-0000-00000000000c';
do $$ begin assert public.ai_daily_limit('00000000-0000-0000-0000-00000000000c') = 100, 'FAIL: premium allowance'; end $$;
update public.entitlements set expires_at = now() - interval '1 day' where user_id = '00000000-0000-0000-0000-00000000000c';
do $$ begin assert public.ai_daily_limit('00000000-0000-0000-0000-00000000000c') = 10, 'FAIL: expired premium kept allowance'; end $$;

-- App users: read only their own usage, can't change it, can't call the server functions
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$
declare q record;
begin
  select * into q from public.ai_quota();
  assert q.used = 9 and q.daily_limit = 10, 'FAIL: ai_quota wrong';
  assert (select count(*) from public.ai_plan_limits) = 3, 'FAIL: cannot read plan allowances';
  begin
    update public.ai_usage set requests = 0;
    raise exception 'FAIL: user reset their own usage';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ai_usage (user_id, day) values ('00000000-0000-0000-0000-00000000000b', '2000-01-01');
    raise exception 'FAIL: user inserted usage';
  exception when insufficient_privilege then null; end;
  begin
    perform public.ai_consume('00000000-0000-0000-0000-00000000000b');
    raise exception 'FAIL: user called ai_consume';
  exception when insufficient_privilege then null; end;
  begin
    perform public.ai_finish('00000000-0000-0000-0000-00000000000b', false, 0, 0);
    raise exception 'FAIL: user called ai_finish';
  exception when insufficient_privilege then null; end;
  begin
    update public.ai_plan_limits set daily_messages = 1000;
    raise exception 'FAIL: user changed plan allowances';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
do $$ begin assert (select count(*) from public.ai_usage) = 0, 'FAIL: saw another user''s AI usage'; end $$;
reset role;

set role anon;
do $$ begin
  begin
    perform * from public.ai_quota();
    raise exception 'FAIL: anon called ai_quota';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.ai_usage;
    raise exception 'FAIL: anon read ai_usage';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Account deletion cascades all user data
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select count(*) from public.habits) = 0, 'FAIL: habits survived account deletion';
  assert (select count(*) from public.habit_completions) = 0, 'FAIL: completions survived account deletion';
end $$;
delete from auth.users where id = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  assert (select count(*) from public.backups) = 0, 'FAIL: backups survived account deletion';
  assert (select count(*) from public.ai_usage) = 0, 'FAIL: AI usage survived account deletion';
end $$;

select 'ALL RLS TESTS PASSED' as result;
