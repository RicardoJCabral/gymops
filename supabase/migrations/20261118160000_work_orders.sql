-- GymOps v0.5 Work Orders
create type public.work_order_status as enum ('open','assigned','in_progress','on_hold','completed','cancelled');

create sequence public.work_order_number_seq;

create table public.work_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  gym_id uuid not null references public.gyms(id),
  asset_id uuid not null references public.assets(id),
  work_request_id uuid references public.work_requests(id),
  work_order_number text not null unique,
  title text not null check(length(trim(title)) between 3 and 160),
  description text not null check(length(trim(description)) between 3 and 3000),
  priority public.request_priority not null default 'normal',
  status public.work_order_status not null default 'open',
  planned_start_at timestamptz,
  due_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  resolution_notes text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.work_order_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  assigned_by uuid not null references auth.users(id),
  assigned_at timestamptz not null default now(),
  unique(work_order_id,user_id)
);

create index work_orders_org_status_idx on public.work_orders(organization_id,status,created_at desc);
create index work_orders_gym_idx on public.work_orders(gym_id,created_at desc);
create index work_orders_asset_idx on public.work_orders(asset_id,created_at desc);
create index work_order_assignments_user_idx on public.work_order_assignments(user_id,work_order_id);

alter table public.work_orders enable row level security;
alter table public.work_order_assignments enable row level security;
grant select on public.work_orders,public.work_order_assignments to authenticated;

create or replace function public.is_work_order_assignee(target_work_order uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.work_order_assignments x where x.work_order_id=target_work_order and x.user_id=(select auth.uid()))
$$;

create policy work_orders_read_authorized on public.work_orders for select to authenticated
using (public.can_access_gym(organization_id,gym_id) or public.is_work_order_assignee(id));
create policy assignments_read_authorized on public.work_order_assignments for select to authenticated
using (public.is_org_member(organization_id));

create or replace function public.get_assignable_technicians(target_organization uuid)
returns table(user_id uuid,full_name text,email text) language sql stable security definer set search_path='' as $$
  select m.user_id,coalesce(nullif(p.full_name,''),p.email,'Technician'),p.email
  from public.memberships m left join public.profiles p on p.id=m.user_id
  where m.organization_id=target_organization and m.status='active' and m.role='technician'
    and public.has_org_role(target_organization,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])
  order by coalesce(nullif(p.full_name,''),p.email)
$$;
grant execute on function public.get_assignable_technicians(uuid) to authenticated;

create or replace function public.create_work_order_from_request(target_request_id uuid,order_title text,order_description text,order_priority public.request_priority default 'normal')
returns uuid language plpgsql security definer set search_path='' as $$
declare r public.work_requests;wo_id uuid;wo_no text;begin
  select * into r from public.work_requests where id=target_request_id for update;
  if r.id is null then raise exception 'Request not found';end if;
  if not public.can_access_gym(r.organization_id,r.gym_id) or not public.has_org_role(r.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  if r.status in ('rejected','converted_to_work_order','closed') then raise exception 'Request cannot be converted in its current status';end if;
  if r.asset_id is null then raise exception 'Facility requests are not supported in this work order version';end if;
  wo_no:='WO-'||lpad(nextval('public.work_order_number_seq')::text,7,'0');
  insert into public.work_orders(organization_id,gym_id,asset_id,work_request_id,work_order_number,title,description,priority,status,created_by)
  values(r.organization_id,r.gym_id,r.asset_id,r.id,wo_no,trim(order_title),trim(order_description),order_priority,'open',auth.uid()) returning id into wo_id;
  update public.work_requests set status='converted_to_work_order',reviewed_at=now(),reviewed_by=auth.uid() where id=r.id;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(r.organization_id,auth.uid(),'work_order.created','work_order',wo_id,jsonb_build_object('request_id',r.id,'status','open'));
  return wo_id;
end $$;
grant execute on function public.create_work_order_from_request(uuid,text,text,public.request_priority) to authenticated;

create or replace function public.assign_work_order_technician(target_work_order uuid,target_user uuid)
returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;begin
  select * into w from public.work_orders where id=target_work_order for update;
  if w.id is null or not public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  if not exists(select 1 from public.memberships m where m.organization_id=w.organization_id and m.user_id=target_user and m.status='active' and m.role='technician') then raise exception 'User is not an active technician in this organization';end if;
  insert into public.work_order_assignments(organization_id,work_order_id,user_id,assigned_by) values(w.organization_id,w.id,target_user,auth.uid()) on conflict do nothing;
  if w.status='open' then update public.work_orders set status='assigned',updated_at=now() where id=w.id;end if;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(w.organization_id,auth.uid(),'work_order.assigned','work_order',w.id,jsonb_build_object('technician_id',target_user));
end $$;
grant execute on function public.assign_work_order_technician(uuid,uuid) to authenticated;

create or replace function public.transition_work_order(target_work_order uuid,target_status public.work_order_status,notes text default null)
returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;manager boolean;assigned boolean;begin
  select * into w from public.work_orders where id=target_work_order for update;
  if w.id is null then raise exception 'Work order not found';end if;
  manager:=public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]);
  assigned:=public.is_work_order_assignee(w.id);
  if not manager and not assigned then raise exception 'Not authorized';end if;
  if target_status='in_progress' then
    if w.status not in ('assigned','on_hold') then raise exception 'Invalid status transition';end if;
    update public.work_orders set status='in_progress',started_at=coalesce(started_at,now()),updated_at=now() where id=w.id;
  elsif target_status='on_hold' then
    if w.status<>'in_progress' then raise exception 'Invalid status transition';end if;
    update public.work_orders set status='on_hold',updated_at=now() where id=w.id;
  elsif target_status='completed' then
    if w.status not in ('in_progress','on_hold') then raise exception 'Invalid status transition';end if;
    if length(trim(coalesce(notes,'')))<10 then raise exception 'Resolution notes must contain at least 10 characters';end if;
    update public.work_orders set status='completed',resolution_notes=trim(notes),completed_at=now(),updated_at=now() where id=w.id;
    if w.work_request_id is not null then update public.work_requests set status='closed' where id=w.work_request_id;end if;
  elsif target_status='cancelled' then
    if not manager or w.status='completed' then raise exception 'Invalid status transition';end if;
    update public.work_orders set status='cancelled',resolution_notes=nullif(trim(notes),''),updated_at=now() where id=w.id;
  else raise exception 'Unsupported status transition';end if;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(w.organization_id,auth.uid(),'work_order.status_changed','work_order',w.id,jsonb_build_object('from',w.status,'to',target_status,'notes',notes));
end $$;
grant execute on function public.transition_work_order(uuid,public.work_order_status,text) to authenticated;
