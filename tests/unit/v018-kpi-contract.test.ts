import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpcMock: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpcMock } }));

import { getCostRanking, getDashboardKpis } from '../../src/services/kpi-service';

describe('v0.18 KPIs & analytics contract', () => {
  it('getDashboardKpis forwards the trailing window and returns the single KPI row', async () => {
    const row = { active_equipment: 5, out_of_service_equipment: 1, open_requests: 2, active_work_orders: 3, overdue_work_orders: 1, maintenance_cost_total: 120.5, preventive_compliance_pct: 87.5, mttr_hours: 4.2, downtime_hours: 10.1 };
    mocks.rpcMock.mockResolvedValue({ data: [row], error: null });
    const result = await getDashboardKpis(30);
    expect(mocks.rpcMock).toHaveBeenCalledWith('get_dashboard_kpis', { window_days: 30 });
    expect(result).toEqual(row);
  });

  it('getDashboardKpis throws when no row is returned', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [], error: null });
    await expect(getDashboardKpis()).rejects.toThrow('No KPI data returned');
  });

  it('getCostRanking forwards the window and limit', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [{ asset_id: 'a1', asset_name: 'Treadmill 07', gym_name: 'Gym A', total_cost: 1280 }], error: null });
    const result = await getCostRanking(30, 5);
    expect(mocks.rpcMock).toHaveBeenCalledWith('get_cost_ranking', { window_days: 30, limit_count: 5 });
    expect(result[0].asset_name).toBe('Treadmill 07');
  });
});
