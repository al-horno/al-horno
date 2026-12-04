create table if not exists public.ah_experience(id boolean primary key default true check(id),data jsonb not null default '{}',version integer not null default 1);
insert into public.ah_experience(id,data) values(true,'{"features":{"mascot":true,"quiz":true,"fresh":true,"videos":true,"notifications":true,"reviews":true},"messages":{"welcome":"Horneamos tus antojos","added":"¡Tu postre ya está en el carrito!","empty":"Tu próximo antojo te espera en el menú.","loading":"Estamos consultando el menú actualizado.","thanks":"¡Gracias por elegir Al Horno!","recommend":"Encuentra un postre a tu gusto."},"videos":[],"products":[]}'::jsonb) on conflict do nothing;
alter table public.ah_experience enable row level security;
revoke all on public.ah_experience from public,anon,authenticated;
grant select,update on public.ah_experience to service_role;
create table if not exists public.ah_audit(id bigint generated always as identity primary key,actor_id uuid,action text not null,resource text not null,created_at timestamptz not null default now());
alter table public.ah_audit enable row level security;
revoke all on public.ah_audit from public,anon,authenticated;
grant select,insert on public.ah_audit to service_role;
grant usage on sequence public.ah_audit_id_seq to service_role;
create index if not exists ah_audit_created on public.ah_audit(created_at desc);
create table if not exists public.ah_notice_preferences(owner_id uuid primary key,orders boolean not null default false,stock boolean not null default false,promotions boolean not null default false,rewards boolean not null default false);
create table if not exists public.ah_notices(id bigint generated always as identity primary key,owner_id uuid,kind text not null check(kind in ('orders','stock','promotions','rewards')),message text not null,created_at timestamptz not null default now());
create index if not exists ah_notices_owner_date on public.ah_notices(owner_id,created_at desc);
alter table public.ah_notice_preferences enable row level security;
alter table public.ah_notices enable row level security;
revoke all on public.ah_notice_preferences,public.ah_notices from public,anon,authenticated;
grant select,insert,update on public.ah_notice_preferences to service_role;
grant select,insert on public.ah_notices to service_role;
grant usage on sequence public.ah_notices_id_seq to service_role;
create or replace function public.ah_notify_change() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_table_name='ah_orders' then
  if new.status is distinct from old.status then insert into public.ah_notices(owner_id,kind,message) values(new.owner_id,'orders','Pedido '||left(new.id::text,8)||': '||case new.status when 'confirmado' then 'Confirmado' when 'preparando' then 'En preparación' when 'listo_recoger' then 'Listo para recoger' when 'en_camino' then 'En camino' when 'entregado' then 'Entregado' when 'cancelado' then 'Cancelado' else 'Recibido' end);end if;
 elsif tg_table_name='ah_points' then insert into public.ah_notices(owner_id,kind,message) values(new.owner_id,'rewards',new.reason||': '||new.delta||' puntos');
 elsif tg_table_name='ah_products' then
  if (coalesce((old.data->>'available')::boolean,true)=false or (old.data->>'stock')::integer=0) and coalesce((new.data->>'available')::boolean,true) and coalesce((new.data->>'hidden')::boolean,false)=false and new.data->>'deletedAt' is null and (new.data->>'stock' is null or (new.data->>'stock')::integer>0) then insert into public.ah_notices(kind,message) values('stock','Disponible nuevamente: '||(new.data->>'name'));end if;
 end if;return new;
end;$$;
revoke all on function public.ah_notify_change() from public,anon,authenticated;
grant execute on function public.ah_notify_change() to service_role;
create or replace trigger ah_orders_notice after update of status on public.ah_orders for each row execute function public.ah_notify_change();
create or replace trigger ah_points_notice after insert on public.ah_points for each row execute function public.ah_notify_change();
create or replace trigger ah_products_notice after update of data on public.ah_products for each row execute function public.ah_notify_change();
create or replace function public.ah_my_notices(p_owner uuid) returns jsonb language sql security invoker set search_path='' as $$
select coalesce(jsonb_agg(t order by t.created_at desc),'[]'::jsonb) from (select n.id,n.message,n.kind,n.created_at from public.ah_notices n join public.ah_notice_preferences p on p.owner_id=p_owner where (n.owner_id=p_owner or n.owner_id is null) and case n.kind when 'orders' then p.orders when 'stock' then p.stock when 'promotions' then p.promotions when 'rewards' then p.rewards end order by n.created_at desc,n.id desc limit 50)t;$$;
revoke all on function public.ah_my_notices(uuid) from public,anon,authenticated;
grant execute on function public.ah_my_notices(uuid) to service_role;
alter table public.ah_reviews add column if not exists published boolean not null default true;
alter table public.ah_reviews add column if not exists photo_path text;
