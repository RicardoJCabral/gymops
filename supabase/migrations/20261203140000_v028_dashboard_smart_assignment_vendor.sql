-- GymOps v0.28: Dashboard Personalization, Smart (AI) Work Assignment, Equipment Vendor Routing
--
-- Three related but independently usable features requested by the PO:
-- 1) Per-user dashboard personalization (tile order + hidden tiles), so each user can hide KPIs/
--    quick-access links they don't care about and reorder the ones they keep (reorder UI lives on
--    the dashboard screen itself, visibility toggles live on the Profile screen).
-- 2) Lightweight technician availability flag + an "auto-assign (AI)" RPC that picks the least-
--    loaded, available technician for a Work Order instead of a manager picking manually. A bulk
--    variant auto-assigns every unassigned open Work Order in one call.
-- 3) Equipment can be flagged as served by an external vendor (set alongside the manufacturer/
--    brand). When auto-assign runs against externally-serviced equipment, instead of picking an
--    internal technician it records a vendor request (an Edge Function then emails the vendor via
--    Resend, mirroring the existing send-work-report pattern).

-- ============================================================================
-- 1) Dashboard personalization
-- ============================================================================
create table public.user_dashboard_preferences(
  user_id uuid primary key references auth.users(id) on delete cascade,
  tile_order text[] not null default '{}',
  hidden_tiles text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.user_dashboard_preferences enable row level security;
grant select,insert,update on public.user_dashboard_preferences to authenticated;
create policy user_dashboard_preferences_own on public.user_dashboard_preferences for all to authenticated
  using(user_id=auth.uid())
  with check(user_id=auth.uid());

-- ============================================================================
-- 2) Technician availability + AI auto-assignment
-- ============================================================================
create table public.technician_availability(
  user_id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid not null references public.organizations(id),
  is_available boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.technician_availability enable row level security;
grant select,insert,update on public.technician_availability to authenticated;
create policy technician_availability_read on public.technician_availability for select to authenticated
  using(public.is_org_member(organization_id));
create policy technician_availability_self_write on public.technician_availability for insert to authenticated
  with check(user_id=auth.uid());
create policy technician_availability_self_update on public.technician_availability for update to authenticated
  using(user_id=auth.uid())
  with check(user_id=auth.uid());

-- ============================================================================
-- 3) Equipment vendor routing
-- ============================================================================
alter table public.assets add column service_provider text not null default 'internal' check(service_provider in ('internal','external'));
alter table public.assets add column external_vendor_email text;
alter table public.assets add constraint assets_vendor_email_shape check(
  service_provider<>'external'
  or (external_vendor_email is not null and external_vendor_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')
);

create table public.work_order_vendor_requests(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  vendor_email text not null,
  status text not null default 'pending' check(status in ('pending','sent','failed')),
  error_message text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique(work_order_id)
);
alter table public.work_order_vendor_requests enable row level security;
grant select on public.work_order_vendor_requests to authenticated;
create policy work_order_vendor_requests_read on public.work_order_vendor_requests for select to authenticated
  using(public.is_org_member(organization_id));

-- get_asset_detail gains the two new vendor-routing columns. Output shape is changing, so drop
-- first (create or replace cannot add RETURNS TABLE columns).
drop function if exists public.get_asset_detail(uuid);
create function public.get_asset_detail(target_asset uuid)
returns table(
  id uuid,
  asset_code text,
  name text,
  category text,
  manufacturer text,
  model text,
  serial_number text,
  operational_status text,
  description text,
  gym_id uuid,
  area_id uuid,
  archived_at timestamptz,
  gyms jsonb,
  areas jsonb,
  replacement_value numeric,
  flagged_for_review boolean,
  flagged_reason text,
  flagged_at timestamptz,
  service_provider text,
  external_vendor_email text
)
language sql
stable
security definer
set search_path=''
as $$
  select
    a.id,
    a.asset_code,
    a.name,
    a.category,
    a.manufacturer,
    a.model,
    a.serial_number,
    a.operational_status::text,
    a.description,
    a.gym_id,
    a.area_id,
    a.archived_at,
    jsonb_build_object('name', g.name),
    case when ar.id is null then null else jsonb_build_object('name', ar.name) end,
    a.replacement_value,
    a.flagged_for_review,
    a.flagged_reason,
    a.flagged_at,
    a.service_provider,
    a.external_vendor_email
  from public.assets a
  join public.gyms g on g.id = a.gym_id
  left join public.areas ar on ar.id = a.area_id
  where a.id = target_asset
    and public.can_access_gym(a.organization_id, a.gym_id);
$$;
revoke all on function public.get_asset_detail(uuid) from public;
grant execute on function public.get_asset_detail(uuid) to authenticated;

-- Manager-only setter for the vendor-routing fields on an asset (the create/update-asset client
-- paths already write the rest of the asset's columns directly against the table under RLS; this
-- one RPC exists so the manufacturer/vendor-email combination is validated server-side as well as
-- by the table check constraint, with a clear error message instead of a raw 23514 violation).
create or replace function public.set_asset_service_provider(target_asset uuid,provider text,vendor_email text default null)
returns void language plpgsql security definer set search_path='' as $$
declare a public.assets;clean_email text:=nullif(trim(coalesce(vendor_email,'')),'');begin
  select * into a from public.assets where id=target_asset;
  if a.id is null then raise exception 'Equipment not found';end if;
  if not public.has_org_role(a.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  if provider not in ('internal','external') then raise exception 'Invalid service provider type';end if;
  if provider='external' then
    if clean_email is null then raise exception 'An external vendor e-mail is required';end if;
    if clean_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then raise exception 'Invalid vendor e-mail address';end if;
  end if;
  update public.assets set service_provider=provider,external_vendor_email=case when provider='external' then clean_email else null end,updated_at=now() where id=target_asset;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(a.organization_id,auth.uid(),'asset.service_provider_updated','asset',target_asset,jsonb_build_object('service_provider',provider,'external_vendor_email',case when provider='external' then clean_email else null end));
end$$;
revoke all on function public.set_asset_service_provider(uuid,text,text) from public;
grant execute on function public.set_asset_service_provider(uuid,text,text) to authenticated;

-- AI auto-assignment: picks the least-loaded, available internal technician, or routes to the
-- asset's external vendor when the equipment is flagged as externally serviced.
create or replace function public.auto_assign_work_order(target_work_order uuid)
returns table(mode text,assigned_user_id uuid,assigned_name text,vendor_email text)
language plpgsql security definer set search_path='' as $$
declare w public.work_orders;a public.assets;candidate record;begin
  select * into w from public.work_orders where id=target_work_order for update;
  if w.id is null then raise exception 'Work order not found';end if;
  if not public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  if w.status in ('completed','cancelled') then raise exception 'This work order is already closed';end if;
  if exists(select 1 from public.work_order_assignments x where x.work_order_id=w.id) then raise exception 'This work order already has an assigned technician';end if;

  select * into a from public.assets where id=w.asset_id;

  if a.service_provider='external' then
    if a.external_vendor_email is null then raise exception 'This equipment is marked as external service but has no vendor e-mail configured';end if;
    insert into public.work_order_vendor_requests(organization_id,work_order_id,vendor_email,status)
    values(w.organization_id,w.id,a.external_vendor_email,'pending')
    on conflict(work_order_id) do update set vendor_email=excluded.vendor_email,status='pending',sent_at=null,error_message=null;
    insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
    values(w.organization_id,auth.uid(),'work_order.vendor_requested','work_order',w.id,jsonb_build_object('vendor_email',a.external_vendor_email));
    return query select 'external'::text,null::uuid,null::text,a.external_vendor_email;
    return;
  end if;

  select m.user_id,coalesce(nullif(p.full_name,''),p.email,'Technician') as full_name
  into candidate
  from public.memberships m
  left join public.profiles p on p.id=m.user_id
  left join public.technician_availability ta on ta.user_id=m.user_id
  where m.organization_id=w.organization_id and m.status='active' and m.role='technician'
    and coalesce(ta.is_available,true)
  order by (
    select count(*) from public.work_order_assignments wa
    join public.work_orders wo2 on wo2.id=wa.work_order_id
    where wa.user_id=m.user_id and wo2.organization_id=w.organization_id and wo2.status in ('assigned','in_progress','on_hold')
  ) asc, random()
  limit 1;

  if candidate.user_id is null then raise exception 'No available technician found for this organization. Assign manually.';end if;

  perform public.assign_work_order_technician(w.id,candidate.user_id);
  return query select 'internal'::text,candidate.user_id,candidate.full_name,null::text;
end$$;
revoke all on function public.auto_assign_work_order(uuid) from public;
grant execute on function public.auto_assign_work_order(uuid) to authenticated;

-- Bulk convenience: run auto-assignment over every open, unassigned, non-vendor-pending work
-- order in the organization. Failures (e.g. no available technician) are skipped, not fatal.
create or replace function public.auto_assign_all_unassigned_work_orders(target_organization uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare wo record;done_count integer:=0;begin
  if not public.has_org_role(target_organization,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  for wo in
    select w.id from public.work_orders w
    where w.organization_id=target_organization and w.status='open'
      and not exists(select 1 from public.work_order_assignments x where x.work_order_id=w.id)
      and not exists(select 1 from public.work_order_vendor_requests v where v.work_order_id=w.id)
  loop
    begin
      perform public.auto_assign_work_order(wo.id);
      done_count:=done_count+1;
    exception when others then null;
    end;
  end loop;
  return done_count;
end$$;
revoke all on function public.auto_assign_all_unassigned_work_orders(uuid) from public;
grant execute on function public.auto_assign_all_unassigned_work_orders(uuid) to authenticated;

-- Called by the send-vendor-request-email Edge Function (authenticated as the manager who
-- triggered the request) to record the outcome of the actual e-mail send.
create or replace function public.mark_vendor_request_sent(target_work_order uuid,ok boolean,err text default null)
returns void language plpgsql security definer set search_path='' as $$
declare w public.work_orders;begin
  select * into w from public.work_orders where id=target_work_order;
  if w.id is null then raise exception 'Work order not found';end if;
  if not public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  update public.work_order_vendor_requests
  set status=case when ok then 'sent' else 'failed' end,
      sent_at=case when ok then now() else sent_at end,
      error_message=err
  where work_order_id=target_work_order;
end$$;
revoke all on function public.mark_vendor_request_sent(uuid,boolean,text) from public;
grant execute on function public.mark_vendor_request_sent(uuid,boolean,text) to authenticated;

notify pgrst,'reload schema';
