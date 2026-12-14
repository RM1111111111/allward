-- RLS + integrity tests. Run after the migration. Any failed check raises.
grant select, insert, update, delete on all tables in schema public to authenticated;

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', '{"display_name":"Alex"}'),
  ('00000000-0000-0000-0000-00000000000b', '{"display_name":"Blair"}');

-- Signup trigger created profile, preferences and free entitlement
do $$ begin
  assert (select count(*) from public.profiles) = 2, 'profiles not created';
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

-- Blair cannot grant herself premium
do $$ begin
  update public.entitlements set plan = 'premium';
  assert (select plan from public.entitlements) = 'free', 'FAIL: client changed entitlement';
end $$;

-- Blair cannot delete Alex's data
delete from public.habits where id = '10000000-0000-0000-0000-000000000001';
reset role;
do $$ begin assert (select count(*) from public.habits) = 1, 'FAIL: cross-user delete'; end $$;

-- Account deletion cascades all user data
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select count(*) from public.habits) = 0, 'FAIL: habits survived account deletion';
  assert (select count(*) from public.habit_completions) = 0, 'FAIL: completions survived account deletion';
end $$;

select 'ALL RLS TESTS PASSED' as result;
