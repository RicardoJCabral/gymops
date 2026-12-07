create or replace function public.get_gym_permanent_qrs(target_gym uuid)
returns table(asset_id uuid,asset_code text,asset_name text,public_token text)
language sql stable security definer set search_path='' as $$select a.id,a.asset_code,a.name,q.public_token from public.assets a join public.asset_qr_codes q on q.asset_id=a.id and q.status='active' and q.is_permanent where a.gym_id=target_gym and a.archived_at is null and public.has_org_role(a.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) order by a.asset_code$$;
revoke all on function public.get_gym_permanent_qrs(uuid) from public;grant execute on function public.get_gym_permanent_qrs(uuid) to authenticated;
