-- GymOps v0.22: Multi-Gym SaaS Maturity
-- Gym-scoped membership assignment infrastructure (public.membership_gyms, public.can_access_gym)
-- already existed since the initial schema but was never wired to any RPC or UI -- organization
-- admins/maintenance managers always had implicit access to every gym, while every other role
-- (gym_manager/technician/staff/viewer) could never actually be granted access to a specific gym
-- because nothing ever wrote a row into membership_gyms. This migration adds the missing
-- read/write RPCs, plus an organization-level cross-gym comparison report (cost, PM compliance,
-- work order load) for Organization Managers, without weakening any existing tenant isolation.

-- 1. Manager-only: replace a membership's full set of assigned gyms (all-or-nothing per save,
--    matching the simple "pick which gyms this person can access" UX). Gym ids must belong to the
--    same organization as the membership being edited.
create or replace function public.set_membership_gyms(target_membership uuid,gym_ids uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare mem public.memberships;bad_count int;begin
 select * into mem from public.memberships where id=target_membership;
 if mem.id is null then raise exception 'Membership not found';end if;
 if not public.has_org_role(mem.organization_id,array['organization_admin','maintenance_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 select count(*) into bad_count from unnest(coalesce(gym_ids,array[]::uuid[])) gid where not exists(select 1 from public.gyms g where g.id=gid and g.organization_id=mem.organization_id);
 if bad_count>0 then raise exception 'One or more gyms do not belong to this organization';end if;
 delete from public.membership_gyms where membership_id=target_membership;
 insert into public.membership_gyms(membership_id,gym_id) select target_membership,gid from unnest(coalesce(gym_ids,array[]::uuid[])) gid;
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(mem.organization_id,auth.uid(),'membership.gyms_updated','membership',target_membership,jsonb_build_object('gym_ids',gym_ids));
end$$;
revoke all on function public.set_membership_gyms(uuid,uuid[]) from public;
grant execute on function public.set_membership_gyms(uuid,uuid[]) to authenticated;

-- 2. Manager-only read of a membership's current gym assignments, for prefilling the edit screen.
create or replace function public.get_membership_gyms(target_membership uuid)
returns uuid[] language plpgsql security definer set search_path='' as $$
declare mem public.memberships;result uuid[];begin
 select * into mem from public.memberships where id=target_membership;
 if mem.id is null then raise exception 'Membership not found';end if;
 if not public.has_org_role(mem.organization_id,array['organization_admin','maintenance_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 select coalesce(array_agg(gym_id),array[]::uuid[]) into result from public.membership_gyms where membership_id=target_membership;
 return result;
end$$;
revoke all on function public.get_membership_gyms(uuid) from public;
grant execute on function public.get_membership_gyms(uuid) to authenticated;

-- 3. Organization-level cross-gym comparison (cost, PM compliance, active/overdue work order
--    counts), one row per gym the caller can access. Restricted to organization-wide management
--    roles (gym_manager is scoped to specific gyms, not an org-wide comparison view), mirroring
--    get_dashboard_kpis()/get_cost_ranking() from v0.18 but grouped by gym instead of aggregated.
create or replace function public.get_gym_comparison(window_days integer default 30)
returns table(gym_id uuid,gym_name text,active_work_orders integer,overdue_work_orders integer,maintenance_cost_total numeric,preventive_compliance_pct numeric)
language sql stable security definer set search_path='' as $$
with gym_list as (
  select g.id,g.name from public.gyms g
  where g.status='active'
    and public.can_access_gym(g.organization_id,g.id)
    and public.has_org_role(g.organization_id,array['organization_admin','maintenance_manager']::public.membership_role[])
),
orders as (
  select w.gym_id,
    count(*) filter(where w.status not in ('completed','cancelled'))::integer as active_work_orders,
    count(*) filter(where w.status not in ('completed','cancelled') and w.due_at is not null and w.due_at<now())::integer as overdue_work_orders
  from public.work_orders w where w.gym_id in(select id from gym_list) group by w.gym_id
),
cost as (
  select w.gym_id,coalesce(sum(c.amount),0) as maintenance_cost_total
  from public.work_order_costs c join public.work_orders w on w.id=c.work_order_id
  where c.created_at>=now()-(window_days||' days')::interval and w.gym_id in(select id from gym_list)
  group by w.gym_id
),
pm_scheduled as (
  select w.gym_id,w.status,w.due_at,w.completed_at from public.work_orders w
  where w.preventive_plan_id is not null and w.due_at is not null
    and w.due_at between now()-(window_days||' days')::interval and now()
    and w.gym_id in(select id from gym_list)
),
pm_compliance as (
  select gym_id,case when count(*)=0 then null else round(100.0*count(*) filter(where status='completed' and completed_at<=due_at)/count(*),1) end as preventive_compliance_pct
  from pm_scheduled group by gym_id
)
select gl.id,gl.name,coalesce(o.active_work_orders,0),coalesce(o.overdue_work_orders,0),coalesce(c.maintenance_cost_total,0),p.preventive_compliance_pct
from gym_list gl
left join orders o on o.gym_id=gl.id
left join cost c on c.gym_id=gl.id
left join pm_compliance p on p.gym_id=gl.id
order by gl.name
$$;
revoke all on function public.get_gym_comparison(integer) from public;
grant execute on function public.get_gym_comparison(integer) to authenticated;
