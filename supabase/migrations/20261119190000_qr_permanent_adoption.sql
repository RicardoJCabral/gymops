-- GymOps v0.9.7: permanent QR lifecycle including one-time legacy adoption.
alter table public.asset_qr_codes add column if not exists public_token text;
alter table public.asset_qr_codes add column if not exists is_permanent boolean not null default false;

-- Normalize historical data so one current row is canonical, without deleting history.
with ranked as (select q.id,row_number() over(partition by q.asset_id order by case when q.status='active' then 0 else 1 end,q.created_at desc,q.id desc) rn from public.asset_qr_codes q)
update public.asset_qr_codes q set is_permanent=(r.rn=1) from ranked r where r.id=q.id;
with ranked as (select q.id,row_number() over(partition by q.asset_id order by case when q.is_permanent then 0 else 1 end,q.created_at desc,q.id desc) rn from public.asset_qr_codes q)
update public.asset_qr_codes q set status='inactive',revoked_at=coalesce(q.revoked_at,now()) from ranked r where r.id=q.id and r.rn>1 and q.status='active';
create unique index if not exists one_permanent_qr_per_asset on public.asset_qr_codes(asset_id) where is_permanent;
create unique index if not exists one_active_qr_per_asset on public.asset_qr_codes(asset_id) where status='active';

create or replace function public.create_permanent_qr_for_new_asset() returns trigger language plpgsql security definer set search_path='' as $$declare token text;begin token:=encode(extensions.gen_random_bytes(32),'hex');insert into public.asset_qr_codes(organization_id,asset_id,public_token_hash,public_token,is_permanent,status) values(new.organization_id,new.id,encode(extensions.digest(token,'sha256'),'hex'),token,true,'active') on conflict do nothing;return new;end$$;
drop trigger if exists assets_create_permanent_qr on public.assets;create trigger assets_create_permanent_qr after insert on public.assets for each row execute function public.create_permanent_qr_for_new_asset();

create or replace function public.get_permanent_asset_qr_state(target_asset_id uuid)
returns table(public_token text,reprintable boolean,legacy_valid boolean,status text) language plpgsql security definer set search_path='' as $$declare org uuid;gym uuid;q public.asset_qr_codes;begin select a.organization_id,a.gym_id into org,gym from public.assets a where a.id=target_asset_id and a.archived_at is null;if org is null or not public.can_access_gym(org,gym) then raise exception 'Not authorized';end if;select * into q from public.asset_qr_codes x where x.asset_id=target_asset_id and x.status='active' order by x.is_permanent desc,x.created_at desc limit 1;if q.id is null then return query select null::text,false,false,'missing'::text;return;end if;return query select q.public_token,(q.public_token is not null),(q.public_token is null),'active'::text;end$$;
revoke all on function public.get_permanent_asset_qr_state(uuid) from public;grant execute on function public.get_permanent_asset_qr_state(uuid) to authenticated;

-- One-time migration action for a legacy hash-only asset. This intentionally creates a NEW permanent identity only after explicit manager confirmation.
create or replace function public.adopt_new_permanent_qr_for_legacy_asset(target_asset_id uuid)
returns text language plpgsql security definer set search_path='' as $$declare org uuid;gym uuid;token text;begin select a.organization_id,a.gym_id into org,gym from public.assets a where a.id=target_asset_id and a.archived_at is null;if org is null or not public.has_org_role(org,array['organization_admin','maintenance_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;if exists(select 1 from public.asset_qr_codes q where q.asset_id=target_asset_id and q.status='active' and q.public_token is not null) then raise exception 'Asset already has a reprintable permanent QR';end if;update public.asset_qr_codes set status='inactive',revoked_at=coalesce(revoked_at,now()),is_permanent=false where asset_id=target_asset_id and status='active';token:=encode(extensions.gen_random_bytes(32),'hex');insert into public.asset_qr_codes(organization_id,asset_id,public_token_hash,public_token,is_permanent,status) values(org,target_asset_id,encode(extensions.digest(token,'sha256'),'hex'),token,true,'active');insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(org,auth.uid(),'asset_qr.legacy_adopted','asset',target_asset_id,jsonb_build_object('reason','legacy token unavailable'));return token;end$$;
revoke all on function public.adopt_new_permanent_qr_for_legacy_asset(uuid) from public;grant execute on function public.adopt_new_permanent_qr_for_legacy_asset(uuid) to authenticated;

create or replace function public.rotate_asset_qr(target_asset_id uuid) returns text language plpgsql security definer set search_path='' as $$begin raise exception 'Equipment QR is permanent and cannot be rotated';end$$;
