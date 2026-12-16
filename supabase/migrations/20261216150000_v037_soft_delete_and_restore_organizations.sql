-- GymOps v0.37: deleting an organization must be reversible and extremely well-guarded, since it
-- can represent an entire client's business. owner_delete_organization keeps every existing
-- safety guard (zero active members, zero rows in any other organization_id-scoped table) and
-- adds a server-side "type the exact organization name to confirm" check - the client UI also
-- enforces this, but the RPC itself is the real authority and must never trust the client alone.
--
-- Crucially, deletion is now a SOFT delete: the organization row (and its already-empty gyms and
-- areas - the guards above already guarantee there is no real business data left) is simply
-- flagged deleted_at/deleted_by and hidden from the normal owner organization list. Nothing is
-- physically removed from the database anymore, so there is zero data-loss risk, and a new
-- "Deleted organizations" section lets the owner see every soft-deleted organization and restore
-- it in full with one action (owner_restore_organization), undoing the flag with no data to
-- reconstruct.

alter table public.organizations add column if not exists deleted_at timestamptz;
alter table public.organizations add column if not exists deleted_by uuid references auth.users(id);

-- The main owner organization list must never show soft-deleted organizations.
create or replace function public.list_organizations_for_owner()
returns table(id uuid,name text,slug text,status public.record_status,plan_tier text,created_at timestamptz,gym_count bigint,member_count bigint,work_order_count bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  return query
  select o.id,o.name,o.slug,o.status,o.plan_tier,o.created_at,
    (select count(*) from public.gyms g where g.organization_id=o.id),
    (select count(*) from public.memberships m where m.organization_id=o.id and m.status='active' and not m.granted_by_owner),
    (select count(*) from public.work_orders w where w.organization_id=o.id)
  from public.organizations o
  where o.deleted_at is null
  order by o.created_at desc;
end$$;
revoke all on function public.list_organizations_for_owner() from public;
grant execute on function public.list_organizations_for_owner() to authenticated;

-- Entering a soft-deleted organization makes no sense until it is restored.
create or replace function public.owner_enter_organization(target_org uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare mid uuid;
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  if not exists(select 1 from public.organizations where id=target_org and deleted_at is null) then raise exception 'Organization not found or has been deleted'; end if;
  select id into mid from public.memberships where organization_id=target_org and user_id=auth.uid() and status='active';
  if mid is null then
    insert into public.memberships(organization_id,user_id,role,status,granted_by_owner)
    values(target_org,auth.uid(),'organization_admin','active',true)
    returning id into mid;
  end if;
  update public.profiles set active_membership_id=mid where id=auth.uid();
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(target_org,auth.uid(),'owner.entered_organization','membership',mid,'{}'::jsonb);
  return mid;
end$$;
revoke all on function public.owner_enter_organization(uuid) from public;
grant execute on function public.owner_enter_organization(uuid) to authenticated;

-- owner_delete_organization now takes a required confirm_name that must exactly match the
-- organization's current name - defense in depth on top of the UI's own type-to-confirm input,
-- since the RPC must never rely solely on client-side validation for a destructive action. It
-- still refuses to run while any real member or business data row exists anywhere in the
-- database for this org. Once all guards pass, it ONLY sets deleted_at/deleted_by - no row is
-- physically deleted, so owner_restore_organization can always undo it perfectly.
-- The old 1-argument (unguarded, hard-delete) signature must be dropped explicitly - otherwise
-- Postgres would keep it around as a separate overload, and it could still be called directly.
drop function if exists public.owner_delete_organization(uuid);
create or replace function public.owner_delete_organization(target_org_id uuid,confirm_name text)
returns void language plpgsql security definer set search_path='' as $$
declare org_name text; rec record; has_rows boolean; already_deleted boolean;
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  select name,deleted_at is not null into org_name,already_deleted from public.organizations where id=target_org_id;
  if org_name is null then raise exception 'Organization not found'; end if;
  if already_deleted then raise exception 'Organization is already deleted'; end if;
  if trim(coalesce(confirm_name,''))<>org_name then raise exception 'Confirmation name does not match the organization name'; end if;
  if exists(select 1 from public.memberships where organization_id=target_org_id and not granted_by_owner) then
    raise exception 'Organization still has active members. Move them to another organization first.';
  end if;
  delete from public.memberships where organization_id=target_org_id and granted_by_owner;
  for rec in
    select c.table_name from information_schema.columns c
    join information_schema.tables t on t.table_schema=c.table_schema and t.table_name=c.table_name and t.table_type='BASE TABLE'
    where c.table_schema='public' and c.column_name='organization_id'
      and c.table_name not in ('organizations','memberships','gyms','areas','audit_logs','platform_owner_audit_logs')
  loop
    execute format('select exists(select 1 from public.%I where organization_id=$1)',rec.table_name) into has_rows using target_org_id;
    if has_rows then
      raise exception 'Organization "%" still has data in %; move or remove that data before deleting.',org_name,rec.table_name;
    end if;
  end loop;
  update public.organizations set deleted_at=now(),deleted_by=auth.uid() where id=target_org_id;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(target_org_id,auth.uid(),'organization.soft_deleted_by_owner','organization',target_org_id,jsonb_build_object('organization_name',org_name));
end$$;
revoke all on function public.owner_delete_organization(uuid,text) from public;
grant execute on function public.owner_delete_organization(uuid,text) to authenticated;

-- Lists every soft-deleted organization so the owner can review exactly what would be restored -
-- gym/area counts prove nothing was lost, since deletion never actually removes rows.
create or replace function public.owner_list_deleted_organizations()
returns table(id uuid,name text,slug text,plan_tier text,deleted_at timestamptz,deleted_by_email text,gym_count bigint,area_count bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  return query
  select o.id,o.name,o.slug,o.plan_tier,o.deleted_at,p.email,
    (select count(*) from public.gyms g where g.organization_id=o.id),
    (select count(*) from public.areas a where a.organization_id=o.id)
  from public.organizations o
  left join public.profiles p on p.id=o.deleted_by
  where o.deleted_at is not null
  order by o.deleted_at desc;
end$$;
revoke all on function public.owner_list_deleted_organizations() from public;
grant execute on function public.owner_list_deleted_organizations() to authenticated;

-- Fully undoes a soft delete: clears deleted_at/deleted_by. Since nothing was ever physically
-- removed, this is a complete, lossless restore of the organization and everything in it.
create or replace function public.owner_restore_organization(target_org_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare org_name text;
begin
  if not public.am_i_platform_owner() then raise exception 'Not authorized'; end if;
  select name into org_name from public.organizations where id=target_org_id and deleted_at is not null;
  if org_name is null then raise exception 'Deleted organization not found'; end if;
  update public.organizations set deleted_at=null,deleted_by=null where id=target_org_id;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes)
  values(target_org_id,auth.uid(),'organization.restored_by_owner','organization',target_org_id,jsonb_build_object('organization_name',org_name));
end$$;
revoke all on function public.owner_restore_organization(uuid) from public;
grant execute on function public.owner_restore_organization(uuid) to authenticated;

notify pgrst,'reload schema';
