-- GymOps v0.21: SLA & Escalations
-- Configurable per-organization response/resolution targets per priority, with sensible defaults
-- matching the roadmap's example table (low 24h/5d, normal 8h/2d, high 2h/8h, urgent 30m/4h).
-- Response is tracked via work_orders.started_at (first 'in_progress' transition, already existed
-- since v0.5), resolution via work_orders.completed_at (already existed) -- no new timestamp
-- columns needed on work_orders. Breach/approaching-threshold notifications extend the existing
-- scan_due_notifications() idempotent scheduled-scan mechanism from v0.17.0.

create table public.sla_policies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  priority public.request_priority not null,
  response_minutes integer not null check(response_minutes>0),
  resolution_minutes integer not null check(resolution_minutes>0 and resolution_minutes>=response_minutes),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organization_id,priority)
);
alter table public.sla_policies enable row level security;
create policy sla_policies_read on public.sla_policies for select to authenticated using(public.is_org_member(organization_id));
-- No direct insert/update/delete grant: policies are written only via upsert_sla_policy() below.

-- 1. Resolves the effective SLA minutes for an organization/priority pair: an explicit
--    sla_policies override if one exists, otherwise the roadmap's hardcoded default example.
create or replace function public.effective_sla_minutes(target_organization uuid,target_priority public.request_priority,out response_minutes integer,out resolution_minutes integer)
language sql stable security definer set search_path='' as $$
 select coalesce(p.response_minutes,case target_priority when 'low' then 1440 when 'normal' then 480 when 'high' then 120 when 'urgent' then 30 end),
        coalesce(p.resolution_minutes,case target_priority when 'low' then 7200 when 'normal' then 2880 when 'high' then 480 when 'urgent' then 240 end)
 from(select 1)z left join public.sla_policies p on p.organization_id=target_organization and p.priority=target_priority;
$$;
revoke all on function public.effective_sla_minutes(uuid,public.request_priority) from public;
grant execute on function public.effective_sla_minutes(uuid,public.request_priority) to authenticated,service_role;

-- 2. Lists all 4 priority tiers for an organization, merging stored overrides with defaults
--    (is_custom distinguishes an explicit override from a fallback default) for the settings UI.
create or replace function public.get_sla_policies(target_organization uuid)
returns table(priority public.request_priority,response_minutes integer,resolution_minutes integer,is_custom boolean)
language plpgsql security definer set search_path='' as $$
declare pr public.request_priority;ov public.sla_policies;eff record;begin
 if not public.is_org_member(target_organization) then raise exception 'Not authorized';end if;
 foreach pr in array array['low','normal','high','urgent']::public.request_priority[] loop
  select * into ov from public.sla_policies where organization_id=target_organization and priority=pr;
  if ov.id is not null then
   priority:=pr;response_minutes:=ov.response_minutes;resolution_minutes:=ov.resolution_minutes;is_custom:=true;
  else
   select * into eff from public.effective_sla_minutes(target_organization,pr);
   priority:=pr;response_minutes:=eff.response_minutes;resolution_minutes:=eff.resolution_minutes;is_custom:=false;
  end if;
  return next;
 end loop;
end$$;
revoke all on function public.get_sla_policies(uuid) from public;
grant execute on function public.get_sla_policies(uuid) to authenticated;

-- 3. Manager-only upsert of an organization's SLA override for one priority tier.
create or replace function public.upsert_sla_policy(target_organization uuid,target_priority public.request_priority,policy_response_minutes integer,policy_resolution_minutes integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare pid uuid;begin
 if not public.has_org_role(target_organization,array['organization_admin','maintenance_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 if policy_response_minutes<=0 or policy_resolution_minutes<=0 then raise exception 'SLA minutes must be positive';end if;
 if policy_resolution_minutes<policy_response_minutes then raise exception 'Resolution target must be at least the response target';end if;
 insert into public.sla_policies(organization_id,priority,response_minutes,resolution_minutes) values(target_organization,target_priority,policy_response_minutes,policy_resolution_minutes)
 on conflict(organization_id,priority) do update set response_minutes=excluded.response_minutes,resolution_minutes=excluded.resolution_minutes,updated_at=now()
 returning id into pid;
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(target_organization,auth.uid(),'sla_policy.updated','sla_policy',pid,jsonb_build_object('priority',target_priority,'response_minutes',policy_response_minutes,'resolution_minutes',policy_resolution_minutes));
 return pid;
end$$;
revoke all on function public.upsert_sla_policy(uuid,public.request_priority,integer,integer) from public;
grant execute on function public.upsert_sla_policy(uuid,public.request_priority,integer,integer) to authenticated;

-- 4. Per-work-order SLA snapshot: deadlines, met-at timestamps, breach flags and elapsed
--    percentages, computed on demand for the work order detail screen. Both deadlines are
--    measured from created_at (ticket creation), matching the roadmap's "response"/"resolution"
--    targets. Cancelled work orders are never considered breached (SLA no longer applies).
create or replace function public.get_work_order_sla(target_work_order uuid)
returns table(priority public.request_priority,response_minutes integer,resolution_minutes integer,response_deadline timestamptz,resolution_deadline timestamptz,responded_at timestamptz,resolved_at timestamptz,response_breached boolean,resolution_breached boolean,response_elapsed_pct numeric,resolution_elapsed_pct numeric)
language plpgsql security definer set search_path='' as $$
declare w public.work_orders;m record;begin
 select * into w from public.work_orders where id=target_work_order;
 if w.id is null then raise exception 'Work order not found';end if;
 if not(public.is_work_order_assignee(w.id) or public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])) then raise exception 'Not authorized';end if;
 select * into m from public.effective_sla_minutes(w.organization_id,w.priority);
 priority:=w.priority;response_minutes:=m.response_minutes;resolution_minutes:=m.resolution_minutes;
 response_deadline:=w.created_at+(m.response_minutes||' minutes')::interval;
 resolution_deadline:=w.created_at+(m.resolution_minutes||' minutes')::interval;
 responded_at:=w.started_at;resolved_at:=w.completed_at;
 response_breached:=w.status<>'cancelled' and coalesce(responded_at,now())>response_deadline;
 resolution_breached:=w.status<>'cancelled' and coalesce(resolved_at,now())>resolution_deadline;
 response_elapsed_pct:=round((extract(epoch from(coalesce(responded_at,now())-w.created_at))/60/m.response_minutes*100)::numeric,1);
 resolution_elapsed_pct:=round((extract(epoch from(coalesce(resolved_at,now())-w.created_at))/60/m.resolution_minutes*100)::numeric,1);
 return next;
end$$;
revoke all on function public.get_work_order_sla(uuid) from public;
grant execute on function public.get_work_order_sla(uuid) to authenticated;

-- 5. Allow two new SLA trigger types on notification_rules: sla_response_risk / sla_resolution_risk.
--    Each rule fires at 75%, 90% elapsed and at breach (100%) of the respective SLA window --
--    three dedupe-distinct occurrences per work order via notification_fire_log, same pattern as
--    the existing work_order_overdue / preventive_due scan loops.
alter table public.notification_rules drop constraint notification_rules_trigger_type_check;
alter table public.notification_rules add constraint notification_rules_trigger_type_check check(trigger_type in ('work_order_assigned','work_order_overdue','maintenance_request_created','work_order_completed','preventive_due','sla_response_risk','sla_resolution_risk'));

-- 6. fire_notification_rule: sla_response_risk / sla_resolution_risk notifications are about a
--    work order, same entity resolution as work_order_assigned/overdue/completed.
create or replace function public.fire_notification_rule(target_rule uuid,target_entity uuid)
returns void language plpgsql security definer set search_path='' as $$
declare rule public.notification_rules;wo public.work_orders;req public.work_requests;plan public.preventive_maintenance_plans;
 recipient uuid;title_text text;body_text text;entity_kind text;entity_org uuid;begin
 select * into rule from public.notification_rules where id=target_rule and is_active;
 if rule.id is null then return;end if;
 if rule.trigger_type in ('work_order_assigned','work_order_overdue','work_order_completed','sla_response_risk','sla_resolution_risk') then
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

-- 7. Extend the scheduled scan with the two new SLA loops. Each active sla_response_risk /
--    sla_resolution_risk rule is checked against every open (not yet responded/resolved,
--    non-cancelled) work order in its organization; for every 75%/90%/100%(breach) mark that has
--    already passed, notification_fire_log(rule_id,entity_id,occurred_at=mark) dedupes so each
--    mark notifies exactly once per work order, mirroring work_order_overdue/preventive_due.
create or replace function public.scan_due_notifications() returns integer language plpgsql security definer set search_path='' as $$
declare rule record;wo record;plan record;count_fired int:=0;inserted boolean;mark timestamptz;begin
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
 for rule in select * from public.notification_rules where trigger_type='sla_response_risk' and is_active loop
  for wo in select w.id,w.created_at,m2.response_minutes from public.work_orders w,lateral public.effective_sla_minutes(w.organization_id,w.priority)m2 where w.organization_id=rule.organization_id and w.started_at is null and w.status not in ('completed','cancelled') loop
   for mark in select unnest(array[wo.created_at+(wo.response_minutes*0.75||' minutes')::interval,wo.created_at+(wo.response_minutes*0.9||' minutes')::interval,wo.created_at+(wo.response_minutes||' minutes')::interval]) loop
    if mark<=now() then
     insert into public.notification_fire_log(rule_id,entity_id,occurred_at) values(rule.id,wo.id,mark) on conflict do nothing;
     get diagnostics inserted=row_count;
     if inserted then perform public.fire_notification_rule(rule.id,wo.id);count_fired:=count_fired+1;end if;
    end if;
   end loop;
  end loop;
 end loop;
 for rule in select * from public.notification_rules where trigger_type='sla_resolution_risk' and is_active loop
  for wo in select w.id,w.created_at,m2.resolution_minutes from public.work_orders w,lateral public.effective_sla_minutes(w.organization_id,w.priority)m2 where w.organization_id=rule.organization_id and w.completed_at is null and w.status not in ('completed','cancelled') loop
   for mark in select unnest(array[wo.created_at+(wo.resolution_minutes*0.75||' minutes')::interval,wo.created_at+(wo.resolution_minutes*0.9||' minutes')::interval,wo.created_at+(wo.resolution_minutes||' minutes')::interval]) loop
    if mark<=now() then
     insert into public.notification_fire_log(rule_id,entity_id,occurred_at) values(rule.id,wo.id,mark) on conflict do nothing;
     get diagnostics inserted=row_count;
     if inserted then perform public.fire_notification_rule(rule.id,wo.id);count_fired:=count_fired+1;end if;
    end if;
   end loop;
  end loop;
 end loop;
 return count_fired;
end$$;
revoke all on function public.scan_due_notifications() from public,anon,authenticated;
grant execute on function public.scan_due_notifications() to service_role;
