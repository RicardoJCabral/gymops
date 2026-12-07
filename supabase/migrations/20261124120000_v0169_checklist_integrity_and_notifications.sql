-- GymOps v0.16.9: checklist historical integrity, safe checklist deletion, manual PM work order generation,
-- generic notification dispatch (multi-recipient / multi-trigger), and a restored public-QR submission rate limit
-- that was inadvertently dropped by the $-positional rewrite in 20261123181500_v0165_correctness.sql.

-- 1. Immutable per-work-order checklist snapshot. Editing or deleting a checklist template after it has been
--    associated with a Work Order must never change what that Work Order's technician sees or what is required
--    to complete it.
create table public.work_order_checklist_snapshots(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  source_item_id uuid references public.checklist_items(id) on delete set null,
  label_key text not null,
  input_type text not null default 'yes_no' check(input_type in ('yes_no','number','text')),
  is_required boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique(work_order_id,source_item_id)
);
create index wo_checklist_snapshots_wo_idx on public.work_order_checklist_snapshots(work_order_id);
alter table public.work_order_checklist_snapshots enable row level security;
grant select on public.work_order_checklist_snapshots to authenticated;
create policy wo_check_snap_read on public.work_order_checklist_snapshots for select to authenticated using(public.is_org_member(organization_id));

-- Templates/plans may now be safely deleted without orphaning historical/active Work Orders.
alter table public.work_orders drop constraint if exists work_orders_checklist_template_id_fkey;
alter table public.work_orders add constraint work_orders_checklist_template_id_fkey foreign key (checklist_template_id) references public.checklist_templates(id) on delete set null;
alter table public.preventive_maintenance_plans drop constraint if exists preventive_maintenance_plans_checklist_template_id_fkey;
alter table public.preventive_maintenance_plans add constraint preventive_maintenance_plans_checklist_template_id_fkey foreign key (checklist_template_id) references public.checklist_templates(id) on delete set null;

-- Backfill: snapshot the current live checklist for every Work Order that already has one associated,
-- so in-flight/completed Work Orders keep their evidence once the RPCs below switch to reading the snapshot.
insert into public.work_order_checklist_snapshots(organization_id,work_order_id,source_item_id,label_key,input_type,is_required,sort_order)
select w.organization_id,w.id,i.id,i.label_key,i.input_type,i.is_required,i.sort_order
from public.work_orders w join public.checklist_items i on i.template_id=w.checklist_template_id
where w.checklist_template_id is not null
on conflict(work_order_id,source_item_id) do nothing;

-- 2. set_work_order_checklist now snapshots the template at association time and refuses to change the
--    checklist once any inspection answer has been recorded.
create or replace function public.set_work_order_checklist(target_work_order uuid,target_template uuid) returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;t public.checklist_templates;begin
 select * into w from public.work_orders where id=target_work_order for update;
 if w.id is null then raise exception 'Work Order not found';end if;
 if not public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 if w.status in ('completed','cancelled') then raise exception 'Checklist cannot be changed on completed or cancelled work';end if;
 if exists(select 1 from public.checklist_results r where r.work_order_id=w.id) then raise exception 'Checklist cannot be changed after inspection answers have been recorded';end if;
 if target_template is not null then
   select * into t from public.checklist_templates where id=target_template and organization_id=w.organization_id;
   if t.id is null then raise exception 'Checklist not found in this organization';end if;
 end if;
 delete from public.work_order_checklist_snapshots where work_order_id=w.id;
 if target_template is not null then
   insert into public.work_order_checklist_snapshots(organization_id,work_order_id,source_item_id,label_key,input_type,is_required,sort_order)
   select w.organization_id,w.id,i.id,i.label_key,i.input_type,i.is_required,i.sort_order from public.checklist_items i where i.template_id=target_template;
 end if;
 update public.work_orders set checklist_template_id=target_template,updated_at=now() where id=w.id;
end$$;

-- 3. get_work_order_checklist reads the immutable snapshot instead of the live template.
create or replace function public.get_work_order_checklist(target_work_order uuid)
returns table(item_id uuid,label text,input_type text,is_required boolean,sort_order integer,result_value jsonb)
language sql stable security definer set search_path='' as $$
 select s.source_item_id,s.label_key,s.input_type,s.is_required,s.sort_order,r.result_value
 from public.work_orders w join public.work_order_checklist_snapshots s on s.work_order_id=w.id
 left join public.checklist_results r on r.work_order_id=w.id and r.checklist_item_id=s.source_item_id
 where w.id=target_work_order and (public.is_work_order_assignee(w.id) or public.can_access_gym(w.organization_id,w.gym_id)) order by s.sort_order,s.id
$$;

-- 4. complete_checklist_item validates against the Work Order's own locked-in snapshot, not the live template link.
create or replace function public.complete_checklist_item(target_work_order uuid,target_item uuid,value jsonb) returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;begin
 select * into w from public.work_orders where id=target_work_order;
 if w.id is null or not public.is_work_order_assignee(w.id) then raise exception 'Not authorized';end if;
 if not exists(select 1 from public.work_order_checklist_snapshots s where s.work_order_id=w.id and s.source_item_id=target_item) then raise exception 'Checklist item mismatch';end if;
 insert into public.checklist_results(organization_id,work_order_id,checklist_item_id,result_value,completed_by) values(w.organization_id,w.id,target_item,value,auth.uid()) on conflict(work_order_id,checklist_item_id) do update set result_value=excluded.result_value,completed_by=excluded.completed_by,completed_at=now();
end$$;

-- 5. Safe, guarded checklist template deletion (replaces an unguarded client-side table delete).
create or replace function public.delete_checklist_template_safe(target_template uuid) returns void language plpgsql security definer set search_path='' as $$
declare t public.checklist_templates;open_wo_count integer;pm_count integer;begin
 select * into t from public.checklist_templates where id=target_template for update;
 if t.id is null then raise exception 'Checklist not found';end if;
 if not public.has_org_role(t.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 select count(*) into open_wo_count from public.work_orders where checklist_template_id=t.id and status not in ('completed','cancelled');
 if open_wo_count>0 then raise exception 'This checklist is associated with % open work order(s). Remove the association from those work orders before deleting it.',open_wo_count;end if;
 select count(*) into pm_count from public.preventive_maintenance_plans where checklist_template_id=t.id and is_active;
 if pm_count>0 then raise exception 'This checklist is associated with % active preventive maintenance plan(s). Remove the association before deleting it.',pm_count;end if;
 delete from public.checklist_templates where id=t.id;
end$$;
revoke all on function public.delete_checklist_template_safe(uuid) from public;grant execute on function public.delete_checklist_template_safe(uuid) to authenticated;

-- 6. transition_work_order: completion-blocking "required items" check reads the immutable snapshot, and fires
--    work_order_completed notification rules.
create or replace function public.transition_work_order(target_work_order uuid,target_status public.work_order_status,notes text default null)
returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;manager boolean;assigned boolean;missing_required integer;rule record;begin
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

-- 7. Generic notification dispatch: resolves recipients for a rule (specific user, the Work Order's assigned
--    technician(s), or all org members holding the rule's recipient role) against the triggering entity, and
--    writes the notification rows. Reused by every trigger call site below instead of ad-hoc inline inserts.
create or replace function public.fire_notification_rule(target_rule uuid,target_entity uuid)
returns void language plpgsql security definer set search_path='' as $$
declare rule public.notification_rules;wo public.work_orders;req public.work_requests;plan public.preventive_maintenance_plans;
 recipient uuid;title_text text;body_text text;entity_kind text;entity_org uuid;begin
 select * into rule from public.notification_rules where id=target_rule and is_active;
 if rule.id is null then return;end if;
 if rule.trigger_type in ('work_order_assigned','work_order_overdue','work_order_completed') then
   select * into wo from public.work_orders where id=target_entity;
   if wo.id is null or wo.organization_id<>rule.organization_id then return;end if;
   entity_org:=wo.organization_id;entity_kind:='work_order';title_text:=wo.work_order_number;body_text:=coalesce(nullif(rule.notification_text,''),wo.title);
 elsif rule.trigger_type='maintenance_request_created' then
   select * into req from public.work_requests where id=target_entity;
   if req.id is null or req.organization_id<>rule.organization_id then return;end if;
   entity_org:=req.organization_id;entity_kind:='work_request';title_text:=req.request_number;body_text:=coalesce(nullif(rule.notification_text,''),req.description);
 elsif rule.trigger_type='preventive_due' then
   select * into plan from public.preventive_maintenance_plans where id=target_entity;
   if plan.id is null or plan.organization_id<>rule.organization_id then return;end if;
   entity_org:=plan.organization_id;entity_kind:='preventive_maintenance_plan';title_text:=plan.name;body_text:=coalesce(nullif(rule.notification_text,''),plan.name);
 else
   return;
 end if;
 if rule.recipient_user_id is not null then
   insert into public.notifications(organization_id,user_id,title,body,kind,entity_type,entity_id) values(entity_org,rule.recipient_user_id,title_text,body_text,rule.trigger_type,entity_kind,target_entity);
   return;
 end if;
 if rule.recipient_role='technician' and entity_kind='work_order' then
   for recipient in select a.user_id from public.work_order_assignments a where a.work_order_id=wo.id loop
     insert into public.notifications(organization_id,user_id,title,body,kind,entity_type,entity_id) values(entity_org,recipient,title_text,body_text,rule.trigger_type,entity_kind,target_entity);
   end loop;
   return;
 end if;
 for recipient in select m.user_id from public.memberships m where m.organization_id=rule.organization_id and m.status='active' and m.role=rule.recipient_role loop
   insert into public.notifications(organization_id,user_id,title,body,kind,entity_type,entity_id) values(entity_org,recipient,title_text,body_text,rule.trigger_type,entity_kind,target_entity);
 end loop;
end$$;
revoke all on function public.fire_notification_rule(uuid,uuid) from public;grant execute on function public.fire_notification_rule(uuid,uuid) to authenticated;

-- 8. assign_work_order_technician now dispatches through fire_notification_rule instead of an inline insert.
create or replace function public.assign_work_order_technician(target_work_order uuid,target_user uuid)
returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;rule record;begin
  select * into w from public.work_orders where id=target_work_order for update;
  if w.id is null or not public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  if not exists(select 1 from public.memberships m where m.organization_id=w.organization_id and m.user_id=target_user and m.status='active' and m.role='technician') then raise exception 'User is not an active technician in this organization';end if;
  insert into public.work_order_assignments(organization_id,work_order_id,user_id,assigned_by) values(w.organization_id,w.id,target_user,auth.uid()) on conflict do nothing;
  if w.status='open' then update public.work_orders set status='assigned',updated_at=now() where id=w.id;end if;
  for rule in select * from public.notification_rules where organization_id=w.organization_id and trigger_type='work_order_assigned' and is_active and (recipient_user_id=target_user or (recipient_user_id is null and recipient_role='technician'))
  loop
    perform public.fire_notification_rule(rule.id,w.id);
  end loop;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(w.organization_id,auth.uid(),'work_order.assigned','work_order',w.id,jsonb_build_object('technician_id',target_user));
end $$;

-- 9. Public QR submission: restore the 30-per-hour rate limit dropped by the 20261123181500 rewrite, and fire
--    maintenance_request_created notification rules for the new request.
create or replace function public.submit_public_maintenance_request_v2(public_token text,request_description text,request_category public.request_category,request_priority public.request_priority,requester_name text default null,requester_email text default null)
returns text language plpgsql security definer set search_path='' as $$
declare qr record;request_no text;clean_email text:=nullif(lower(trim(coalesce($6,''))),'');recent_count integer;wr_id uuid;rule record;begin
 if coalesce(length(trim($2)),0) not between 10 and 2000 then raise exception 'Description must contain 10 to 2000 characters';end if;
 if clean_email is not null and clean_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then raise exception 'Invalid email address';end if;
 select q.organization_id,a.gym_id,q.asset_id into qr from public.asset_qr_codes q join public.assets a on a.id=q.asset_id where q.public_token_hash=encode(extensions.digest($1,'sha256'),'hex') and q.status='active' and a.archived_at is null limit 1;
 if qr.organization_id is null then raise exception 'Invalid or inactive QR code';end if;
 select count(*) into recent_count from public.work_requests w where w.asset_id=qr.asset_id and w.source='public_qr' and w.created_at>now()-interval '1 hour';
 if recent_count>=30 then raise exception 'Submission limit reached. Try again later';end if;
 request_no:='WR-'||lpad(nextval('public.work_request_number_seq')::text,7,'0');
 insert into public.work_requests(organization_id,gym_id,asset_id,request_number,description,category,priority,status,requester_name,requester_email,source) values(qr.organization_id,qr.gym_id,qr.asset_id,request_no,trim($2),$3,$4,'new',nullif(trim(coalesce($5,'')),''),clean_email,'public_qr') returning id into wr_id;
 for rule in select * from public.notification_rules where organization_id=qr.organization_id and trigger_type='maintenance_request_created' and is_active loop
   perform public.fire_notification_rule(rule.id,wr_id);
 end loop;
 return request_no;
end$$;
revoke all on function public.submit_public_maintenance_request_v2(text,text,public.request_category,public.request_priority,text,text) from public;
grant execute on function public.submit_public_maintenance_request_v2(text,text,public.request_category,public.request_priority,text,text) to anon,authenticated;

-- 10. Manual preventive Work Order generation ("Generate work order now"), reusing the same checklist snapshot logic
--     as the scheduled generator, guarded against duplicate open Work Orders for the same plan.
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
 update public.preventive_maintenance_plans set last_generated_at=now() where id=p.id;
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(p.organization_id,auth.uid(),'preventive_plan.manual_generation','work_order',wo_id,jsonb_build_object('plan_id',p.id));
 return wo_id;
end$$;
revoke all on function public.create_work_order_from_pm(uuid) from public;grant execute on function public.create_work_order_from_pm(uuid) to authenticated;

-- 11. The scheduled generator must also populate the checklist snapshot (previously only set the live template link).
create or replace function public.generate_due_pm_work_orders() returns integer language plpgsql security definer set search_path='' as $$
declare p record;count_created integer:=0;wo uuid;wo_no text;begin
 for p in select pm.*,a.gym_id,a.name asset_name from public.preventive_maintenance_plans pm join public.assets a on a.id=pm.asset_id where pm.is_active and pm.next_due_at<=now() and not exists(select 1 from public.work_orders w where w.preventive_plan_id=pm.id and w.status not in ('completed','cancelled')) for update of pm loop
   wo_no:='WO-'||lpad(nextval('public.work_order_number_seq')::text,7,'0');
   insert into public.work_orders(organization_id,gym_id,asset_id,work_order_number,title,description,priority,status,created_by,preventive_plan_id,checklist_template_id) values(p.organization_id,p.gym_id,p.asset_id,wo_no,'Preventive: '||p.name,coalesce(p.description,'Scheduled preventive maintenance'),'normal','open',auth.uid(),p.id,p.checklist_template_id) returning id into wo;
   if p.checklist_template_id is not null then
     insert into public.work_order_checklist_snapshots(organization_id,work_order_id,source_item_id,label_key,input_type,is_required,sort_order)
     select p.organization_id,wo,i.id,i.label_key,i.input_type,i.is_required,i.sort_order from public.checklist_items i where i.template_id=p.checklist_template_id;
   end if;
   update public.preventive_maintenance_plans set last_generated_at=now() where id=p.id;
   count_created:=count_created+1;
 end loop;
 return count_created;
end$$;
grant execute on function public.generate_due_pm_work_orders() to authenticated;

-- 12. save_notification_rule gains an optional specific-recipient-user parameter so a rule can target one person
--     directly instead of an entire role (schema column recipient_user_id already existed but had no write path).
drop function if exists public.save_notification_rule(uuid,uuid,text,text,text,public.membership_role,boolean);
create or replace function public.save_notification_rule(target_id uuid,rule_organization uuid,rule_name text,rule_text text,rule_trigger text,rule_recipient public.membership_role,rule_active boolean,rule_recipient_user uuid default null) returns uuid language plpgsql security definer set search_path='' as $$declare rid uuid;begin
 if not public.has_org_role(rule_organization,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 if length(trim(rule_name))<3 or length(trim(rule_text))<3 then raise exception 'Name and notification text require at least 3 characters';end if;
 if rule_trigger not in ('work_order_assigned','work_order_overdue','maintenance_request_created','work_order_completed','preventive_due') then raise exception 'Invalid notification trigger';end if;
 if rule_recipient_user is not null and not exists(select 1 from public.memberships m where m.organization_id=rule_organization and m.user_id=rule_recipient_user and m.status='active') then raise exception 'Selected recipient is not an active member of this organization';end if;
 if target_id is null then insert into public.notification_rules(organization_id,name,notification_text,trigger_type,recipient_role,recipient_user_id,is_active,advance_minutes,created_by) values(rule_organization,trim(rule_name),trim(rule_text),rule_trigger,rule_recipient,rule_recipient_user,rule_active,0,auth.uid()) returning id into rid;
 else update public.notification_rules set name=trim(rule_name),notification_text=trim(rule_text),trigger_type=rule_trigger,recipient_role=rule_recipient,recipient_user_id=rule_recipient_user,is_active=rule_active,updated_at=now() where id=target_id and organization_id=rule_organization returning id into rid;if rid is null then raise exception 'Notification rule not found';end if;end if;return rid;
end$$;
revoke all on function public.save_notification_rule(uuid,uuid,text,text,text,public.membership_role,boolean,uuid) from public;grant execute on function public.save_notification_rule(uuid,uuid,text,text,text,public.membership_role,boolean,uuid) to authenticated;

notify pgrst,'reload schema';
