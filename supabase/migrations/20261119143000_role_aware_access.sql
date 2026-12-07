-- GymOps v0.6.9 corrected role-aware access and temporary-password authorization.
-- memberships baseline has no created_at column, so deterministic selection uses id.
create or replace function public.get_my_active_membership()
returns table(membership_id uuid,organization_id uuid,role public.membership_role,status public.record_status)
language sql stable security definer set search_path='' as $$
 select m.id,m.organization_id,m.role,m.status
 from public.memberships m
 where m.user_id=auth.uid() and m.status='active'
 order by m.id
 limit 1
$$;
revoke all on function public.get_my_active_membership() from public;
grant execute on function public.get_my_active_membership() to authenticated;

create or replace function public.can_administer_membership(target_membership uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.memberships target where target.id=target_membership and target.user_id<>auth.uid() and public.has_org_role(target.organization_id,array['organization_admin']::public.membership_role[]))
$$;
revoke all on function public.can_administer_membership(uuid) from public;grant execute on function public.can_administer_membership(uuid) to authenticated;

create or replace function public.get_membership_user_for_admin(target_membership uuid)
returns table(user_id uuid,email text,role public.membership_role,status public.record_status)
language sql stable security definer set search_path='' as $$
 select m.user_id,p.email,m.role,m.status from public.memberships m join public.profiles p on p.id=m.user_id where m.id=target_membership and m.user_id<>auth.uid() and public.has_org_role(m.organization_id,array['organization_admin']::public.membership_role[])
$$;
revoke all on function public.get_membership_user_for_admin(uuid) from public;grant execute on function public.get_membership_user_for_admin(uuid) to authenticated;

create or replace function public.audit_temporary_password_set(target_membership uuid)
returns void language plpgsql security definer set search_path='' as $$
declare m public.memberships;begin select * into m from public.memberships where id=target_membership;if m.id is null or m.user_id=auth.uid() or not public.has_org_role(m.organization_id,array['organization_admin']::public.membership_role[]) then raise exception 'Not authorized';end if;insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(m.organization_id,auth.uid(),'user.temporary_password_set','membership',m.id,jsonb_build_object('target_user_id',m.user_id));end $$;
revoke all on function public.audit_temporary_password_set(uuid) from public;grant execute on function public.audit_temporary_password_set(uuid) to authenticated;
