-- ALLWARD — Migration 0005: ai_quota runs with the caller's own rights.
--
-- The app's "N messages left today" lookup doesn't need elevated rights: a
-- signed-in user can already read their own usage row, their own plan and the
-- plan allowances. Running it as SECURITY INVOKER means row-level security
-- applies to every read it makes (Supabase security advisor 0029).
create or replace function public.ai_quota()
returns table (used integer, daily_limit integer)
language sql stable security invoker set search_path = '' as $$
  select
    coalesce((select u.requests from public.ai_usage u
               where u.user_id = auth.uid() and u.day = (now() at time zone 'utc')::date), 0),
    coalesce(
      (select l.daily_messages
         from public.entitlements e
         join public.ai_plan_limits l
           on l.plan = case when e.plan <> 'free' and e.expires_at is not null and e.expires_at <= now()
                            then 'free' else e.plan end
        where e.user_id = auth.uid()),
      (select daily_messages from public.ai_plan_limits where plan = 'free'),
      0)
   where auth.uid() is not null
$$;

revoke execute on function public.ai_quota() from public, anon;
grant  execute on function public.ai_quota() to authenticated;
