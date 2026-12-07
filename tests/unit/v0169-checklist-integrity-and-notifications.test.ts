import { describe, expect, it, vi } from 'vitest';

function builder(result: { data: unknown; error: unknown }) {
  const b: any = {};
  ['select', 'eq', 'order'].forEach(name => { b[name] = vi.fn(() => b); });
  b.then = (resolve: any, reject: any) => Promise.resolve(result).then(resolve, reject);
  return b;
}

const mocks = vi.hoisted(() => ({ rpcMock: vi.fn(), fromMock: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpcMock, from: mocks.fromMock } }));

import { deleteTemplate } from '../../src/services/v015-service';
import { saveRule } from '../../src/services/notification-rule-service';
import { generatePlanWorkOrderNow, listWorkOrdersForPlan } from '../../src/services/preventive-service';

describe('checklist template deletion is guarded', () => {
  it('deleteTemplate calls the safe RPC instead of a direct table delete', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await deleteTemplate('t1');
    expect(mocks.rpcMock).toHaveBeenCalledWith('delete_checklist_template_safe', { target_template: 't1' });
    expect(mocks.fromMock).not.toHaveBeenCalled();
  });

  it('deleteTemplate surfaces the RPC guard error (e.g. in-use checklist)', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: new Error('This checklist is associated with 1 open work order(s).') });
    await expect(deleteTemplate('t1')).rejects.toThrow(/open work order/);
  });
});

describe('notification rule specific-recipient wiring', () => {
  it('saveRule forwards recipientUserId to save_notification_rule', async () => {
    mocks.rpcMock.mockResolvedValue({ data: 'rule-1', error: null });
    await saveRule({ organization_id: 'o1', name: 'Rule', notification_text: 'Text', trigger_type: 'work_order_assigned', recipient_role: 'technician', recipientUserId: 'u1', is_active: true });
    expect(mocks.rpcMock).toHaveBeenCalledWith('save_notification_rule', expect.objectContaining({ rule_recipient_user: 'u1' }));
  });

  it('saveRule defaults recipientUserId to null when not a specific person', async () => {
    mocks.rpcMock.mockResolvedValue({ data: 'rule-1', error: null });
    await saveRule({ organization_id: 'o1', name: 'Rule', notification_text: 'Text', trigger_type: 'work_order_assigned', recipient_role: 'technician', is_active: true });
    expect(mocks.rpcMock).toHaveBeenCalledWith('save_notification_rule', expect.objectContaining({ rule_recipient_user: null }));
  });
});

describe('preventive maintenance manual generation', () => {
  it('generatePlanWorkOrderNow calls create_work_order_from_pm', async () => {
    mocks.rpcMock.mockResolvedValue({ data: 'wo-1', error: null });
    const id = await generatePlanWorkOrderNow('p1');
    expect(mocks.rpcMock).toHaveBeenCalledWith('create_work_order_from_pm', { target_plan: 'p1' });
    expect(id).toBe('wo-1');
  });

  it('listWorkOrdersForPlan filters work orders by preventive_plan_id', async () => {
    const b = builder({ data: [{ id: 'wo-1', work_order_number: 'WO-1', status: 'open', created_at: '2024-01-01' }], error: null });
    mocks.fromMock.mockReturnValue(b);
    const rows = await listWorkOrdersForPlan('p1');
    expect(b.eq).toHaveBeenCalledWith('preventive_plan_id', 'p1');
    expect(rows).toHaveLength(1);
  });
});
