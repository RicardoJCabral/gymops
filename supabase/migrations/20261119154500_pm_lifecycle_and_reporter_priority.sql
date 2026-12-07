-- v0.7.2: PM lifecycle window, automatic first WO, and reporter-selected priority.
alter table public.preventive_maintenance_plans add column if not exists starts_at timestamptz;
alter table public.preventive_maintenance_plans add column if not exists ends_at timestamptz;
update public.preventive_maintenance_plans set starts_at=coalesce(starts_at,created_at),ends_at=coalesce(ends_at,created_at+interval '1 year') where starts_at is null or ends_at is null;
alter table public.preventive_maintenance_plans alter column starts_at set not null;
alter table public.preventive_maintenance_plans alter column ends_at set not null;
alter table public.preventive_maintenance_plans add constraint pm_window_valid check(ends_at>starts_at);

create or replace function public.create_pm_plan(target_asset uuid,plan_name text,plan_description text,recurrence public.pm_recurrence,first_due timestamptz,plan_end timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare a public.assets;p uuid;t uuid;wo uuid;wo_no text;begin
 select * into a from public.assets where id=target_asset;
 if a.id is null or not public.has_org_role(a.organization_id,array['organization_admin','maintenance_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 if plan_end<=first_due then raise exception 'Plan end date must be after the first due date';end if;
 insert into public.checklist_templates(organization_id,name,description) values(a.organization_id,trim(plan_name)||' checklist',plan_description) returning id into t;
 insert into public.checklist_items(template_id,label_key,sort_order) values(t,'Visual safety inspection',1),(t,'Clean and lubricate as required',2),(t,'Functional test passed',3);
 insert into public.preventive_maintenance_plans(organization_id,asset_id,checklist_template_id,name,description,recurrence_type,next_due_at,starts_at,ends_at,last_generated_at)
 values(a.organization_id,a.id,t,trim(plan_name),plan_description,recurrence,public.next_pm_due(first_due,recurrence),first_due,plan_end,now()) returning id into p;
 -- Submission immediately creates the first WO. Its planned start/due date is the selected first due date.
 wo_no:='WO-'||lpad(nextval('public.work_order_number_seq')::text,7,'0');
 insert into public.work_orders(organization_id,gym_id,asset_id,work_order_number,title,description,priority,status,created_by,preventive_plan_id,checklist_template_id,planned_start_at,due_at)
 values(a.organization_id,a.gym_id,a.id,wo_no,'Preventive: '||trim(plan_name),coalesce(plan_description,'Scheduled preventive maintenance'),'normal','open',auth.uid(),p,t,first_due,first_due) returning id into wo;
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(a.organization_id,auth.uid(),'preventive_plan.created','preventive_maintenance_plan',p,jsonb_build_object('first_work_order_id',wo,'ends_at',plan_end));
 return p;
end$$;
revoke all on function public.create_pm_plan(uuid,text,text,public.pm_recurrence,timestamptz,timestamptz) from public;grant execute on function public.create_pm_plan(uuid,text,text,public.pm_recurrence,timestamptz,timestamptz) to authenticated;

create or replace function public.generate_due_pm_work_orders()
returns integer language plpgsql security definer set search_path='' as $$
declare p record;count_created integer:=0;wo uuid;wo_no text;new_due timestamptz;begin
 if auth.uid() is null then raise exception 'Authentication required';end if;
 for p in select pm.*,a.gym_id from public.preventive_maintenance_plans pm join public.assets a on a.id=pm.asset_id where pm.is_active and pm.next_due_at<=now() and pm.next_due_at<=pm.ends_at and public.has_org_role(pm.organization_id,array['organization_admin','maintenance_manager']::public.membership_role[]) and not exists(select 1 from public.work_orders w where w.preventive_plan_id=pm.id and w.status not in ('completed','cancelled')) for update of pm loop
  wo_no:='WO-'||lpad(nextval('public.work_order_number_seq')::text,7,'0');
  insert into public.work_orders(organization_id,gym_id,asset_id,work_order_number,title,description,priority,status,created_by,preventive_plan_id,checklist_template_id,planned_start_at,due_at) values(p.organization_id,p.gym_id,p.asset_id,wo_no,'Preventive: '||p.name,coalesce(p.description,'Scheduled preventive maintenance'),'normal','open',auth.uid(),p.id,p.checklist_template_id,p.next_due_at,p.next_due_at) returning id into wo;
  new_due:=public.next_pm_due(p.next_due_at,p.recurrence_type);
  update public.preventive_maintenance_plans set last_generated_at=now(),next_due_at=new_due,is_active=(new_due<=ends_at) where id=p.id;
  count_created:=count_created+1;
 end loop;return count_created;
end$$;

create or replace function public.submit_public_maintenance_request_v2(public_token text,request_description text,request_category public.request_category,request_priority public.request_priority,requester_name text default null,requester_email text default null)
returns text language plpgsql security definer set search_path='' as $$
declare qr record;request_no text;recent_count integer;begin
 if length(trim(request_description))<10 or length(trim(request_description))>2000 then raise exception 'Description must contain 10 to 2000 characters';end if;
 select q.organization_id,a.gym_id,q.asset_id into qr from public.asset_qr_codes q join public.assets a on a.id=q.asset_id where q.public_token_hash=encode(extensions.digest(public_token,'sha256'),'hex') and q.status='active' and a.archived_at is null;
 if qr.organization_id is null then raise exception 'Invalid or inactive QR code';end if;
 select count(*) into recent_count from public.work_requests w where w.asset_id=qr.asset_id and w.source='public_qr' and w.created_at>now()-interval '1 hour';if recent_count>=30 then raise exception 'Submission limit reached. Try again later';end if;
 request_no:='WR-'||lpad(nextval('public.work_request_number_seq')::text,7,'0');
 insert into public.work_requests(organization_id,gym_id,asset_id,request_number,description,category,priority,status,requester_name,requester_email,source) values(qr.organization_id,qr.gym_id,qr.asset_id,request_no,trim(request_description),request_category,request_priority,'new',nullif(trim(requester_name),''),nullif(lower(trim(requester_email)),''),'public_qr');return request_no;
end$$;
revoke all on function public.submit_public_maintenance_request_v2(text,text,public.request_category,public.request_priority,text,text) from public;grant execute on function public.submit_public_maintenance_request_v2(text,text,public.request_category,public.request_priority,text,text) to anon,authenticated;
