-- GymOps v0.35: scope org/gym authorization to the caller's ACTIVE membership only.
--
-- Bug: is_org_member/can_access_gym/has_org_role checked "does this user have ANY active
-- membership row matching organization X", not "is organization X the user's CURRENTLY ACTIVE
-- org". This was harmless while every user only ever had a single active membership, but v0.32's
-- owner_enter_organization grants the platform owner a second real, active membership (in the
-- client org being entered) while leaving their original membership untouched. From that point
-- on, every list screen that relies purely on RLS (no explicit organization_id filter - the vast
-- majority of them: assets, work_orders, gyms, checklists, parts, notification_rules, etc.) would
-- return rows from BOTH organizations merged together, because RLS allowed access to either one.
-- Reported symptom: after creating+entering a new gym from the Owner area, the owner's own user
-- saw equipment/data from their original gym mixed into the new one.
--
-- Fix: these three authorization primitives now resolve through get_my_active_membership() (the
-- same "single source of truth for which org am I acting in" already used by get_my_profile/
-- owner_enter_organization/owner_exit_support_session) instead of matching any active membership
-- row. For the overwhelming majority of users (exactly one active membership, ever), this is a
-- no-op - get_my_active_membership() simply returns their only membership. It only changes
-- behavior for accounts with more than one simultaneous active membership (currently only
-- possible via the owner support-access flow), correctly scoping them to whichever org is
-- currently selected and preventing cross-tenant data leakage.

create or replace function public.is_org_member(org uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.get_my_active_membership() am where am.organization_id=org)
$$;

create or replace function public.can_access_gym(org uuid, gym uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.get_my_active_membership() am
    where am.organization_id=org
      and (am.role in ('organization_admin','maintenance_manager')
           or exists(select 1 from public.membership_gyms mg where mg.membership_id=am.membership_id and mg.gym_id=gym))
  )
$$;

create or replace function public.has_org_role(org uuid, allowed_roles public.membership_role[]) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.get_my_active_membership() am where am.organization_id=org and am.role=any(allowed_roles))
$$;

notify pgrst,'reload schema';
