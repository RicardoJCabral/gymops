import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpcMock: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpcMock } }));

import { getWorkOrderSla, listSlaPolicies, slaTone, upsertSlaPolicy } from '../../src/services/sla-service';

describe('v0.21 SLA & Escalations contract', () => {
  it('slaTone returns danger when breached, warning at/above 75%, otherwise positive', () => {
    expect(slaTone(true, 10)).toBe('danger');
    expect(slaTone(false, 75)).toBe('warning');
    expect(slaTone(false, 90)).toBe('warning');
    expect(slaTone(false, 40)).toBe('positive');
  });

  it('listSlaPolicies calls get_sla_policies with the organization id', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [{ priority: 'low', response_minutes: 1440, resolution_minutes: 7200, is_custom: false }], error: null });
    const rows = await listSlaPolicies('org-1');
    expect(mocks.rpcMock).toHaveBeenCalledWith('get_sla_policies', { target_organization: 'org-1' });
    expect(rows).toEqual([{ priority: 'low', response_minutes: 1440, resolution_minutes: 7200, is_custom: false }]);
  });

  it('upsertSlaPolicy forwards organization, priority and minutes to upsert_sla_policy', async () => {
    mocks.rpcMock.mockResolvedValue({ data: 'policy-1', error: null });
    const id = await upsertSlaPolicy({ organizationId: 'org-1', priority: 'urgent', responseMinutes: 30, resolutionMinutes: 240 });
    expect(mocks.rpcMock).toHaveBeenCalledWith('upsert_sla_policy', { target_organization: 'org-1', target_priority: 'urgent', policy_response_minutes: 30, policy_resolution_minutes: 240 });
    expect(id).toBe('policy-1');
  });

  it('getWorkOrderSla forwards the work order id and returns the first row, or null when none', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [{ priority: 'high', response_minutes: 120, resolution_minutes: 480, response_deadline: '2026-01-01T02:00:00Z', resolution_deadline: '2026-01-01T08:00:00Z', responded_at: null, resolved_at: null, response_breached: false, resolution_breached: false, response_elapsed_pct: 50, resolution_elapsed_pct: 10 }], error: null });
    const sla = await getWorkOrderSla('wo-1');
    expect(mocks.rpcMock).toHaveBeenCalledWith('get_work_order_sla', { target_work_order: 'wo-1' });
    expect(sla?.priority).toBe('high');

    mocks.rpcMock.mockResolvedValue({ data: [], error: null });
    expect(await getWorkOrderSla('wo-2')).toBeNull();
  });
});
