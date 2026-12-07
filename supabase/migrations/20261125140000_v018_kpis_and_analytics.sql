-- GymOps v0.18: Management KPIs & Analytics
-- Manager dashboard KPIs (clickable, navigating to filtered records client-side) plus a
-- cost-ranking list. All calculations are scoped to gyms/orgs the caller can access and
-- restricted to management roles, matching the existing public.get_gym_cost_reports() pattern.

create or replace function public.get_dashboard_kpis(window_days integer default 30)
returns table(
  active_equipment integer,
  out_of_service_equipment integer,
  open_requests integer,
  active_work_orders integer,
  overdue_work_orders integer,
  maintenance_cost_total numeric,
  preventive_compliance_pct numeric,
  mttr_hours numeric,
  downtime_hours numeric
)
language sql stable security definer set search_path='' as $$
with equipment as (
  select
    count(*) filter (where a.operational_status='operational')::integer as active_equipment,
    count(*) filter (where a.operational_status in ('faulty','under_maintenance','out_of_service'))::integer as out_of_service_equipment
  from public.assets a
  where a.archived_at is null
    and public.can_access_gym(a.organization_id,a.gym_id)
    and public.has_org_role(a.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])
),
requests as (
  select count(*)::integer as open_requests
  from public.work_requests r
  where r.status not in ('closed','rejected')
    and public.can_access_gym(r.organization_id,r.gym_id)
    and public.has_org_role(r.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])
),
orders as (
  select
    count(*) filter (where w.status not in ('completed','cancelled'))::integer as active_work_orders,
    count(*) filter (where w.status not in ('completed','cancelled') and w.due_at is not null and w.due_at<now())::integer as overdue_work_orders
  from public.work_orders w
  where public.can_access_gym(w.organization_id,w.gym_id)
    and public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])
),
cost as (
  select coalesce(sum(c.amount),0) as maintenance_cost_total
  from public.work_order_costs c
  join public.work_orders w on w.id=c.work_order_id
  where c.created_at>=now()-(window_days||' days')::interval
    and public.can_access_gym(w.organization_id,w.gym_id)
    and public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])
),
mttr as (
  select coalesce(round(avg(extract(epoch from (w.completed_at-w.started_at))/3600)::numeric,1),0) as mttr_hours
  from public.work_orders w
  where w.preventive_plan_id is null and w.status='completed'
    and w.started_at is not null and w.completed_at is not null
    and w.completed_at>=now()-(window_days||' days')::interval
    and public.can_access_gym(w.organization_id,w.gym_id)
    and public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])
),
pm_scheduled as (
  select w.status,w.due_at,w.completed_at
  from public.work_orders w
  where w.preventive_plan_id is not null and w.due_at is not null
    and w.due_at between now()-(window_days||' days')::interval and now()
    and public.can_access_gym(w.organization_id,w.gym_id)
    and public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])
),
pm_compliance as (
  select case when count(*)=0 then null else round(100.0*count(*) filter(where status='completed' and completed_at<=due_at)/count(*),1) end as preventive_compliance_pct
  from pm_scheduled
),
status_events as (
  select al.entity_id as asset_id, al.created_at as changed_at, (al.changes->>'to_status') as to_status,
    lead(al.created_at) over (partition by al.entity_id order by al.created_at) as next_changed_at
  from public.audit_logs al
  join public.assets a on a.id=al.entity_id
  where al.action='asset.status_changed'
    and public.can_access_gym(a.organization_id,a.gym_id)
    and public.has_org_role(a.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])
),
downtime_periods as (
  select greatest(changed_at, now()-(window_days||' days')::interval) as period_start,
         least(coalesce(next_changed_at, now()), now()) as period_end
  from status_events
  where to_status in ('faulty','under_maintenance','out_of_service')
),
downtime as (
  select coalesce(round(sum(extract(epoch from (period_end-period_start))/3600)::numeric,1),0) as downtime_hours
  from downtime_periods where period_end>period_start
)
select e.active_equipment,e.out_of_service_equipment,r.open_requests,o.active_work_orders,o.overdue_work_orders,c.maintenance_cost_total,p.preventive_compliance_pct,m.mttr_hours,d.downtime_hours
from equipment e, requests r, orders o, cost c, pm_compliance p, mttr m, downtime d
$$;
revoke all on function public.get_dashboard_kpis(integer) from public;
grant execute on function public.get_dashboard_kpis(integer) to authenticated;

create or replace function public.get_cost_ranking(window_days integer default 30, limit_count integer default 5)
returns table(asset_id uuid, asset_name text, gym_name text, total_cost numeric)
language sql stable security definer set search_path='' as $$
  select a.id,a.name,g.name,coalesce(sum(c.amount),0) as total_cost
  from public.work_orders w
  join public.assets a on a.id=w.asset_id
  join public.gyms g on g.id=w.gym_id
  join public.work_order_costs c on c.work_order_id=w.id
  where c.created_at>=now()-(window_days||' days')::interval
    and public.can_access_gym(w.organization_id,w.gym_id)
    and public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])
  group by a.id,a.name,g.name
  order by total_cost desc
  limit limit_count
$$;
revoke all on function public.get_cost_ranking(integer,integer) from public;
grant execute on function public.get_cost_ranking(integer,integer) to authenticated;
