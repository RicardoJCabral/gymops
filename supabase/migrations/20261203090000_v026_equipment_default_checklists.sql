-- GymOps v0.26: Equipment Default Checklists
--
-- Per PO request: checklist templates were only ever attached to a Work Order one at a time
-- (via set_work_order_checklist), or implicitly through a Preventive Maintenance plan's single
-- checklist_template_id. There was no way for a manager to say "every Work Order raised for THIS
-- equipment must always include these checklists". This version adds that: a manager assigns one
-- or more default checklist templates to an asset, and every new Work Order created for that
-- asset (corrective, from a request, or preventive, scheduled or manual) automatically has all of
-- those templates' items snapshotted in on top of anything already set, reusing the existing
-- immutable work_order_checklist_snapshots design (snapshots are already flattened per-item with
-- no single-template assumption, so multiple templates can coexist on one Work Order with no
-- further schema change there).

-- 1) Many-to-many default-checklist association.
create table public.asset_checklist_templates(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  asset_id uuid not null references public.assets(id) on delete cascade,
  checklist_template_id uuid not null references public.checklist_templates(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(asset_id,checklist_template_id)
);
create index asset_checklist_templates_asset_idx on public.asset_checklist_templates(asset_id);
alter table public.asset_checklist_templates enable row level security;
grant select,insert,delete on public.asset_checklist_templates to authenticated;
create policy asset_checklist_templates_read on public.asset_checklist_templates for select to authenticated using(public.is_org_member(organization_id));
create policy asset_checklist_templates_manage on public.asset_checklist_templates for all to authenticated
  using(public.has_org_role(organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]))
  with check(public.has_org_role(organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]));

-- 2) Manager-only replace-all-at-once setter (mirrors the simple "pick N templates" UI pattern),
--    plus a read helper for the Equipment detail screen.
create or replace function public.set_asset_checklist_templates(target_asset uuid,template_ids uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare a public.assets;bad_count integer;begin
  select * into a from public.assets where id=target_asset;
  if a.id is null then raise exception 'Equipment not found';end if;
  if not public.has_org_role(a.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  if template_ids is not null and array_length(template_ids,1)>0 then
    select count(*) into bad_count from unnest(template_ids) t(id) where not exists(select 1 from public.checklist_templates c where c.id=t.id and c.organization_id=a.organization_id);
    if bad_count>0 then raise exception 'One or more checklists were not found in this organization';end if;
  end if;
  delete from public.asset_checklist_templates where asset_id=target_asset;
  if template_ids is not null and array_length(template_ids,1)>0 then
    insert into public.asset_checklist_templates(organization_id,asset_id,checklist_template_id)
    select a.organization_id,target_asset,t.id from (select distinct unnest(template_ids) as id) t(id);
  end if;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(a.organization_id,(select auth.uid()),'asset.checklists_updated','asset',target_asset,jsonb_build_object('template_ids',template_ids));
end$$;
revoke all on function public.set_asset_checklist_templates(uuid,uuid[]) from public;
grant execute on function public.set_asset_checklist_templates(uuid,uuid[]) to authenticated;

create or replace function public.get_asset_checklist_templates(target_asset uuid)
returns table(id uuid,name text)
language sql stable security definer set search_path='' as $$
  select c.id,c.name from public.asset_checklist_templates a
  join public.checklist_templates c on c.id=a.checklist_template_id
  join public.assets ast on ast.id=a.asset_id
  where a.asset_id=target_asset and public.can_access_gym(ast.organization_id,ast.gym_id)
  order by c.name;
$$;
revoke all on function public.get_asset_checklist_templates(uuid) from public;
grant execute on function public.get_asset_checklist_templates(uuid) to authenticated;

-- 3) Reusable snapshot helper: inserts items from every one of the asset's default checklist
--    templates into the given Work Order's snapshot, skipping any item already present (so it is
--    safe to call even when a PM plan's own single checklist_template_id was already snapshotted
--    and happens to overlap with one of the asset's defaults).
create or replace function public.apply_asset_default_checklists(target_work_order uuid,target_asset uuid)
returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;begin
  select * into w from public.work_orders where id=target_work_order;
  if w.id is null then return;end if;
  insert into public.work_order_checklist_snapshots(organization_id,work_order_id,source_item_id,label_key,input_type,is_required,sort_order)
  select w.organization_id,target_work_order,i.id,i.label_key,i.input_type,i.is_required,i.sort_order
  from public.asset_checklist_templates a
  join public.checklist_items i on i.template_id=a.checklist_template_id
  where a.asset_id=target_asset
  on conflict(work_order_id,source_item_id) do nothing;
end$$;
revoke all on function public.apply_asset_default_checklists(uuid,uuid) from public;
grant execute on function public.apply_asset_default_checklists(uuid,uuid) to authenticated;

-- 4) Wire the helper into every Work Order creation path.
create or replace function public.create_work_order_from_request(target_request_id uuid,order_title text,order_description text,order_priority public.request_priority default 'normal') returns uuid language plpgsql security definer set search_path='' as $$
declare r public.work_requests;wo_id uuid;wo_no text;existing_wo uuid;
begin
 select * into r from public.work_requests where id=target_request_id for update;if r.id is null then raise exception 'Maintenance request not found';end if;
 if not public.can_access_gym(r.organization_id,r.gym_id) or not public.has_org_role(r.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 select id into existing_wo from public.work_orders where work_request_id=r.id order by created_at limit 1;
 if existing_wo is not null then raise exception 'A Work Order already exists for this maintenance request. Open it from the Closed section.';end if;
 if r.status='closed' then raise exception 'This maintenance request is closed. Reopen it before creating a Work Order.';end if;
 if r.status='rejected' then raise exception 'This maintenance request was rejected and cannot create a Work Order.';end if;
 if r.status='converted_to_work_order' then raise exception 'This maintenance request was already converted to a Work Order. Open it from the Closed section.';end if;
 if r.asset_id is null then raise exception 'This request is not linked to equipment, so a Work Order cannot be created.';end if;
 wo_no:='WO-'||lpad(nextval('public.work_order_number_seq')::text,7,'0');insert into public.work_orders(organization_id,gym_id,asset_id,work_request_id,work_order_number,title,description,priority,status,created_by) values(r.organization_id,r.gym_id,r.asset_id,r.id,wo_no,trim(order_title),trim(order_description),order_priority,'open',auth.uid()) returning id into wo_id;
 perform public.apply_asset_default_checklists(wo_id,r.asset_id);
 update public.work_requests set status='converted_to_work_order',reviewed_at=now(),reviewed_by=auth.uid() where id=r.id;return wo_id;
end$$;
revoke all on function public.create_work_order_from_request(uuid,text,text,public.request_priority) from public;
grant execute on function public.create_work_order_from_request(uuid,text,text,public.request_priority) to authenticated;

create or replace function public.create_work_order_from_pm(target_plan uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare p public.preventive_maintenance_plans;a public.assets;wo_id uuid;wo_no text;begin
 select * into p from public.preventive_maintenance_plans where id=target_plan for update;
 if p.id is null then raise exception 'Preventive maintenance plan not found';end if;
 if not public.has_org_role(p.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 if not p.is_active then raise exception 'Archived plans cannot generate work orders. Reactivate the plan first.';end if;
 select * into a from public.assets where id=p.asset_id;
 if exists(select 1 from public.work_orders w where w.preventive_plan_id=p.id and w.status not in ('completed','cancelled')) then raise exception 'An open Work Order already exists for this plan. Complete or cancel it before generating another one.';end if;
 wo_no:='WO-'||lpad(nextval('public.work_order_number_seq')::text,7,'0');
 insert into public.work_orders(organization_id,gym_id,asset_id,work_order_number,title,description,priority,status,created_by,preventive_plan_id,checklist_template_id)
 values(p.organization_id,a.gym_id,p.asset_id,wo_no,'Preventive: '||p.name,coalesce(p.description,'Scheduled preventive maintenance'),'normal','open',auth.uid(),p.id,p.checklist_template_id)
 returning id into wo_id;
 if p.checklist_template_id is not null then
   insert into public.work_order_checklist_snapshots(organization_id,work_order_id,source_item_id,label_key,input_type,is_required,sort_order)
   select p.organization_id,wo_id,i.id,i.label_key,i.input_type,i.is_required,i.sort_order from public.checklist_items i where i.template_id=p.checklist_template_id;
 end if;
 perform public.apply_asset_default_checklists(wo_id,p.asset_id);
 update public.preventive_maintenance_plans set last_generated_at=now() where id=p.id;
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(p.organization_id,auth.uid(),'preventive_plan.manual_generation','work_order',wo_id,jsonb_build_object('plan_id',p.id));
 return wo_id;
end$$;
revoke all on function public.create_work_order_from_pm(uuid) from public;grant execute on function public.create_work_order_from_pm(uuid) to authenticated;

create or replace function public.generate_due_pm_work_orders() returns integer language plpgsql security definer set search_path='' as $$
declare p record;count_created integer:=0;wo uuid;wo_no text;begin
 for p in select pm.*,a.gym_id,a.name asset_name from public.preventive_maintenance_plans pm join public.assets a on a.id=pm.asset_id where pm.is_active and pm.next_due_at<=now() and not exists(select 1 from public.work_orders w where w.preventive_plan_id=pm.id and w.status not in ('completed','cancelled')) for update of pm loop
   wo_no:='WO-'||lpad(nextval('public.work_order_number_seq')::text,7,'0');
   insert into public.work_orders(organization_id,gym_id,asset_id,work_order_number,title,description,priority,status,created_by,preventive_plan_id,checklist_template_id) values(p.organization_id,p.gym_id,p.asset_id,wo_no,'Preventive: '||p.name,coalesce(p.description,'Scheduled preventive maintenance'),'normal','open',auth.uid(),p.id,p.checklist_template_id) returning id into wo;
   if p.checklist_template_id is not null then
     insert into public.work_order_checklist_snapshots(organization_id,work_order_id,source_item_id,label_key,input_type,is_required,sort_order)
     select p.organization_id,wo,i.id,i.label_key,i.input_type,i.is_required,i.sort_order from public.checklist_items i where i.template_id=p.checklist_template_id;
   end if;
   perform public.apply_asset_default_checklists(wo,p.asset_id);
   update public.preventive_maintenance_plans set last_generated_at=now() where id=p.id;
   count_created:=count_created+1;
 end loop;
 return count_created;
end$$;
grant execute on function public.generate_due_pm_work_orders() to authenticated;

-- 5) The "required items must be completed" gate in transition_work_order previously only ran
--    when a single checklist_template_id was explicitly set on the Work Order. Drop that guard so
--    it always counts missing required snapshot rows (correct for 0, 1, or several templates'
--    worth of items, since the snapshot table itself has no per-template grouping). This keeps the
--    exact v0.23 signature/body (client_operation_id idempotency guard included) — only the
--    `if w.checklist_template_id is not null then ... end if;` wrapper around the missing-required
--    count is removed.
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
  select count(*) into missing_required from public.work_order_checklist_snapshots i where i.work_order_id=w.id and i.is_required and not exists(select 1 from public.checklist_results r where r.work_order_id=w.id and r.checklist_item_id=i.source_item_id);if missing_required>0 then raise exception 'Complete all required checklist items before closing the work order';end if;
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

notify pgrst,'reload schema';
