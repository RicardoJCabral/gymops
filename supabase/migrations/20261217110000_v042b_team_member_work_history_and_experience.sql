-- v0.42b: team member details — work history and "most experienced category" (per the asset's
-- `category` field, computed from completed work orders the member was assigned to).
--
-- Reported gap: opening a team member from the "Team & access" list only showed an edit form
-- (name/role/status/gyms) with no way to see what work they've actually done or what equipment
-- category they have the most experience with. The user also asked for the top category to
-- optionally be visible directly in the team list next to each member.
--
-- Three new RPCs, authorized the same way as the existing membership-management RPCs
-- (get_membership_gyms): organization_admin or maintenance_manager only.
--   1) get_member_work_history(target_membership): a single member's recent assigned work orders.
--   2) get_member_top_categories(target_membership): a single member's completed-work-order count
--      per asset category, most experienced first.
--   3) get_team_top_categories(): the same per-category completed counts for every member across
--      every organization the caller administers, in one round-trip (used to render a compact
--      "top category" badge in the team list without one RPC call per member).

create or replace function public.get_member_work_history(target_membership uuid)
returns table(work_order_id uuid,work_order_number text,title text,status public.work_order_status,asset_name text,category text,due_at timestamptz,completed_at timestamptz,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare mem public.memberships;begin
  select * into mem from public.memberships where id=target_membership;
  if mem.id is null then raise exception 'Membership not found';end if;
  if not public.has_org_role(mem.organization_id,array['organization_admin','maintenance_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  return query
  select w.id,w.work_order_number,w.title,w.status,a.name,a.category,w.due_at,w.completed_at,w.created_at
  from public.work_order_assignments wa
  join public.work_orders w on w.id=wa.work_order_id
  join public.assets a on a.id=w.asset_id
  where wa.user_id=mem.user_id and w.organization_id=mem.organization_id
  order by coalesce(w.completed_at,w.due_at,w.created_at) desc
  limit 30;
end$$;
revoke all on function public.get_member_work_history(uuid) from public;
grant execute on function public.get_member_work_history(uuid) to authenticated;

create or replace function public.get_member_top_categories(target_membership uuid)
returns table(category text,completed_count integer)
language plpgsql stable security definer set search_path='' as $$
declare mem public.memberships;begin
  select * into mem from public.memberships where id=target_membership;
  if mem.id is null then raise exception 'Membership not found';end if;
  if not public.has_org_role(mem.organization_id,array['organization_admin','maintenance_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  return query
  select a.category,count(*)::integer as completed_count
  from public.work_order_assignments wa
  join public.work_orders w on w.id=wa.work_order_id
  join public.assets a on a.id=w.asset_id
  where wa.user_id=mem.user_id and w.organization_id=mem.organization_id and w.status='completed'
  group by a.category
  order by completed_count desc,a.category
  limit 5;
end$$;
revoke all on function public.get_member_top_categories(uuid) from public;
grant execute on function public.get_member_top_categories(uuid) to authenticated;

create or replace function public.get_team_top_categories()
returns table(user_id uuid,category text,completed_count integer)
language sql stable security definer set search_path='' as $$
  select wa.user_id,a.category,count(*)::integer as completed_count
  from public.work_order_assignments wa
  join public.work_orders w on w.id=wa.work_order_id
  join public.assets a on a.id=w.asset_id
  join public.memberships m on m.user_id=wa.user_id and m.organization_id=w.organization_id
  where w.status='completed' and public.has_org_role(w.organization_id,array['organization_admin','maintenance_manager']::public.membership_role[])
  group by wa.user_id,a.category
  order by wa.user_id,completed_count desc,a.category
$$;
revoke all on function public.get_team_top_categories() from public;
grant execute on function public.get_team_top_categories() to authenticated;
