-- GymOps v0.16.4 Integration and E2E stabilization
-- Public QR submit with explicit argument names and error-safe optional values.
create or replace function public.submit_public_maintenance_request_v2(
 public_token text, request_description text, request_category public.request_category,
 request_priority public.request_priority, requester_name text default null, requester_email text default null
) returns text language plpgsql security definer set search_path='' as $$
declare qr record;request_no text;recent_count integer;clean_email text:=nullif(lower(trim(coalesce(requester_email,''))), '');begin
 if coalesce(length(trim(request_description)),0) not between 10 and 2000 then raise exception using message='Description must contain 10 to 2000 characters',errcode='22023';end if;
 if clean_email is not null and clean_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then raise exception using message='Invalid email address',errcode='22023';end if;
 select q.organization_id,a.gym_id,q.asset_id into qr from public.asset_qr_codes q join public.assets a on a.id=q.asset_id where q.public_token_hash=encode(extensions.digest(public_token,'sha256'),'hex') and q.status='active' and a.archived_at is null limit 1;
 if qr.organization_id is null then raise exception using message='Invalid or inactive QR code',errcode='P0002';end if;
 select count(*) into recent_count from public.work_requests w where w.asset_id=qr.asset_id and w.source='public_qr' and w.created_at>now()-interval '1 hour';
 if recent_count>=30 then raise exception using message='Submission limit reached. Try again later',errcode='P0001';end if;
 request_no:='WR-'||lpad(nextval('public.work_request_number_seq')::text,7,'0');
 insert into public.work_requests(organization_id,gym_id,asset_id,request_number,description,category,priority,status,requester_name,requester_email,source)
 values(qr.organization_id,qr.gym_id,qr.asset_id,request_no,trim(request_description),request_category,request_priority,'new',nullif(trim(coalesce(requester_name,'')),''),clean_email,'public_qr');
 return request_no;
end$$;
revoke all on function public.submit_public_maintenance_request_v2(text,text,public.request_category,public.request_priority,text,text) from public;
grant execute on function public.submit_public_maintenance_request_v2(text,text,public.request_category,public.request_priority,text,text) to anon,authenticated;

create or replace function public.reopen_maintenance_request(target_request uuid) returns void language plpgsql security definer set search_path='' as $$
declare r public.work_requests;begin
 select * into r from public.work_requests where id=target_request for update;
 if r.id is null then raise exception 'Maintenance request not found';end if;
 if not public.has_org_role(r.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 if exists(select 1 from public.work_orders w where w.work_request_id=r.id) then raise exception 'A Work Order already exists for this request. Open the associated Work Order instead.';end if;
 if r.status not in ('closed','rejected') then raise exception 'Only closed or rejected requests can be reopened';end if;
 update public.work_requests set status='under_review',rejection_reason=null,reviewed_at=now(),reviewed_by=auth.uid() where id=r.id;
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(r.organization_id,auth.uid(),'maintenance_request.reopened','work_request',r.id,jsonb_build_object('from',r.status,'to','under_review'));
end$$;
revoke all on function public.reopen_maintenance_request(uuid) from public;grant execute on function public.reopen_maintenance_request(uuid) to authenticated;

create or replace function public.remove_asset_safe(target_asset uuid) returns text language plpgsql security definer set search_path='' as $$
declare a public.assets;history_count integer;begin
 select * into a from public.assets where id=target_asset for update;if a.id is null then raise exception 'Equipment not found';end if;
 if not public.has_org_role(a.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 select (select count(*) from public.work_orders where asset_id=a.id)+(select count(*) from public.work_requests where asset_id=a.id) into history_count;
 if history_count=0 then delete from public.asset_qr_codes where asset_id=a.id;delete from public.preventive_maintenance_plans where asset_id=a.id;delete from public.assets where id=a.id;return 'deleted';end if;
 update public.assets set archived_at=now(),operational_status='retired',updated_at=now() where id=a.id;update public.preventive_maintenance_plans set is_active=false where asset_id=a.id;return 'archived';
end$$;
revoke all on function public.remove_asset_safe(uuid) from public;grant execute on function public.remove_asset_safe(uuid) to authenticated;

create or replace function public.archive_pm_plan(target_plan uuid) returns void language plpgsql security definer set search_path='' as $$declare p public.preventive_maintenance_plans;begin select * into p from public.preventive_maintenance_plans where id=target_plan for update;if p.id is null then raise exception 'Plan not found';end if;if not public.has_org_role(p.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;update public.preventive_maintenance_plans set is_active=false where id=p.id;end$$;
create or replace function public.reactivate_pm_plan(target_plan uuid) returns void language plpgsql security definer set search_path='' as $$declare p public.preventive_maintenance_plans;begin select * into p from public.preventive_maintenance_plans where id=target_plan for update;if p.id is null then raise exception 'Plan not found';end if;if not public.has_org_role(p.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;if p.ends_at<=now() then raise exception 'Plan end date has passed. Edit the end date before reactivating.';end if;update public.preventive_maintenance_plans set is_active=true where id=p.id;end$$;
create or replace function public.delete_pm_plan_permanently(target_plan uuid) returns void language plpgsql security definer set search_path='' as $$declare p public.preventive_maintenance_plans;wo_count integer;begin select * into p from public.preventive_maintenance_plans where id=target_plan for update;if p.id is null then raise exception 'Plan not found';end if;if not public.has_org_role(p.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;select count(*) into wo_count from public.work_orders where preventive_plan_id=p.id;if wo_count>0 then raise exception 'This plan has Work Order history and cannot be permanently deleted. Keep it archived.';end if;delete from public.preventive_maintenance_plans where id=p.id;end$$;
revoke all on function public.archive_pm_plan(uuid),public.reactivate_pm_plan(uuid),public.delete_pm_plan_permanently(uuid) from public;grant execute on function public.archive_pm_plan(uuid),public.reactivate_pm_plan(uuid),public.delete_pm_plan_permanently(uuid) to authenticated;

-- Rule writes through guarded RPC, avoiding silent RLS failures.
create or replace function public.save_notification_rule(target_id uuid,rule_organization uuid,rule_name text,rule_text text,rule_trigger text,rule_recipient public.membership_role,rule_active boolean) returns uuid language plpgsql security definer set search_path='' as $$declare rid uuid;begin
 if not public.has_org_role(rule_organization,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 if length(trim(rule_name))<3 or length(trim(rule_text))<3 then raise exception 'Name and notification text require at least 3 characters';end if;
 if rule_trigger not in ('work_order_assigned','work_order_overdue','maintenance_request_created','work_order_completed','preventive_due') then raise exception 'Invalid notification trigger';end if;
 if target_id is null then insert into public.notification_rules(organization_id,name,notification_text,trigger_type,recipient_role,is_active,advance_minutes,created_by) values(rule_organization,trim(rule_name),trim(rule_text),rule_trigger,rule_recipient,rule_active,0,auth.uid()) returning id into rid;
 else update public.notification_rules set name=trim(rule_name),notification_text=trim(rule_text),trigger_type=rule_trigger,recipient_role=rule_recipient,is_active=rule_active,updated_at=now() where id=target_id and organization_id=rule_organization returning id into rid;if rid is null then raise exception 'Notification rule not found';end if;end if;return rid;
end$$;
revoke all on function public.save_notification_rule(uuid,uuid,text,text,text,public.membership_role,boolean) from public;grant execute on function public.save_notification_rule(uuid,uuid,text,text,text,public.membership_role,boolean) to authenticated;
notify pgrst,'reload schema';
