import { describe, expect, it } from 'vitest';
import { activeWorkOrdersForTechnician, formatScheduleTime, isOverdueWorkOrder, nextWorkOrder, scheduleTime, sortBySchedule, unassignedActiveWorkOrders, type SchedulableWorkOrder } from '../../src/domain/scheduling';

function wo(partial: Partial<SchedulableWorkOrder> & { id: string }): SchedulableWorkOrder {
  return { id: partial.id, work_order_number: partial.work_order_number ?? `WO-${partial.id}`, title: partial.title ?? 'Job', status: partial.status ?? 'assigned', priority: partial.priority ?? 'normal', due_at: partial.due_at ?? null, planned_start_at: partial.planned_start_at ?? null, work_order_assignments: partial.work_order_assignments ?? [] };
}

describe('v0.20 Scheduling & Technician Capacity domain helpers', () => {
  it('scheduleTime prefers planned_start_at over due_at', () => {
    expect(scheduleTime({ planned_start_at: '2026-01-01T08:00:00Z', due_at: '2026-01-02T00:00:00Z' })).toBe('2026-01-01T08:00:00Z');
    expect(scheduleTime({ planned_start_at: null, due_at: '2026-01-02T00:00:00Z' })).toBe('2026-01-02T00:00:00Z');
  });

  it('isOverdueWorkOrder flags only open/non-cancelled work past its due date', () => {
    const past = new Date(Date.now() - 86400000).toISOString();
    expect(isOverdueWorkOrder({ status: 'assigned', due_at: past, planned_start_at: null })).toBe(true);
    expect(isOverdueWorkOrder({ status: 'completed', due_at: past, planned_start_at: null })).toBe(false);
    expect(isOverdueWorkOrder({ status: 'assigned', due_at: null, planned_start_at: null })).toBe(false);
  });

  it('isOverdueWorkOrder prefers planned_start_at over a stale due_at, so a future reschedule is not flagged overdue', () => {
    const past = new Date(Date.now() - 86400000).toISOString();
    const future = new Date(Date.now() + 3600000).toISOString();
    expect(isOverdueWorkOrder({ status: 'assigned', due_at: past, planned_start_at: future })).toBe(false);
    expect(isOverdueWorkOrder({ status: 'assigned', due_at: future, planned_start_at: past })).toBe(true);
  });

  it('sortBySchedule orders ascending by schedule time, pushing items with no time to the end', () => {
    const rows = [wo({ id: 'a', planned_start_at: '2026-01-01T10:00:00Z' }), wo({ id: 'b', planned_start_at: '2026-01-01T08:00:00Z' }), wo({ id: 'c' })];
    expect(sortBySchedule(rows).map(r => r.id)).toEqual(['b', 'a', 'c']);
  });

  it('activeWorkOrdersForTechnician excludes completed/cancelled and other technicians', () => {
    const rows = [wo({ id: 'a', work_order_assignments: [{ user_id: 'tech-1' }] }), wo({ id: 'b', status: 'completed', work_order_assignments: [{ user_id: 'tech-1' }] }), wo({ id: 'c', work_order_assignments: [{ user_id: 'tech-2' }] })];
    expect(activeWorkOrdersForTechnician(rows, 'tech-1').map(r => r.id)).toEqual(['a']);
  });

  it('unassignedActiveWorkOrders returns only active rows with no assignee', () => {
    const rows = [wo({ id: 'a', work_order_assignments: [] }), wo({ id: 'b', work_order_assignments: [{ user_id: 'tech-1' }] }), wo({ id: 'c', status: 'cancelled', work_order_assignments: [] })];
    expect(unassignedActiveWorkOrders(rows).map(r => r.id)).toEqual(['a']);
  });

  it('nextWorkOrder returns the earliest active row or null when none remain', () => {
    const rows = [wo({ id: 'a', planned_start_at: '2026-01-01T10:00:00Z' }), wo({ id: 'b', planned_start_at: '2026-01-01T08:00:00Z' })];
    expect(nextWorkOrder(rows)?.id).toBe('b');
    expect(nextWorkOrder([wo({ id: 'done', status: 'completed' })])).toBeNull();
  });

  it('formatScheduleTime renders HH:mm and handles null', () => {
    const d = new Date(2026, 0, 1, 8, 5);
    expect(formatScheduleTime(d.toISOString())).toBe('08:05');
    expect(formatScheduleTime(null)).toBe('');
  });
});
