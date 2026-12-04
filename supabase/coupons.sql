create table if not exists public.ah_coupons (
 code text primary key check(code ~ '^[A-Z0-9_-]{3,30}$'),
 kind text not null check(kind in ('percent','fixed')),
 amount integer not null check(amount>0 and amount<=1000000),
 minimum integer not null default 0 check(minimum>=0),
 active boolean not null default false,
 starts_at timestamptz, ends_at timestamptz,
 max_uses integer check(max_uses>0), per_customer integer check(per_customer>0),
 product_ids text[] not null default '{}', categories text[] not null default '{}',
 conditions text not null default '' check(length(conditions)<=500),
 version integer not null default 1,
 check(kind<>'percent' or amount<=100),check(ends_at is null or starts_at is null or ends_at>starts_at)
);
alter table public.ah_coupons add column if not exists owner_id uuid;
create table if not exists public.ah_coupon_redemptions (
 order_id uuid primary key references public.ah_orders(id),
 coupon_code text not null references public.ah_coupons(code),
 owner_id uuid not null,discount integer not null check(discount>0),created_at timestamptz not null default now()
);
create index if not exists ah_coupon_usage_idx on public.ah_coupon_redemptions(coupon_code,owner_id);
alter table public.ah_coupons enable row level security;
alter table public.ah_coupon_redemptions enable row level security;
revoke all on public.ah_coupons,public.ah_coupon_redemptions from public,anon,authenticated;
grant select,insert,update on public.ah_coupons to service_role;
grant select,insert on public.ah_coupon_redemptions to service_role;

create or replace function public.ah_coupon_quote(p_code text,p_owner uuid,p_items jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.ah_coupons%rowtype; total bigint;eligible bigint;used integer;own_used integer;discount integer;
begin
 select * into c from public.ah_coupons where code=upper(trim(p_code)) for update;
 if c.owner_id is not null and c.owner_id<>p_owner then raise exception 'Cupón: pertenece a otra cuenta.';end if;
 if not found or not c.active or c.starts_at>now() or c.ends_at<=now() then raise exception 'Cupón: no está disponible o ha vencido.';end if;
 select coalesce(sum((x->>'price')::bigint*(x->>'qty')::integer),0),coalesce(sum((x->>'price')::bigint*(x->>'qty')::integer) filter(where
  (cardinality(c.product_ids)=0 and cardinality(c.categories)=0) or (x->>'id')=any(c.product_ids) or (x->>'category')=any(c.categories)),0)
 into total,eligible from jsonb_array_elements(p_items) x;
 if total<c.minimum then raise exception 'Cupón: no se cumple la compra mínima.';end if;
 if eligible<=0 then raise exception 'Cupón: no aplica a los productos del carrito.';end if;
 select count(*),count(*) filter(where r.owner_id=p_owner) into used,own_used from public.ah_coupon_redemptions r join public.ah_orders o on o.id=r.order_id where r.coupon_code=c.code and o.status<>'cancelado';
 if c.max_uses is not null and used>=c.max_uses or c.per_customer is not null and own_used>=c.per_customer then raise exception 'Cupón: alcanzó su límite de uso.';end if;
 discount=least(eligible,case when c.kind='percent' then floor(eligible*c.amount/100.0)::bigint else c.amount end)::integer;
 if discount<1 then raise exception 'Cupón: no genera descuento para este carrito.';end if;
 return jsonb_build_object('code',c.code,'discount',discount,'conditions',c.conditions);
end;$$;
revoke all on function public.ah_coupon_quote(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.ah_coupon_quote(text,uuid,jsonb) to service_role;

create or replace function public.ah_apply_coupon()
returns trigger language plpgsql security invoker set search_path='' as $$
declare quote jsonb; code text:=new.payload->>'couponCode';discount integer;
begin
 if coalesce(code,'')='' then return new;end if;
 if exists(select 1 from public.ah_orders where owner_id=new.owner_id and request_key=new.request_key) then return new;end if;
 quote=public.ah_coupon_quote(code,new.owner_id,new.payload->'items');discount=(quote->>'discount')::integer;
 if (new.payload->>'discount')::integer is distinct from discount then raise exception 'Cupón: el descuento cambió. Vuelve a aplicarlo.';end if;
 new.payload=new.payload||jsonb_build_object('couponCode',quote->>'code','discount',discount,'total',(new.payload->>'subtotal')::integer+(new.payload->>'delivery')::integer-discount);
 return new;
end;$$;
create or replace function public.ah_record_coupon()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if coalesce(new.payload->>'couponCode','')<>'' then
 insert into public.ah_coupon_redemptions(order_id,coupon_code,owner_id,discount) values(new.id,new.payload->>'couponCode',new.owner_id,(new.payload->>'discount')::integer);
 end if;return new;
end;$$;
revoke all on function public.ah_apply_coupon(),public.ah_record_coupon() from public,anon,authenticated;
grant execute on function public.ah_apply_coupon(),public.ah_record_coupon() to service_role;
create or replace trigger ah_orders_coupon before insert on public.ah_orders for each row execute function public.ah_apply_coupon();
create or replace trigger ah_orders_coupon_record after insert on public.ah_orders for each row execute function public.ah_record_coupon();
