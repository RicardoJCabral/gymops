-- v0.25.2 hotfix: public.get_sla_policies() raised
-- "42702 column reference \"priority\" is ambiguous" on the SLA targets screen. Root cause: this is
-- a RETURNS TABLE(priority,...) function, so plpgsql implicitly declares `priority` as an output
-- variable in scope for the whole function body — the bare `priority=pr` condition inside the
-- `select * into ov from public.sla_policies where organization_id=target_organization and
-- priority=pr` query could then refer to either that output variable or the
-- `sla_policies.priority` column, which Postgres refuses to resolve automatically. Fix: qualify
-- the column with a table alias so it can never be confused with the output parameter.
create or replace function public.get_sla_policies(target_organization uuid)
returns table(priority public.request_priority,response_minutes integer,resolution_minutes integer,is_custom boolean)
language plpgsql security definer set search_path='' as $$
declare pr public.request_priority;ov public.sla_policies;eff record;begin
 if not public.is_org_member(target_organization) then raise exception 'Not authorized';end if;
 foreach pr in array array['low','normal','high','urgent']::public.request_priority[] loop
  select * into ov from public.sla_policies s where s.organization_id=target_organization and s.priority=pr;
  if ov.id is not null then
   priority:=pr;response_minutes:=ov.response_minutes;resolution_minutes:=ov.resolution_minutes;is_custom:=true;
  else
   select * into eff from public.effective_sla_minutes(target_organization,pr);
   priority:=pr;response_minutes:=eff.response_minutes;resolution_minutes:=eff.resolution_minutes;is_custom:=false;
  end if;
  return next;
 end loop;
end$$;
revoke all on function public.get_sla_policies(uuid) from public;
grant execute on function public.get_sla_policies(uuid) to authenticated;

notify pgrst,'reload schema';
