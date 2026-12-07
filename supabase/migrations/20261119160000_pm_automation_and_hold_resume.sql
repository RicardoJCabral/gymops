-- GymOps v0.7.3: automatic PM generation and operational hold/resume workflow.
alter table public.preventive_maintenance_plans add column if not exists generate_days_before integer not null default 7 check(generate_days_before between 0 and 90);
alter table public.work_orders add column if not exists hold_reason text;
alter table public.work_orders add column if not exists held_at timestamptz;
alter table public.work_orders add column if not exists resumed_at timestamptz;

create or replace function public.run_preventive_scheduler()
returns integer language plpgsql security definer set search_path='' as $$
declare p record;count_created integer:=0;wo uuid;wo_no text;new_due timestamptz;begin
 for p in select pm.*,a.gym_id from public.preventive_maintenance_plans pm join public.assets a on a.id=pm.asset_id where pm.is_active and pm.next_due_at<=now()+(pm.generate_days_before||' days')::interval and pm.next_due_at<=pm.ends_at and not exists(select 1 from public.work_orders w where w.preventive_plan_id=pm.id and w.status not in ('completed','cancelled')) for update of pm loop
  wo_no:='WO-'||lpad(nextval('public.work_order_number_seq')::text,7,'0');
  insert into public.work_orders(organization_id,gym_id,asset_id,work_order_number,title,description,priority,status,created_by,preventive_plan_id,checklist_template_id,planned_start_at,due_at)
  values(p.organization_id,p.gym_id,p.asset_id,wo_no,'Preventive: '||p.name,coalesce(p.description,'Scheduled preventive maintenance'),'normal','open',coalesce((select m.user_id from public.memberships m where m.organization_id=p.organization_id and m.role='organization_admin' and m.status='active' order by m.id limit 1),(select u.id from auth.users u order by u.created_at limit 1)),p.id,p.checklist_template_id,p.next_due_at,p.next_due_at) returning id into wo;
  new_due:=public.next_pm_due(p.next_due_at,p.recurrence_type);
  update public.preventive_maintenance_plans set last_generated_at=now(),next_due_at=new_due,is_active=(new_due<=ends_at) where id=p.id;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(p.organization_id,null,'preventive_work_order.auto_generated','work_order',wo,jsonb_build_object('plan_id',p.id,'due_at',p.next_due_at,'next_due_at',new_due));
  count_created:=count_created+1;
 end loop;return count_created;
end$$;
revoke all on function public.run_preventive_scheduler() from public;
-- invoked only by the server-side scheduler service role

create or replace function public.transition_work_order(target_work_order uuid,target_status public.work_order_status,notes text default null)
returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;manager boolean;assigned boolean;begin
 select * into w from public.work_orders where id=target_work_order for update;if w.id is null then raise exception 'Work order not found';end if;
 manager:=public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]);assigned:=public.is_work_order_assignee(w.id);if not manager and not assigned then raise exception 'Not authorized';end if;
 if target_status='in_progress' then
  if w.status not in ('assigned','on_hold') then raise exception 'Invalid status transition';end if;
  update public.work_orders set status='in_progress',started_at=coalesce(started_at,now()),resumed_at=case when w.status='on_hold' then now() else resumed_at end,hold_reason=null,updated_at=now() where id=w.id;
 elsif target_status='on_hold' then
  if w.status<>'in_progress' then raise exception 'Only in-progress work can be put on hold';end if;
  if length(trim(coalesce(notes,'')))<5 then raise exception 'Hold reason must contain at least 5 characters';end if;
  update public.work_orders set status='on_hold',hold_reason=trim(notes),held_at=now(),updated_at=now() where id=w.id;
 elsif target_status='completed' then
  if w.status not in ('in_progress','on_hold') then raise exception 'Invalid status transition';end if;
  if length(trim(coalesce(notes,'')))<10 then raise exception 'Resolution notes must contain at least 10 characters';end if;
  update public.work_orders set status='completed',resolution_notes=trim(notes),completed_at=now(),hold_reason=null,updated_at=now() where id=w.id;if w.work_request_id is not null then update public.work_requests set status='closed' where id=w.work_request_id;end if;
 elsif target_status='cancelled' then if not manager or w.status='completed' then raise exception 'Invalid status transition';end if;update public.work_orders set status='cancelled',resolution_notes=nullif(trim(notes),''),updated_at=now() where id=w.id;
 else raise exception 'Unsupported status transition';end if;
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(w.organization_id,auth.uid(),'work_order.status_changed','work_order',w.id,jsonb_build_object('from',w.status,'to',target_status,'notes',notes));
end$$;
