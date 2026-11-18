-- GymOps v0.3: grants, asset authorization and auditable CRUD support.
grant usage on schema public to authenticated;
grant select on public.organizations, public.profiles, public.memberships, public.membership_gyms, public.gyms, public.areas, public.assets to authenticated;
grant insert, update on public.assets to authenticated;

create or replace function public.has_org_role(org uuid, allowed_roles public.membership_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.memberships m where m.organization_id=org and m.user_id=(select auth.uid()) and m.status='active' and m.role=any(allowed_roles))
$$;

create policy assets_insert_manager on public.assets for insert to authenticated
with check (
  public.can_access_gym(organization_id,gym_id)
  and public.has_org_role(organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[])
  and (area_id is null or exists(select 1 from public.areas a where a.id=area_id and a.organization_id=organization_id and a.gym_id=gym_id))
);
create policy assets_update_manager on public.assets for update to authenticated
using (public.can_access_gym(organization_id,gym_id) and public.has_org_role(organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]))
with check (public.can_access_gym(organization_id,gym_id) and public.has_org_role(organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]));

create sequence if not exists public.asset_code_seq;
revoke all on sequence public.asset_code_seq from public, anon, authenticated;
create or replace function public.next_asset_code() returns text language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid(); org uuid; n bigint;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  select organization_id into org from public.memberships where user_id=uid and status='active' order by id limit 1;
  if org is null then raise exception 'No active organization'; end if;
  if not public.has_org_role(org,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Insufficient permissions'; end if;
  n := nextval('public.asset_code_seq');
  return 'AST-' || lpad(n::text,6,'0');
end $$;
grant execute on function public.next_asset_code() to authenticated;
