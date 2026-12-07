-- GymOps v0.25 Automation Engine
--
-- Configurable trigger/condition/action automation, per roadmap examples:
--   IF 3 corrective WOs within 30 days THEN notify Maintenance Manager, flag equipment for review
--   IF PM overdue > 7 days THEN escalate to Gym Manager
--   IF maintenance cost exceeds configured % of replacement value THEN flag equipment for replacement review
--
-- Design: automation_rules (rule definition: trigger/condition/action/enabled state),
-- automation_executions (combined idempotency log + execution history + failure/retry state,
-- mirroring the notification_fire_log pattern from v0.17/v0.21), scan_automation_rules()
-- (service_role-only scheduled scan RPC, mirrors scan_due_notifications), and a new
-- run-automation-scanner Edge Function (mirrors run-notification-scheduler).

-- 1) Equipment fields needed by the "flag for review"/"flag for replacement review" actions and
--    by the cost-vs-replacement-value trigger condition.
alter table public.assets add column if not exists replacement_value numeric(12,2) check (replacement_value is null or replacement_value >= 0);
alter table public.assets add column if not exists flagged_for_review boolean not null default false;
alter table public.assets add column if not exists flagged_reason text;
alter table public.assets add column if not exists flagged_at timestamptz;

-- 2) Rule definition.
create table public.automation_rules(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  name text not null,
  trigger_type text not null check (trigger_type in ('corrective_frequency','pm_overdue','cost_replacement_ratio')),
  threshold_count integer check (threshold_count is null or threshold_count between 1 and 50),
  window_days integer check (window_days is null or window_days between 1 and 365),
  threshold_days integer check (threshold_days is null or threshold_days between 1 and 365),
  threshold_percent numeric check (threshold_percent is null or threshold_percent between 1 and 1000),
  recipient_role public.membership_role not null default 'maintenance_manager',
  flag_equipment boolean not null default false,
  is_active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.automation_rules enable row level security;
revoke all on public.automation_rules from public,anon;
grant select,insert,update,delete on public.automation_rules to authenticated;
create policy automation_rules_read on public.automation_rules for select to authenticated using (public.is_org_member(organization_id));
create policy automation_rules_manage on public.automation_rules for all to authenticated
  using (public.has_org_role(organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]))
  with check (public.has_org_role(organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]));

-- 3) Execution history. Doubles as the idempotency guard: a (rule_id,entity_id,occurred_at) row is
--    upserted as 'pending' before the action runs, then flipped to 'success' or 'failed'. A later
--    scan only re-attempts rows still in 'pending'/'failed' (failure/retry state), and never
--    re-fires a row already 'success' for the same underlying occurrence.
create table public.automation_executions(
  id uuid primary key default gen_random_uuid(),
  rule_id uuid not null references public.automation_rules(id) on delete cascade,
  organization_id uuid not null references public.organizations(id),
  entity_type text not null check (entity_type in ('asset','preventive_maintenance_plan')),
  entity_id uuid not null,
  occurred_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','success','failed')),
  action_summary text,
  error_message text,
  retry_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (rule_id,entity_id,occurred_at)
);
alter table public.automation_executions enable row level security;
revoke all on public.automation_executions from public,anon,authenticated;
grant select on public.automation_executions to authenticated;
create policy automation_executions_read on public.automation_executions for select to authenticated
  using (public.has_org_role(organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]));

-- 4) Rule CRUD, validated per-trigger-type so the UI cannot save an incoherent rule.
create or replace function public.save_automation_rule(
  target_id uuid,
  rule_organization uuid,
  rule_name text,
  rule_trigger text,
  rule_threshold_count integer,
  rule_window_days integer,
  rule_threshold_days integer,
  rule_threshold_percent numeric,
  rule_recipient public.membership_role,
  rule_flag_equipment boolean,
  rule_active boolean
) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid;begin
  if not public.has_org_role(rule_organization,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  if trim(coalesce(rule_name,''))='' then raise exception 'Rule name is required';end if;
  if rule_trigger not in ('corrective_frequency','pm_overdue','cost_replacement_ratio') then raise exception 'Invalid trigger type';end if;
  if rule_trigger='corrective_frequency' then
    if rule_threshold_count is null or rule_threshold_count<1 or rule_threshold_count>50 then raise exception 'Corrective work order count must be between 1 and 50';end if;
    if rule_window_days is null or rule_window_days<1 or rule_window_days>365 then raise exception 'Window (days) must be between 1 and 365';end if;
  elsif rule_trigger='pm_overdue' then
    if rule_threshold_days is null or rule_threshold_days<1 or rule_threshold_days>365 then raise exception 'Overdue days must be between 1 and 365';end if;
  elsif rule_trigger='cost_replacement_ratio' then
    if rule_threshold_percent is null or rule_threshold_percent<1 or rule_threshold_percent>1000 then raise exception 'Cost percentage must be between 1 and 1000';end if;
    if rule_window_days is not null and (rule_window_days<1 or rule_window_days>365) then raise exception 'Window (days) must be between 1 and 365';end if;
  end if;
  if target_id is null then
    insert into public.automation_rules(organization_id,name,trigger_type,threshold_count,window_days,threshold_days,threshold_percent,recipient_role,flag_equipment,is_active,created_by)
    values(rule_organization,trim(rule_name),rule_trigger,rule_threshold_count,rule_window_days,rule_threshold_days,rule_threshold_percent,rule_recipient,rule_flag_equipment,rule_active,(select auth.uid()))
    returning id into rid;
    insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(rule_organization,(select auth.uid()),'automation_rule.created','automation_rule',rid,jsonb_build_object('name',rule_name,'trigger_type',rule_trigger));
  else
    update public.automation_rules set name=trim(rule_name),trigger_type=rule_trigger,threshold_count=rule_threshold_count,window_days=rule_window_days,threshold_days=rule_threshold_days,threshold_percent=rule_threshold_percent,recipient_role=rule_recipient,flag_equipment=rule_flag_equipment,is_active=rule_active,updated_at=now()
    where id=target_id and organization_id=rule_organization returning id into rid;
    if rid is null then raise exception 'Automation rule not found';end if;
    insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(rule_organization,(select auth.uid()),'automation_rule.updated','automation_rule',rid,jsonb_build_object('name',rule_name,'trigger_type',rule_trigger));
  end if;
  return rid;
end$$;
revoke all on function public.save_automation_rule(uuid,uuid,text,text,integer,integer,integer,numeric,public.membership_role,boolean,boolean) from public;
grant execute on function public.save_automation_rule(uuid,uuid,text,text,integer,integer,integer,numeric,public.membership_role,boolean,boolean) to authenticated;

-- 5) Manager action to clear a "flagged for review"/"flagged for replacement review" state once
--    addressed, with an audit trail.
create or replace function public.clear_equipment_flag(target_asset uuid) returns void language plpgsql security definer set search_path='' as $$
declare a public.assets;begin
  select * into a from public.assets where id=target_asset;
  if a.id is null then raise exception 'Equipment not found';end if;
  if not public.has_org_role(a.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  update public.assets set flagged_for_review=false,flagged_reason=null,flagged_at=null where id=target_asset;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(a.organization_id,(select auth.uid()),'asset.flag_cleared','asset',target_asset,jsonb_build_object('previous_reason',a.flagged_reason));
end$$;
revoke all on function public.clear_equipment_flag(uuid) from public;
grant execute on function public.clear_equipment_flag(uuid) to authenticated;

-- 6) Scheduled scan: evaluates every active automation rule against current operational data and
--    fires its action exactly once per (rule, entity, occurrence), with per-entity failure
--    isolation (one bad row cannot abort the whole scan) and retry on the next scan if it failed.
create or replace function public.scan_automation_rules() returns integer language plpgsql security definer set search_path='' as $$
declare rule record;match record;recipient uuid;occ timestamptz;existing_status text;summary text;count_fired integer:=0;begin

  -- corrective_frequency: notify + optionally flag equipment when an asset accumulates
  -- threshold_count-or-more corrective (non-preventive-origin) work orders within window_days.
  for rule in select * from public.automation_rules where is_active and trigger_type='corrective_frequency' loop
    for match in
      select a.id as asset_id,a.name as asset_name,count(w.id) as wo_count,max(w.created_at) as occ
      from public.assets a join public.work_orders w on w.asset_id=a.id and w.preventive_plan_id is null
      where a.organization_id=rule.organization_id and a.archived_at is null and w.created_at>=now()-make_interval(days=>rule.window_days)
      group by a.id,a.name having count(w.id)>=rule.threshold_count
    loop
      occ:=match.occ;
      select status into existing_status from public.automation_executions where rule_id=rule.id and entity_id=match.asset_id and occurred_at=occ;
      if existing_status is distinct from 'success' then
        if existing_status is null then
          insert into public.automation_executions(rule_id,organization_id,entity_type,entity_id,occurred_at,status) values(rule.id,rule.organization_id,'asset',match.asset_id,occ,'pending');
        end if;
        begin
          summary:=match.wo_count||' corrective work order(s) in the last '||rule.window_days||' day(s)';
          if rule.flag_equipment then update public.assets set flagged_for_review=true,flagged_reason=summary,flagged_at=now() where id=match.asset_id;end if;
          for recipient in select m.user_id from public.memberships m where m.organization_id=rule.organization_id and m.status='active' and m.role=rule.recipient_role loop
            insert into public.notifications(organization_id,user_id,title,body,kind,entity_type,entity_id) values(rule.organization_id,recipient,match.asset_name,rule.name||': '||summary,'automation','asset',match.asset_id);
          end loop;
          update public.automation_executions set status='success',action_summary=summary,updated_at=now() where rule_id=rule.id and entity_id=match.asset_id and occurred_at=occ;
          count_fired:=count_fired+1;
        exception when others then
          update public.automation_executions set status='failed',error_message=sqlerrm,retry_count=retry_count+1,updated_at=now() where rule_id=rule.id and entity_id=match.asset_id and occurred_at=occ;
        end;
      end if;
    end loop;
  end loop;

  -- pm_overdue: escalate (notify) when a preventive maintenance plan is overdue by more than
  -- threshold_days.
  for rule in select * from public.automation_rules where is_active and trigger_type='pm_overdue' loop
    for match in
      select p.id as plan_id,p.name as plan_name,p.asset_id,p.next_due_at as occ,greatest(0,current_date-p.next_due_at::date) as overdue_days
      from public.preventive_maintenance_plans p
      where p.organization_id=rule.organization_id and p.is_active and p.next_due_at<now() and greatest(0,current_date-p.next_due_at::date)>=rule.threshold_days
    loop
      occ:=match.occ;
      select status into existing_status from public.automation_executions where rule_id=rule.id and entity_id=match.plan_id and occurred_at=occ;
      if existing_status is distinct from 'success' then
        if existing_status is null then
          insert into public.automation_executions(rule_id,organization_id,entity_type,entity_id,occurred_at,status) values(rule.id,rule.organization_id,'preventive_maintenance_plan',match.plan_id,occ,'pending');
        end if;
        begin
          summary:='Preventive maintenance overdue by '||match.overdue_days||' day(s)';
          if rule.flag_equipment and match.asset_id is not null then update public.assets set flagged_for_review=true,flagged_reason=summary,flagged_at=now() where id=match.asset_id;end if;
          for recipient in select m.user_id from public.memberships m where m.organization_id=rule.organization_id and m.status='active' and m.role=rule.recipient_role loop
            insert into public.notifications(organization_id,user_id,title,body,kind,entity_type,entity_id) values(rule.organization_id,recipient,match.plan_name,rule.name||': '||summary,'automation','preventive_maintenance_plan',match.plan_id);
          end loop;
          update public.automation_executions set status='success',action_summary=summary,updated_at=now() where rule_id=rule.id and entity_id=match.plan_id and occurred_at=occ;
          count_fired:=count_fired+1;
        exception when others then
          update public.automation_executions set status='failed',error_message=sqlerrm,retry_count=retry_count+1,updated_at=now() where rule_id=rule.id and entity_id=match.plan_id and occurred_at=occ;
        end;
      end if;
    end loop;
  end loop;

  -- cost_replacement_ratio: flag equipment for replacement review when accumulated maintenance
  -- cost (within window_days, or lifetime when window_days is null) reaches threshold_percent of
  -- the asset's configured replacement value. Assets without a replacement value are skipped.
  for rule in select * from public.automation_rules where is_active and trigger_type='cost_replacement_ratio' loop
    for match in
      select a.id as asset_id,a.name as asset_name,a.replacement_value,sum(c.amount) as total_cost,max(c.created_at) as occ
      from public.assets a join public.work_orders w on w.asset_id=a.id join public.work_order_costs c on c.work_order_id=w.id
      where a.organization_id=rule.organization_id and a.archived_at is null and a.replacement_value is not null and a.replacement_value>0
        and (rule.window_days is null or c.created_at>=now()-make_interval(days=>rule.window_days))
      group by a.id,a.name,a.replacement_value having sum(c.amount)>=a.replacement_value*(rule.threshold_percent/100.0)
    loop
      occ:=match.occ;
      select status into existing_status from public.automation_executions where rule_id=rule.id and entity_id=match.asset_id and occurred_at=occ;
      if existing_status is distinct from 'success' then
        if existing_status is null then
          insert into public.automation_executions(rule_id,organization_id,entity_type,entity_id,occurred_at,status) values(rule.id,rule.organization_id,'asset',match.asset_id,occ,'pending');
        end if;
        begin
          summary:='Maintenance cost '||round(match.total_cost::numeric,2)||' reached '||round(((match.total_cost/match.replacement_value)*100)::numeric,1)||'% of replacement value';
          if rule.flag_equipment then update public.assets set flagged_for_review=true,flagged_reason=summary,flagged_at=now() where id=match.asset_id;end if;
          for recipient in select m.user_id from public.memberships m where m.organization_id=rule.organization_id and m.status='active' and m.role=rule.recipient_role loop
            insert into public.notifications(organization_id,user_id,title,body,kind,entity_type,entity_id) values(rule.organization_id,recipient,match.asset_name,rule.name||': '||summary,'automation','asset',match.asset_id);
          end loop;
          update public.automation_executions set status='success',action_summary=summary,updated_at=now() where rule_id=rule.id and entity_id=match.asset_id and occurred_at=occ;
          count_fired:=count_fired+1;
        exception when others then
          update public.automation_executions set status='failed',error_message=sqlerrm,retry_count=retry_count+1,updated_at=now() where rule_id=rule.id and entity_id=match.asset_id and occurred_at=occ;
        end;
      end if;
    end loop;
  end loop;

  return count_fired;
end$$;
revoke all on function public.scan_automation_rules() from public,anon,authenticated;
grant execute on function public.scan_automation_rules() to service_role;

-- 7) get_asset_detail gains the new flag/replacement-value fields. Return type is changing (new
--    output columns), which `create or replace function` cannot do for a RETURNS TABLE function,
--    so drop first.
drop function if exists public.get_asset_detail(uuid);
create function public.get_asset_detail(target_asset uuid)
returns table(
  id uuid,
  asset_code text,
  name text,
  category text,
  manufacturer text,
  model text,
  serial_number text,
  operational_status text,
  description text,
  gym_id uuid,
  area_id uuid,
  archived_at timestamptz,
  gyms jsonb,
  areas jsonb,
  replacement_value numeric,
  flagged_for_review boolean,
  flagged_reason text,
  flagged_at timestamptz
)
language sql
stable
security definer
set search_path=''
as $$
  select
    a.id,
    a.asset_code,
    a.name,
    a.category,
    a.manufacturer,
    a.model,
    a.serial_number,
    a.operational_status::text,
    a.description,
    a.gym_id,
    a.area_id,
    a.archived_at,
    jsonb_build_object('name', g.name),
    case when ar.id is null then null else jsonb_build_object('name', ar.name) end,
    a.replacement_value,
    a.flagged_for_review,
    a.flagged_reason,
    a.flagged_at
  from public.assets a
  join public.gyms g on g.id = a.gym_id
  left join public.areas ar on ar.id = a.area_id
  where a.id = target_asset
    and public.can_access_gym(a.organization_id, a.gym_id);
$$;
revoke all on function public.get_asset_detail(uuid) from public;
grant execute on function public.get_asset_detail(uuid) to authenticated;

notify pgrst,'reload schema';
