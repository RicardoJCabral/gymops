-- GymOps v0.8: enforce preventive checklist before completion.
create or replace function public.get_work_order_checklist(target_work_order uuid)
returns table(item_id uuid,label text,input_type text,is_required boolean,sort_order integer,result_value jsonb)
language sql stable security definer set search_path='' as $$
 select i.id,i.label_key,i.input_type,i.is_required,i.sort_order,r.result_value
 from public.work_orders w join public.checklist_items i on i.template_id=w.checklist_template_id
 left join public.checklist_results r on r.work_order_id=w.id and r.checklist_item_id=i.id
 where w.id=target_work_order and (public.is_work_order_assignee(w.id) or public.can_access_gym(w.organization_id,w.gym_id)) order by i.sort_order,i.id
$$;
revoke all on function public.get_work_order_checklist(uuid) from public;grant execute on function public.get_work_order_checklist(uuid) to authenticated;

create or replace function public.transition_work_order(target_work_order uuid,target_status public.work_order_status,notes text default null)
returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;manager boolean;assigned boolean;missing_required integer;begin
 select * into w from public.work_orders where id=target_work_order for update;if w.id is null then raise exception 'Work order not found';end if;
 manager:=public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]);assigned:=public.is_work_order_assignee(w.id);
 if target_status in ('in_progress','on_hold','completed') and not assigned then raise exception 'Only an assigned technician can execute this work order';end if;
 if target_status='in_progress' then if w.status not in ('assigned','on_hold') then raise exception 'Invalid status transition';end if;update public.work_orders set status='in_progress',started_at=coalesce(started_at,now()),resumed_at=case when w.status='on_hold' then now() else resumed_at end,hold_reason=null,updated_at=now() where id=w.id;
 elsif target_status='on_hold' then if w.status<>'in_progress' then raise exception 'Only in-progress work can be put on hold';end if;if length(trim(coalesce(notes,'')))<5 then raise exception 'Hold reason must contain at least 5 characters';end if;update public.work_orders set status='on_hold',hold_reason=trim(notes),held_at=now(),updated_at=now() where id=w.id;
 elsif target_status='completed' then
  if w.status not in ('in_progress','on_hold') then raise exception 'Invalid status transition';end if;
  if w.checklist_template_id is not null then select count(*) into missing_required from public.checklist_items i where i.template_id=w.checklist_template_id and i.is_required and not exists(select 1 from public.checklist_results r where r.work_order_id=w.id and r.checklist_item_id=i.id);if missing_required>0 then raise exception 'Complete all required checklist items before closing the work order';end if;end if;
  if length(trim(coalesce(notes,'')))<10 then raise exception 'Resolution notes must contain at least 10 characters';end if;update public.work_orders set status='completed',resolution_notes=trim(notes),completed_at=now(),hold_reason=null,updated_at=now() where id=w.id;if w.work_request_id is not null then update public.work_requests set status='closed' where id=w.work_request_id;end if;
 elsif target_status='cancelled' then if not manager or w.status='completed' then raise exception 'Invalid status transition';end if;update public.work_orders set status='cancelled',resolution_notes=nullif(trim(notes),''),updated_at=now() where id=w.id;
 else raise exception 'Unsupported status transition';end if;
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(w.organization_id,auth.uid(),'work_order.status_changed','work_order',w.id,jsonb_build_object('from',w.status,'to',target_status,'notes',notes));
end$$;
