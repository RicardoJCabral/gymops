-- GymOps v0.29: Technician hourly rate on profile (pre-fills labor entry on work orders) +
-- organization subscription plan tier (gates which dashboard tiles a user's org can see).
--
-- Adds profiles.hourly_rate so a technician can set their own hourly rate once in their profile
-- and have it pre-fill the "Hourly rate" field when logging labor on a work order, leaving only
-- hours/minutes to fill in. Follows the same drop/create pattern used for fiscal_number
-- (20261125130000_v0172_fiscal_number.sql) since get_my_profile/update_my_profile are RETURNS
-- TABLE / fixed-signature RPCs that cannot be altered with create-or-replace alone.
--
-- Also adds organizations.plan_tier ('free'|'premium'|'gold') as the foundation for
-- subscription-gated features (dashboard tiles today; billing/checkout is a separate,
-- not-yet-built effort). Defaults existing + new orgs to 'gold' so nothing currently working
-- for any organization regresses the moment this ships - there is no self-service billing flow
-- yet to let an org choose/downgrade its own tier, so defaulting to the most permissive tier is
-- the only safe choice until that flow exists.

alter table public.profiles add column if not exists hourly_rate numeric(10,2);
alter table public.organizations add column if not exists plan_tier text not null default 'gold' check(plan_tier in ('free','premium','gold'));

drop function if exists public.update_my_profile(text,text,text,text);
create function public.update_my_profile(new_full_name text,new_phone_country_code text,new_international_phone text,new_fiscal_number text default null,new_hourly_rate numeric default null)
returns void language plpgsql security definer set search_path='' as $$begin
 if auth.uid() is null then raise exception 'Authentication required';end if;
 if length(trim(coalesce(new_full_name,'')))<2 then raise exception 'Full name must contain at least 2 characters';end if;
 if new_international_phone is not null and new_international_phone<>'' and new_international_phone !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'Invalid international phone number';end if;
 if new_fiscal_number is not null and length(trim(new_fiscal_number))>32 then raise exception 'Fiscal number is too long';end if;
 if new_hourly_rate is not null and new_hourly_rate<0 then raise exception 'Hourly rate must not be negative';end if;
 update public.profiles set full_name=trim(new_full_name),phone_country_code=nullif(trim(new_phone_country_code),''),phone=nullif(trim(new_international_phone),''),fiscal_number=nullif(trim(new_fiscal_number),''),hourly_rate=new_hourly_rate,updated_at=now() where id=auth.uid();
end$$;
revoke all on function public.update_my_profile(text,text,text,text,numeric) from public;grant execute on function public.update_my_profile(text,text,text,text,numeric) to authenticated;

drop function if exists public.get_my_profile();
create function public.get_my_profile()
returns table(id uuid,email text,full_name text,phone_country_code text,phone text,preferred_language text,role public.membership_role,organization_name text,status public.record_status,fiscal_number text,hourly_rate numeric,org_plan_tier text)
language sql stable security definer set search_path='' as $$
 select p.id,p.email,p.full_name,p.phone_country_code,p.phone,p.preferred_language,m.role,o.name,m.status,p.fiscal_number,p.hourly_rate,o.plan_tier
 from public.profiles p left join public.memberships m on m.user_id=p.id and m.status='active' left join public.organizations o on o.id=m.organization_id
 where p.id=auth.uid() order by m.id limit 1
$$;
revoke all on function public.get_my_profile() from public;grant execute on function public.get_my_profile() to authenticated;

notify pgrst,'reload schema';
