-- v0.7.1: secure and observable preventive work-order generation.
create or replace function public.generate_due_pm_work_orders()
returns integer language plpgsql security definer set search_path='' as $$
declare p record;count_created integer:=0;wo uuid;wo_no text;begin
  if auth.uid() is null then raise exception 'Authentication required';end if;
  for p in
    select pm.*,a.gym_id,a.name asset_name
    from public.preventive_maintenance_plans pm
    join public.assets a on a.id=pm.asset_id
    where pm.is_active
      and pm.next_due_at<=now()
      and public.has_org_role(pm.organization_id,array['organization_admin','maintenance_manager']::public.membership_role[])
      and not exists(select 1 from public.work_orders w where w.preventive_plan_id=pm.id and w.status not in ('completed','cancelled'))
    for update of pm
  loop
    wo_no:='WO-'||lpad(nextval('public.work_order_number_seq')::text,7,'0');
    insert into public.work_orders(organization_id,gym_id,asset_id,work_order_number,title,description,priority,status,created_by,preventive_plan_id,checklist_template_id)
    values(p.organization_id,p.gym_id,p.asset_id,wo_no,'Preventive: '||p.name,coalesce(p.description,'Scheduled preventive maintenance'),'normal','open',auth.uid(),p.id,p.checklist_template_id) returning id into wo;
    update public.preventive_maintenance_plans set last_generated_at=now() where id=p.id;
    insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
    values(p.organization_id,auth.uid(),'preventive_work_order.generated','work_order',wo,jsonb_build_object('preventive_plan_id',p.id,'work_order_number',wo_no));
    count_created:=count_created+1;
  end loop;
  return count_created;
end$$;
revoke all on function public.generate_due_pm_work_orders() from public;
grant execute on function public.generate_due_pm_work_orders() to authenticated;
