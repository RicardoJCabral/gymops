-- v0.17.0: carries over the two items explicitly deferred from v0.16 acceptance:
-- 1) time-based notification triggers (work_order_overdue, preventive_due) via a scheduled scan RPC
-- 2) preventive maintenance plan editing (name/recurrence/dates)

-- 1. Idempotency log for scheduled (time-based) notification firing. Event-driven triggers
--    (work_order_assigned/completed, maintenance_request_created) fire inline at the moment the
--    event happens and need no dedupe. Time-based triggers are evaluated repeatedly by a daily
--    scan, so we record (rule, entity, occurrence) to guarantee each distinct due/overdue
--    occurrence is only ever notified once per rule, while still firing again for a new
--    occurrence (e.g. a recurring PM plan's next cycle, or a work order whose due date changes).
create table public.notification_fire_log(
  rule_id uuid not null references public.notification_rules(id) on delete cascade,
  entity_id uuid not null,
  occurred_at timestamptz not null,
  fired_at timestamptz not null default now(),
  primary key(rule_id,entity_id,occurred_at)
);
alter table public.notification_fire_log enable row level security;
revoke all on public.notification_fire_log from public,anon,authenticated;

-- 2. Scheduled scan: evaluates every active work_order_overdue / preventive_due rule against the
--    current state of work orders / PM plans in the rule's organization, and fires
--    fire_notification_rule exactly once per (rule, entity, occurrence). Server-only, mirrors the
--    run_preventive_scheduler() convention (service_role-only execution via a cron-invoked Edge
--    Function).
create or replace function public.scan_due_notifications() returns integer language plpgsql security definer set search_path='' as $$
declare rule record;wo record;plan record;count_fired int:=0;inserted boolean;begin
 for rule in select * from public.notification_rules where trigger_type='work_order_overdue' and is_active loop
  for wo in select w.id,w.due_at from public.work_orders w where w.organization_id=rule.organization_id and w.due_at is not null and w.due_at<now() and w.status not in ('completed','cancelled') loop
   insert into public.notification_fire_log(rule_id,entity_id,occurred_at) values(rule.id,wo.id,wo.due_at) on conflict do nothing;
   get diagnostics inserted=row_count;
   if inserted then perform public.fire_notification_rule(rule.id,wo.id);count_fired:=count_fired+1;end if;
  end loop;
 end loop;
 for rule in select * from public.notification_rules where trigger_type='preventive_due' and is_active loop
  for plan in select p.id,p.next_due_at from public.preventive_maintenance_plans p where p.organization_id=rule.organization_id and p.is_active and p.next_due_at<=now()+(p.generate_days_before||' days')::interval and (p.ends_at is null or p.next_due_at<=p.ends_at) loop
   insert into public.notification_fire_log(rule_id,entity_id,occurred_at) values(rule.id,plan.id,plan.next_due_at) on conflict do nothing;
   get diagnostics inserted=row_count;
   if inserted then perform public.fire_notification_rule(rule.id,plan.id);count_fired:=count_fired+1;end if;
  end loop;
 end loop;
 return count_fired;
end$$;
revoke all on function public.scan_due_notifications() from public,anon,authenticated;
grant execute on function public.scan_due_notifications() to service_role;

-- 3. Preventive maintenance plan editing: name/description/recurrence/next due date/end date/
--    advance-notice window. Asset reassignment and checklist template reassignment are
--    intentionally out of scope here (match the "edit plan name/recurrence/dates" roadmap item).
create or replace function public.update_pm_plan(target_plan uuid,plan_name text,plan_description text,recurrence public.pm_recurrence,plan_next_due timestamptz,plan_end timestamptz,days_before integer default 7)
returns void language plpgsql security definer set search_path='' as $$
declare p public.preventive_maintenance_plans;begin
 if days_before<0 or days_before>90 then raise exception 'Generate days before must be between 0 and 90';end if;
 if trim(plan_name)='' then raise exception 'Plan name is required';end if;
 select * into p from public.preventive_maintenance_plans where id=target_plan;
 if p.id is null then raise exception 'Plan not found';end if;
 if not public.has_org_role(p.organization_id,array['organization_admin','maintenance_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 if plan_end<=plan_next_due then raise exception 'Plan end date must be after the next due date';end if;
 update public.preventive_maintenance_plans set name=trim(plan_name),description=nullif(trim(coalesce(plan_description,'')),''),recurrence_type=recurrence,next_due_at=plan_next_due,ends_at=plan_end,generate_days_before=days_before where id=target_plan;
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(p.organization_id,auth.uid(),'preventive_plan.updated','preventive_maintenance_plan',target_plan,jsonb_build_object('name',plan_name,'recurrence',recurrence,'next_due_at',plan_next_due,'ends_at',plan_end,'generate_days_before',days_before));
end$$;
revoke all on function public.update_pm_plan(uuid,text,text,public.pm_recurrence,timestamptz,timestamptz,integer) from public;
grant execute on function public.update_pm_plan(uuid,text,text,public.pm_recurrence,timestamptz,timestamptz,integer) to authenticated;

notify pgrst,'reload schema';
