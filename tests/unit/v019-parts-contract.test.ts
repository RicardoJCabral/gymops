import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpcMock: vi.fn(), fromMock: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpcMock, from: mocks.fromMock } }));

import { consumePartForWorkOrder, createPart, isLowStock, restockPart, updatePart } from '../../src/services/parts-service';

describe('v0.19 Parts & Inventory contract', () => {
  it('isLowStock flags a part when current stock is at or below minimum stock', () => {
    expect(isLowStock({ current_stock: 2, minimum_stock: 5 })).toBe(true);
    expect(isLowStock({ current_stock: 5, minimum_stock: 5 })).toBe(true);
    expect(isLowStock({ current_stock: 6, minimum_stock: 5 })).toBe(false);
  });

  it('createPart forwards all fields to create_part, defaulting optional ones to null/zero', async () => {
    mocks.rpcMock.mockResolvedValue({ data: 'part-1', error: null });
    const id = await createPart({ organizationId: 'org-1', name: 'Drive belt', unitCost: 12.5, minimumStock: 3 });
    expect(mocks.rpcMock).toHaveBeenCalledWith('create_part', { target_organization: 'org-1', part_name: 'Drive belt', part_sku: null, part_supplier: null, part_unit_cost: 12.5, part_minimum_stock: 3, initial_stock: 0 });
    expect(id).toBe('part-1');
  });

  it('updatePart forwards status and numeric fields to update_part', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await updatePart({ id: 'part-1', name: 'Drive belt', unitCost: 15, minimumStock: 4, status: 'inactive' });
    expect(mocks.rpcMock).toHaveBeenCalledWith('update_part', { target_part: 'part-1', part_name: 'Drive belt', part_sku: null, part_supplier: null, part_unit_cost: 15, part_minimum_stock: 4, part_status: 'inactive' });
  });

  it('restockPart forwards quantity and optional unit cost / notes', async () => {
    mocks.rpcMock.mockResolvedValue({ data: 42, error: null });
    const newStock = await restockPart('part-1', 10, 13.5, 'Supplier delivery');
    expect(mocks.rpcMock).toHaveBeenCalledWith('restock_part', { target_part: 'part-1', quantity: 10, new_unit_cost: 13.5, notes: 'Supplier delivery' });
    expect(newStock).toBe(42);
  });

  it('consumePartForWorkOrder forwards workOrderId, partId and quantity, returning the low_stock row', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [{ cost_id: 'cost-1', stock_after: 1, low_stock: true }], error: null });
    const result = await consumePartForWorkOrder('wo-1', 'part-1', 4);
    expect(mocks.rpcMock).toHaveBeenCalledWith('consume_part_for_work_order', { target_work_order: 'wo-1', target_part: 'part-1', quantity: 4, notes: null, client_operation_id: null });
    expect(result).toEqual({ cost_id: 'cost-1', stock_after: 1, low_stock: true });
  });

  it('consumePartForWorkOrder throws when no row is returned', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [], error: null });
    await expect(consumePartForWorkOrder('wo-1', 'part-1', 1)).rejects.toThrow('No result returned');
  });
});
