-- Groups: age rules, invites, privacy of shared data, chat safety and moderation.
-- Run after the migrations and rls_test.sql. Any failed check raises.

-- expect(sql, error) runs sql and checks it fails with that message.
create or replace function pg_temp.expect_fail(p_sql text, p_error text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm <> p_error then raise exception 'FAIL: % → expected "%", got "%"', p_sql, p_error, sqlerrm; end if;
    return;
  end;
  raise exception 'FAIL: % succeeded, expected "%"', p_sql, p_error;
end $$;
grant execute on function pg_temp.expect_fail(text, text) to authenticated;

create or replace function pg_temp.act_as(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false)
$$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

-- People (ages by birth year in the current year)
insert into auth.users (id, raw_user_meta_data) values
  ('20000000-0000-0000-0000-00000000000a', jsonb_build_object('display_name', 'Ava',   'birth_year', extract(year from now())::int - 30)),
  ('20000000-0000-0000-0000-00000000000b', jsonb_build_object('display_name', 'Ben',   'birth_year', extract(year from now())::int - 25)),
  ('20000000-0000-0000-0000-00000000000c', jsonb_build_object('display_name', 'Cleo',  'birth_year', extract(year from now())::int - 15)),
  ('20000000-0000-0000-0000-00000000000e', jsonb_build_object('display_name', 'Eli'));

-- Under 13: the account can't be made.
select pg_temp.expect_fail(
  format($q$insert into auth.users (id, raw_user_meta_data) values ('20000000-0000-0000-0000-00000000000d', '{"display_name":"Dan","birth_year":%s}')$q$, extract(year from now())::int - 11),
  'too_young');
do $$ begin
  assert (select birth_year from public.profiles where id = '20000000-0000-0000-0000-00000000000a') = extract(year from now())::int - 30, 'birth year not kept';
  assert public.age_band('20000000-0000-0000-0000-00000000000a') = 'adult', 'adult band';
  assert public.age_band('20000000-0000-0000-0000-00000000000c') = 'minor', 'minor band';
  assert public.age_band('20000000-0000-0000-0000-00000000000e') = 'unknown', 'unknown band';
  assert public.age_band_for(extract(year from now())::int - 18) = 'minor', '18 by year might still be 17';
  assert public.age_band_for(extract(year from now())::int - 19) = 'adult', '19 by year is at least 18';
  assert public.age_band_for(extract(year from now())::int - 13) = 'minor', '13 by year can join';
  assert public.age_band_for(extract(year from now())::int - 12) = 'too_young', '12 by year is too young';
end $$;

set role authenticated;

-- ── No birth year yet: must add one first, once.
select pg_temp.act_as('20000000-0000-0000-0000-00000000000e');
select pg_temp.expect_fail($q$select public.create_group('Eli''s group', 'friends', '')$q$, 'age_required');
-- A year under the minimum is kept (so it can't be retried with an older year) and blocks groups.
do $$ begin assert public.set_birth_year(extract(year from now())::int - 10) = 'too_young', 'set_birth_year gives the band'; end $$;
do $$ begin assert (select age_band from public.my_group_status()) = 'too_young', 'too-young year gives too_young'; end $$;
select pg_temp.expect_fail('select public.set_birth_year(1990)', 'year_already_set');
select pg_temp.expect_fail($q$select public.create_group('Eli''s group', 'friends', '')$q$, 'too_young');

-- ── Ava creates a group and an invite.
select pg_temp.act_as('20000000-0000-0000-0000-00000000000a');
create temp table t (k text primary key, v text);
grant all on t to authenticated;
insert into t select 'g', public.create_group('Year 12 study', 'study', 'Exam prep');
insert into t select 'code', public.create_invite((select v::uuid from t where k = 'g'), 7, 5);
do $$ begin
  assert (select count(*) from public.groups) = 1, 'owner sees the group';
  assert (select role from public.group_members where user_id = '20000000-0000-0000-0000-00000000000a') = 'owner', 'creator is owner';
  assert (select v from t where k = 'code') ~ '^[A-HJ-NP-Z2-9]{8}$', 'code format';
end $$;
-- Tables can't be written directly.
select pg_temp.expect_fail($q$insert into public.groups (name, kind) values ('Sneaky', 'custom')$q$, 'permission denied for table groups');
select pg_temp.expect_fail($q$update public.group_members set role = 'owner'$q$, 'permission denied for table group_members');

-- ── Ben can't see it until he joins with the code.
select pg_temp.act_as('20000000-0000-0000-0000-00000000000b');
do $$ begin
  assert (select count(*) from public.groups) = 0, 'FAIL: stranger sees the group';
  assert (select count(*) from public.group_members) = 0, 'FAIL: stranger sees members';
end $$;
select pg_temp.expect_fail($q$select public.group_member_list((select v::uuid from t where k = 'g'))$q$, 'not_member');
do $$ begin
  assert not exists (select 1 from public.preview_invite('ZZZZZZZZ')), 'wrong code shows nothing';
  assert public.join_group('ZZZZZZZZ') is null, 'wrong code joins nothing';
end $$;
do $$ begin
  assert (select name from public.preview_invite((select v from t where k = 'code'))) = 'Year 12 study', 'preview shows the name';
  assert (select member_count from public.preview_invite((select lower(v) from t where k = 'code'))) = 1, 'preview counts members (code not case sensitive)';
end $$;
select public.join_group((select v from t where k = 'code'));
select public.join_group((select v from t where k = 'code'));   -- joining twice is harmless
do $$ begin
  assert (select count(*) from public.group_members) = 2, 'member sees the member list';
  assert (select uses from public.group_invites) is null, 'FAIL: a member can read invites';
end $$;
-- A member can't make invites, change the group or remove people.
select pg_temp.expect_fail($q$select public.create_invite((select v::uuid from t where k = 'g'), 7, 5)$q$, 'not_allowed');
select pg_temp.expect_fail($q$select public.update_group((select v::uuid from t where k = 'g'), 'Mine', '', true, true)$q$, 'not_allowed');
select pg_temp.expect_fail($q$select public.remove_member((select v::uuid from t where k = 'g'), '20000000-0000-0000-0000-00000000000a', false)$q$, 'not_allowed');

-- ── Sharing: nothing is shared by joining; only allowed metrics; only with groups that were chosen.
do $$ begin assert (select count(*) from public.group_board((select v::uuid from t where k = 'g'), date_trunc('week', current_date)::date)) = 0, 'nothing shared by default'; end $$;
select pg_temp.expect_fail($q$select public.set_share((select v::uuid from t where k = 'g'), 'finances', true)$q$,
  'new row for relation "share_grants" violates check constraint "share_grants_metric_check"');
select public.set_share((select v::uuid from t where k = 'g'), 'study_minutes', true);
select public.publish_metrics(jsonb_build_array(
  jsonb_build_object('metric', 'study_minutes', 'week_start', date_trunc('week', current_date)::date, 'value', 240),
  jsonb_build_object('metric', 'workouts', 'week_start', date_trunc('week', current_date)::date, 'value', 3),          -- not shared: ignored
  jsonb_build_object('metric', 'study_minutes', 'week_start', date_trunc('week', current_date)::date - 70, 'value', 9)  -- too old: ignored
));
do $$ begin
  assert (select count(*) from public.shared_metrics) = 1, 'only the shared metric is published';
end $$;

select pg_temp.act_as('20000000-0000-0000-0000-00000000000a');
do $$ begin
  assert (select count(*) from public.shared_metrics) = 0, 'FAIL: others'' published totals readable directly';
  assert (select value from public.group_board((select v::uuid from t where k = 'g'), date_trunc('week', current_date)::date)
           where display_name = 'Ben' and metric = 'study_minutes') = 240, 'owner sees Ben''s shared study minutes';
  assert not exists (select 1 from public.group_board((select v::uuid from t where k = 'g'), date_trunc('week', current_date)::date) where metric = 'workouts'), 'unshared metric not shown';
end $$;

-- Group goal: study 10 hours together this week.
insert into t select 'goal', public.create_group_goal((select v::uuid from t where k = 'g'), 'Study 10 h together', 'study_minutes', 600, 'together', current_date, current_date + 6);
do $$ begin
  assert (select total from public.group_goal_progress((select v::uuid from t where k = 'g'))) = 240, 'goal counts shared minutes';
  assert (select members_counted from public.group_goal_progress((select v::uuid from t where k = 'g'))) = 1, 'only sharers count';
end $$;

-- ── Chat safety.
select public.send_message((select v::uuid from t where k = 'g'), 'Library at 4? www.example.com has the notes');
select pg_temp.expect_fail($q$select public.send_message((select v::uuid from t where k = 'g'), 'you are a r3tard')$q$, 'blocked_words');
select pg_temp.expect_fail($q$select public.send_message((select v::uuid from t where k = 'g'), 'k y s')$q$, 'blocked_words');
select pg_temp.expect_fail($q$select public.send_message((select v::uuid from t where k = 'g'), '   ')$q$, 'empty_message');
select pg_temp.expect_fail(format('select public.send_message(%L, %L)', (select v from t where k = 'g'), repeat('a', 1001)), 'message_too_long');
do $$ begin assert (select count(*) from public.group_messages) = 1, 'one message sent'; end $$;

-- Cleo (might be under 18) joins. Now contact details and links are blocked for everyone in this group.
insert into t select 'code2', public.create_invite((select v::uuid from t where k = 'g'), 1, 1);
select pg_temp.act_as('20000000-0000-0000-0000-00000000000c');
select public.join_group((select v from t where k = 'code2'));
select pg_temp.act_as('20000000-0000-0000-0000-00000000000a');
select pg_temp.expect_fail($q$select public.send_message((select v::uuid from t where k = 'g'), 'notes at www.example.com')$q$, 'contact_details');
select pg_temp.expect_fail($q$select public.send_message((select v::uuid from t where k = 'g'), 'text me 0412 345 678')$q$, 'contact_details');
select pg_temp.expect_fail($q$select public.send_message((select v::uuid from t where k = 'g'), 'email ava@example.com')$q$, 'contact_details');
select pg_temp.expect_fail($q$select public.send_message((select v::uuid from t where k = 'g'), 'add my snap: ava_x')$q$, 'contact_details');
select public.send_message((select v::uuid from t where k = 'g'), 'Scores were 100 90 80 70, nice work');   -- numbers are fine
insert into t select 'msg', (select id from public.group_messages where body like 'Scores%');

-- Too young for groups, even with a real code.
select pg_temp.act_as('20000000-0000-0000-0000-00000000000e');
select pg_temp.expect_fail($q$select * from public.preview_invite((select v from t where k = 'code2'))$q$, 'too_young');

-- Cleo blocks Ava: Ava's messages disappear for Cleo only.
select pg_temp.act_as('20000000-0000-0000-0000-00000000000c');
do $$ begin assert (select count(*) from public.group_chat((select v::uuid from t where k = 'g'))) = 2, 'Cleo sees 2 messages'; end $$;
insert into public.user_blocks (blocker, blocked) values ('20000000-0000-0000-0000-00000000000c', '20000000-0000-0000-0000-00000000000a');
select pg_temp.expect_fail($q$insert into public.user_blocks (blocker, blocked) values ('20000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000a')$q$,
  'new row violates row-level security policy for table "user_blocks"');
do $$ begin
  assert (select count(*) from public.group_chat((select v::uuid from t where k = 'g'))) = 0, 'blocked person''s messages hidden';
  assert (select count(*) from public.group_messages) = 0, 'hidden in the table too';
  assert (select display_name from public.blocked_people()) = 'Ava', 'blocked list';
end $$;

-- Cleo reports Ava's message. The report keeps a copy; Cleo can't read reports.
select public.report_content(null, (select v::uuid from t where k = 'msg'), null, 'bullying', 'Not nice');
select pg_temp.expect_fail('select count(*) from public.reports', 'permission denied for table reports');
select pg_temp.expect_fail('select count(*) from public.moderation_log', 'permission denied for table moderation_log');
select pg_temp.expect_fail('select count(*) from public.moderation_queue', 'permission denied for view moderation_queue');
select pg_temp.expect_fail($q$select public.report_content((select v::uuid from t where k = 'g'), null, '20000000-0000-0000-0000-00000000000c', 'spam', '')$q$, 'invalid_request');
delete from public.user_blocks where blocker = '20000000-0000-0000-0000-00000000000c';

-- ── Moderation: Ava (owner) makes Ben admin; admins can't act on the owner.
select pg_temp.act_as('20000000-0000-0000-0000-00000000000a');
select public.set_member_role((select v::uuid from t where k = 'g'), '20000000-0000-0000-0000-00000000000b', 'admin');
select pg_temp.act_as('20000000-0000-0000-0000-00000000000b');
select pg_temp.expect_fail($q$select public.mute_member((select v::uuid from t where k = 'g'), '20000000-0000-0000-0000-00000000000a', 60)$q$, 'not_allowed');
select pg_temp.expect_fail($q$select public.delete_message((select v::uuid from t where k = 'msg'))$q$, 'not_allowed');
-- Ben mutes Cleo for an hour; she can't post until it ends.
select public.mute_member((select v::uuid from t where k = 'g'), '20000000-0000-0000-0000-00000000000c', 60);
select pg_temp.act_as('20000000-0000-0000-0000-00000000000c');
select pg_temp.expect_fail($q$select public.send_message((select v::uuid from t where k = 'g'), 'hello?')$q$, 'muted');
-- Ava deletes her own message; the log keeps a copy.
select pg_temp.act_as('20000000-0000-0000-0000-00000000000a');
select public.delete_message((select v::uuid from t where k = 'msg'));
do $$ begin
  assert (select body from public.group_messages where id = (select v::uuid from t where k = 'msg')) = '', 'deleted message emptied';
  assert (select deleted from public.group_chat((select v::uuid from t where k = 'g')) where id = (select v::uuid from t where k = 'msg')), 'shown as deleted';
end $$;

-- Ava removes and bans Ben. His shared totals go, and he can't rejoin.
select public.remove_member((select v::uuid from t where k = 'g'), '20000000-0000-0000-0000-00000000000b', true);
insert into t select 'code3', public.create_invite((select v::uuid from t where k = 'g'), 7, 10);

reset role;
do $$ begin
  assert (select count(*) from public.shared_metrics where user_id = '20000000-0000-0000-0000-00000000000b') = 0, 'removed member''s totals deleted';
  assert (select message_body from public.reports) = 'Scores were 100 90 80 70, nice work', 'report keeps the message';
  assert (select reason from public.moderation_queue limit 1) = 'bullying', 'founder''s queue shows the report';
  assert exists (select 1 from public.moderation_log where action = 'message_deleted' and detail->>'body' like 'Scores%'), 'log keeps deleted text';
  assert exists (select 1 from public.moderation_log where action = 'removed_and_banned'), 'removal logged';
end $$;
set role authenticated;

select pg_temp.act_as('20000000-0000-0000-0000-00000000000b');
select pg_temp.expect_fail($q$select public.join_group((select v from t where k = 'code3'))$q$, 'banned');
do $$ begin assert (select count(*) from public.groups) = 0, 'removed member no longer sees the group'; end $$;

-- A used-up code lets no one else in.
do $$ begin assert public.join_group((select v from t where k = 'code2')) is null, 'used-up code refused'; end $$;

-- Guessing codes is slowed down.
do $$ begin
  for i in 1..25 loop
    begin perform public.preview_invite('AAAAAAAA'); exception when others then
      if sqlerrm = 'too_many_attempts' then return; end if;
    end;
  end loop;
  raise exception 'FAIL: code guessing not limited';
end $$;

-- ── Owner leaves: the longest-standing member takes over. Last one out deletes the group.
select pg_temp.act_as('20000000-0000-0000-0000-00000000000a');
select public.leave_group((select v::uuid from t where k = 'g'));
select pg_temp.act_as('20000000-0000-0000-0000-00000000000c');
do $$ begin assert (select role from public.group_members where user_id = '20000000-0000-0000-0000-00000000000c') = 'owner', 'ownership handed on'; end $$;
select public.leave_group((select v::uuid from t where k = 'g'));
reset role;
do $$ begin
  assert (select count(*) from public.groups) = 0, 'empty group deleted';
  assert (select count(*) from public.group_goals) = 0, 'its goals deleted';
  assert (select count(*) from public.group_messages) = 0, 'its messages deleted';
end $$;

-- Groups can be switched off from the dashboard without an app update.
update public.app_settings set value = 'false' where key = 'groups_enabled';
set role authenticated;
select pg_temp.act_as('20000000-0000-0000-0000-00000000000a');
select pg_temp.expect_fail($q$select public.create_group('Later', 'friends', '')$q$, 'groups_off');
reset role;
update public.app_settings set value = 'true' where key = 'groups_enabled';

-- Deleting an account removes their memberships, messages and totals.
set role authenticated;
select pg_temp.act_as('20000000-0000-0000-0000-00000000000a');
insert into t select 'g2', public.create_group('Gym crew', 'fitness', '');
select public.send_message((select v::uuid from t where k = 'g2'), 'Leg day');
reset role;
delete from auth.users where id = '20000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select count(*) from public.groups where name = 'Gym crew') = 0, 'their solo group deleted';
  assert (select count(*) from public.group_messages) = 0, 'their messages deleted';
end $$;

select 'groups tests passed' as result;
