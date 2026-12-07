-- v0.7.4: PM creation is one atomic RPC and held work remains assigned/visible.
create or replace function public.create_pm_plan(target_asset uuid,plan_name text,plan_description text,recurrence public.pm_recurrence,first_due timestamptz,plan_end timestamptz,days_before integer default 7)
returns uuid language plpgsql security definer set search_path='' as $$
declare a public.assets;p uuid;t uuid;wo uuid;wo_no text;begin
 if days_before<0 or days_before>90 then raise exception 'Generate days before must be between 0 and 90';end if;
 select * into a from public.assets where id=target_asset;
 if a.id is null or not public.has_org_role(a.organization_id,array['organization_admin','maintenance_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 if plan_end<=first_due then raise exception 'Plan end date must be after the first due date';end if;
 insert into public.checklist_templates(organization_id,name,description) values(a.organization_id,trim(plan_name)||' checklist',plan_description) returning id into t;
 insert into public.checklist_items(template_id,label_key,sort_order) values(t,'Visual safety inspection',1),(t,'Clean and lubricate as required',2),(t,'Functional test passed',3);
 insert into public.preventive_maintenance_plans(organization_id,asset_id,checklist_template_id,name,description,recurrence_type,next_due_at,starts_at,ends_at,last_generated_at,generate_days_before)
 values(a.organization_id,a.id,t,trim(plan_name),plan_description,recurrence,public.next_pm_due(first_due,recurrence),first_due,plan_end,now(),days_before) returning id into p;
 wo_no:='WO-'||lpad(nextval('public.work_order_number_seq')::text,7,'0');
 insert into public.work_orders(organization_id,gym_id,asset_id,work_order_number,title,description,priority,status,created_by,preventive_plan_id,checklist_template_id,planned_start_at,due_at)
 values(a.organization_id,a.gym_id,a.id,wo_no,'Preventive: '||trim(plan_name),coalesce(plan_description,'Scheduled preventive maintenance'),'normal','open',auth.uid(),p,t,first_due,first_due) returning id into wo;
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(a.organization_id,auth.uid(),'preventive_plan.created','preventive_maintenance_plan',p,jsonb_build_object('first_work_order_id',wo,'generate_days_before',days_before,'ends_at',plan_end));return p;
end$$;
revoke all on function public.create_pm_plan(uuid,text,text,public.pm_recurrence,timestamptz,timestamptz,integer) from public;grant execute on function public.create_pm_plan(uuid,text,text,public.pm_recurrence,timestamptz,timestamptz,integer) to authenticated;

-- Explicitly guarantee that holding/resuming never touches work_order_assignments.
-- Read policy already checks is_work_order_assignee(id), so assigned technician retains access in all statuses.
