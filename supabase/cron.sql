-- Run ONLY in the intended synthetic-data project after applying migrations.
create extension if not exists pg_cron;
select private.refresh_demo();
select cron.schedule('unrhyme-stay-hourly','0 * * * *','select private.refresh_demo();');
-- Verify two consecutive real executions after closing the browser:
-- select scenario,hour,status,records from public.generation_runs order by hour desc;
-- select jobid,status,start_time,end_time from cron.job_run_details order by start_time desc limit 12;
-- Stop (keep the data):
-- select cron.alter_job((select jobid from cron.job where jobname='unrhyme-stay-hourly'),active:=false);
