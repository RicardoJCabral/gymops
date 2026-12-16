-- GymOps v0.32: Platform-owner support access ("enter client environment") + owner-created clients.
--
-- Builds on v0.31's platform-owner backoffice. Lets the owner temporarily "enter" any client
-- organization to manually fix data for support requests, reusing the EXACT SAME app screens a
-- real organization_admin would use - no RLS policy changes needed anywhere, because the owner
-- simply receives a real, clearly-tagged membership row for the duration of the support session.
-- Also lets the owner create brand-new client organizations directly from the backoffice.

alter table public.memberships add column if not exists granted_by_owner boolean not null default false;
alter table public.profiles add column if not exists active_membership_id uuid references public.memberships(id) on delete set null;

-- get_my_active_membership now prefers the caller's explicitly-selected active membership (set by
-- owner_enter_organization/owner_exit_support_session) over the old arbitrary "order by id limit 1"
-- pick. Everyone else only ever has one active membership, so this changes nothing for them.
create or replace function public.get_my_active_membership()
returns table(membership_id uuid,organization_id uuid,role public.membership_role,status public.record_status)
language plpgsql stable security definer set search_path='' as $$
declare selected uuid;
begin
  select p.active_membership_id into selected from public.profiles p where p.id=auth.uid();
  if selected is not null and exists(select 1 from public.memberships m where m.id=selected and m.user_id=auth.uid() and m.status='active') then
    return query select m.id,m.organization_id,m.role,m.status from public.memberships m where m.id=selected;
    return;
  end if;
  return query select m.id,m.organization_id,m.role,m.status from public.memberships m where m.user_id=auth.uid() and m.status='active' order by m.id limit 1;
end$$;
revoke all on function public.get_my_active_membership() from public;
grant execute on function public.get_my_active_membership() to authenticated;

-- get_my_profile now resolves the organization/role through get_my_active_membership (single
-- source of truth for "which org am I acting in") and surfaces is_owner_support_session so the
-- client can render a "you are in support mode" banner with an exit action.
drop function if exists public.get_my_profile();
create function public.get_my_profile()
returns table(id uuid,email text,full_name text,phone_country_code text,phone text,preferred_language text,role public.membership_role,organization_name text,status public.record_status,fiscal_number text,hourly_rate numeric,org_plan_tier text,is_platform_owner boolean,is_owner_support_session boolean)
language sql stable security definer set search_path='' as $$
  select p.id,p.email,p.full_name,p.phone_country_code,p.phone,p.preferred_language,
    am.role,o.name,am.status,p.fiscal_number,p.hourly_rate,o.plan_tier,p.is_platform_owner,
    coalesce(m.granted_by_owner,false)
  from public.profiles p
  left join public.get_my_active_membership() am on true
  left join public.organizations o on o.id=am.organization_id
  left join public.memberships m on m.id=am.membership_id
  where p.id=auth.uid()
$$;
revoke all on function public.get_my_profile() from public;
grant execute on function public.get_my_profile() to authenticated;

-- member_count must not be inflated by the owner's own temporary support memberships.
create or replace function public.list_organizations_for_owner()
returns table(id uuid,name text,slug text,status public.record_status,plan_tier text,created_at timestamptz,gym_count bigint,member_count bigint,work_order_count bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  return query
  select o.id,o.name,o.slug,o.status,o.plan_tier,o.created_at,
    (select count(*) from public.gyms g where g.organization_id=o.id),
    (select count(*) from public.memberships m where m.organization_id=o.id and m.status='active' and not m.granted_by_owner),
    (select count(*) from public.work_orders w where w.organization_id=o.id)
  from public.organizations o
  order by o.created_at desc;
end$$;
revoke all on function public.list_organizations_for_owner() from public;
grant execute on function public.list_organizations_for_owner() to authenticated;

-- Owner creates a brand-new client organization + its first gym, without becoming a member of it
-- (support entry is a separate, audited, opt-in step via owner_enter_organization below).
create or replace function public.owner_create_organization(organization_name text,gym_name text,organization_timezone text default 'Europe/Lisbon',organization_language text default 'pt-PT')
returns jsonb language plpgsql security definer set search_path='' as $$
declare org_id uuid; gym_id uuid; org_slug text;
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  if length(trim(organization_name))<2 or length(trim(gym_name))<2 then raise exception 'Names must contain at least 2 characters'; end if;
  org_slug:=lower(regexp_replace(trim(organization_name),'[^a-zA-Z0-9]+','-','g'))||'-'||substr(gen_random_uuid()::text,1,8);
  insert into public.organizations(name,slug,default_language,timezone) values(trim(organization_name),org_slug,organization_language,organization_timezone) returning id into org_id;
  insert into public.gyms(organization_id,name,timezone) values(org_id,trim(gym_name),organization_timezone) returning id into gym_id;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(org_id,auth.uid(),'organization.created_by_owner','organization',org_id,jsonb_build_object('name',trim(organization_name)));
  return jsonb_build_object('organization_id',org_id,'gym_id',gym_id);
end$$;
revoke all on function public.owner_create_organization(text,text,text,text) from public;
grant execute on function public.owner_create_organization(text,text,text,text) to authenticated;

-- Owner enters a client organization: grants themselves a tagged organization_admin membership
-- if they don't already have one there, switches their active context to it, and audit-logs the
-- entry. From here on the owner simply uses the normal app (dashboard, assets, work orders,
-- users...) exactly like any organization_admin of that org - every existing RLS policy already
-- authorizes this correctly because it is a real membership row.
create or replace function public.owner_enter_organization(target_org uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare mid uuid;
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  if not exists(select 1 from public.organizations where id=target_org) then raise exception 'Organization not found'; end if;
  select id into mid from public.memberships where organization_id=target_org and user_id=auth.uid() and status='active';
  if mid is null then
    insert into public.memberships(organization_id,user_id,role,status,granted_by_owner)
    values(target_org,auth.uid(),'organization_admin','active',true)
    returning id into mid;
  end if;
  update public.profiles set active_membership_id=mid where id=auth.uid();
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(target_org,auth.uid(),'owner.entered_organization','membership',mid,'{}'::jsonb);
  return mid;
end$$;
revoke all on function public.owner_enter_organization(uuid) from public;
grant execute on function public.owner_enter_organization(uuid) to authenticated;

-- Owner exits the current support session: switches active context back to none (so
-- get_my_active_membership falls back to the owner's own real membership, if any) and, only when
-- the membership they are leaving was granted by this very support flow, removes it and
-- audit-logs the exit - so the owner never accumulates standing admin access to every client
-- they've ever supported.
create or replace function public.owner_exit_support_session()
returns void language plpgsql security definer set search_path='' as $$
declare mid uuid; org_id uuid; is_granted boolean;
begin
  select p.active_membership_id into mid from public.profiles p where p.id=auth.uid();
  if mid is null then return; end if;
  select organization_id,granted_by_owner into org_id,is_granted from public.memberships where id=mid and user_id=auth.uid();
  update public.profiles set active_membership_id=null where id=auth.uid();
  if is_granted then
    insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
    values(org_id,auth.uid(),'owner.exited_organization','membership',mid,'{}'::jsonb);
    delete from public.memberships where id=mid and granted_by_owner=true;
  end if;
end$$;
revoke all on function public.owner_exit_support_session() from public;
grant execute on function public.owner_exit_support_session() to authenticated;

-- Only the platform owner may seed a client organization's first organization_admin through the
-- invitation flow; everyone else keeps the original restriction (admins cannot be created by
-- inviting - they must either self-onboard or be seeded by the owner).
create or replace function public.complete_organization_invitation(
  target_organization uuid,
  invited_user uuid,
  invited_email text,
  invited_full_name text,
  invited_role public.membership_role
) returns uuid language plpgsql security definer set search_path='' as $$
declare membership_id uuid;existing_role public.membership_role;begin
  if auth.uid() is null or not public.has_org_role(target_organization,array['organization_admin']::public.membership_role[]) then raise exception 'Not authorized';end if;
  if invited_user=auth.uid() then raise exception 'You cannot invite your own administrator account as another role';end if;
  if invited_role='organization_admin' and not public.am_i_platform_owner() then raise exception 'Organization Admin cannot be assigned through invitation';end if;
  if not exists(select 1 from auth.users u where u.id=invited_user and lower(u.email)=lower(trim(invited_email))) then raise exception 'Invited Auth user does not match email';end if;
  select role into existing_role from public.memberships where organization_id=target_organization and user_id=invited_user for update;
  if existing_role='organization_admin' then raise exception 'An existing Organization Admin cannot be changed through an invitation';end if;
  insert into public.profiles(id,email,full_name,preferred_language)
  values(invited_user,lower(trim(invited_email)),trim(invited_full_name),'pt-PT')
  on conflict(id) do update set email=excluded.email,full_name=excluded.full_name;
  insert into public.memberships(organization_id,user_id,role,status)
  values(target_organization,invited_user,invited_role,'active')
  on conflict(organization_id,user_id) do update set role=excluded.role,status='active'
  returning id into membership_id;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(target_organization,auth.uid(),'user.invited_or_updated','membership',membership_id,jsonb_build_object('email',lower(trim(invited_email)),'role',invited_role));
  return membership_id;
end $$;
revoke all on function public.complete_organization_invitation(uuid,uuid,text,text,public.membership_role) from public;
grant execute on function public.complete_organization_invitation(uuid,uuid,text,text,public.membership_role) to authenticated;

notify pgrst,'reload schema';
