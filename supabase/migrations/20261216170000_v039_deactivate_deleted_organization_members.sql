-- GymOps v0.39: deleting a REAL client organization must actually work.
--
-- Bug: v0.37's owner_delete_organization refused to run unless the organization had ZERO active
-- members and ZERO rows in any table anywhere (equipment, work orders, requests, etc.). Every real
-- client organization has both, by definition, so the owner could never actually delete one - the
-- RPC always raised an exception, which the UI surfaced as a small error message far from the
-- button. From the owner's perspective, clicking "Delete organization" simply "did nothing".
--
-- Fix: deletion no longer requires moving members out or clearing data first. Soft-deleting an
-- organization now DEACTIVATES it in place - its members keep their membership rows (so a restore
-- is still perfectly lossless) but immediately lose all access: every RLS-backed read/write goes
-- through get_my_active_membership(), so excluding memberships of soft-deleted organizations there
-- blocks is_org_member/can_access_gym/has_org_role everywhere in one place. Signing in also now
-- distinguishes "no organization at all" from "your organization was deactivated" and shows a
-- dedicated, friendly message instead of silently refusing access or offering onboarding.

-- get_my_active_membership is the single source of truth every authorization primitive resolves
-- through (see v0.32/v0.35) - excluding deleted organizations here deactivates members everywhere
-- at once (RLS reads/writes, RPCs, everything) without touching a single membership row.
create or replace function public.get_my_active_membership()
returns table(membership_id uuid,organization_id uuid,role public.membership_role,status public.record_status)
language plpgsql stable security definer set search_path='' as $$
declare selected uuid;
begin
  select p.active_membership_id into selected from public.profiles p where p.id=auth.uid();
  if selected is not null and exists(
    select 1 from public.memberships m join public.organizations o on o.id=m.organization_id
    where m.id=selected and m.user_id=auth.uid() and m.status='active' and o.deleted_at is null
  ) then
    return query select m.id,m.organization_id,m.role,m.status from public.memberships m where m.id=selected;
    return;
  end if;
  return query
    select m.id,m.organization_id,m.role,m.status
    from public.memberships m join public.organizations o on o.id=m.organization_id
    where m.user_id=auth.uid() and m.status='active' and o.deleted_at is null
    order by m.id limit 1;
end$$;
revoke all on function public.get_my_active_membership() from public;
grant execute on function public.get_my_active_membership() to authenticated;

-- owner_delete_organization: dropped the "zero active members"/"zero data anywhere" guards - a
-- real client's data and members are exactly what we are deactivating, not a blocker. The owner
-- auth check, already-deleted check and exact-name confirmation remain as the real safety net.
drop function if exists public.owner_delete_organization(uuid,text);
create or replace function public.owner_delete_organization(target_org_id uuid,confirm_name text)
returns void language plpgsql security definer set search_path='' as $$
declare org_name text; already_deleted boolean;
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  select name,deleted_at is not null into org_name,already_deleted from public.organizations where id=target_org_id;
  if org_name is null then raise exception 'Organization not found'; end if;
  if already_deleted then raise exception 'Organization is already deleted'; end if;
  if trim(coalesce(confirm_name,''))<>org_name then raise exception 'Confirmation name does not match the organization name'; end if;
  delete from public.memberships where organization_id=target_org_id and granted_by_owner;
  update public.organizations set deleted_at=now(),deleted_by=auth.uid() where id=target_org_id;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(target_org_id,auth.uid(),'organization.soft_deleted_by_owner','organization',target_org_id,jsonb_build_object('organization_name',org_name));
end$$;
revoke all on function public.owner_delete_organization(uuid,text) from public;
grant execute on function public.owner_delete_organization(uuid,text) to authenticated;

-- get_my_access_status lets the client tell apart "this account has no organization at all"
-- (normal onboarding flow) from "this account's organization was deactivated" (show the dedicated
-- subscription-deactivated message instead) - it must bypass RLS (unlike is_org_member) because a
-- deactivated member's own membership row is no longer visible to them under RLS.
create or replace function public.get_my_access_status()
returns table(has_active_membership boolean,organization_deactivated boolean)
language plpgsql stable security definer set search_path='' as $$
declare active_ok boolean; active_deactivated boolean;
begin
  select exists(
    select 1 from public.memberships m join public.organizations o on o.id=m.organization_id
    where m.user_id=auth.uid() and m.status='active' and o.deleted_at is null
  ) into active_ok;
  select exists(
    select 1 from public.memberships m join public.organizations o on o.id=m.organization_id
    where m.user_id=auth.uid() and m.status='active' and o.deleted_at is not null
  ) into active_deactivated;
  return query select active_ok,(not active_ok and active_deactivated);
end$$;
revoke all on function public.get_my_access_status() from public;
grant execute on function public.get_my_access_status() to authenticated;

notify pgrst,'reload schema';
