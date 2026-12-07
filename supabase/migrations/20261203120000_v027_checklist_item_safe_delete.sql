-- GymOps v0.27: safe checklist item deletion
--
-- Bug report: deleting an individual checkpoint ("checklist item") from a checklist template
-- raised a raw, confusing Postgres error:
--   23503 - update or delete on table "checklist_items" violates foreign key constraint
--   "checklist_results_checklist_item_id_fkey" on table "checklist_results"
-- This happens whenever a technician has already answered that checkpoint on at least one Work
-- Order (`checklist_results` rows are a permanent historical answer log and intentionally have no
-- `on delete` clause on their `checklist_item_id` FK, unlike the snapshot table's `source_item_id`
-- which is `on delete set null`). Mirrors the exact same class of bug already fixed for whole
-- checklist TEMPLATE deletion in `delete_checklist_template_safe` (v0.16) — individual checkpoint
-- deletion never got the same guard.
--
-- Fix: a new `delete_checklist_item_safe(uuid)` RPC that checks for existing historical answers
-- first and raises a clear, actionable error instead of letting the raw FK violation surface, and
-- `deleteTemplateItem()` on the client now calls it instead of an unguarded direct delete.
create or replace function public.delete_checklist_item_safe(target_item uuid)
returns void language plpgsql security definer set search_path='' as $$
declare i public.checklist_items;t public.checklist_templates;answered_count integer;begin
  select * into i from public.checklist_items where id=target_item;
  if i.id is null then raise exception 'Checkpoint not found';end if;
  select * into t from public.checklist_templates where id=i.template_id;
  if not public.has_org_role(t.organization_id,array['organization_admin','maintenance_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
  select count(*) into answered_count from public.checklist_results where checklist_item_id=target_item;
  if answered_count>0 then raise exception 'This checkpoint has % recorded answer(s) on work order(s) and cannot be deleted. Mark it optional instead if it should no longer be required.',answered_count;end if;
  delete from public.checklist_items where id=target_item;
end$$;
revoke all on function public.delete_checklist_item_safe(uuid) from public;
grant execute on function public.delete_checklist_item_safe(uuid) to authenticated;
