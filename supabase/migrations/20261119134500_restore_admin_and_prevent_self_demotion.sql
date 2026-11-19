-- GymOps v0.6.7 emergency recovery and permanent protection.
-- Recover memberships where an administrator invited their own email and the invitation audit proves
-- that the same user changed their own membership away from organization_admin.
with affected as (
  select distinct m.id
  from public.memberships m
  join public.audit_logs a
    on a.organization_id=m.organization_id
   and a.entity_type='membership'
   and a.entity_id=m.id
   and a.actor_user_id=m.user_id
   and a.action='user.invited_or_updated'
  where m.role <> 'organization_admin'
    and a.changes->>'email' = (select lower(u.email) from auth.users u where u.id=m.user_id)
)
update public.memberships m
set role='organization_admin',status='active'
from affected x
where m.id=x.id;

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
  if invited_role='organization_admin' then raise exception 'Organization Admin cannot be assigned through invitation';end if;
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
