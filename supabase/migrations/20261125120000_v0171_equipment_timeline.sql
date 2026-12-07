-- GymOps v0.17.1: automatic equipment lifecycle audit trail + unified timeline RPC
-- Captures archive/reactivate/status-change events for every code path that touches
-- public.assets (RPCs and direct client updates alike), so the Equipment detail screen
-- can show a timeline beyond work-order history without each call site needing to
-- remember to write an audit_logs row by hand.

create or replace function public.log_asset_lifecycle_change()
returns trigger language plpgsql security definer set search_path='' as $$
declare action text;begin
  if new.archived_at is not null and old.archived_at is null then
    action:='asset.archived';
  elsif new.archived_at is null and old.archived_at is not null then
    action:='asset.reactivated';
  elsif new.operational_status is distinct from old.operational_status then
    action:='asset.status_changed';
  else
    return new;
  end if;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(new.organization_id,auth.uid(),action,'asset',new.id,jsonb_build_object('from_status',old.operational_status,'to_status',new.operational_status));
  return new;
end$$;

drop trigger if exists assets_audit_lifecycle on public.assets;
create trigger assets_audit_lifecycle after update on public.assets for each row execute function public.log_asset_lifecycle_change();

-- reactivate_asset used to insert its own audit row; the trigger above now covers it,
-- so drop the manual insert to avoid duplicate timeline entries for the same event.
create or replace function public.reactivate_asset(target_asset uuid)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare a public.assets;begin
  select * into a from public.assets where id=target_asset for update;
  if a.id is null then raise exception 'Equipment not found';end if;
  if not public.has_org_role(a.organization_id,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Only managers can reactivate equipment';end if;
  if a.archived_at is null then raise exception 'Equipment is already active';end if;
  update public.assets set archived_at=null,operational_status='operational',updated_at=now() where id=a.id;
end$$;
revoke all on function public.reactivate_asset(uuid) from public;
grant execute on function public.reactivate_asset(uuid) to authenticated;

create or replace function public.get_asset_audit_timeline(target_asset uuid)
returns table(id uuid,action text,created_at timestamptz,changes jsonb)
language sql stable security definer set search_path='' as $$
  select l.id,l.action,l.created_at,l.changes
  from public.audit_logs l join public.assets a on a.id=target_asset
  where l.entity_type='asset' and l.entity_id=target_asset and public.can_access_gym(a.organization_id,a.gym_id)
  order by l.created_at desc
$$;
revoke all on function public.get_asset_audit_timeline(uuid) from public;
grant execute on function public.get_asset_audit_timeline(uuid) to authenticated;

notify pgrst,'reload schema';
