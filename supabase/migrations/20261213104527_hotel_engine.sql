-- Same PostgreSQL engine is used by Supabase and the local PGlite adapter.
create schema if not exists private;
revoke all on schema private from public;

create table public.branches (
  id text primary key, name text not null, rooms integer not null check(rooms>0),
  description text not null, base_rate integer not null
);
insert into public.branches values
 ('myeongdong','명동',45,'관광과 쇼핑이 만나는 도심',140000),
 ('hongdae','홍대',40,'주말의 활기를 담은 라이프스타일',120000),
 ('ddp','동대문 DDP',35,'전시와 여행을 잇는 디자인 허브',130000),
 ('bukchon','경복궁/북촌',30,'서울의 오래된 아름다움',160000);
create table public.rooms (
 id text primary key, branch_id text not null references public.branches,
 number text not null, room_type text not null check(room_type in ('standard','twin','deluxe')),
 ordinal integer not null, unique(branch_id,number)
);
insert into public.rooms
select b.id||'-'||i, b.id, (200+i)::text,
 case when i<=b.rooms*0.4 then 'standard' when i<=b.rooms*0.8 then 'twin' else 'deluxe' end, i
from public.branches b cross join lateral generate_series(1,b.rooms) i;

create table public.reservations (
 scenario text not null check(scenario in ('normal','peak','ota')), id text not null,
 room_id text not null references public.rooms, check_in date not null, check_out date not null,
 created_at timestamptz not null, canceled_at timestamptz, no_show boolean not null,
 arrival_at timestamptz not null, departure_at timestamptz not null,
 channel text not null, primary key(scenario,id), check(check_out>check_in)
);
create index reservations_room_dates on public.reservations(scenario,room_id,check_in,check_out);
create table public.room_nights (
 scenario text not null, room_id text not null references public.rooms, stay_date date not null,
 available boolean not null, reservation_id text,
 rate integer not null check(rate>=0), extra integer not null check(extra>=0),
 commission integer not null check(commission>=0), payment integer not null check(payment>=0),
 variable integer not null check(variable>=0), ads integer not null check(ads>=0), target integer not null,
 primary key(scenario,room_id,stay_date),
 foreign key(scenario,reservation_id) references public.reservations(scenario,id),
 check(available or reservation_id is null)
);
create index room_nights_range on public.room_nights(scenario,stay_date);
create table public.generation_runs (
 id bigint generated always as identity primary key, scenario text not null, hour timestamptz not null,
 completed_at timestamptz not null, status text not null, records integer not null default 0,
 message text, generator_version text not null,
 unique(scenario,hour,generator_version)
);
create table public.snapshots (
 scenario text primary key, as_of timestamptz not null, generated_at timestamptz not null,
 version text not null, total_nights integer not null
);

create function private.rnd(key text) returns double precision language sql immutable strict
set search_path='' as $$
 select (('x'||substr(md5('unrhyme-v1:'||key),1,8))::bit(32)::bigint)::double precision/4294967296.0
$$;
revoke all on function private.rnd(text) from public;

create function private.refresh_demo(p_at timestamptz default now(), p_fail boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 sc text; local_day date := (p_at at time zone 'Asia/Seoul')::date;
 slot timestamptz := date_trunc('hour',p_at); count_n integer; result jsonb := '[]'::jsonb;
begin
 if not pg_try_advisory_xact_lock(150045403530::bigint) then return '{"status":"busy"}'::jsonb; end if;
 foreach sc in array array['normal','peak','ota'] loop
  if exists(select 1 from public.generation_runs where scenario=sc and hour=slot and generator_version='1.0.0' and status='success')
    or exists(select 1 from public.snapshots where scenario=sc and as_of>slot) then continue; end if;
  begin
   if not exists(select 1 from public.snapshots where scenario=sc and (as_of at time zone 'Asia/Seoul')::date=local_day) then
   -- Fixed 4-day room-specific blocks never move when the rolling window advances.
   with blocks as (
    select r.*, b.base_rate, block,
     date '2020-01-01' + block*4 + (r.ordinal%4) as start_day,
     sc||':'||r.id||':'||block as key
    from public.rooms r join public.branches b on b.id=r.branch_id
    cross join generate_series(floor((local_day-date '2020-01-01'-372)/4.0)::int,
                               floor((local_day-date '2020-01-01'+96)/4.0)::int) block
   ), candidates as (
    select *, 2+floor(private.rnd(key||':length')*3)::int as length,
      private.rnd(key||':demand') as demand,
      private.rnd(key||':channel') as channel_draw,
      private.rnd(key||':maintenance')<0.025 as maintenance
    from blocks
   ), bookings as (
    select *, case when channel_draw < case when sc='ota' then .12 else .32 end then '직접예약'
       when channel_draw<.55 then 'Booking.com' when channel_draw<.77 then 'Agoda'
       when channel_draw<.93 then 'Expedia' else '기타 OTA' end as booking_channel
    from candidates
    where not maintenance and demand < case when sc='peak' then .99 when sc='ota' then .96 else .91 end
   )
   insert into public.reservations
   select sc, 'US-'||upper(substr(md5(key),1,14)), id, start_day, start_day+length,
     ((start_day-(1+floor(private.rnd(key||':lead')*50)::int))::timestamp+interval '09 hours') at time zone 'Asia/Seoul',
     case when private.rnd(key||':cancel')<.055 then ((start_day-1)::timestamp+interval '10 hours') at time zone 'Asia/Seoul' end,
     private.rnd(key||':noshow')<.015,
     (start_day::timestamp+make_interval(hours=>15+floor(private.rnd(key||':arrival')*5)::int)) at time zone 'Asia/Seoul',
     ((start_day+length)::timestamp+interval '11 hours') at time zone 'Asia/Seoul', booking_channel
   from bookings on conflict(scenario,id) do nothing;

   with calendar as (
    select r.id, r.room_type, r.branch_id, r.ordinal, b.base_rate,
      local_day-365+d as stay_date,
      floor(((local_day-365+d)-date '2020-01-01'-(r.ordinal%4))/4.0)::int as block
    from public.rooms r join public.branches b on b.id=r.branch_id cross join generate_series(0,455) d
   ), valued as (
    select c.*, sc||':'||c.id||':'||c.block as key,
      b.id as booking_id, b.channel,
      round(c.base_rate * case c.room_type when 'twin' then 1.12 when 'deluxe' then 1.4 else 1 end
       * case when extract(isodow from c.stay_date) in (5,6) then 1.22 else 1 end
       * (1+.09*sin(extract(doy from c.stay_date)/365.0*6.283185))
       * case when sc='peak' then 1.24 when sc='ota' then .94 else 1 end
       * (.94+private.rnd(sc||c.id||c.stay_date)*.12)/100)*100 as night_rate
    from calendar c left join public.reservations b on b.scenario=sc and b.room_id=c.id
      and c.stay_date>=b.check_in and c.stay_date<b.check_out
   )
   insert into public.room_nights
   select sc,id,stay_date,private.rnd(key||':maintenance')>=.025, booking_id,
     night_rate, case when booking_id is null then 0 else 8000+floor(private.rnd(key||':extra')*14000)::int end,
     round(night_rate * case channel when '직접예약' then 0 when 'Booking.com' then .18 when 'Agoda' then .17 else .15 end),
     round(night_rate*.022), case when booking_id is null then 0 else 22000+floor(private.rnd(key||':cost')*8000)::int end,
     case when sc='ota' then 1800 else 2600 end,
     round(base_rate*1.22*.76)
   from valued on conflict(scenario,room_id,stay_date) do nothing;
   end if;

   if p_fail then raise exception 'Injected validation failure'; end if;
   if (select count(*) from public.rooms)<>150 then raise exception 'Inventory must total 150'; end if;
   if exists(select 1 from public.reservations a join public.reservations b
     on a.scenario=b.scenario and a.room_id=b.room_id and a.id<b.id
     and a.check_in<b.check_out and b.check_in<a.check_out where a.scenario=sc)
     then raise exception 'Overlapping room reservations'; end if;
   if exists(select 1 from public.room_nights where scenario=sc and not available and reservation_id is not null)
     then raise exception 'Reservation on unavailable room'; end if;
   -- Keep reservations intact, while the queryable nightly ledger is a bounded rolling window.
   delete from public.room_nights where scenario=sc and (stay_date<local_day-365 or stay_date>local_day+90);
   select count(*) into count_n from public.room_nights where scenario=sc;
   if count_n<>150*456 then raise exception 'Incomplete nightly ledger'; end if;
   insert into public.snapshots values(sc,slot,p_at,'1.0.0',count_n)
    on conflict(scenario) do update set as_of=excluded.as_of,generated_at=excluded.generated_at,total_nights=excluded.total_nights;
   insert into public.generation_runs(scenario,hour,completed_at,status,records,generator_version)
    values(sc,slot,p_at,'success',count_n,'1.0.0')
    on conflict(scenario,hour,generator_version) do update set completed_at=excluded.completed_at,status='success',records=excluded.records,message=null;
   result:=result||jsonb_build_object('scenario',sc,'status','success','records',count_n);
  exception when others then
   raise warning 'Synthetic generation failed (%): %',sqlstate,sqlerrm;
   -- PL/pgSQL exception blocks roll back the failed generation, retaining the last snapshot.
   insert into public.generation_runs(scenario,hour,completed_at,status,message,generator_version)
    values(sc,slot,p_at,'failed','데이터 생성 또는 품질 검사 실패','1.0.0')
    on conflict(scenario,hour,generator_version) do update set status='failed',completed_at=excluded.completed_at,message=excluded.message;
   result:=result||jsonb_build_object('scenario',sc,'status','failed');
  end;
 end loop;
 return result;
end $$;
revoke all on function private.refresh_demo(timestamptz,boolean) from public;

create view public.night_facts with (security_invoker=true) as
with evaluated as (
 select n.*,r.branch_id,r.room_type,
  b.id is not null and b.created_at<=s.as_of and (b.canceled_at is null or b.canceled_at>s.as_of)
    and (not b.no_show or b.check_in>(s.as_of at time zone 'Asia/Seoul')::date) as booked,
  n.stay_date<(s.as_of at time zone 'Asia/Seoul')::date as closed, b.channel
 from public.room_nights n join public.rooms r on r.id=n.room_id
 join public.snapshots s on s.scenario=n.scenario
 left join public.reservations b on b.scenario=n.scenario and b.id=n.reservation_id
)
select *, (booked and closed)::int as sold,
 case when booked and closed then rate else 0 end as room_revenue,
 case when booked and closed then extra else 0 end as extras,
 case when booked and closed then commission else 0 end as channel_cost,
 case when booked and closed then payment else 0 end as payment_cost,
 case when booked and closed then variable else 0 end as variable_cost
from evaluated;

-- One aggregate is reused for company, branch, date, type, comparison, and exports.
create function public.metric_json(a numeric,s numeric,r numeric,e numeric,c numeric,p numeric,v numeric,d numeric,t numeric)
returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('available',coalesce(a,0),'sold',coalesce(s,0),'roomRevenue',coalesce(r,0),
  'extras',coalesce(e,0),'revenue',coalesce(r+e,0),'commission',coalesce(c,0),'payment',coalesce(p,0),
  'variable',coalesce(v,0),'ads',coalesce(d,0),'target',coalesce(t,0),
  'profit',coalesce(r+e-c-p-v-d,0),'occupancy',s/nullif(a,0),'adr',r/nullif(s,0),
  'revpar',r/nullif(a,0),'margin',(r+e-c-p-v-d)/nullif(r+e,0),'achievement',(r+e)/nullif(t,0))
$$;

create function public.get_dashboard(p_from date,p_to date,p_branches text[],p_scenario text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare output jsonb; snap public.snapshots; day date;
begin
 select * into snap from public.snapshots where scenario=p_scenario;
 if not found then raise exception 'No successful snapshot'; end if;
 day:=(snap.as_of at time zone 'Asia/Seoul')::date;
 if p_scenario not in ('normal','peak','ota') or p_from>p_to or p_to>=day or p_from<day-365
   or cardinality(p_branches)>4 or cardinality(p_branches)=0
   or exists(select 1 from unnest(p_branches) x where x not in ('myeongdong','hongdae','ddp','bukchon'))
   then raise exception 'Invalid dashboard filters'; end if;
 with facts as materialized (
  select * from public.night_facts where scenario=p_scenario and branch_id=any(p_branches)
 ), periods as (
  select 'current' as period,p_from as d1,p_to as d2
  union all select 'previous',p_from-(p_to-p_from+1),p_from-1
 ), summary as (
  select z.period,public.metric_json(sum(f.available::int),sum(f.sold),sum(f.room_revenue),sum(f.extras),
    sum(f.channel_cost),sum(f.payment_cost),sum(f.variable_cost),sum(f.ads),sum(f.target)) as data
  from periods z left join facts f on f.stay_date between z.d1 and z.d2 group by z.period
 ), selected as materialized (select * from facts where stay_date between p_from and p_to),
 branch_metrics as (
  select b.id,b.name,b.rooms,b.description,public.metric_json(sum(f.available::int),sum(f.sold),sum(f.room_revenue),sum(f.extras),
    sum(f.channel_cost),sum(f.payment_cost),sum(f.variable_cost),sum(f.ads),sum(f.target)) as data
  from public.branches b left join selected f on f.branch_id=b.id where b.id=any(p_branches) group by b.id
 ), daily as (
  select stay_date,public.metric_json(sum(available::int),sum(sold),sum(room_revenue),sum(extras),sum(channel_cost),sum(payment_cost),sum(variable_cost),sum(ads),sum(target)) data
  from selected group by stay_date
 ), types as (
  select room_type,public.metric_json(sum(available::int),sum(sold),sum(room_revenue),sum(extras),sum(channel_cost),sum(payment_cost),sum(variable_cost),sum(ads),sum(target)) data
  from selected group by room_type
 ), channels as (
  select c.channel,coalesce(sum(f.room_revenue+f.extras),0) revenue,coalesce(sum(f.channel_cost),0) commission,coalesce(sum(f.sold),0) nights
  from unnest(array['직접예약','Booking.com','Agoda','Expedia','기타 OTA']) c(channel)
  left join selected f on f.channel=c.channel group by c.channel
 ), future as (
  select stay_date,sum(available::int) available,sum(booked::int) booked,sum(case when booked then rate+extra else 0 end) amount
  from facts where stay_date between day and day+29 group by stay_date
 ), current_rooms as (
  select r.*,n.available,
   a.id as reservation_id,a.check_in,a.check_out,a.channel,
   dep.departure_at,
   case when a.id is not null then 'occupied' when not n.available then 'maintenance' else 'vacant' end as status,
   case when a.id is not null then 'clean' when not n.available then 'maintenance'
     when dep.departure_at is not null and snap.as_of<dep.departure_at+interval '1 hour' then 'dirty'
     when dep.departure_at is not null and snap.as_of<dep.departure_at+interval '2 hours' then 'cleaning' else 'clean' end as cleaning
  from public.rooms r join public.room_nights n on n.room_id=r.id and n.scenario=p_scenario and n.stay_date=day
  left join lateral (
    select b.* from public.reservations b where b.scenario=p_scenario and b.room_id=r.id
    and b.created_at<=snap.as_of and b.arrival_at<=snap.as_of and b.departure_at>snap.as_of
    and not b.no_show and (b.canceled_at is null or b.canceled_at>snap.as_of) order by b.check_in desc limit 1
  ) a on true
  left join lateral (
    select b.departure_at from public.reservations b where b.scenario=p_scenario and b.room_id=r.id
    and b.check_out=day and b.departure_at<=snap.as_of and not b.no_show
    and (b.canceled_at is null or b.canceled_at>snap.as_of) order by b.departure_at desc limit 1
  ) dep on true
  where r.branch_id=any(p_branches)
 ), movements as (
  select b.*,r.number,r.branch_id from public.reservations b join public.rooms r on r.id=b.room_id
  where b.scenario=p_scenario and r.branch_id=any(p_branches) and b.created_at<=snap.as_of
   and (b.canceled_at is null or b.canceled_at>snap.as_of) and (b.check_in=day or b.check_out=day)
 ), quality as (
  select (select count(*) from public.rooms) total_rooms,
   (select count(*) from public.room_nights where scenario=p_scenario) total_nights,
   (select count(*) from public.room_nights where scenario=p_scenario and not available and reservation_id is not null) invalid_inventory,
   (select count(*) from public.reservations where scenario=p_scenario and check_out<=check_in) invalid_stays
 )
 select jsonb_build_object(
  'meta',jsonb_build_object('asOf',snap.as_of,'generatedAt',snap.generated_at,'nextRun',snap.as_of+interval '1 hour','version',snap.version),
  'config',(select jsonb_agg(jsonb_build_object('id',id,'name',name,'rooms',rooms,'description',description) order by rooms desc) from public.branches),
  'current',(select data from summary where period='current'),
  'previous',case when p_from-(p_to-p_from+1)<day-365 then null else (select data from summary where period='previous') end,
  'branches',coalesce((select jsonb_agg(data||jsonb_build_object('id',id,'name',name,'rooms',rooms,'description',description) order by rooms desc) from branch_metrics),'[]'::jsonb),
  'daily',coalesce((select jsonb_agg(data||jsonb_build_object('date',stay_date) order by stay_date) from daily),'[]'::jsonb),
  'roomTypes',coalesce((select jsonb_agg(data||jsonb_build_object('type',room_type) order by room_type) from types),'[]'::jsonb),
  'channels',(select jsonb_agg(jsonb_build_object('channel',channel,'revenue',revenue,'commission',commission,'nights',nights,'share',revenue/nullif((select sum(revenue) from channels),0)) order by revenue desc) from channels),
  'future',(select jsonb_agg(jsonb_build_object('date',stay_date,'available',available,'booked',booked,'amount',amount,'occupancy',booked::numeric/nullif(available,0)) order by stay_date) from future),
  'operations',jsonb_build_object('date',day,
   'rooms',(select jsonb_agg(jsonb_build_object('id',id,'branchId',branch_id,'number',number,'type',room_type,'status',status,'cleaning',cleaning,'reservationId',reservation_id,'checkIn',check_in,'checkOut',check_out,'channel',channel) order by branch_id,ordinal) from current_rooms),
   'arrivals',coalesce((select jsonb_agg(jsonb_build_object('reservationId',id,'roomId',room_id,'roomNumber',number,'branchId',branch_id,'channel',channel,'checkIn',arrival_at,'checkOut',departure_at,'status',case when no_show and snap.as_of>=(check_in::timestamp+interval '15 hours') at time zone 'Asia/Seoul' then 'no_show' when arrival_at<=snap.as_of then 'completed' else 'scheduled' end) order by arrival_at) from movements where check_in=day),'[]'::jsonb),
   'departures',coalesce((select jsonb_agg(jsonb_build_object('reservationId',id,'roomId',room_id,'roomNumber',number,'branchId',branch_id,'channel',channel,'checkIn',arrival_at,'checkOut',departure_at,'status',case when departure_at<=snap.as_of then 'completed' else 'scheduled' end) order by departure_at) from movements where check_out=day and not no_show),'[]'::jsonb)),
  'runs',coalesce((select jsonb_agg(jsonb_build_object('id',id::text,'hour',hour,'completedAt',completed_at,'status',status,'records',records,'message',message) order by hour desc) from (select * from public.generation_runs where scenario=p_scenario order by hour desc limit 12) x),'[]'::jsonb),
  'quality',(select jsonb_build_object('totalRooms',total_rooms,'totalNights',total_nights,'duplicates',0,'invalidInventory',invalid_inventory,'invalidStays',invalid_stays,'passed',total_rooms=150 and total_nights=68400 and invalid_inventory=0 and invalid_stays=0) from quality)
 ) into output;
 return output;
end $$;

-- Every exposed table is read-only to visitors. No service-role key is used by the app.
do $$ declare t text; begin
 foreach t in array array['branches','rooms','reservations','room_nights','generation_runs','snapshots'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('create policy demo_read on public.%I for select to anon, authenticated using (true)',t);
  execute format('grant select on public.%I to anon, authenticated',t);
  execute format('revoke insert,update,delete,truncate,references,trigger on public.%I from anon, authenticated',t);
 end loop;
end $$;
grant usage on schema public to anon,authenticated;
grant select on public.night_facts to anon,authenticated;
revoke all on function public.get_dashboard(date,date,text[],text) from public;
grant execute on function public.get_dashboard(date,date,text[],text) to anon,authenticated;
