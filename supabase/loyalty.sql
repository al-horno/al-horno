create table if not exists public.ah_loyalty_settings(id boolean primary key default true check(id),enabled boolean not null default false,cop_per_point integer check(cop_per_point>0),birthday_points integer not null default 0 check(birthday_points between 0 and 100000),version integer not null default 1,check(not enabled or cop_per_point is not null));
insert into public.ah_loyalty_settings(id) values(true) on conflict do nothing;
create table if not exists public.ah_rewards(id uuid primary key default gen_random_uuid(),label text not null check(length(label) between 1 and 100),points integer not null check(points>0),discount integer not null check(discount between 1 and 1000000),minimum integer not null default 0 check(minimum>=0),valid_days integer not null check(valid_days between 1 and 365),active boolean not null default false,version integer not null default 1);
create table if not exists public.ah_points(id uuid primary key default gen_random_uuid(),owner_id uuid not null,delta integer not null,reason text not null,source_key text not null unique,created_at timestamptz not null default now());
create index if not exists ah_points_owner_idx on public.ah_points(owner_id,created_at desc);
create table if not exists public.ah_reward_claims(owner_id uuid not null,request_key uuid not null,reward_id uuid not null references public.ah_rewards(id),coupon_code text not null references public.ah_coupons(code),created_at timestamptz not null default now(),primary key(owner_id,request_key));
alter table public.ah_coupons add column if not exists owner_id uuid;
alter table public.ah_loyalty_settings enable row level security;
alter table public.ah_rewards enable row level security;
alter table public.ah_points enable row level security;
alter table public.ah_reward_claims enable row level security;
revoke all on public.ah_loyalty_settings,public.ah_rewards,public.ah_points,public.ah_reward_claims from public,anon,authenticated;
grant select,update on public.ah_loyalty_settings to service_role;
grant select,insert,update on public.ah_rewards to service_role;
grant select,insert on public.ah_points,public.ah_reward_claims to service_role;

create or replace function public.ah_earn_points() returns trigger language plpgsql security invoker set search_path='' as $$
declare s public.ah_loyalty_settings%rowtype;earned integer;
begin
 if new.status=old.status then return new;end if;
 if new.status='entregado' and exists(select 1 from public.ah_profiles where user_id=new.owner_id) then
  select * into s from public.ah_loyalty_settings where id=true;
  if s.enabled then
   earned=floor(greatest(0,(new.payload->>'subtotal')::numeric-coalesce((new.payload->>'discount')::numeric,0))/s.cop_per_point)::integer;
   if earned>0 then insert into public.ah_points(owner_id,delta,reason,source_key) values(new.owner_id,earned,'Compra entregada','order:'||new.id) on conflict(source_key) do nothing;end if;
  end if;
 elsif new.status='cancelado' then
  select delta into earned from public.ah_points where source_key='order:'||new.id;
  if earned>0 then insert into public.ah_points(owner_id,delta,reason,source_key) values(new.owner_id,-earned,'Pedido cancelado','cancel:'||new.id) on conflict(source_key) do nothing;end if;
 end if;return new;
end;$$;
revoke all on function public.ah_earn_points() from public,anon,authenticated;
grant execute on function public.ah_earn_points() to service_role;
create or replace trigger ah_orders_points after update of status on public.ah_orders for each row execute function public.ah_earn_points();

create or replace function public.ah_redeem_reward(p_owner uuid,p_reward uuid,p_key uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.ah_rewards%rowtype;existing public.ah_reward_claims%rowtype;balance bigint;code text;
begin
 if not exists(select 1 from public.ah_profiles where user_id=p_owner) then raise exception 'Recompensa: necesitas una cuenta registrada.';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,2402));
 select * into existing from public.ah_reward_claims where owner_id=p_owner and request_key=p_key;if found then return jsonb_build_object('code',existing.coupon_code);end if;
 if not exists(select 1 from public.ah_loyalty_settings where id=true and enabled) then raise exception 'Recompensa: el club no está activo.';end if;
 select * into r from public.ah_rewards where id=p_reward and active for share;if not found then raise exception 'Recompensa: ya no está disponible.';end if;
 select coalesce(sum(delta),0) into balance from public.ah_points where owner_id=p_owner;if balance<r.points then raise exception 'Recompensa: todavía no tienes suficientes puntos.';end if;
 code='R'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,24));
 insert into public.ah_coupons(code,kind,amount,minimum,active,ends_at,max_uses,per_customer,conditions,owner_id) values(code,'fixed',r.discount,r.minimum,true,now()+r.valid_days*interval '1 day',1,1,r.label,p_owner);
 insert into public.ah_points(owner_id,delta,reason,source_key) values(p_owner,-r.points,'Canje: '||r.label,'redeem:'||p_owner||':'||p_key);
 insert into public.ah_reward_claims(owner_id,request_key,reward_id,coupon_code) values(p_owner,p_key,r.id,code);
 return jsonb_build_object('code',code,'discount',r.discount,'points',r.points);
end;$$;
revoke all on function public.ah_redeem_reward(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.ah_redeem_reward(uuid,uuid,uuid) to service_role;

create table if not exists public.ah_customer_preferences(owner_id uuid primary key,birthday_month integer,birthday_day integer,check((birthday_month is null and birthday_day is null) or (birthday_month is not null and birthday_day is not null and birthday_month between 1 and 12 and birthday_day between 1 and extract(day from (make_date(2000,birthday_month,1)+interval '1 month - 1 day'))::integer)));
alter table public.ah_customer_preferences enable row level security;
revoke all on public.ah_customer_preferences from public,anon,authenticated;
grant select,insert,update on public.ah_customer_preferences to service_role;
create or replace function public.ah_birthday_reward(p_owner uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.ah_loyalty_settings%rowtype;p public.ah_customer_preferences%rowtype;today date:=(now() at time zone 'America/Bogota')::date;added integer;
begin
 if not exists(select 1 from public.ah_profiles where user_id=p_owner) then raise exception 'Recompensa: necesitas una cuenta registrada.';end if;
 select * into s from public.ah_loyalty_settings where id=true;
 select * into p from public.ah_customer_preferences where owner_id=p_owner;
 if not s.enabled or s.birthday_points<1 or p.birthday_month is distinct from extract(month from today)::integer or p.birthday_day is distinct from extract(day from today)::integer then raise exception 'Recompensa: no hay un regalo de cumpleaños disponible hoy.';end if;
 insert into public.ah_points(owner_id,delta,reason,source_key) values(p_owner,s.birthday_points,'Regalo de cumpleaños','birthday:'||p_owner||':'||extract(year from today)::text) on conflict(source_key) do nothing;
 get diagnostics added=row_count;return jsonb_build_object('awarded',added=1,'points',case when added=1 then s.birthday_points else 0 end);
end;$$;
revoke all on function public.ah_birthday_reward(uuid) from public,anon,authenticated;
grant execute on function public.ah_birthday_reward(uuid) to service_role;

create or replace function public.ah_loyalty_account(p_owner uuid) returns jsonb language sql security invoker set search_path='' as $$
select jsonb_build_object('balance',coalesce((select sum(delta) from public.ah_points where owner_id=p_owner),0),'history',coalesce((select jsonb_agg(t order by t.created_at desc) from (select delta,reason,created_at from public.ah_points where owner_id=p_owner order by created_at desc,id desc limit 50)t),'[]'::jsonb),'coupons',coalesce((select jsonb_agg(t) from (select code,amount,minimum,ends_at from public.ah_coupons c where c.owner_id=p_owner and c.active and c.ends_at>now() and not exists(select 1 from public.ah_coupon_redemptions r join public.ah_orders o on o.id=r.order_id where r.coupon_code=c.code and o.status<>'cancelado') order by ends_at limit 50)t),'[]'::jsonb));$$;
revoke all on function public.ah_loyalty_account(uuid) from public,anon,authenticated;
grant execute on function public.ah_loyalty_account(uuid) to service_role;
