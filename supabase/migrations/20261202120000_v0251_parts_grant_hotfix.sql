-- v0.25.1 hotfix: public.parts / public.part_transactions were created in
-- 20261126090000_v019_parts_inventory.sql with RLS policies but WITHOUT the underlying table
-- GRANTs that Postgres also requires (RLS policies only apply once the role already has the
-- table-level privilege). This caused "permission denied for table parts" on every direct
-- `supabase.from('parts').select(...)` client call (listParts/getPart in parts-service.ts), even
-- though the RLS policy itself was correct.
grant select,insert,update on public.parts to authenticated;
grant select on public.part_transactions to authenticated;

notify pgrst,'reload schema';
