-- GymOps v0.16.8: cost reports expose created_at for sorting/filtering; technician is notified on Work Order assignment when a matching active notification rule exists.
drop function if exists public.get_gym_cost_reports();
create or replace function public.get_gym_cost_reports() returns table(work_order_id uuid,work_order_number text,title text,gym_name text,asset_name text,status public.work_order_status,created_at timestamptz,total_cost numeric,labor_cost numeric,material_cost numeric,other_cost numeric,total_minutes bigint) language sql stable security definer set search_path='' as $$ select w.id,w.work_order_number,w.title,g.name,a.name,w.status,w.created_at,coalesce(sum(c.amount),0),coalesce(sum(c.amount)filter(where c.cost_type='labor'),0),coalesce(sum(c.amount)filter(where c.cost_type='material'),0),coalesce(sum(c.amount)filter(where c.cost_type='other'),0),coalesce(sum(c.minutes_spent)filter(where c.cost_type='labor'),0)::bigint from public.work_orders w join public.gyms g on g.id=w.gym_id join public.assets a on a.id=w.asset_id left join public.work_order_costs c on c.work_order_id=w.id where public.can_access_gym(w.organization_id,w.gym_id) and public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) group by w.id,g.name,a.name order by w.created_at desc $$;
revoke all on function public.get_gym_cost_reports() from public;grant execute on function public.get_gym_cost_reports() to authenticated;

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
    insert into public.notifications(organization_id,user_id,title,body,kind,entity_type,entity_id) values(w.organization_id,target_user,w.work_order_number,coalesce(nullif(rule.notification_text,''),w.title),'work_order_assigned','work_order',w.id);
  end loop;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(w.organization_id,auth.uid(),'work_order.assigned','work_order',w.id,jsonb_build_object('technician_id',target_user));
end $$;
revoke all on function public.assign_work_order_technician(uuid,uuid) from public;grant execute on function public.assign_work_order_technician(uuid,uuid) to authenticated;
notify pgrst,'reload schema';
