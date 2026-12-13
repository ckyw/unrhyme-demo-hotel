-- Read-only. Run in the dedicated project after cron.sql.
-- Both roles should return true in every check.
select role_name,
  has_function_privilege(role_name, 'public.get_dashboard(date,date,text[],text)', 'EXECUTE') as can_read_dashboard,
  not has_schema_privilege(role_name, 'private', 'USAGE')
    and not has_function_privilege(role_name, 'private.refresh_demo(timestamptz,boolean)', 'EXECUTE') as generator_blocked,
  bool_and(has_table_privilege(role_name, relation, 'SELECT')
    and not has_table_privilege(role_name, relation, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) as read_only,
  bool_and(relrowsecurity) filter (where relkind = 'r') as rls_enabled
from (values ('anon'::name), ('authenticated'::name)) as roles(role_name)
cross join unnest(array['public.branches','public.rooms','public.reservations',
  'public.room_nights','public.generation_runs','public.snapshots','public.night_facts']::regclass[]) as objects(relation)
join pg_class c on c.oid = relation
group by role_name;

-- Require two consecutive scheduled runs and matching generation results.
-- A manual initialization in the same hour must not count as a scheduled run.
with slots as (
  select date_trunc('hour', now()) - n * interval '1 hour' as slot
  from generate_series(0,1) n
)
select s.slot at time zone 'Asia/Seoul' as hour_kst,
  count(distinct g.scenario) as successful_scenarios,
  count(distinct g.scenario) = 3 as verified
from slots s
left join cron.job j on j.jobname = 'unrhyme-stay-hourly'
  and j.active and j.schedule = '0 * * * *'
left join cron.job_run_details d on d.jobid = j.jobid and d.status = 'succeeded'
  and d.start_time >= s.slot and d.start_time < s.slot + interval '1 hour'
left join public.generation_runs g on g.hour = s.slot
  and g.scenario in ('normal','peak','ota') and g.status = 'success'
  and g.completed_at between d.start_time and d.end_time and g.records = 68400
group by s.slot order by s.slot desc;
