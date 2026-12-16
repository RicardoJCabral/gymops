-- GymOps v0.36: the platform owner's temporary support-access membership (granted_by_owner=true,
-- created by owner_enter_organization) must never appear as a "user" anywhere a human reads
-- organization membership - it is an internal support-session implementation detail, not a real
-- team member.
--
-- Bug reported by user: after creating a new gym from the Owner area and then entering it (to
-- verify it / create its first real data), the owner's own account showed up in that
-- organization's "Team & access" (Users) screen and in the Owner area's "View members" list - as
-- if it were a real user. This also made owner_move_user_to_organization unusable for that row
-- (moving it back to the owner's real home organization hits the unique(organization_id,user_id)
-- constraint there, since the owner already has a real membership in their home org) and could
-- have blocked owner_delete_organization's "still has active members" guard purely because of the
-- owner's own support session.
--
-- v0.32's list_organizations_for_owner already excluded granted_by_owner rows from member_count -
-- this migration applies the same exclusion everywhere else memberships are listed or counted as
-- "real users": list_organization_members (in-app Users screen), owner_list_organization_members
-- (Owner area member list), and owner_delete_organization's active-members guard. It also hardens
-- owner_move_user_to_organization to refuse moving a support-session membership outright (the
-- owner should use "Exit support session" instead, which already cleans it up correctly).

create or replace function public.list_organization_members()
returns table(membership_id uuid,user_id uuid,full_name text,email text,role public.membership_role,status public.record_status,organization_id uuid)
language sql stable security definer set search_path='' as $$
  select m.id,m.user_id,coalesce(nullif(p.full_name,''),p.email,'User'),p.email,m.role,m.status,m.organization_id
  from public.memberships m
  join public.profiles p on p.id=m.user_id
  where public.has_org_role(m.organization_id,array['organization_admin']::public.membership_role[])
    and not m.granted_by_owner
  order by coalesce(nullif(p.full_name,''),p.email)
$$;
revoke all on function public.list_organization_members() from public;
grant execute on function public.list_organization_members() to authenticated;

create or replace function public.owner_list_organization_members(target_org uuid)
returns table(membership_id uuid,user_id uuid,email text,full_name text,role public.membership_role,status public.record_status)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  return query
  select m.id,m.user_id,p.email,p.full_name,m.role,m.status
  from public.memberships m
  join public.profiles p on p.id=m.user_id
  where m.organization_id=target_org and not m.granted_by_owner
  order by p.full_name;
end$$;
revoke all on function public.owner_list_organization_members(uuid) from public;
grant execute on function public.owner_list_organization_members(uuid) to authenticated;

create or replace function public.owner_move_user_to_organization(target_membership_id uuid,destination_org_id uuid,new_role public.membership_role,destination_gym_ids uuid[] default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare src_user_id uuid; src_org_id uuid; src_org_name text; dest_org_name text; new_membership_id uuid; bad_gym_count integer; src_granted_by_owner boolean;
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  select m.user_id,m.organization_id,m.granted_by_owner into src_user_id,src_org_id,src_granted_by_owner from public.memberships m where m.id=target_membership_id;
  if src_user_id is null then raise exception 'Membership not found'; end if;
  if src_granted_by_owner then raise exception 'This is a platform-owner support session, not a real user. Exit the support session instead of moving it.'; end if;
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
  if exists(select 1 from public.memberships where organization_id=target_org_id and not granted_by_owner) then
    raise exception 'Organization still has active members. Move them to another organization first.';
  end if;
  delete from public.memberships where organization_id=target_org_id and granted_by_owner;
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
