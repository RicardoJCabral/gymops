export type SchedulableWorkOrder={id:string;work_order_number:string;title:string;status:string;priority:string;due_at:string|null;planned_start_at:string|null;work_order_assignments:{user_id:string}[]};
export function scheduleTime(wo:Pick<SchedulableWorkOrder,'planned_start_at'|'due_at'>){return wo.planned_start_at??wo.due_at}
export function isOverdueWorkOrder(wo:Pick<SchedulableWorkOrder,'status'|'due_at'|'planned_start_at'>){const t=scheduleTime(wo);return !['completed','cancelled'].includes(wo.status)&&!!t&&new Date(t)<new Date()}
export function isActiveWorkOrder(wo:Pick<SchedulableWorkOrder,'status'>){return !['completed','cancelled'].includes(wo.status)}
export function sortBySchedule<T extends Pick<SchedulableWorkOrder,'planned_start_at'|'due_at'>>(rows:T[]){return[...rows].sort((a,b)=>{const ta=scheduleTime(a),tb=scheduleTime(b);if(!ta&&!tb)return 0;if(!ta)return 1;if(!tb)return -1;return new Date(ta).getTime()-new Date(tb).getTime()})}
export function activeWorkOrdersForTechnician<T extends SchedulableWorkOrder>(rows:T[],userId:string){return rows.filter(w=>isActiveWorkOrder(w)&&w.work_order_assignments.some(a=>a.user_id===userId))}
export function unassignedActiveWorkOrders<T extends SchedulableWorkOrder>(rows:T[]){return rows.filter(w=>isActiveWorkOrder(w)&&w.work_order_assignments.length===0)}
export function nextWorkOrder<T extends Pick<SchedulableWorkOrder,'planned_start_at'|'due_at'|'status'>>(rows:T[]){const upcoming=sortBySchedule(rows.filter(w=>isActiveWorkOrder(w)));return upcoming[0]??null}
export function formatScheduleTime(iso:string|null){if(!iso)return '';const d=new Date(iso);return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`}
