import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpcMock: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpcMock } }));

import { getMembershipGyms, setMembershipGyms } from '../../src/services/user-service';
import { getGymComparison } from '../../src/services/kpi-service';

describe('v0.22 Multi-Gym SaaS Maturity contract', () => {
  it('getMembershipGyms forwards the membership id and returns the gym id array', async () => {
    mocks.rpcMock.mockResolvedValue({ data: ['gym-1', 'gym-2'], error: null });
    const gymIds = await getMembershipGyms('membership-1');
    expect(mocks.rpcMock).toHaveBeenCalledWith('get_membership_gyms', { target_membership: 'membership-1' });
    expect(gymIds).toEqual(['gym-1', 'gym-2']);
  });

  it('getMembershipGyms returns an empty array when no data is returned', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    expect(await getMembershipGyms('membership-2')).toEqual([]);
  });

  it('setMembershipGyms forwards the membership id and the full gym id set to set_membership_gyms', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await setMembershipGyms('membership-1', ['gym-1', 'gym-3']);
    expect(mocks.rpcMock).toHaveBeenCalledWith('set_membership_gyms', { target_membership: 'membership-1', gym_ids: ['gym-1', 'gym-3'] });
  });

  it('setMembershipGyms throws when the RPC reports an error', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: { message: 'One or more gyms do not belong to this organization' } });
    await expect(setMembershipGyms('membership-1', ['gym-x'])).rejects.toMatchObject({ message: 'One or more gyms do not belong to this organization' });
  });

  it('getGymComparison forwards the window and returns per-gym rows, defaulting to 30 days', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [{ gym_id: 'gym-1', gym_name: 'Downtown', active_work_orders: 3, overdue_work_orders: 1, maintenance_cost_total: 450.5, preventive_compliance_pct: 92.3 }], error: null });
    const rows = await getGymComparison();
    expect(mocks.rpcMock).toHaveBeenCalledWith('get_gym_comparison', { window_days: 30 });
    expect(rows).toEqual([{ gym_id: 'gym-1', gym_name: 'Downtown', active_work_orders: 3, overdue_work_orders: 1, maintenance_cost_total: 450.5, preventive_compliance_pct: 92.3 }]);
  });

  it('getGymComparison returns an empty array when no data is returned', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    expect(await getGymComparison(7)).toEqual([]);
    expect(mocks.rpcMock).toHaveBeenCalledWith('get_gym_comparison', { window_days: 7 });
  });
});
