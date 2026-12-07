-- v0.23 Technician Mobile & Offline
-- Adds: (1) a generic idempotent-replay ledger (`sync_operations`) so queued offline actions can be
--       safely retried after reconnecting without double-applying side effects; (2) an optional
--       `client_operation_id` on the three technician mutations that are safe/sensible to queue offline
--       (checklist responses, work order status transitions, part consumption) plus a brand new
--       `add_work_order_photo` RPC + `work_order_photos` table + private Storage bucket for evidence
--       photos; (3) an authenticated QR lookup RPC so a technician scanning an asset's existing QR
--       sticker is routed straight to that asset (reusing the same `asset_qr_codes` infrastructure the
--       public walk-in report flow already uses) instead of the public report form.

create table public.sync_operations(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  membership_id uuid not null references public.memberships(id),
  client_operation_id text not null,
  operation_type text not null,
  result jsonb,
  created_at timestamptz not null default now(),
  unique(membership_id,client_operation_id)
);
alter table public.sync_operations enable row level security;
create policy sync_operations_select on public.sync_operations for select using (public.is_org_member(organization_id));
-- no direct write policy; rows are only ever written by the security-definer RPCs below.

-- Reusable idempotency guard for void-returning mutations: records the (membership,client_operation_id)
-- pair the first time it's seen and returns true (caller should proceed); on any later retry of the same
-- pair it returns false (caller should skip, since the effect was already applied).
create or replace function public.claim_sync_operation(p_client_operation_id text,p_operation_type text) returns boolean
language plpgsql security definer set search_path='' as $$
declare mem public.memberships;begin
 select * into mem from public.memberships where user_id=auth.uid() and status='active' limit 1;
 if mem.id is null then raise exception 'No active membership';end if;
 insert into public.sync_operations(organization_id,membership_id,client_operation_id,operation_type) values(mem.organization_id,mem.id,p_client_operation_id,p_operation_type) on conflict(membership_id,client_operation_id) do nothing;
 return found;
end$$;
revoke all on function public.claim_sync_operation(text,text) from public;
grant execute on function public.claim_sync_operation(text,text) to authenticated;

-- complete_checklist_item gains an optional client_operation_id so a queued offline response replayed
-- after reconnecting is a safe no-op instead of re-stamping completed_at.
drop function if exists public.complete_checklist_item(uuid,uuid,jsonb);
create or replace function public.complete_checklist_item(target_work_order uuid,target_item uuid,value jsonb,client_operation_id text default null) returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;begin
 if client_operation_id is not null and not public.claim_sync_operation(client_operation_id,'checklist_item') then return;end if;
 select * into w from public.work_orders where id=target_work_order;
 if w.id is null or not public.is_work_order_assignee(w.id) then raise exception 'Not authorized';end if;
 if not exists(select 1 from public.work_order_checklist_snapshots s where s.work_order_id=w.id and s.source_item_id=target_item) then raise exception 'Checklist item mismatch';end if;
 insert into public.checklist_results(organization_id,work_order_id,checklist_item_id,result_value,completed_by) values(w.organization_id,w.id,target_item,value,auth.uid()) on conflict(work_order_id,checklist_item_id) do update set result_value=excluded.result_value,completed_by=excluded.completed_by,completed_at=now();
end$$;
revoke all on function public.complete_checklist_item(uuid,uuid,jsonb,text) from public;
grant execute on function public.complete_checklist_item(uuid,uuid,jsonb,text) to authenticated;

-- transition_work_order gains the same optional client_operation_id for queued offline start/hold/complete
-- transitions (identical body to the v0.16.9 version otherwise).
drop function if exists public.transition_work_order(uuid,public.work_order_status,text);
create or replace function public.transition_work_order(target_work_order uuid,target_status public.work_order_status,notes text default null,client_operation_id text default null)
returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;manager boolean;assigned boolean;missing_required integer;rule record;begin
 if client_operation_id is not null and not public.claim_sync_operation(client_operation_id,'work_order_transition') then return;end if;
 select * into w from public.work_orders where id=target_work_order for update;if w.id is null then raise exception 'Work order not found';end if;
 manager:=public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]);assigned:=public.is_work_order_assignee(w.id);
 if target_status in ('in_progress','on_hold','completed') and not assigned then raise exception 'Only an assigned technician can execute this work order';end if;
 if target_status='in_progress' then if w.status not in ('assigned','on_hold') then raise exception 'Invalid status transition';end if;update public.work_orders set status='in_progress',started_at=coalesce(started_at,now()),resumed_at=case when w.status='on_hold' then now() else resumed_at end,hold_reason=null,updated_at=now() where id=w.id;
 elsif target_status='on_hold' then if w.status<>'in_progress' then raise exception 'Only in-progress work can be put on hold';end if;if length(trim(coalesce(notes,'')))<5 then raise exception 'Hold reason must contain at least 5 characters';end if;update public.work_orders set status='on_hold',hold_reason=trim(notes),held_at=now(),updated_at=now() where id=w.id;
 elsif target_status='completed' then
  if w.status not in ('in_progress','on_hold') then raise exception 'Invalid status transition';end if;
  if w.checklist_template_id is not null then select count(*) into missing_required from public.work_order_checklist_snapshots i where i.work_order_id=w.id and i.is_required and not exists(select 1 from public.checklist_results r where r.work_order_id=w.id and r.checklist_item_id=i.source_item_id);if missing_required>0 then raise exception 'Complete all required checklist items before closing the work order';end if;end if;
  if length(trim(coalesce(notes,'')))<10 then raise exception 'Resolution notes must contain at least 10 characters';end if;
  update public.work_orders set status='completed',resolution_notes=trim(notes),completed_at=now(),hold_reason=null,updated_at=now() where id=w.id;
  if w.work_request_id is not null then update public.work_requests set status='closed' where id=w.work_request_id;end if;
  for rule in select * from public.notification_rules where organization_id=w.organization_id and trigger_type='work_order_completed' and is_active loop perform public.fire_notification_rule(rule.id,w.id);end loop;
 elsif target_status='cancelled' then if not manager or w.status='completed' then raise exception 'Invalid status transition';end if;update public.work_orders set status='cancelled',resolution_notes=nullif(trim(notes),''),updated_at=now() where id=w.id;
 else raise exception 'Unsupported status transition';end if;
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(w.organization_id,auth.uid(),'work_order.status_changed','work_order',w.id,jsonb_build_object('from',w.status,'to',target_status,'notes',notes));
end$$;
revoke all on function public.transition_work_order(uuid,public.work_order_status,text,text) from public;
grant execute on function public.transition_work_order(uuid,public.work_order_status,text,text) to authenticated;

-- consume_part_for_work_order gains an optional client_operation_id. Because it returns a value (the new
-- stock level/cost id the UI needs even on a replay), a retried call returns the originally-computed
-- result from `sync_operations.result` instead of silently doing nothing, so a queued offline "use part"
-- action always resolves to a consistent answer for the caller even if the network drops mid-sync.
drop function if exists public.consume_part_for_work_order(uuid,uuid,numeric,text);
create or replace function public.consume_part_for_work_order(target_work_order uuid,target_part uuid,quantity numeric,notes text default null,client_operation_id text default null)
returns table(cost_id uuid,stock_after numeric,low_stock boolean)
language plpgsql security definer set search_path='' as $$
declare w public.work_orders;p public.parts;new_stock numeric;new_cost_id uuid;mem public.memberships;existing public.sync_operations;
begin
  select * into w from public.work_orders where id=target_work_order;
  if w.id is null then raise exception 'Work order not found';end if;
  if not (public.is_work_order_assignee(w.id) or public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])) then raise exception 'Not authorized';end if;
  if client_operation_id is not null then
    select * into mem from public.memberships where user_id=auth.uid() and status='active' limit 1;
    select * into existing from public.sync_operations where membership_id=mem.id and client_operation_id=client_operation_id;
    if existing.id is not null then
      return query select (existing.result->>'cost_id')::uuid,(existing.result->>'stock_after')::numeric,(existing.result->>'low_stock')::boolean;
      return;
    end if;
  end if;
  if quantity<=0 then raise exception 'Quantity must be greater than zero';end if;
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
  if client_operation_id is not null then
    insert into public.sync_operations(organization_id,membership_id,client_operation_id,operation_type,result)
    values(w.organization_id,mem.id,client_operation_id,'part_consumption',jsonb_build_object('cost_id',new_cost_id,'stock_after',new_stock,'low_stock',new_stock<=p.minimum_stock));
  end if;
  return query select new_cost_id,new_stock,(new_stock<=p.minimum_stock);
end$$;
revoke all on function public.consume_part_for_work_order(uuid,uuid,numeric,text,text) from public;
grant execute on function public.consume_part_for_work_order(uuid,uuid,numeric,text,text) to authenticated;

-- Work order evidence photos: metadata table + a private Storage bucket. Files live at
-- work-order-photos/{organization_id}/{work_order_id}/{uuid}.{ext}; RLS on storage.objects mirrors the
-- existing is_work_order_assignee/has_org_role authorization used for costs and checklist results.
create table public.work_order_photos(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  work_order_id uuid not null references public.work_orders(id),
  storage_path text not null,
  caption text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.work_order_photos enable row level security;
create policy work_order_photos_select on public.work_order_photos for select using (
  public.is_work_order_assignee(work_order_id) or public.has_org_role(organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])
);
-- no direct write policy; writes only via add_work_order_photo.

insert into storage.buckets(id,name,public) values('work-order-photos','work-order-photos',false) on conflict(id) do nothing;

create policy work_order_photos_storage_rw on storage.objects for all to authenticated using (
  bucket_id='work-order-photos' and (
    public.is_work_order_assignee(((storage.foldername(name))[2])::uuid)
    or public.has_org_role(((storage.foldername(name))[1])::uuid,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])
  )
) with check (
  bucket_id='work-order-photos' and (
    public.is_work_order_assignee(((storage.foldername(name))[2])::uuid)
    or public.has_org_role(((storage.foldername(name))[1])::uuid,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])
  )
);

create or replace function public.add_work_order_photo(target_work_order uuid,storage_path text,caption text default null,client_operation_id text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare w public.work_orders;new_id uuid;mem public.memberships;existing public.sync_operations;begin
 select * into w from public.work_orders where id=target_work_order;
 if w.id is null then raise exception 'Work order not found';end if;
 if not (public.is_work_order_assignee(w.id) or public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])) then raise exception 'Not authorized';end if;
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

create or replace function public.get_work_order_photos(target_work_order uuid)
returns table(id uuid,storage_path text,caption text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.id,p.storage_path,p.caption,p.created_at from public.work_order_photos p join public.work_orders w on w.id=p.work_order_id
 where p.work_order_id=target_work_order and (public.is_work_order_assignee(w.id) or public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]))
 order by p.created_at
$$;
revoke all on function public.get_work_order_photos(uuid) from public;
grant execute on function public.get_work_order_photos(uuid) to authenticated;

-- Authenticated QR lookup: a technician scanning the asset's existing printed QR sticker (the same
-- asset_qr_codes token the public walk-in report form uses) is routed straight to that asset, gated by
-- can_access_gym so gym-scoped technicians (v0.22) cannot resolve assets outside their assigned gyms.
create or replace function public.lookup_asset_by_qr_token(public_token text)
returns table(asset_id uuid,asset_name text,asset_code text,organization_id uuid,gym_id uuid)
language sql stable security definer set search_path='' as $$
 select a.id,a.name,a.asset_code,q.organization_id,a.gym_id
 from public.asset_qr_codes q join public.assets a on a.id=q.asset_id
 where q.public_token_hash=encode(extensions.digest(public_token,'sha256'),'hex') and q.status='active' and a.archived_at is null
 and public.can_access_gym(q.organization_id,a.gym_id)
$$;
revoke all on function public.lookup_asset_by_qr_token(text) from public;
grant execute on function public.lookup_asset_by_qr_token(text) to authenticated;
