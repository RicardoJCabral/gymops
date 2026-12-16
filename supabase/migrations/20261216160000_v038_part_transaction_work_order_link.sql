-- GymOps v0.38 part 1: a part's transaction history shows which Work Order a "usage" transaction
-- came from (work_order_number, e.g. "WO-123"), but get_part_transactions never returned the
-- work order's id - only its display number - so the UI had no way to navigate to that work
-- order. Add work_order_id to the returned columns so the part detail screen can link straight
-- to it. The return TABLE shape changed (new work_order_id column), so the old function must be
-- dropped first - Postgres refuses to CREATE OR REPLACE a function whose OUT-parameter row type
-- differs from the existing one.
drop function if exists public.get_part_transactions(uuid);
create or replace function public.get_part_transactions(target_part uuid)
returns table(id uuid,change_type text,quantity_delta numeric,stock_after numeric,unit_cost_at_time numeric,notes text,work_order_id uuid,work_order_number text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select t.id,t.change_type,t.quantity_delta,t.stock_after,t.unit_cost_at_time,t.notes,w.id,w.work_order_number,t.created_at
  from public.part_transactions t
  join public.parts p on p.id=t.part_id
  left join public.work_orders w on w.id=t.work_order_id
  where t.part_id=target_part and public.is_org_member(p.organization_id)
  order by t.created_at desc
$$;
revoke all on function public.get_part_transactions(uuid) from public;
grant execute on function public.get_part_transactions(uuid) to authenticated;

notify pgrst,'reload schema';
