-- v0.34: lets the platform owner fix a common support case - a user signs up thinking they
-- will join an existing gym/chain but ends up creating a brand-new (wrong) organization
-- instead, since self-registration (complete_organization_onboarding) always creates a new
-- organization and never joins an existing one. The owner can now:
--   1) list a given organization's members (owner_list_organization_members)
--   2) move a specific membership to the correct organization, with a role and optional
--      gym scoping (owner_move_user_to_organization)
--   3) delete the now-empty, mistakenly-created organization (owner_delete_organization),
--      guarded so it only succeeds when there is no real business data left in it.
--
-- platform_owner_audit_logs is a new, FK-free audit trail (unlike public.audit_logs, which
-- requires organization_id to reference a still-existing organization) so the owner keeps a
-- record of organizations they deleted even after the organization row itself is gone.

create table if not exists public.platform_owner_audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  organization_name text not null,
  actor_user_id uuid references auth.users(id),
  action text not null,
  changes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.platform_owner_audit_logs enable row level security;
grant select on public.platform_owner_audit_logs to authenticated;
create policy platform_owner_audit_logs_read_owner on public.platform_owner_audit_logs for select to authenticated
using (public.am_i_platform_owner());

create or replace function public.owner_list_organization_members(target_org uuid)
returns table(membership_id uuid,user_id uuid,email text,full_name text,role public.membership_role,status public.record_status)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  return query
  select m.id,m.user_id,p.email,p.full_name,m.role,m.status
  from public.memberships m
  join public.profiles p on p.id=m.user_id
  where m.organization_id=target_org
  order by p.full_name;
end$$;
revoke all on function public.owner_list_organization_members(uuid) from public;
grant execute on function public.owner_list_organization_members(uuid) to authenticated;

create or replace function public.owner_list_organization_gyms(target_org uuid)
returns table(id uuid,name text)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  return query select g.id,g.name from public.gyms g where g.organization_id=target_org order by g.name;
end$$;
revoke all on function public.owner_list_organization_gyms(uuid) from public;
grant execute on function public.owner_list_organization_gyms(uuid) to authenticated;

create or replace function public.owner_move_user_to_organization(target_membership_id uuid,destination_org_id uuid,new_role public.membership_role,destination_gym_ids uuid[] default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare src_user_id uuid; src_org_id uuid; src_org_name text; dest_org_name text; new_membership_id uuid; bad_gym_count integer;
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  select m.user_id,m.organization_id into src_user_id,src_org_id from public.memberships m where m.id=target_membership_id;
  if src_user_id is null then raise exception 'Membership not found'; end if;
  select name into src_org_name from public.organizations where id=src_org_id;
  select name into dest_org_name from public.organizations where id=destination_org_id;
  if dest_org_name is null then raise exception 'Destination organization not found'; end if;
  if destination_gym_ids is not null and array_length(destination_gym_ids,1)>0 then
    select count(*) into bad_gym_count from unnest(destination_gym_ids) gid where not exists(select 1 from public.gyms g where g.id=gid and g.organization_id=destination_org_id);
    if bad_gym_count>0 then raise exception 'One or more gyms do not belong to the destination organization'; end if;
  end if;
  delete from public.memberships where id=target_membership_id;
  insert into public.memberships(organization_id,user_id,role,status) values(destination_org_id,src_user_id,new_role,'active') returning id into new_membership_id;
  if destination_gym_ids is not null and array_length(destination_gym_ids,1)>0 then
    insert into public.membership_gyms(membership_id,gym_id) select new_membership_id,gid from unnest(destination_gym_ids) gid;
  end if;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(destination_org_id,auth.uid(),'user.moved_to_organization_by_owner','membership',new_membership_id,jsonb_build_object('user_id',src_user_id,'from_organization_id',src_org_id,'from_organization_name',src_org_name,'to_organization_id',destination_org_id,'to_organization_name',dest_org_name,'new_role',new_role));
  return new_membership_id;
end$$;
revoke all on function public.owner_move_user_to_organization(uuid,uuid,public.membership_role,uuid[]) from public;
grant execute on function public.owner_move_user_to_organization(uuid,uuid,public.membership_role,uuid[]) to authenticated;

create or replace function public.owner_delete_organization(target_org_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare org_name text; rec record; has_rows boolean;
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  select name into org_name from public.organizations where id=target_org_id;
  if org_name is null then raise exception 'Organization not found'; end if;
  if exists(select 1 from public.memberships where organization_id=target_org_id) then
    raise exception 'Organization still has active members. Move them to another organization first.';
  end if;
  for rec in
    select c.table_name from information_schema.columns c
    join information_schema.tables t on t.table_schema=c.table_schema and t.table_name=c.table_name and t.table_type='BASE TABLE'
    where c.table_schema='public' and c.column_name='organization_id'
      and c.table_name not in ('organizations','memberships','gyms','areas','audit_logs','platform_owner_audit_logs')
  loop
    execute format('select exists(select 1 from public.%I where organization_id=$1)',rec.table_name) into has_rows using target_org_id;
    if has_rows then
      raise exception 'Organization "%" still has data in %; move or remove that data before deleting.',org_name,rec.table_name;
    end if;
  end loop;
  insert into public.platform_owner_audit_logs(organization_id,organization_name,actor_user_id,action,changes)
  values(target_org_id,org_name,auth.uid(),'organization.deleted_by_owner',jsonb_build_object('organization_id',target_org_id,'organization_name',org_name));
  delete from public.audit_logs where organization_id=target_org_id;
  delete from public.areas where organization_id=target_org_id;
  delete from public.gyms where organization_id=target_org_id;
  delete from public.organizations where id=target_org_id;
end$$;
revoke all on function public.owner_delete_organization(uuid) from public;
grant execute on function public.owner_delete_organization(uuid) to authenticated;

notify pgrst,'reload schema';
