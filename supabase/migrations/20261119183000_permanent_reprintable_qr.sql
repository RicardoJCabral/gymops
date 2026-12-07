-- GymOps v0.9.4.2: migrate historical multiple QR rows safely, then enforce one permanent active identity.
alter table public.asset_qr_codes add column if not exists public_token text;
alter table public.asset_qr_codes add column if not exists is_permanent boolean not null default false;

-- Historical data may contain several QR rows for one asset because earlier versions supported rotation.
-- Preserve one active/current row per asset. Do NOT delete history and do NOT invalidate the chosen current QR.
with ranked as (
 select q.id,q.asset_id,row_number() over(partition by q.asset_id order by case when q.status='active' then 0 else 1 end,q.created_at desc,q.id desc) rn
 from public.asset_qr_codes q
), keeper as (
 select id from ranked where rn=1
)
update public.asset_qr_codes q
set is_permanent=(q.id in (select id from keeper));

-- Any non-keeper active rows are historical duplicate identities from the old rotation design.
-- They cannot all remain the permanent identity. Keep them as historical records without changing their hash/token.
with ranked as (
 select q.id,q.asset_id,row_number() over(partition by q.asset_id order by case when q.is_permanent then 0 else 1 end,q.created_at desc,q.id desc) rn
 from public.asset_qr_codes q
)
update public.asset_qr_codes q set status='inactive',revoked_at=coalesce(q.revoked_at,now()) from ranked r where q.id=r.id and r.rn>1 and q.status='active';

create unique index if not exists one_permanent_qr_per_asset on public.asset_qr_codes(asset_id) where is_permanent;
create unique index if not exists one_active_qr_per_asset on public.asset_qr_codes(asset_id) where status='active';

create or replace function public.create_permanent_qr_for_new_asset()
returns trigger language plpgsql security definer set search_path='' as $$declare token text;begin
 if exists(select 1 from public.asset_qr_codes q where q.asset_id=new.id and q.status='active') then return new;end if;
 token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into public.asset_qr_codes(organization_id,asset_id,public_token_hash,public_token,is_permanent,status)
 values(new.organization_id,new.id,encode(extensions.digest(token,'sha256'),'hex'),token,true,'active');return new;
end$$;
drop trigger if exists assets_create_permanent_qr on public.assets;
create trigger assets_create_permanent_qr after insert on public.assets for each row execute function public.create_permanent_qr_for_new_asset();

-- Backfill only assets that have never had any QR. Never replace an old printed QR.
insert into public.asset_qr_codes(organization_id,asset_id,public_token_hash,public_token,is_permanent,status)
select a.organization_id,a.id,encode(extensions.digest(x.token,'sha256'),'hex'),x.token,true,'active'
from public.assets a cross join lateral(select encode(extensions.gen_random_bytes(32),'hex') token)x
where a.archived_at is null and not exists(select 1 from public.asset_qr_codes q where q.asset_id=a.id)
on conflict do nothing;

create or replace function public.get_or_create_permanent_asset_qr(target_asset_id uuid)
returns table(public_token text,created_now boolean,reprintable boolean)
language plpgsql security definer set search_path='' as $$declare org uuid;gym uuid;row_qr public.asset_qr_codes;token text;begin
 select a.organization_id,a.gym_id into org,gym from public.assets a where a.id=target_asset_id and a.archived_at is null;
 if org is null or not public.can_access_gym(org,gym) or not public.has_org_role(org,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 select * into row_qr from public.asset_qr_codes q where q.asset_id=target_asset_id and q.status='active' order by q.is_permanent desc,q.created_at desc limit 1;
 if row_qr.id is not null then return query select row_qr.public_token,false,(row_qr.public_token is not null);return;end if;
 -- If historical rows exist but none is active, do not silently create a new identity: require explicit data repair.
 if exists(select 1 from public.asset_qr_codes q where q.asset_id=target_asset_id) then raise exception 'Asset has historical QR records but no active permanent QR';end if;
 token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into public.asset_qr_codes(organization_id,asset_id,public_token_hash,public_token,is_permanent,status) values(org,target_asset_id,encode(extensions.digest(token,'sha256'),'hex'),token,true,'active');return query select token,true,true;
end$$;
revoke all on function public.get_or_create_permanent_asset_qr(uuid) from public;grant execute on function public.get_or_create_permanent_asset_qr(uuid) to authenticated;

create or replace function public.rotate_asset_qr(target_asset_id uuid)
returns text language plpgsql security definer set search_path='' as $$begin raise exception 'Equipment QR is permanent and cannot be rotated';end$$;
revoke all on function public.rotate_asset_qr(uuid) from public;grant execute on function public.rotate_asset_qr(uuid) to authenticated;
