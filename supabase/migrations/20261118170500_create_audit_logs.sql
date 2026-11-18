-- GymOps corrective migration: the PRD baseline requires audit_logs, but the deployed baseline did not create it.
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  actor_user_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  changes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_org_created_idx on public.audit_logs(organization_id,created_at desc);
create index if not exists audit_logs_entity_idx on public.audit_logs(entity_type,entity_id,created_at desc);
alter table public.audit_logs enable row level security;
grant select on public.audit_logs to authenticated;
create policy audit_logs_read_admin on public.audit_logs for select to authenticated
using (public.has_org_role(organization_id,array['organization_admin','maintenance_manager']::public.membership_role[]));
-- Direct client inserts are intentionally not granted. SECURITY DEFINER business functions write audit entries.
