-- Archived equipment remains readable to authorized users, but has no active/reportable QR in the detail UI.
create or replace function public.get_permanent_asset_qr_state(target_asset_id uuid)
returns table(public_token text,reprintable boolean,legacy_valid boolean,status text)
language plpgsql
stable
security definer
set search_path=''
as $$
declare org uuid;gym uuid;archived timestamptz;q public.asset_qr_codes;
begin
  select a.organization_id,a.gym_id,a.archived_at into org,gym,archived
  from public.assets a where a.id=target_asset_id;
  if org is null or not public.can_access_gym(org,gym) then raise exception 'Not authorized';end if;
  if archived is not null then
    return query select null::text,false,false,'archived'::text;
    return;
  end if;
  select * into q from public.asset_qr_codes x where x.asset_id=target_asset_id and x.status='active' order by x.is_permanent desc,x.created_at desc limit 1;
  if q.id is null then return query select null::text,false,false,'missing'::text;return;end if;
  return query select q.public_token,(q.public_token is not null),(q.public_token is null),'active'::text;
end$$;
revoke all on function public.get_permanent_asset_qr_state(uuid) from public;
grant execute on function public.get_permanent_asset_qr_state(uuid) to authenticated;
notify pgrst,'reload schema';
