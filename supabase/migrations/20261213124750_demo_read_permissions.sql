-- Keep visitor grants independent of the project's default privileges.
revoke all on schema private from anon, authenticated;
revoke all on function private.rnd(text), private.refresh_demo(timestamptz,boolean)
  from anon, authenticated;
revoke all on sequence public.generation_runs_id_seq from public, anon, authenticated;
revoke all on public.night_facts from public, anon, authenticated;
grant select on public.night_facts to anon, authenticated;

-- get_dashboard is SECURITY INVOKER and calls this aggregate helper.
revoke all on function public.metric_json(numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric)
  from public;
grant execute on function public.metric_json(numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric)
  to anon, authenticated;
