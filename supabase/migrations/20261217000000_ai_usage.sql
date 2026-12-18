-- ALLWARD — Migration 0004: ALLWARD AI daily limits
--
-- ALLWARD AI runs through the `ai-chat` Edge Function, which holds the AI
-- provider's key. This migration adds what that function needs to keep costs
-- predictable: a daily message allowance per plan, and a per-user, per-day
-- usage count.
--
-- * Chat messages themselves are NEVER stored in the database. Only counts
--   (messages and tokens per day) are kept, so usage can be limited and costs
--   understood.
-- * Users can read their own usage and the plan allowances. They cannot
--   change either: only the server (service_role) records usage, through the
--   two functions below.
-- * The "day" is the UTC calendar day. The app shows the user when, in their
--   own time zone, the allowance resets.

-- ───────────────────────── plan allowances ─────────────────────────
create table public.ai_plan_limits (
  plan            text primary key check (plan in ('free','trial','premium')),
  daily_messages  integer not null check (daily_messages between 0 and 1000)
);

-- Founder decision (see docs/DEVELOPMENT_STATUS.md): a small free taste, a
-- generous paid allowance. Change these numbers here or in the dashboard; no
-- app update is needed.
insert into public.ai_plan_limits (plan, daily_messages) values
  ('free', 10), ('trial', 100), ('premium', 100);

alter table public.ai_plan_limits enable row level security;
create policy "anyone signed in can read plan allowances" on public.ai_plan_limits
  for select to authenticated using (true);

-- ───────────────────────── usage ─────────────────────────
create table public.ai_usage (
  user_id        uuid not null references auth.users (id) on delete cascade,
  day            date not null,
  requests       integer not null default 0 check (requests >= 0),
  input_tokens   bigint  not null default 0 check (input_tokens >= 0),
  output_tokens  bigint  not null default 0 check (output_tokens >= 0),
  updated_at     timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.ai_usage enable row level security;
create policy "users read their own AI usage" on public.ai_usage
  for select to authenticated using ((select auth.uid()) = user_id);

-- ───────────────────────── helpers ─────────────────────────
-- The user's daily allowance. An expired trial or subscription counts as free.
create or replace function public.ai_daily_limit(p_user uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select l.daily_messages
       from public.entitlements e
       join public.ai_plan_limits l
         on l.plan = case when e.plan <> 'free' and e.expires_at is not null and e.expires_at <= now()
                          then 'free' else e.plan end
      where e.user_id = p_user),
    (select daily_messages from public.ai_plan_limits where plan = 'free'),
    0)
$$;

-- Server only: reserve one message from today's allowance, atomically.
-- Returns allowed = false (and counts nothing) when the allowance is used up.
create or replace function public.ai_consume(p_user uuid)
returns table (allowed boolean, used integer, daily_limit integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_limit integer := public.ai_daily_limit(p_user);
  v_day   date    := (now() at time zone 'utc')::date;
  v_used  integer;
begin
  if p_user is null then
    raise exception 'ai_consume: user required';
  end if;
  insert into public.ai_usage as u (user_id, day, requests)
    select p_user, v_day, 1 where v_limit > 0
  on conflict (user_id, day) do update
    set requests = u.requests + 1, updated_at = now()
    where u.requests < v_limit
  returning u.requests into v_used;

  if v_used is null then
    select coalesce((select requests from public.ai_usage where user_id = p_user and day = v_day), 0)
      into v_used;
    return query select false, v_used, v_limit;
  else
    return query select true, v_used, v_limit;
  end if;
end $$;

-- Server only: after the AI call, record the tokens it used. When the call
-- failed (p_ok = false) the reserved message is handed back, so people are
-- never charged a message for an error.
create or replace function public.ai_finish(p_user uuid, p_ok boolean, p_input bigint, p_output bigint)
returns void
language sql security definer set search_path = '' as $$
  update public.ai_usage
     set requests      = case when p_ok then requests else greatest(requests - 1, 0) end,
         input_tokens  = input_tokens  + greatest(coalesce(p_input, 0), 0),
         output_tokens = output_tokens + greatest(coalesce(p_output, 0), 0),
         updated_at    = now()
   where user_id = p_user and day = (now() at time zone 'utc')::date
$$;

-- The signed-in user's own allowance for today (for the app's "N left today").
create or replace function public.ai_quota()
returns table (used integer, daily_limit integer)
language sql stable security definer set search_path = '' as $$
  select coalesce((select u.requests from public.ai_usage u
                    where u.user_id = auth.uid() and u.day = (now() at time zone 'utc')::date), 0),
         public.ai_daily_limit(auth.uid())
   where auth.uid() is not null
$$;

-- ───────────────────────── privileges ─────────────────────────
revoke all on public.ai_plan_limits, public.ai_usage from public, anon, authenticated;
grant select on public.ai_plan_limits, public.ai_usage to authenticated;

revoke execute on function public.ai_daily_limit(uuid)                    from public, anon, authenticated;
revoke execute on function public.ai_consume(uuid)                        from public, anon, authenticated;
revoke execute on function public.ai_finish(uuid, boolean, bigint, bigint) from public, anon, authenticated;
revoke execute on function public.ai_quota()                              from public, anon;
grant  execute on function public.ai_quota()                              to authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update on public.ai_usage to service_role;
    grant select on public.ai_plan_limits, public.entitlements to service_role;
    grant execute on function public.ai_daily_limit(uuid), public.ai_consume(uuid),
                              public.ai_finish(uuid, boolean, bigint, bigint) to service_role;
  end if;
end $$;
