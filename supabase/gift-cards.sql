create table if not exists public.ah_gift_cards(id uuid primary key default gen_random_uuid(),code text not null unique default ('G'||upper(replace(gen_random_uuid()::text,'-',''))),request_key uuid not null unique,initial_value integer not null check(initial_value between 1 and 1000000),balance integer not null check(balance>=0 and balance<=initial_value),active boolean not null default true,recipient text not null check(length(recipient)<=100),dedication text not null check(length(dedication)<=500),design text not null check(design in ('classic','birthday','christmas')),expires_at timestamptz,created_at timestamptz not null default now());
create table if not exists public.ah_gift_movements(order_id uuid not null references public.ah_orders(id),card_id uuid not null references public.ah_gift_cards(id),kind text not null check(kind in ('spend','refund')),amount integer not null check(amount>0),created_at timestamptz not null default now(),primary key(order_id,kind));
create index if not exists ah_gift_movements_card on public.ah_gift_movements(card_id);
alter table public.ah_gift_cards enable row level security;
alter table public.ah_gift_movements enable row level security;
revoke all on public.ah_gift_cards,public.ah_gift_movements from public,anon,authenticated;
grant select,insert,update on public.ah_gift_cards to service_role;
grant select,insert on public.ah_gift_movements to service_role;
create or replace function public.ah_apply_gift_card() returns trigger language plpgsql security invoker set search_path='' as $$
declare c public.ah_gift_cards%rowtype;used integer;m public.ah_gift_movements%rowtype;
begin
 if tg_op='UPDATE' then
  if new.status='cancelado' and old.status<>'cancelado' then
   select * into m from public.ah_gift_movements where order_id=new.id and kind='spend';
   if found and not exists(select 1 from public.ah_gift_movements where order_id=new.id and kind='refund') then
    update public.ah_gift_cards set balance=balance+m.amount where id=m.card_id;
    insert into public.ah_gift_movements(order_id,card_id,kind,amount) values(new.id,m.card_id,'refund',m.amount);
   end if;
  end if;return new;
 end if;
 if coalesce(new.payload->>'giftCode','')='' then return new;end if;
 if exists(select 1 from public.ah_orders where owner_id=new.owner_id and request_key=new.request_key) then return new;end if;
 select * into c from public.ah_gift_cards where code=upper(new.payload->>'giftCode') for update;
 if not found or not c.active or c.expires_at<=now() or c.balance<=0 then raise exception 'Tarjeta: no tiene saldo disponible o está vencida.';end if;
 used=least(c.balance,(new.payload->>'total')::integer);
 if used<1 or used is distinct from (new.payload->>'giftAmount')::integer then raise exception 'Tarjeta: cambió el saldo o el total. Aplica la tarjeta nuevamente.';end if;
 update public.ah_gift_cards set balance=balance-used where id=c.id;
 new.payload=(new.payload-'giftCode')||jsonb_build_object('giftCardId',c.id,'giftAmount',used,'total',(new.payload->>'total')::integer-used);
 return new;
end;$$;
create or replace function public.ah_record_gift_card() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if coalesce((new.payload->>'giftAmount')::integer,0)>0 then insert into public.ah_gift_movements(order_id,card_id,kind,amount) values(new.id,(new.payload->>'giftCardId')::uuid,'spend',(new.payload->>'giftAmount')::integer);end if;return new;
end;$$;
revoke all on function public.ah_apply_gift_card(),public.ah_record_gift_card() from public,anon,authenticated;
grant execute on function public.ah_apply_gift_card(),public.ah_record_gift_card() to service_role;
create or replace trigger ah_orders_gift before insert on public.ah_orders for each row execute function public.ah_apply_gift_card();
create or replace trigger ah_orders_gift_record after insert on public.ah_orders for each row execute function public.ah_record_gift_card();
create or replace trigger ah_orders_gift_refund after update of status on public.ah_orders for each row execute function public.ah_apply_gift_card();
