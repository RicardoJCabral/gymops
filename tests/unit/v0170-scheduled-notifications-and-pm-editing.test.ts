import { describe, expect, it, vi } from 'vitest';

function builder(result: { data: unknown; error: unknown }) {
  const b: any = {};
  ['select', 'eq', 'maybeSingle', 'order'].forEach(name => { b[name] = vi.fn(() => b); });
  b.then = (resolve: any, reject: any) => Promise.resolve(result).then(resolve, reject);
  return b;
}

const mocks = vi.hoisted(() => ({ rpcMock: vi.fn(), fromMock: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpcMock, from: mocks.fromMock } }));

import { getPlan, updatePlan } from '../../src/services/preventive-service';

describe('preventive maintenance plan editing', () => {
  it('updatePlan forwards all editable fields to update_pm_plan', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await updatePlan('p1', { name: 'New name', description: 'Desc', recurrence: 'monthly', nextDue: '2026-12-01T00:00:00.000Z', planEnd: '2027-12-01T00:00:00.000Z', generateDaysBefore: 7 });
    expect(mocks.rpcMock).toHaveBeenCalledWith('update_pm_plan', {
      target_plan: 'p1',
      plan_name: 'New name',
      plan_description: 'Desc',
      recurrence: 'monthly',
      plan_next_due: '2026-12-01T00:00:00.000Z',
      plan_end: '2027-12-01T00:00:00.000Z',
      days_before: 7,
    });
  });

  it('updatePlan surfaces RPC validation errors', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: new Error('Plan end date must be after the next due date') });
    await expect(updatePlan('p1', { name: 'X', description: '', recurrence: 'monthly', nextDue: '2026-12-01T00:00:00.000Z', planEnd: '2025-01-01T00:00:00.000Z', generateDaysBefore: 7 })).rejects.toThrow(/after the next due date/);
  });

  it('getPlan fetches a single plan by id', async () => {
    const b = builder({ data: { id: 'p1', name: 'Plan', description: null, recurrence_type: 'monthly', next_due_at: '2026-12-01T00:00:00.000Z', starts_at: '2026-01-01T00:00:00.000Z', ends_at: '2027-01-01T00:00:00.000Z', generate_days_before: 7, is_active: true, assets: { name: 'Treadmill', asset_code: 'A-1' } }, error: null });
    mocks.fromMock.mockReturnValue(b);
    const plan = await getPlan('p1');
    expect(b.eq).toHaveBeenCalledWith('id', 'p1');
    expect(plan?.name).toBe('Plan');
  });
});
