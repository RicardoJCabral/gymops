-- v0.5 corrective migration. Keep prior applied migrations immutable.
-- Ensure authenticated callers can execute the v0.5 RPCs, and make audit writes explicit through SECURITY DEFINER.
grant execute on function public.create_work_order_from_request(uuid,text,text,public.request_priority) to authenticated;
grant execute on function public.assign_work_order_technician(uuid,uuid) to authenticated;
grant execute on function public.transition_work_order(uuid,public.work_order_status,text) to authenticated;
grant execute on function public.get_assignable_technicians(uuid) to authenticated;

-- Recreate conversion function with explicit validations and stable audit insert.
create or replace function public.create_work_order_from_request(target_request_id uuid,order_title text,order_description text,order_priority public.request_priority default 'normal')
returns uuid language plpgsql security definer set search_path='' as $$
declare r public.work_requests;wo_id uuid;wo_no text;begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if length(trim(coalesce(order_title,'')))<3 then raise exception 'Work order title must contain at least 3 characters'; end if;
  if length(trim(coalesce(order_description,'')))<3 then raise exception 'Work description must contain at least 3 characters'; end if;
  select * into r from public.work_requests where id=target_request_id for update;
  if r.id is null then raise exception 'Request not found';end if;
  if not public.can_access_gym(r.organization_id,r.gym_id) or not public.has_org_role(r.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  if r.status in ('rejected','converted_to_work_order','closed') then raise exception 'Request cannot be converted in its current status';end if;
  if r.asset_id is null then raise exception 'Facility requests are not supported in this work order version';end if;
  if exists(select 1 from public.work_orders w where w.work_request_id=r.id) then raise exception 'A work order already exists for this request';end if;
  wo_no:='WO-'||lpad(nextval('public.work_order_number_seq')::text,7,'0');
  insert into public.work_orders(organization_id,gym_id,asset_id,work_request_id,work_order_number,title,description,priority,status,created_by)
  values(r.organization_id,r.gym_id,r.asset_id,r.id,wo_no,trim(order_title),trim(order_description),order_priority,'open',auth.uid()) returning id into wo_id;
  update public.work_requests set status='converted_to_work_order',reviewed_at=now(),reviewed_by=auth.uid() where id=r.id;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(r.organization_id,auth.uid(),'work_order.created','work_order',wo_id,jsonb_build_object('request_id',r.id,'work_order_number',wo_no,'status','open'));
  return wo_id;
end $$;
revoke all on function public.create_work_order_from_request(uuid,text,text,public.request_priority) from public;
grant execute on function public.create_work_order_from_request(uuid,text,text,public.request_priority) to authenticated;
