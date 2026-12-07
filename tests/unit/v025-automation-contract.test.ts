import { describe, expect, it, vi } from 'vitest';

function builder(result: { data: unknown; error: unknown }) {
  const b: any = {};
  ['select', 'eq', 'order', 'limit', 'delete'].forEach(name => { b[name] = vi.fn(() => b); });
  b.then = (resolve: any, reject: any) => Promise.resolve(result).then(resolve, reject);
  return b;
}

const mocks = vi.hoisted(() => ({ rpcMock: vi.fn(), fromMock: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpcMock, from: mocks.fromMock } }));

import { clearEquipmentFlag, deleteAutomationRule, listAutomationExecutions, listAutomationRules, saveAutomationRule } from '../../src/services/automation-service';

describe('v0.25 automation-service contract', () => {
  it('listAutomationRules selects and orders rules by creation date', async () => {
    const row = { id: 'r1', name: 'Repeated failures', trigger_type: 'corrective_frequency', threshold_count: 3, window_days: 30, threshold_days: null, threshold_percent: null, recipient_role: 'maintenance_manager', flag_equipment: true, is_active: true };
    const b = builder({ data: [row], error: null });
    mocks.fromMock.mockReturnValue(b);
    const rows = await listAutomationRules();
    expect(mocks.fromMock).toHaveBeenCalledWith('automation_rules');
    expect(b.order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(rows).toEqual([row]);
  });

  it('saveAutomationRule forwards all fields to save_automation_rule, defaulting unset thresholds to null', async () => {
    mocks.rpcMock.mockResolvedValue({ data: 'r1', error: null });
    const id = await saveAutomationRule({
      organizationId: 'org-1',
      name: 'Repeated failures',
      triggerType: 'corrective_frequency',
      thresholdCount: 3,
      windowDays: 30,
      recipientRole: 'maintenance_manager',
      flagEquipment: true,
      isActive: true,
    });
    expect(mocks.rpcMock).toHaveBeenCalledWith('save_automation_rule', {
      target_id: null,
      rule_organization: 'org-1',
      rule_name: 'Repeated failures',
      rule_trigger: 'corrective_frequency',
      rule_threshold_count: 3,
      rule_window_days: 30,
      rule_threshold_days: null,
      rule_threshold_percent: null,
      rule_recipient: 'maintenance_manager',
      rule_flag_equipment: true,
      rule_active: true,
    });
    expect(id).toBe('r1');
  });

  it('saveAutomationRule surfaces RPC validation errors', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: new Error('Overdue days must be between 1 and 365') });
    await expect(saveAutomationRule({ organizationId: 'org-1', name: 'X', triggerType: 'pm_overdue', recipientRole: 'gym_manager', flagEquipment: false, isActive: true })).rejects.toThrow(/Overdue days/);
  });

  it('deleteAutomationRule deletes by id', async () => {
    const b = builder({ data: null, error: null });
    mocks.fromMock.mockReturnValue(b);
    await deleteAutomationRule('r1');
    expect(mocks.fromMock).toHaveBeenCalledWith('automation_rules');
    expect(b.eq).toHaveBeenCalledWith('id', 'r1');
  });

  it('listAutomationExecutions orders by creation date and optionally filters by rule', async () => {
    const execRow = { id: 'e1', rule_id: 'r1', entity_type: 'asset', entity_id: 'a1', occurred_at: '2026-11-01T00:00:00.000Z', status: 'success', action_summary: '3 corrective work order(s) in the last 30 day(s)', error_message: null, retry_count: 0, created_at: '2026-11-01T00:00:00.000Z' };
    const b = builder({ data: [execRow], error: null });
    mocks.fromMock.mockReturnValue(b);
    const rows = await listAutomationExecutions('r1');
    expect(mocks.fromMock).toHaveBeenCalledWith('automation_executions');
    expect(b.eq).toHaveBeenCalledWith('rule_id', 'r1');
    expect(rows).toEqual([execRow]);
  });

  it('clearEquipmentFlag calls clear_equipment_flag with the asset id', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await clearEquipmentFlag('a1');
    expect(mocks.rpcMock).toHaveBeenCalledWith('clear_equipment_flag', { target_asset: 'a1' });
  });

  it('clearEquipmentFlag surfaces authorization errors', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: new Error('Not authorized') });
    await expect(clearEquipmentFlag('a1')).rejects.toThrow('Not authorized');
  });
});
