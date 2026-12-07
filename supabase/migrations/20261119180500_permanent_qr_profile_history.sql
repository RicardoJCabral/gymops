-- GymOps v0.9.2 corrected migration: explicit drops allow parameter/return-signature changes.
alter table public.profiles add column if not exists phone_country_code text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

drop function if exists public.update_my_profile(text,text,text);
create function public.update_my_profile(new_full_name text,new_phone_country_code text,new_international_phone text)
returns void language plpgsql security definer set search_path='' as $$begin
 if auth.uid() is null then raise exception 'Authentication required';end if;
 if length(trim(coalesce(new_full_name,'')))<2 then raise exception 'Full name must contain at least 2 characters';end if;
 if new_international_phone is not null and new_international_phone<>'' and new_international_phone !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'Invalid international phone number';end if;
 update public.profiles set full_name=trim(new_full_name),phone_country_code=nullif(trim(new_phone_country_code),''),phone=nullif(trim(new_international_phone),''),updated_at=now() where id=auth.uid();
end$$;
revoke all on function public.update_my_profile(text,text,text) from public;grant execute on function public.update_my_profile(text,text,text) to authenticated;

drop function if exists public.get_my_profile();
create function public.get_my_profile()
returns table(id uuid,email text,full_name text,phone_country_code text,phone text,preferred_language text,role public.membership_role,organization_name text,status public.record_status)
language sql stable security definer set search_path='' as $$
 select p.id,p.email,p.full_name,p.phone_country_code,p.phone,p.preferred_language,m.role,o.name,m.status
 from public.profiles p left join public.memberships m on m.user_id=p.id and m.status='active' left join public.organizations o on o.id=m.organization_id
 where p.id=auth.uid() order by m.id limit 1
$$;
revoke all on function public.get_my_profile() from public;grant execute on function public.get_my_profile() to authenticated;

create or replace function public.ensure_asset_qr(target_asset_id uuid)
returns text language plpgsql security definer set search_path='' as $$
declare org uuid;gym uuid;existing_hash text;token text;begin
 select a.organization_id,a.gym_id into org,gym from public.assets a where a.id=target_asset_id and a.archived_at is null;
 if org is null or not public.can_access_gym(org,gym) or not public.has_org_role(org,array['organization_admin','maintenance_manager','gym_manager']::public.membership_role[]) then raise exception 'Not authorized';end if;
 select q.public_token_hash into existing_hash from public.asset_qr_codes q where q.asset_id=target_asset_id and q.status='active' limit 1;
 if existing_hash is not null then return null;end if;
 token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into public.asset_qr_codes(organization_id,asset_id,public_token_hash) values(org,target_asset_id,encode(extensions.digest(token,'sha256'),'hex'));
 return token;
end$$;
revoke all on function public.ensure_asset_qr(uuid) from public;grant execute on function public.ensure_asset_qr(uuid) to authenticated;

create or replace function public.get_asset_maintenance_history(target_asset uuid)
returns table(work_order_id uuid,work_order_number text,title text,status public.work_order_status,priority public.request_priority,created_at timestamptz,started_at timestamptz,completed_at timestamptz,resolution_notes text,preventive boolean,technicians text[])
language sql stable security definer set search_path='' as $$
 select w.id,w.work_order_number,w.title,w.status,w.priority,w.created_at,w.started_at,w.completed_at,w.resolution_notes,(w.preventive_plan_id is not null),coalesce(array_agg(distinct p.full_name) filter(where p.full_name is not null),'{}'::text[])
 from public.work_orders w join public.assets a on a.id=w.asset_id left join public.work_order_assignments x on x.work_order_id=w.id left join public.profiles p on p.id=x.user_id
 where w.asset_id=target_asset and public.can_access_gym(a.organization_id,a.gym_id)
 group by w.id order by coalesce(w.completed_at,w.created_at) desc
$$;
revoke all on function public.get_asset_maintenance_history(uuid) from public;grant execute on function public.get_asset_maintenance_history(uuid) to authenticated;
