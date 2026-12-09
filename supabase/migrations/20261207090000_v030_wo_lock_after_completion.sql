-- GymOps v0.30.1: Lock Work Order technician inputs after completion/cancellation.
--
-- Once a technician submits "Complete work order" (or a manager cancels it), the checklist
-- answers, labor/material costs, part consumption and evidence photos recorded on that Work
-- Order become read-only at the database layer (not just hidden in the UI). If something was
-- missed, a manager/admin must explicitly reopen the Work Order (pre-existing `reopen_work_order`
-- RPC, now also exposed in the UI) before further changes can be made - this keeps a clear,
-- auditable trail instead of silently allowing edits to a Work Order already reported as finished.

-- 1. Checklist answers: same signature as the v0.23 version (4 args, client_operation_id default
--    null for offline replay) - only the body changes, so create or replace is sufficient.
create or replace function public.complete_checklist_item(target_work_order uuid,target_item uuid,value jsonb,client_operation_id text default null) returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;begin
 if client_operation_id is not null and not public.claim_sync_operation(client_operation_id,'checklist_item') then return;end if;
 select * into w from public.work_orders where id=target_work_order;
 if w.id is null or not public.is_work_order_assignee(w.id) then raise exception 'Not authorized';end if;
 if w.status in ('completed','cancelled') then raise exception 'This work order is locked. Ask an admin to reopen it to make changes.';end if;
 if not exists(select 1 from public.work_order_checklist_snapshots s where s.work_order_id=w.id and s.source_item_id=target_item) then raise exception 'Checklist item mismatch';end if;
 insert into public.checklist_results(organization_id,work_order_id,checklist_item_id,result_value,completed_by) values(w.organization_id,w.id,target_item,value,auth.uid()) on conflict(work_order_id,checklist_item_id) do update set result_value=excluded.result_value,completed_by=excluded.completed_by,completed_at=now();
end$$;
revoke all on function public.complete_checklist_item(uuid,uuid,jsonb,text) from public;
grant execute on function public.complete_checklist_item(uuid,uuid,jsonb,text) to authenticated;

-- 2. Labor/material costs (plain-table RLS, no RPC): technicians may only insert/update/delete
--    their own cost rows while the Work Order is still active.
drop policy if exists costs_insert on public.work_order_costs;
drop policy if exists costs_update on public.work_order_costs;
drop policy if exists costs_delete on public.work_order_costs;
create policy costs_insert on public.work_order_costs for insert to authenticated with check(created_by=auth.uid() and public.is_work_order_assignee(work_order_id) and exists(select 1 from public.work_orders w where w.id=work_order_costs.work_order_id and w.status not in ('completed','cancelled')));
create policy costs_update on public.work_order_costs for update to authenticated using(created_by=auth.uid() and public.is_work_order_assignee(work_order_id) and exists(select 1 from public.work_orders w where w.id=work_order_costs.work_order_id and w.status not in ('completed','cancelled'))) with check(created_by=auth.uid() and public.is_work_order_assignee(work_order_id) and exists(select 1 from public.work_orders w where w.id=work_order_costs.work_order_id and w.status not in ('completed','cancelled')));
create policy costs_delete on public.work_order_costs for delete to authenticated using(created_by=auth.uid() and public.is_work_order_assignee(work_order_id) and exists(select 1 from public.work_orders w where w.id=work_order_costs.work_order_id and w.status not in ('completed','cancelled')));

-- 3. Evidence photos
create or replace function public.add_work_order_photo(target_work_order uuid,storage_path text,caption text default null,client_operation_id text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare w public.work_orders;new_id uuid;mem public.memberships;existing public.sync_operations;begin
 select * into w from public.work_orders where id=target_work_order;
 if w.id is null then raise exception 'Work order not found';end if;
 if not (public.is_work_order_assignee(w.id) or public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])) then raise exception 'Not authorized';end if;
 if w.status in ('completed','cancelled') then raise exception 'This work order is locked. Ask an admin to reopen it to make changes.';end if;
 if client_operation_id is not null then
   select * into mem from public.memberships where user_id=auth.uid() and status='active' limit 1;
   select * into existing from public.sync_operations where membership_id=mem.id and client_operation_id=client_operation_id;
   if existing.id is not null then return (existing.result->>'photo_id')::uuid;end if;
 end if;
 insert into public.work_order_photos(organization_id,work_order_id,storage_path,caption,created_by) values(w.organization_id,w.id,storage_path,nullif(trim(coalesce(caption,'')),''),auth.uid()) returning id into new_id;
 if client_operation_id is not null then
   insert into public.sync_operations(organization_id,membership_id,client_operation_id,operation_type,result) values(w.organization_id,mem.id,client_operation_id,'work_order_photo',jsonb_build_object('photo_id',new_id));
 end if;
 return new_id;
end$$;
revoke all on function public.add_work_order_photo(uuid,text,text,text) from public;
grant execute on function public.add_work_order_photo(uuid,text,text,text) to authenticated;

-- 4. Part consumption (also inserts a work_order_costs row, so lock it the same way).
create or replace function public.consume_part_for_work_order(target_work_order uuid,target_part uuid,quantity numeric,notes text default null)
returns table(cost_id uuid,stock_after numeric,low_stock boolean)
language plpgsql security definer set search_path='' as $$
declare w public.work_orders;p public.parts;new_stock numeric;new_cost_id uuid;
begin
  if quantity<=0 then raise exception 'Quantity must be greater than zero';end if;
  select * into w from public.work_orders where id=target_work_order;
  if w.id is null then raise exception 'Work order not found';end if;
  if not (public.is_work_order_assignee(w.id) or public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])) then raise exception 'Not authorized';end if;
  if w.status in ('completed','cancelled') then raise exception 'This work order is locked. Ask an admin to reopen it to make changes.';end if;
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

notify pgrst,'reload schema';
