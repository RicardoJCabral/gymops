-- GymOps v0.9 self-service profile details.
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists job_title text;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
create or replace function public.get_my_profile()
returns table(id uuid,email text,full_name text,phone text,job_title text,preferred_language text,role public.membership_role,organization_name text,status public.record_status)
language sql stable security definer set search_path='' as $$
 select p.id,p.email,p.full_name,p.phone,p.job_title,p.preferred_language,m.role,o.name,m.status
 from public.profiles p left join public.memberships m on m.user_id=p.id and m.status='active' left join public.organizations o on o.id=m.organization_id
 where p.id=auth.uid() order by m.id limit 1
$$;
revoke all on function public.get_my_profile() from public;grant execute on function public.get_my_profile() to authenticated;
create or replace function public.update_my_profile(new_full_name text,new_phone text,new_job_title text)
returns void language plpgsql security definer set search_path='' as $$begin
 if auth.uid() is null then raise exception 'Authentication required';end if;
 if length(trim(coalesce(new_full_name,'')))<2 then raise exception 'Full name must contain at least 2 characters';end if;
 if new_phone is not null and length(trim(new_phone))>32 then raise exception 'Phone number is too long';end if;
 update public.profiles set full_name=trim(new_full_name),phone=nullif(trim(new_phone),''),job_title=nullif(trim(new_job_title),''),updated_at=now() where id=auth.uid();
end$$;
revoke all on function public.update_my_profile(text,text,text) from public;grant execute on function public.update_my_profile(text,text,text) to authenticated;
