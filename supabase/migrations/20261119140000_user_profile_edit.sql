-- GymOps v0.6.8: secure profile/member editing without sending a new invitation.
create or replace function public.update_organization_user_profile(
  target_membership uuid,
  new_full_name text,
  new_role public.membership_role,
  new_status public.record_status
) returns table(user_id uuid,email text,full_name text,role public.membership_role,status public.record_status)
language plpgsql security definer set search_path='' as $$
declare m public.memberships;old_name text;old_role public.membership_role;old_status public.record_status;begin
  select * into m from public.memberships where id=target_membership for update;
  if m.id is null or not public.has_org_role(m.organization_id,array['organization_admin']::public.membership_role[]) then raise exception 'Not authorized';end if;
  if length(trim(coalesce(new_full_name,'')))<2 then raise exception 'Full name must contain at least 2 characters';end if;
  old_role:=m.role;old_status:=m.status;select p.full_name into old_name from public.profiles p where p.id=m.user_id;
  if m.user_id=auth.uid() and (new_role<>'organization_admin' or new_status<>'active') then raise exception 'You cannot remove your own active Organization Admin access';end if;
  if old_role='organization_admin' and new_role<>'organization_admin' then raise exception 'Organization Admin role changes require a dedicated admin transfer workflow';end if;
  update public.profiles p set full_name=trim(new_full_name) where p.id=m.user_id;
  update public.memberships x set role=new_role,status=new_status where x.id=m.id;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(m.organization_id,auth.uid(),'user.profile_updated','membership',m.id,jsonb_build_object('old_name',old_name,'new_name',trim(new_full_name),'old_role',old_role,'new_role',new_role,'old_status',old_status,'new_status',new_status));
  return query select m.user_id,p.email,p.full_name,x.role,x.status from public.profiles p join public.memberships x on x.user_id=p.id and x.id=m.id where p.id=m.user_id;
end $$;
revoke all on function public.update_organization_user_profile(uuid,text,public.membership_role,public.record_status) from public;
grant execute on function public.update_organization_user_profile(uuid,text,public.membership_role,public.record_status) to authenticated;
