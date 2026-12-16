-- GymOps v0.31: Platform-owner backoffice.
-- Lets the app owner (not an org member) view every organization/subscription and change a
-- plan tier manually, so they can give support and manage trials without touching the DB by hand
-- for day-to-day work.
--
-- There is intentionally NO self-service or RPC way to grant is_platform_owner - it must be set
-- once, manually, via a direct SQL statement run by the owner themselves, e.g.:
--   update public.profiles set is_platform_owner=true where email='you@example.com';
-- Exposing this via an RPC or UI would let any authenticated user attempt privilege escalation.

alter table public.profiles add column if not exists is_platform_owner boolean not null default false;

create or replace function public.am_i_platform_owner()
returns boolean language sql stable security definer set search_path='' as $$
  select coalesce((select p.is_platform_owner from public.profiles p where p.id=auth.uid()),false)
$$;
revoke all on function public.am_i_platform_owner() from public;
grant execute on function public.am_i_platform_owner() to authenticated;

-- get_my_profile gains is_platform_owner so the client can gate the "Owner area" entry point
-- using a call it already makes on every profile load, with no extra round trip.
drop function if exists public.get_my_profile();
create function public.get_my_profile()
returns table(id uuid,email text,full_name text,phone_country_code text,phone text,preferred_language text,role public.membership_role,organization_name text,status public.record_status,fiscal_number text,hourly_rate numeric,org_plan_tier text,is_platform_owner boolean)
language sql stable security definer set search_path='' as $$
  select p.id,p.email,p.full_name,p.phone_country_code,p.phone,p.preferred_language,m.role,o.name,m.status,p.fiscal_number,p.hourly_rate,o.plan_tier,p.is_platform_owner
  from public.profiles p
  left join public.memberships m on m.user_id=p.id and m.status='active'
  left join public.organizations o on o.id=m.organization_id
  where p.id=auth.uid()
  order by m.id
  limit 1
$$;
revoke all on function public.get_my_profile() from public;
grant execute on function public.get_my_profile() to authenticated;

create or replace function public.list_organizations_for_owner()
returns table(id uuid,name text,slug text,status public.record_status,plan_tier text,created_at timestamptz,gym_count bigint,member_count bigint,work_order_count bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  return query
  select o.id,o.name,o.slug,o.status,o.plan_tier,o.created_at,
    (select count(*) from public.gyms g where g.organization_id=o.id),
    (select count(*) from public.memberships m where m.organization_id=o.id and m.status='active'),
    (select count(*) from public.work_orders w where w.organization_id=o.id)
  from public.organizations o
  order by o.created_at desc;
end$$;
revoke all on function public.list_organizations_for_owner() from public;
grant execute on function public.list_organizations_for_owner() to authenticated;

create or replace function public.set_organization_plan_tier(target_org uuid,new_plan_tier text)
returns void language plpgsql security definer set search_path='' as $$
declare old_tier text;
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  if new_plan_tier not in ('free','premium','gold') then raise exception 'Invalid plan tier'; end if;
  select plan_tier into old_tier from public.organizations where id=target_org;
  if old_tier is null then raise exception 'Organization not found'; end if;
  update public.organizations set plan_tier=new_plan_tier,updated_at=now() where id=target_org;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(target_org,auth.uid(),'organization.plan_tier_changed_by_owner','organization',target_org,jsonb_build_object('old_plan_tier',old_tier,'new_plan_tier',new_plan_tier));
end$$;
revoke all on function public.set_organization_plan_tier(uuid,text) from public;
grant execute on function public.set_organization_plan_tier(uuid,text) to authenticated;

notify pgrst,'reload schema';
