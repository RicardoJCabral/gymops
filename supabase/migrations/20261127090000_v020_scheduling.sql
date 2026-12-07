-- GymOps v0.20: Scheduling & Technician Capacity
-- Lets managers set/adjust a Work Order's planned start time (feeding the manager
-- Technician Schedule view and the technician "My Day" timeline). Workload/capacity
-- aggregation itself is computed client-side from existing listWorkOrders()/listTechnicians()
-- data (both already RLS-scoped), so no new tables or read RPCs are required here.

create or replace function public.schedule_work_order(target_work_order uuid,planned_start timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;
begin
  select * into w from public.work_orders where id=target_work_order for update;
  if w.id is null then raise exception 'Work order not found';end if;
  if not public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  if w.status in ('completed','cancelled') then raise exception 'Cannot schedule a closed work order';end if;
  update public.work_orders set planned_start_at=planned_start,updated_at=now() where id=w.id;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(w.organization_id,auth.uid(),'work_order.scheduled','work_order',w.id,jsonb_build_object('planned_start_at',planned_start));
end$$;
revoke all on function public.schedule_work_order(uuid,timestamptz) from public;
grant execute on function public.schedule_work_order(uuid,timestamptz) to authenticated;
