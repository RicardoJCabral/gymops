-- GymOps v0.24 AI Maintenance Assistant
--
-- Per the roadmap: "Do not implement serious AI features until operational data quality is
-- reliable." This version therefore does NOT call out to any generative/LLM provider. Instead it
-- builds a deterministic, fully explainable equipment risk score computed directly from existing
-- operational records (corrective work orders, overdue preventive maintenance, recurring issues,
-- maintenance cost trend). Every flagged asset carries a `reasons` array citing the exact
-- underlying GymOps records/counts used, so the output is advisory and auditable rather than a
-- black-box recommendation. A future version can layer a real LLM-generated narrative summary on
-- top of this same, already-trustworthy signal.

create or replace function public.get_equipment_risk_assessment(window_days integer default 30)
returns table(
  asset_id uuid,
  asset_name text,
  asset_code text,
  gym_id uuid,
  gym_name text,
  risk_score integer,
  corrective_wo_count integer,
  recurring_issue boolean,
  overdue_pm_days integer,
  cost_window numeric,
  cost_prior_window numeric,
  cost_trend_pct numeric,
  last_incident_at timestamptz,
  reasons text[]
) language plpgsql stable security definer set search_path='' as $$
begin
  if window_days is null or window_days<1 or window_days>365 then raise exception 'window_days must be between 1 and 365'; end if;
  return query
  with mem as (
    select m.organization_id from public.memberships m
    where m.user_id=(select auth.uid()) and m.status='active'
      and m.role in ('organization_admin','maintenance_manager','gym_manager')
  ),
  corrective as (
    select w.asset_id,
      count(*) filter (where w.created_at >= now()-make_interval(days=>window_days)) as recent_count,
      count(*) filter (where w.created_at >= now()-make_interval(days=>90)) as count_90d,
      max(w.created_at) as last_incident_at
    from public.work_orders w
    where w.preventive_plan_id is null and w.organization_id in (select organization_id from mem)
    group by w.asset_id
  ),
  pm_overdue as (
    select p.asset_id, max(greatest(0,current_date-p.next_due_at::date)) as overdue_days
    from public.preventive_maintenance_plans p
    where p.is_active and p.organization_id in (select organization_id from mem) and p.next_due_at < now()
    group by p.asset_id
  ),
  cost_recent as (
    select w.asset_id, sum(c.amount) as total
    from public.work_order_costs c join public.work_orders w on w.id=c.work_order_id
    where w.organization_id in (select organization_id from mem) and c.created_at >= now()-make_interval(days=>window_days)
    group by w.asset_id
  ),
  cost_prior as (
    select w.asset_id, sum(c.amount) as total
    from public.work_order_costs c join public.work_orders w on w.id=c.work_order_id
    where w.organization_id in (select organization_id from mem)
      and c.created_at >= now()-make_interval(days=>window_days*2) and c.created_at < now()-make_interval(days=>window_days)
    group by w.asset_id
  ),
  scored as (
    select
      a.id as asset_id, a.name as asset_name, a.asset_code, a.gym_id, g.name as gym_name,
      ( coalesce(co.recent_count,0)*25
        + case when coalesce(co.recent_count,0)>=2 or coalesce(co.count_90d,0)>=3 then 15 else 0 end
        + least(coalesce(pm.overdue_days,0),30)
        + case when coalesce(cr.total,0)>0 and coalesce(cp.total,0)>0 and (cr.total-cp.total)/cp.total>0.5 then 20 else 0 end
      )::integer as risk_score,
      coalesce(co.recent_count,0)::integer as corrective_wo_count,
      (coalesce(co.recent_count,0)>=2 or coalesce(co.count_90d,0)>=3) as recurring_issue,
      coalesce(pm.overdue_days,0)::integer as overdue_pm_days,
      coalesce(cr.total,0)::numeric as cost_window,
      coalesce(cp.total,0)::numeric as cost_prior_window,
      case when coalesce(cp.total,0)>0 then round((((coalesce(cr.total,0)-cp.total)/cp.total)*100)::numeric,1) else null end as cost_trend_pct,
      co.last_incident_at,
      array_remove(array[
        case when coalesce(co.recent_count,0)>0 then co.recent_count||' corrective work order(s) in the last '||window_days||' days' end,
        case when (coalesce(co.recent_count,0)>=2 or coalesce(co.count_90d,0)>=3) then 'Recurring issue pattern detected' end,
        case when coalesce(pm.overdue_days,0)>0 then 'Preventive maintenance overdue by '||pm.overdue_days||' day(s)' end,
        case when coalesce(cr.total,0)>0 and coalesce(cp.total,0)>0 and (cr.total-cp.total)/cp.total>0.5 then 'Maintenance cost up '||round((((cr.total-cp.total)/cp.total)*100)::numeric)||'% vs previous period' end
      ],null) as reasons
    from public.assets a
    join public.gyms g on g.id=a.gym_id
    left join corrective co on co.asset_id=a.id
    left join pm_overdue pm on pm.asset_id=a.id
    left join cost_recent cr on cr.asset_id=a.id
    left join cost_prior cp on cp.asset_id=a.id
    where a.archived_at is null
      and public.can_access_gym(a.organization_id,a.gym_id)
      and exists(select 1 from mem)
  )
  select asset_id,asset_name,asset_code,gym_id,gym_name,risk_score,corrective_wo_count,recurring_issue,overdue_pm_days,cost_window,cost_prior_window,cost_trend_pct,last_incident_at,reasons
  from scored
  where risk_score>0
  order by risk_score desc,asset_name
  limit 25;
end$$;
revoke all on function public.get_equipment_risk_assessment(integer) from public;
grant execute on function public.get_equipment_risk_assessment(integer) to authenticated;
