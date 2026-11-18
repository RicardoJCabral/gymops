create extension if not exists pgcrypto;

create type public.membership_role as enum ('organization_admin','maintenance_manager','gym_manager','technician','staff','viewer');
create type public.record_status as enum ('active','inactive');
create type public.asset_status as enum ('operational','faulty','under_maintenance','out_of_service','retired');

create table public.organizations (id uuid primary key default gen_random_uuid(), name text not null, slug text not null unique, default_language text not null default 'en' check(default_language in ('en','pt-PT')), timezone text not null default 'UTC', status public.record_status not null default 'active', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, full_name text, email text, preferred_language text check(preferred_language in ('en','pt-PT')), created_at timestamptz not null default now());
create table public.memberships (id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id), user_id uuid not null references auth.users(id), role public.membership_role not null, status public.record_status not null default 'active', unique(organization_id,user_id));
create index memberships_user_org_idx on public.memberships(user_id,organization_id);
create table public.gyms (id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id), name text not null, address text, timezone text not null default 'UTC', status public.record_status not null default 'active', created_at timestamptz not null default now());
create index gyms_org_idx on public.gyms(organization_id);
create table public.areas (id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id), gym_id uuid not null references public.gyms(id), name text not null, description text, created_at timestamptz not null default now());
create index areas_org_gym_idx on public.areas(organization_id,gym_id);
create table public.membership_gyms (id uuid primary key default gen_random_uuid(), membership_id uuid not null references public.memberships(id) on delete cascade, gym_id uuid not null references public.gyms(id) on delete cascade, unique(membership_id,gym_id));
create table public.assets (id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id), gym_id uuid not null references public.gyms(id), area_id uuid references public.areas(id), asset_code text not null, name text not null, category text not null, manufacturer text, model text, serial_number text, acquisition_date date, warranty_expiration date, operational_status public.asset_status not null default 'operational', description text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), archived_at timestamptz, unique(organization_id,asset_code));
create index assets_org_gym_idx on public.assets(organization_id,gym_id);

create or replace function public.is_org_member(org uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.memberships m where m.organization_id=org and m.user_id=(select auth.uid()) and m.status='active') $$;
create or replace function public.can_access_gym(org uuid, gym uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.memberships m where m.organization_id=org and m.user_id=(select auth.uid()) and m.status='active' and (m.role in ('organization_admin','maintenance_manager') or exists(select 1 from public.membership_gyms mg where mg.membership_id=m.id and mg.gym_id=gym))) $$;

alter table public.organizations enable row level security; alter table public.profiles enable row level security; alter table public.memberships enable row level security; alter table public.gyms enable row level security; alter table public.areas enable row level security; alter table public.membership_gyms enable row level security; alter table public.assets enable row level security;
create policy org_read_member on public.organizations for select to authenticated using (public.is_org_member(id));
create policy profile_self_read on public.profiles for select to authenticated using (id=(select auth.uid()));
create policy memberships_read_same_org on public.memberships for select to authenticated using (public.is_org_member(organization_id));
create policy gyms_read_authorized on public.gyms for select to authenticated using (public.can_access_gym(organization_id,id));
create policy areas_read_authorized on public.areas for select to authenticated using (public.can_access_gym(organization_id,gym_id));
create policy assets_read_authorized on public.assets for select to authenticated using (public.can_access_gym(organization_id,gym_id));

grant usage on schema public to authenticated;
grant select on public.organizations, public.profiles, public.memberships, public.membership_gyms, public.gyms, public.areas, public.assets to authenticated;

-- Role-specific write policies are added in later migrations.

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, full_name, email, preferred_language)
  values(new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), new.email, 'pt-PT')
  on conflict (id) do nothing;
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.complete_organization_onboarding(organization_name text, gym_name text, organization_timezone text default 'Europe/Lisbon', organization_language text default 'pt-PT')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); org_id uuid; gym_id uuid; org_slug text;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if length(trim(organization_name)) < 2 or length(trim(gym_name)) < 2 then raise exception 'Names must contain at least 2 characters'; end if;
  if exists(select 1 from public.memberships where user_id=uid and status='active') then raise exception 'User already belongs to an organization'; end if;
  org_slug := lower(regexp_replace(trim(organization_name), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(gen_random_uuid()::text,1,8);
  insert into public.organizations(name,slug,default_language,timezone) values(trim(organization_name),org_slug,organization_language,organization_timezone) returning id into org_id;
  insert into public.memberships(organization_id,user_id,role,status) values(org_id,uid,'organization_admin','active');
  insert into public.gyms(organization_id,name,timezone) values(org_id,trim(gym_name),organization_timezone) returning id into gym_id;
  return jsonb_build_object('organization_id',org_id,'gym_id',gym_id);
end; $$;
revoke all on function public.complete_organization_onboarding(text,text,text,text) from public;
grant execute on function public.complete_organization_onboarding(text,text,text,text) to authenticated;
