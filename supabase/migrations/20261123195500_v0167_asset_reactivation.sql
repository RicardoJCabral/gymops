-- GymOps v0.16.7 asset reactivation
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
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(a.organization_id,auth.uid(),'asset.reactivated','asset',a.id,jsonb_build_object('previous_archived_at',a.archived_at,'new_status','operational'));
end$$;
revoke all on function public.reactivate_asset(uuid) from public;
grant execute on function public.reactivate_asset(uuid) to authenticated;
notify pgrst,'reload schema';
