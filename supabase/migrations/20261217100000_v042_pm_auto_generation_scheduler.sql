-- v0.42: the daily/weekly/etc. "automatic" preventive maintenance generation never actually ran
-- because run_preventive_scheduler() (service_role-only) was never invoked by anything — the Edge
-- Function that calls it (supabase/functions/run-preventive-scheduler) exists but had no scheduled
-- trigger wired to it (see docs/V0.7.3_AUTOMATION_HOLD.md: "Still needs ops-level daily cron
-- scheduling... not codified in-repo"). A GitHub Actions scheduled workflow now calls it daily (see
-- .github/workflows/preventive-scheduler.yml).
--
-- Additionally, run_preventive_scheduler() never captured the created work order's id (no
-- "returning id into"), never associated the plan's own checklist or the asset's default checklists
-- with the generated work order (the manual "Generate work order now" path, create_work_order_from_pm,
-- does both — the scheduler was never updated to match after that checklist-integrity work), and
-- never attempted any assignment at all. This rewrite:
--   1) captures the new work order id,
--   2) snapshots the plan's checklist_template_id items (parity with create_work_order_from_pm),
--   3) applies the asset's default checklists (apply_asset_default_checklists, parity with every
--      other work-order creation path),
--   4) attempts automatic ("AI") assignment exactly like auto_assign_work_order (least-loaded
--      available technician, or an external vendor request if the asset is externally serviced) —
--      reimplemented inline (not calling auto_assign_work_order directly) because that RPC
--      authorizes via has_org_role(auth.uid()), and this scheduler runs unattended via a
--      service-role-invoked Edge Function with no authenticated user in context.
create or replace function public.run_preventive_scheduler() returns integer language plpgsql security definer set search_path='' as $$
declare p record;count_created int:=0;wo_no text;new_due timestamptz;creator uuid;wo uuid;assignee uuid;rule record;begin
 for p in select pm.*,a.gym_id,a.service_provider,a.external_vendor_email from public.preventive_maintenance_plans pm join public.assets a on a.id=pm.asset_id where pm.is_active and a.archived_at is null and pm.next_due_at<=now()+(pm.generate_days_before||' days')::interval and pm.next_due_at<=pm.ends_at and not exists(select 1 from public.work_orders w where w.preventive_plan_id=pm.id and w.due_at=pm.next_due_at) for update of pm loop
  select m.user_id into creator from public.memberships m where m.organization_id=p.organization_id and m.status='active' and m.role in ('organization_admin','maintenance_manager') order by case when m.role='organization_admin' then 0 else 1 end,m.id limit 1;if creator is null then continue;end if;
  wo_no:='WO-'||lpad(nextval('public.work_order_number_seq')::text,7,'0');
  insert into public.work_orders(organization_id,gym_id,asset_id,work_order_number,title,description,priority,status,created_by,preventive_plan_id,checklist_template_id,planned_start_at,due_at)
  values(p.organization_id,p.gym_id,p.asset_id,wo_no,'Preventive: '||p.name,coalesce(p.description,'Scheduled preventive maintenance'),'normal','open',creator,p.id,p.checklist_template_id,p.next_due_at,p.next_due_at)
  returning id into wo;
  if p.checklist_template_id is not null then
    insert into public.work_order_checklist_snapshots(organization_id,work_order_id,source_item_id,label_key,input_type,is_required,sort_order)
    select p.organization_id,wo,i.id,i.label_key,i.input_type,i.is_required,i.sort_order from public.checklist_items i where i.template_id=p.checklist_template_id
    on conflict(work_order_id,source_item_id) do nothing;
  end if;
  perform public.apply_asset_default_checklists(wo,p.asset_id);
  if p.service_provider='external' then
    if p.external_vendor_email is not null then
      insert into public.work_order_vendor_requests(organization_id,work_order_id,vendor_email,status) values(p.organization_id,wo,p.external_vendor_email,'pending')
      on conflict(work_order_id) do update set vendor_email=excluded.vendor_email,status='pending',sent_at=null,error_message=null;
      insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(p.organization_id,creator,'work_order.vendor_requested','work_order',wo,jsonb_build_object('vendor_email',p.external_vendor_email,'source','preventive_scheduler'));
    end if;
  else
    select m.user_id into assignee from public.memberships m left join public.technician_availability ta on ta.user_id=m.user_id
    where m.organization_id=p.organization_id and m.status='active' and m.role='technician' and coalesce(ta.is_available,true)
    order by (select count(*) from public.work_order_assignments wa join public.work_orders wo2 on wo2.id=wa.work_order_id where wa.user_id=m.user_id and wo2.organization_id=p.organization_id and wo2.status in ('assigned','in_progress','on_hold')) asc,random()
    limit 1;
    if assignee is not null then
      insert into public.work_order_assignments(organization_id,work_order_id,user_id,assigned_by) values(p.organization_id,wo,assignee,creator) on conflict do nothing;
      update public.work_orders set status='assigned',updated_at=now() where id=wo;
      for rule in select * from public.notification_rules where organization_id=p.organization_id and trigger_type='work_order_assigned' and is_active and (recipient_user_id=assignee or (recipient_user_id is null and recipient_role='technician')) loop
        perform public.fire_notification_rule(rule.id,wo);
      end loop;
      insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,changes) values(p.organization_id,creator,'work_order.assigned','work_order',wo,jsonb_build_object('technician_id',assignee,'source','preventive_scheduler'));
    end if;
  end if;
  new_due:=public.next_pm_due(p.next_due_at,p.recurrence_type);update public.preventive_maintenance_plans set last_generated_at=now(),next_due_at=new_due,is_active=(new_due<=ends_at) where id=p.id;count_created:=count_created+1;
 end loop;return count_created;end$$;
revoke all on function public.run_preventive_scheduler() from public,anon,authenticated;
grant execute on function public.run_preventive_scheduler() to service_role;
