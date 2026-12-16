-- ALLWARD — Migration 0003: lock down a platform helper.
-- The project was created with "Enable RLS on new tables automatically", which
-- adds public.rls_auto_enable(), an event-trigger helper. It never needs to be
-- called through the API, so app users and signed-out visitors may not run it.
-- (Skipped where the function doesn't exist, such as the local test database.)
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
