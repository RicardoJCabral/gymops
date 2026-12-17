-- v0.43 security hardening: several RPCs were created with "grant execute ... to authenticated"
-- but without the preceding "revoke all ... from public" that this project's convention requires,
-- so PostgreSQL's default public-execute grant (applied automatically at CREATE FUNCTION time)
-- silently remained active. Each of these functions already fails safe for unauthenticated/
-- unauthorized callers via an internal has_org_role()/auth.uid() check, so this was not directly
-- exploitable, but it is a defense-in-depth gap versus the rest of the codebase's convention.
-- This migration is additive-only (no logic changes) and simply removes the redundant PUBLIC grant.

revoke all on function public.archive_asset_safe(uuid) from public;
grant execute on function public.archive_asset_safe(uuid) to authenticated;

revoke all on function public.delete_pm_plan_safe(uuid) from public;
grant execute on function public.delete_pm_plan_safe(uuid) to authenticated;

revoke all on function public.get_assignable_technicians(uuid) from public;
grant execute on function public.get_assignable_technicians(uuid) to authenticated;

revoke all on function public.next_asset_code() from public;
grant execute on function public.next_asset_code() to authenticated;

-- Legacy overload (superseded by the 7-arg create_pm_plan used by the client; kept only because
-- a pgTAP test still asserts its existence) never received the public revoke either.
revoke all on function public.create_pm_plan(uuid,text,text,public.pm_recurrence,timestamptz) from public;
grant execute on function public.create_pm_plan(uuid,text,text,public.pm_recurrence,timestamptz) to authenticated;

-- Same class of gap at the RLS policy level: these two policies were created without a "to authenticated"
-- clause, so CREATE POLICY defaulted their role list to PUBLIC (anon included) instead of authenticated-only.
-- Both policies' USING expressions already resolve to false for anon (is_org_member/is_work_order_assignee
-- depend on auth.uid(), which is null for anon), so no row was ever actually exposed, but tighten anyway.
alter policy sync_operations_select on public.sync_operations to authenticated;
alter policy work_order_photos_select on public.work_order_photos to authenticated;

