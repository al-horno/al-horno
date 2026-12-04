create table if not exists public.ah_campaigns(id text primary key check(id in ('wheel','advent')),data jsonb not null default '{}',version integer not null default 1);
insert into public.ah_campaigns(id) values('wheel'),('advent') on conflict do nothing;
create table if not exists public.ah_campaign_claims(id uuid primary key default gen_random_uuid(),owner_id uuid not null,campaign text not null,period text not null,request_key uuid not null,result jsonb not null,created_at timestamptz not null default now(),unique(owner_id,campaign,period),unique(owner_id,campaign,request_key));
create index if not exists ah_campaign_claims_count on public.ah_campaign_claims(campaign,period);
alter table public.ah_campaigns enable row level security;
alter table public.ah_campaign_claims enable row level security;
revoke all on public.ah_campaigns,public.ah_campaign_claims from public,anon,authenticated;
grant select,update on public.ah_campaigns to service_role;
grant select,insert on public.ah_campaign_claims to service_role;
create or replace function public.ah_campaign_claim(p_owner uuid,p_campaign text,p_day integer,p_key uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare c jsonb;prize jsonb;entry jsonb;previous jsonb;today date:=(now() at time zone 'America/Bogota')::date;v_period text;total integer;target numeric;running integer:=0;code text;answer jsonb;used integer;
begin
 if not exists(select 1 from public.ah_profiles where user_id=p_owner) then raise exception 'Promoción: inicia sesión con una cuenta registrada.';end if;
 select data into c from public.ah_campaigns where id=p_campaign for update;
 if not found then raise exception 'Promoción: no existe.';end if;
 select result into previous from public.ah_campaign_claims where owner_id=p_owner and campaign=p_campaign and request_key=p_key;if found then return previous;end if;
 if coalesce((c->>'enabled')::boolean,false)=false then raise exception 'Promoción: no está activa.';end if;
 if p_campaign='wheel' then
  if today<(c->>'start')::date or today>(c->>'end')::date then raise exception 'Promoción: fuera de fecha.';end if;
  v_period:=today::text;
  select count(*) into used from public.ah_campaign_claims where campaign=p_campaign and period=v_period;
  if used>= (c->>'dailyLimit')::integer then raise exception 'Promoción: se completaron los giros disponibles de hoy.';end if;
  select sum((x->>'weight')::integer) into total from jsonb_array_elements(c->'prizes') x where (x->>'stock')::integer>0;
  if coalesce(total,0)=0 then raise exception 'Promoción: no quedan premios disponibles.';end if;
  target=random()*total;
  for entry in select value from jsonb_array_elements(c->'prizes') loop
   if (entry->>'stock')::integer>0 then running:=running+(entry->>'weight')::integer;if target<running then prize:=entry;exit;end if;end if;
  end loop;
 else
  if extract(year from today)::integer<>(c->>'year')::integer or extract(month from today)<>12 or p_day<1 or p_day>24 or p_day>extract(day from today)::integer then raise exception 'Promoción: esa casilla todavía no está disponible.';end if;
  v_period:=(c->>'year')||'-'||p_day;
  select value into prize from jsonb_array_elements(c->'days') where (value->>'day')::integer=p_day;
  if prize is null then raise exception 'Promoción: esa casilla no tiene contenido.';end if;
 end if;
 if exists(select 1 from public.ah_campaign_claims x where x.owner_id=p_owner and x.campaign=p_campaign and x.period=v_period) then raise exception 'Promoción: ya participaste. Consulta tu historial.';end if;
 answer=jsonb_build_object('label',prize->>'label','message',prize->>'message','kind',prize->>'kind','url',prize->>'url');
 if prize->>'kind'='coupon' then
  code='P'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,24));
  insert into public.ah_coupons(code,kind,amount,minimum,active,ends_at,max_uses,per_customer,conditions,owner_id) values(code,'fixed',(prize->>'value')::integer,coalesce((prize->>'minimum')::integer,0),true,now()+((prize->>'validDays')::integer)*interval '1 day',1,1,prize->>'label',p_owner);
  answer=answer||jsonb_build_object('code',code);
 elsif prize->>'kind'='points' then
  insert into public.ah_points(owner_id,delta,reason,source_key) values(p_owner,(prize->>'value')::integer,prize->>'label','campaign:'||p_campaign||':'||v_period||':'||p_owner);
 end if;
 if p_campaign='wheel' then update public.ah_campaigns set data=jsonb_set(c,'{prizes}',(select jsonb_agg(case when x->>'id'=prize->>'id' then jsonb_set(x,'{stock}',to_jsonb((x->>'stock')::integer-1)) else x end) from jsonb_array_elements(c->'prizes') x)),version=version+1 where id=p_campaign;end if;
 insert into public.ah_campaign_claims(owner_id,campaign,period,request_key,result) values(p_owner,p_campaign,v_period,p_key,answer);
 return answer;
end;$$;
revoke all on function public.ah_campaign_claim(uuid,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.ah_campaign_claim(uuid,text,integer,uuid) to service_role;
