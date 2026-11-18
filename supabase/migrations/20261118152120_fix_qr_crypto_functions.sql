create or replace function public.validate_public_qr(public_token text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.asset_qr_codes q
    join public.assets a
      on a.id = q.asset_id
    where q.public_token_hash =
      encode(extensions.digest(public_token, 'sha256'), 'hex')
      and q.status = 'active'
      and a.archived_at is null
  );
$$;

revoke all
on function public.validate_public_qr(text)
from public;

grant execute
on function public.validate_public_qr(text)
to anon, authenticated;


create or replace function public.rotate_asset_qr(target_asset_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  org uuid;
  gym uuid;
  token text;
begin

  select
    a.organization_id,
    a.gym_id
  into
    org,
    gym
  from public.assets a
  where a.id = target_asset_id
    and a.archived_at is null;

  if org is null
     or not public.can_access_gym(org, gym)
     or not public.has_org_role(
       org,
       array[
         'organization_admin',
         'maintenance_manager',
         'gym_manager'
       ]::public.membership_role[]
     )
  then
    raise exception 'Not authorized';
  end if;

  update public.asset_qr_codes
  set
    status = 'inactive',
    revoked_at = now()
  where asset_id = target_asset_id
    and status = 'active';

  token := encode(
    extensions.gen_random_bytes(32),
    'hex'
  );

  insert into public.asset_qr_codes (
    organization_id,
    asset_id,
    public_token_hash
  )
  values (
    org,
    target_asset_id,
    encode(
      extensions.digest(token, 'sha256'),
      'hex'
    )
  );

  return token;
end;
$$;

revoke all
on function public.rotate_asset_qr(uuid)
from public;

grant execute
on function public.rotate_asset_qr(uuid)
to authenticated;


create or replace function public.submit_public_maintenance_request(
  public_token text,
  request_description text,
  request_category public.request_category,
  requester_name text default null,
  requester_email text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  qr record;
  request_no text;
  recent_count integer;
begin

  if length(trim(request_description)) < 10
     or length(trim(request_description)) > 2000
  then
    raise exception
      'Description must contain 10 to 2000 characters';
  end if;

  if requester_email is not null
     and requester_email !~*
       '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
  then
    raise exception 'Invalid email address';
  end if;

  select
    q.organization_id,
    a.gym_id,
    q.asset_id
  into qr
  from public.asset_qr_codes q
  join public.assets a
    on a.id = q.asset_id
  where q.public_token_hash =
    encode(
      extensions.digest(public_token, 'sha256'),
      'hex'
    )
    and q.status = 'active'
    and a.archived_at is null;

  if qr.organization_id is null then
    raise exception 'Invalid or inactive QR code';
  end if;

  select count(*)
  into recent_count
  from public.work_requests w
  where w.asset_id = qr.asset_id
    and w.source = 'public_qr'
    and w.created_at > now() - interval '1 hour';

  if recent_count >= 30 then
    raise exception
      'Submission limit reached. Try again later';
  end if;

  request_no :=
    'WR-' ||
    lpad(
      nextval('public.work_request_number_seq')::text,
      7,
      '0'
    );

  insert into public.work_requests (
    organization_id,
    gym_id,
    asset_id,
    request_number,
    description,
    category,
    priority,
    status,
    requester_name,
    requester_email,
    source
  )
  values (
    qr.organization_id,
    qr.gym_id,
    qr.asset_id,
    request_no,
    trim(request_description),
    request_category,
    'normal',
    'new',
    nullif(trim(requester_name), ''),
    nullif(lower(trim(requester_email)), ''),
    'public_qr'
  );

  return request_no;
end;
$$;

revoke all
on function public.submit_public_maintenance_request(
  text,
  text,
  public.request_category,
  text,
  text
)
from public;

grant execute
on function public.submit_public_maintenance_request(
  text,
  text,
  public.request_category,
  text,
  text
)
to anon, authenticated;