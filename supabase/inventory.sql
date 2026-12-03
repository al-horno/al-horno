-- Additive and repeatable. Existing products have no tracked stock until configured.
create table if not exists public.ah_inventory_movements (
 order_id uuid not null references public.ah_orders(id),
 product_id text not null references public.ah_products(id),
 kind text not null check(kind in ('confirmed','cancelled')),
 quantity integer not null check(quantity > 0),
 created_at timestamptz not null default now(),
 primary key(order_id,product_id,kind)
);
create index if not exists ah_inventory_product_idx on public.ah_inventory_movements(product_id,created_at desc);
alter table public.ah_inventory_movements enable row level security;
revoke all on public.ah_inventory_movements from public,anon,authenticated;
grant select,insert on public.ah_inventory_movements to service_role;

create or replace function public.ah_apply_inventory()
returns trigger language plpgsql security invoker set search_path='' as $$
declare item record; product public.ah_products%rowtype; remaining integer;
begin
 if new.status=old.status then return new; end if;
 if old.status='recibido' and new.status='confirmado' then
  -- A stable lock order prevents deadlocks for overlapping multi-product orders.
  for item in select id,sum(qty)::integer as qty from (
   select x->>'id' as id,(x->>'qty')::integer as qty from jsonb_array_elements(new.payload->'items') x
   union all
   select c->>'id' as id,(c->>'qty')::integer*(x->>'qty')::integer as qty
   from jsonb_array_elements(new.payload->'items') x cross join lateral jsonb_array_elements(coalesce(x->'boxContents','[]'::jsonb)) c
  ) quantities group by id order by id
  loop
   select * into product from public.ah_products where id=item.id for update;
   if not found or product.data->>'deletedAt' is not null or product.data->>'hidden'='true' or product.data->>'available'='false' then
    raise exception 'Existencias: un postre ya no está disponible. Revisa el pedido.';
   end if;
   if item.qty is null or item.qty<1 then raise exception 'Existencias: cantidad inválida.';end if;
   if product.data->>'stock' is not null then
    remaining=(product.data->>'stock')::integer;
    if remaining<item.qty then raise exception 'Existencias insuficientes para confirmar el pedido.';end if;
    insert into public.ah_inventory_movements(order_id,product_id,kind,quantity) values(new.id,item.id,'confirmed',item.qty);
    update public.ah_products set data=jsonb_set(data,'{stock}',to_jsonb(remaining-item.qty)),version=version+1 where id=item.id;
   end if;
  end loop;
 elsif new.status='cancelado' then
  for item in select product_id as id,quantity as qty from public.ah_inventory_movements where order_id=new.id and kind='confirmed' order by product_id
  loop
   select * into product from public.ah_products where id=item.id for update;
   -- Restore only stock actually reserved by this order, once. Historical orders have no movements.
   if product.data->>'stock' is not null then
    insert into public.ah_inventory_movements(order_id,product_id,kind,quantity) values(new.id,item.id,'cancelled',item.qty) on conflict do nothing;
    if found then update public.ah_products set data=jsonb_set(data,'{stock}',to_jsonb((data->>'stock')::integer+item.qty)),version=version+1 where id=item.id;end if;
   end if;
  end loop;
 end if;
 return new;
end;
$$;
revoke all on function public.ah_apply_inventory() from public,anon,authenticated;
grant execute on function public.ah_apply_inventory() to service_role;
create or replace trigger ah_orders_inventory before update of status on public.ah_orders for each row execute function public.ah_apply_inventory();
