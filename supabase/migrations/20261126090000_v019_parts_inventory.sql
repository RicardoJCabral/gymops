-- GymOps v0.19: Parts & Inventory
-- Structured spare-parts management: Part(Name, SKU, Supplier, Current stock, Minimum stock,
-- Unit cost, Status), transactional stock decrement on Work Order usage (material cost derives
-- from actual usage), auditable inventory transactions, never negative stock.

create table public.parts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  name text not null check(length(trim(name)) between 2 and 160),
  sku text,
  supplier text,
  unit_cost numeric(12,2) not null default 0 check(unit_cost>=0),
  minimum_stock numeric(12,2) not null default 0 check(minimum_stock>=0),
  current_stock numeric(12,2) not null default 0 check(current_stock>=0),
  status text not null default 'active' check(status in ('active','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organization_id,sku)
);
create index parts_org_idx on public.parts(organization_id,status,name);
alter table public.parts enable row level security;
create policy parts_read on public.parts for select to authenticated using(public.is_org_member(organization_id));
create policy parts_write on public.parts for insert to authenticated with check(public.has_org_role(organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]));
create policy parts_update on public.parts for update to authenticated using(public.has_org_role(organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])) with check(public.has_org_role(organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]));
-- No direct delete: parts are deactivated (status='inactive') to preserve transaction/cost history.

create table public.part_transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  part_id uuid not null references public.parts(id) on delete cascade,
  work_order_id uuid references public.work_orders(id),
  change_type text not null check(change_type in ('usage','restock','adjustment')),
  quantity_delta numeric(12,2) not null,
  stock_after numeric(12,2) not null,
  unit_cost_at_time numeric(12,2),
  notes text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create index part_transactions_part_idx on public.part_transactions(part_id,created_at desc);
alter table public.part_transactions enable row level security;
create policy part_transactions_read on public.part_transactions for select to authenticated using(public.is_org_member(organization_id));
-- No direct insert grant: all transactions are written by the SECURITY DEFINER RPCs below.

create or replace function public.create_part(target_organization uuid,part_name text,part_sku text,part_supplier text,part_unit_cost numeric,part_minimum_stock numeric,initial_stock numeric default 0)
returns uuid language plpgsql security definer set search_path='' as $$
declare new_id uuid;
begin
  if not public.has_org_role(target_organization,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  if initial_stock<0 then raise exception 'Initial stock cannot be negative';end if;
  insert into public.parts(organization_id,name,sku,supplier,unit_cost,minimum_stock,current_stock)
  values(target_organization,trim(part_name),nullif(trim(coalesce(part_sku,'')),''),nullif(trim(coalesce(part_supplier,'')),''),coalesce(part_unit_cost,0),coalesce(part_minimum_stock,0),coalesce(initial_stock,0))
  returning id into new_id;
  if initial_stock>0 then
    insert into public.part_transactions(organization_id,part_id,change_type,quantity_delta,stock_after,unit_cost_at_time,notes,created_by)
    values(target_organization,new_id,'adjustment',initial_stock,initial_stock,part_unit_cost,'Initial stock',auth.uid());
  end if;
  return new_id;
end$$;
revoke all on function public.create_part(uuid,text,text,text,numeric,numeric,numeric) from public;
grant execute on function public.create_part(uuid,text,text,text,numeric,numeric,numeric) to authenticated;

create or replace function public.update_part(target_part uuid,part_name text,part_sku text,part_supplier text,part_unit_cost numeric,part_minimum_stock numeric,part_status text)
returns void language plpgsql security definer set search_path='' as $$
declare p public.parts;
begin
  select * into p from public.parts where id=target_part for update;
  if p.id is null then raise exception 'Part not found';end if;
  if not public.has_org_role(p.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  if part_status not in ('active','inactive') then raise exception 'Invalid status';end if;
  update public.parts set name=trim(part_name),sku=nullif(trim(coalesce(part_sku,'')),''),supplier=nullif(trim(coalesce(part_supplier,'')),''),unit_cost=coalesce(part_unit_cost,0),minimum_stock=coalesce(part_minimum_stock,0),status=part_status,updated_at=now() where id=target_part;
end$$;
revoke all on function public.update_part(uuid,text,text,text,numeric,numeric,text) from public;
grant execute on function public.update_part(uuid,text,text,text,numeric,numeric,text) to authenticated;

create or replace function public.restock_part(target_part uuid,quantity numeric,new_unit_cost numeric default null,notes text default null)
returns numeric language plpgsql security definer set search_path='' as $$
declare p public.parts;new_stock numeric;
begin
  if quantity<=0 then raise exception 'Restock quantity must be greater than zero';end if;
  select * into p from public.parts where id=target_part for update;
  if p.id is null then raise exception 'Part not found';end if;
  if not public.has_org_role(p.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  new_stock:=p.current_stock+quantity;
  update public.parts set current_stock=new_stock,unit_cost=coalesce(new_unit_cost,p.unit_cost),updated_at=now() where id=target_part;
  insert into public.part_transactions(organization_id,part_id,change_type,quantity_delta,stock_after,unit_cost_at_time,notes,created_by)
  values(p.organization_id,p.id,'restock',quantity,new_stock,coalesce(new_unit_cost,p.unit_cost),notes,auth.uid());
  return new_stock;
end$$;
revoke all on function public.restock_part(uuid,numeric,numeric,text) from public;
grant execute on function public.restock_part(uuid,numeric,numeric,text) to authenticated;

create or replace function public.consume_part_for_work_order(target_work_order uuid,target_part uuid,quantity numeric,notes text default null)
returns table(cost_id uuid,stock_after numeric,low_stock boolean)
language plpgsql security definer set search_path='' as $$
declare w public.work_orders;p public.parts;new_stock numeric;new_cost_id uuid;
begin
  if quantity<=0 then raise exception 'Quantity must be greater than zero';end if;
  select * into w from public.work_orders where id=target_work_order;
  if w.id is null then raise exception 'Work order not found';end if;
  if not (public.is_work_order_assignee(w.id) or public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])) then raise exception 'Not authorized';end if;
  select * into p from public.parts where id=target_part and organization_id=w.organization_id for update;
  if p.id is null then raise exception 'Part not found';end if;
  if p.status<>'active' then raise exception 'Part is inactive';end if;
  if quantity>p.current_stock then raise exception 'Insufficient stock: only % available',p.current_stock;end if;
  new_stock:=p.current_stock-quantity;
  update public.parts set current_stock=new_stock,updated_at=now() where id=p.id;
  insert into public.work_order_costs(organization_id,work_order_id,cost_type,description,amount,quantity,unit_cost,created_by)
  values(w.organization_id,w.id,'material',p.name,round(quantity*p.unit_cost,2),quantity,p.unit_cost,auth.uid())
  returning id into new_cost_id;
  insert into public.part_transactions(organization_id,part_id,work_order_id,change_type,quantity_delta,stock_after,unit_cost_at_time,notes,created_by)
  values(w.organization_id,p.id,w.id,'usage',-quantity,new_stock,p.unit_cost,notes,auth.uid());
  return query select new_cost_id,new_stock,(new_stock<=p.minimum_stock);
end$$;
revoke all on function public.consume_part_for_work_order(uuid,uuid,numeric,text) from public;
grant execute on function public.consume_part_for_work_order(uuid,uuid,numeric,text) to authenticated;

create or replace function public.get_part_transactions(target_part uuid)
returns table(id uuid,change_type text,quantity_delta numeric,stock_after numeric,unit_cost_at_time numeric,notes text,work_order_number text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select t.id,t.change_type,t.quantity_delta,t.stock_after,t.unit_cost_at_time,t.notes,w.work_order_number,t.created_at
  from public.part_transactions t
  join public.parts p on p.id=t.part_id
  left join public.work_orders w on w.id=t.work_order_id
  where t.part_id=target_part and public.is_org_member(p.organization_id)
  order by t.created_at desc
$$;
revoke all on function public.get_part_transactions(uuid) from public;
grant execute on function public.get_part_transactions(uuid) to authenticated;
