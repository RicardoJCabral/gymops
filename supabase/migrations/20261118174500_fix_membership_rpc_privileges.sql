-- GymOps v0.6.3: SECURITY DEFINER helpers need table privileges owned by their function owner.
-- Client access remains constrained by RLS and RPC authorization.
grant select on public.memberships to authenticated;
grant select on public.profiles to authenticated;

-- Recreate helper explicitly as SECURITY DEFINER and with fixed search path.
create or replace function public.list_organization_members()
returns table(membership_id uuid,user_id uuid,full_name text,email text,role public.membership_role,status public.record_status,organization_id uuid)
language sql stable security definer set search_path='' as $$
  select m.id,m.user_id,coalesce(nullif(p.full_name,''),p.email,'User'),p.email,m.role,m.status,m.organization_id
  from public.memberships m
  join public.profiles p on p.id=m.user_id
  where public.has_org_role(m.organization_id,array['organization_admin']::public.membership_role[])
  order by coalesce(nullif(p.full_name,''),p.email)
$$;
revoke all on function public.list_organization_members() from public;
grant execute on function public.list_organization_members() to authenticated;

create or replace function public.update_organization_member(target_membership uuid,new_role public.membership_role,new_status public.record_status)
returns void language plpgsql security definer set search_path='' as $$
declare m public.memberships;old_role public.membership_role;old_status public.record_status;begin
 select * into m from public.memberships where id=target_membership for update;
 if m.id is null or not public.has_org_role(m.organization_id,array['organization_admin']::public.membership_role[]) then raise exception 'Not authorized';end if;
 old_role:=m.role;old_status:=m.status;
 if m.user_id=auth.uid() and (new_role<>'organization_admin' or new_status<>'active') then raise exception 'You cannot remove your own active Organization Admin access';end if;
 update public.memberships set role=new_role,status=new_status where id=m.id;
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
 values(m.organization_id,auth.uid(),'membership.updated','membership',m.id,jsonb_build_object('old_role',old_role,'new_role',new_role,'old_status',old_status,'new_status',new_status));
end $$;
revoke all on function public.update_organization_member(uuid,public.membership_role,public.record_status) from public;
grant execute on function public.update_organization_member(uuid,public.membership_role,public.record_status) to authenticated;
