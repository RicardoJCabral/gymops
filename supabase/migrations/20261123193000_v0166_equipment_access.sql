-- v0.16.6 archived equipment detail. Use text for enum-like status to match the existing DB without assuming a PostgreSQL enum type name.
create or replace function public.get_asset_detail(target_asset uuid)
returns table(
  id uuid,
  asset_code text,
  name text,
  category text,
  manufacturer text,
  model text,
  serial_number text,
  operational_status text,
  description text,
  gym_id uuid,
  area_id uuid,
  archived_at timestamptz,
  gyms jsonb,
  areas jsonb
)
language sql
stable
security definer
set search_path=''
as $$
  select
    a.id,
    a.asset_code,
    a.name,
    a.category,
    a.manufacturer,
    a.model,
    a.serial_number,
    a.operational_status::text,
    a.description,
    a.gym_id,
    a.area_id,
    a.archived_at,
    jsonb_build_object('name', g.name),
    case when ar.id is null then null else jsonb_build_object('name', ar.name) end
  from public.assets a
  join public.gyms g on g.id = a.gym_id
  left join public.areas ar on ar.id = a.area_id
  where a.id = target_asset
    and public.can_access_gym(a.organization_id, a.gym_id);
$$;
revoke all on function public.get_asset_detail(uuid) from public;
grant execute on function public.get_asset_detail(uuid) to authenticated;
notify pgrst, 'reload schema';
