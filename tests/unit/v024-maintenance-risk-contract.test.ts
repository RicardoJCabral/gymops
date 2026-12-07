import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpcMock: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpcMock } }));

import { getEquipmentRiskAssessment } from '../../src/services/maintenance-risk-service';

describe('v0.24 maintenance-risk-service contract', () => {
  it('getEquipmentRiskAssessment forwards the window and returns the cited rows', async () => {
    const row = { asset_id: 'a1', asset_name: 'Treadmill', asset_code: 'T-1', gym_id: 'g1', gym_name: 'Downtown', risk_score: 65, corrective_wo_count: 2, recurring_issue: true, overdue_pm_days: 10, cost_window: 300, cost_prior_window: 100, cost_trend_pct: 200, last_incident_at: '2025-01-01', reasons: ['2 corrective work order(s) in the last 30 days', 'Recurring issue pattern detected'] };
    mocks.rpcMock.mockResolvedValue({ data: [row], error: null });
    const rows = await getEquipmentRiskAssessment(30);
    expect(mocks.rpcMock).toHaveBeenCalledWith('get_equipment_risk_assessment', { window_days: 30 });
    expect(rows).toEqual([row]);
  });

  it('getEquipmentRiskAssessment defaults to a 30-day window', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [], error: null });
    await getEquipmentRiskAssessment();
    expect(mocks.rpcMock).toHaveBeenCalledWith('get_equipment_risk_assessment', { window_days: 30 });
  });

  it('getEquipmentRiskAssessment throws when the RPC errors', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: new Error('Not authorized') });
    await expect(getEquipmentRiskAssessment()).rejects.toThrow('Not authorized');
  });

  it('getEquipmentRiskAssessment returns an empty array when no equipment is flagged', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [], error: null });
    expect(await getEquipmentRiskAssessment()).toEqual([]);
  });
});
