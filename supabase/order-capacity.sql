-- Serialize admissions through the existing settings row. No old order is changed.
create index if not exists ah_orders_schedule_capacity on public.ah_orders ((payload->>'scheduledFor')) where status<>'cancelado';
create index if not exists ah_orders_immediate_capacity on public.ah_orders(created_at) where status<>'cancelado' and payload->>'scheduledFor' is null;
create or replace function public.ah_check_order_capacity()
returns trigger language plpgsql security invoker set search_path='' as $$
declare settings jsonb; policy jsonb; capacity integer; target timestamptz; local_time timestamp; opening jsonb; day date; count_orders integer; lower_bound timestamptz; upper_bound timestamptz;
begin
 if exists(select 1 from public.ah_orders where owner_id=new.owner_id and request_key=new.request_key) then return new;end if;
 select data into settings from public.ah_shop_settings where id=true for update;
 if not found then raise exception 'Pedidos: configuración no disponible.';end if;
 if exists(select 1 from public.ah_orders where owner_id=new.owner_id and request_key=new.request_key) then return new;end if;
 policy=coalesce(settings->'orderPolicy','{}'::jsonb);
 if policy->>'maintenance'='true' then raise exception 'Pedidos: estamos preparando algo delicioso. ¡Volveremos pronto!';end if;
 target=coalesce((new.payload->>'scheduledFor')::timestamptz,now());
 local_time=target at time zone 'America/Bogota';day=local_time::date;
 if (policy->'closedDates') ? day::text then raise exception 'Pedidos: ese día no está disponible.';end if;
 opening=coalesce(settings->'opening','[null,{"open":"10:00","close":"18:00"},{"open":"10:00","close":"18:00"},{"open":"10:00","close":"18:00"},{"open":"10:00","close":"18:00"},{"open":"10:00","close":"18:00"},{"open":"10:00","close":"18:00"}]'::jsonb)->extract(dow from local_time)::integer;
 if opening is null or opening='null'::jsonb or local_time::time<(opening->>'open')::time or local_time::time>=(opening->>'close')::time then raise exception 'Pedidos: fuera del horario de atención.';end if;
 if new.payload->>'scheduledFor' is not null and target<now()+coalesce((policy->>'leadMinutes')::integer,0)*interval '1 minute' then raise exception 'Pedidos: necesitamos más tiempo para prepararlo.';end if;
 capacity=(policy->>'dailyCapacity')::integer;
 if capacity is not null then
  lower_bound=day::timestamp at time zone 'America/Bogota';upper_bound=(day+1)::timestamp at time zone 'America/Bogota';
  select count(*) into count_orders from public.ah_orders o where o.status<>'cancelado' and
   ((o.payload->>'scheduledFor'>=to_char(lower_bound at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') and o.payload->>'scheduledFor'<to_char(upper_bound at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
   or (o.payload->>'scheduledFor' is null and o.created_at>=lower_bound and o.created_at<upper_bound));
  if count_orders>=capacity then raise exception 'Pedidos: ya completamos la capacidad de ese día. Elige otra fecha.';end if;
 end if;
 return new;
end;
$$;
revoke all on function public.ah_check_order_capacity() from public,anon,authenticated;
grant execute on function public.ah_check_order_capacity() to service_role;
create or replace trigger ah_orders_capacity before insert on public.ah_orders for each row execute function public.ah_check_order_capacity();
