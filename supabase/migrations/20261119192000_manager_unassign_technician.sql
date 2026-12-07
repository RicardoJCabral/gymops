create or replace function public.unassign_work_order_technician(target_work_order uuid,target_user uuid)
returns void language plpgsql security definer set search_path='' as $$declare w public.work_orders;remaining integer;begin
 select * into w from public.work_orders where id=target_work_order for update;
 if w.id is null or not public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 if w.status in ('completed','cancelled') then raise exception 'Completed or cancelled work cannot be reassigned';end if;
 if w.status='in_progress' then raise exception 'Put in-progress work on hold before removing a technician';end if;
 delete from public.work_order_assignments where work_order_id=w.id and user_id=target_user;
 get diagnostics remaining=row_count;
 if remaining=0 then raise exception 'Technician is not assigned to this work order';end if;
 select count(*) into remaining from public.work_order_assignments where work_order_id=w.id;
 if remaining=0 and w.status='assigned' then update public.work_orders set status='open',updated_at=now() where id=w.id;end if;
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(w.organization_id,auth.uid(),'work_order.technician_unassigned','work_order',w.id,jsonb_build_object('technician_user_id',target_user,'status_before',w.status));
end$$;
revoke all on function public.unassign_work_order_technician(uuid,uuid) from public;grant execute on function public.unassign_work_order_technician(uuid,uuid) to authenticated;
