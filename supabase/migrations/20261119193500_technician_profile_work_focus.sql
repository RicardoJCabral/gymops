create or replace function public.get_my_technician_work_focus()
returns table(bucket text,work_order_id uuid,work_order_number text,title text,status public.work_order_status,priority public.request_priority,planned_start_at timestamptz,due_at timestamptz,completed_at timestamptz,asset_name text,gym_name text)
language sql stable security definer set search_path='' as $$
 with mine as (
   select w.*,a.name asset_name,g.name gym_name
   from public.work_orders w
   join public.work_order_assignments wa on wa.work_order_id=w.id and wa.user_id=auth.uid()
   left join public.assets a on a.id=w.asset_id
   left join public.gyms g on g.id=w.gym_id
 ), local_days as (
   select date_trunc('day',now()) today_start,date_trunc('day',now())-interval '1 day' yesterday_start,date_trunc('day',now())+interval '1 day' tomorrow_start,date_trunc('day',now())+interval '2 day' after_tomorrow_start
 )
 select case when m.completed_at>=d.yesterday_start and m.completed_at<d.today_start then 'yesterday' when coalesce(m.planned_start_at,m.due_at)>=d.today_start and coalesce(m.planned_start_at,m.due_at)<d.tomorrow_start then 'today' when coalesce(m.planned_start_at,m.due_at)>=d.tomorrow_start and coalesce(m.planned_start_at,m.due_at)<d.after_tomorrow_start then 'tomorrow' end,m.id,m.work_order_number,m.title,m.status,m.priority,m.planned_start_at,m.due_at,m.completed_at,m.asset_name,m.gym_name
 from mine m cross join local_days d
 where (m.completed_at>=d.yesterday_start and m.completed_at<d.today_start) or (coalesce(m.planned_start_at,m.due_at)>=d.today_start and coalesce(m.planned_start_at,m.due_at)<d.after_tomorrow_start)
 order by coalesce(m.completed_at,m.planned_start_at,m.due_at) desc
$$;
revoke all on function public.get_my_technician_work_focus() from public;grant execute on function public.get_my_technician_work_focus() to authenticated;
