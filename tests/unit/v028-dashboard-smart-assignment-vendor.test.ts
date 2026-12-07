import { describe, expect, it, vi } from 'vitest';

function builder(result: { data: unknown; error: unknown }) {
  const b: any = {};
  ['select', 'eq', 'maybeSingle', 'limit', 'upsert'].forEach(name => { b[name] = vi.fn(() => b); });
  b.then = (resolve: any, reject: any) => Promise.resolve(result).then(resolve, reject);
  return b;
}

const mocks = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  fromMock: vi.fn(),
  getUserMock: vi.fn(),
  invokeMock: vi.fn(),
}));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: mocks.rpcMock,
    from: mocks.fromMock,
    auth: { getUser: mocks.getUserMock },
    functions: { invoke: mocks.invokeMock },
  },
}));

import { getDashboardPreferences, saveDashboardPreferences } from '../../src/services/dashboard-preferences-service';
import { getMyAvailability, setMyAvailability } from '../../src/services/technician-availability-service';
import { autoAssignAllUnassignedWorkOrders, autoAssignWorkOrder, getVendorRequest, sendVendorRequestEmail } from '../../src/services/ai-assignment-service';
import { setAssetServiceProvider } from '../../src/services/asset-service';
import { DASHBOARD_TILE_LABELS, moveTile, sortByTileOrder } from '../../src/domain/dashboard-tiles';

describe('dashboard-preferences-service', () => {
  it('getDashboardPreferences defaults to empty arrays when no row exists', async () => {
    mocks.fromMock.mockReturnValue(builder({ data: null, error: null }));
    const prefs = await getDashboardPreferences();
    expect(prefs).toEqual({ tileOrder: [], hiddenTiles: [] });
  });

  it('getDashboardPreferences maps stored columns', async () => {
    mocks.fromMock.mockReturnValue(builder({ data: { tile_order: ['m_active_equipment'], hidden_tiles: ['l_sla'] }, error: null }));
    const prefs = await getDashboardPreferences();
    expect(prefs).toEqual({ tileOrder: ['m_active_equipment'], hiddenTiles: ['l_sla'] });
  });

  it('saveDashboardPreferences upserts with the current user id', async () => {
    mocks.getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    const b = builder({ data: null, error: null });
    mocks.fromMock.mockReturnValue(b);
    await saveDashboardPreferences({ tileOrder: ['m_active_equipment'], hiddenTiles: [] });
    expect(b.upsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'u1', tile_order: ['m_active_equipment'], hidden_tiles: [] }));
  });

  it('saveDashboardPreferences throws when not authenticated', async () => {
    mocks.getUserMock.mockResolvedValue({ data: { user: null }, error: null });
    await expect(saveDashboardPreferences({ tileOrder: [], hiddenTiles: [] })).rejects.toThrow(/not authenticated/i);
  });
});

describe('technician-availability-service', () => {
  it('getMyAvailability defaults to true when no row exists', async () => {
    mocks.fromMock.mockReturnValue(builder({ data: null, error: null }));
    await expect(getMyAvailability()).resolves.toBe(true);
  });

  it('getMyAvailability returns the stored flag', async () => {
    mocks.fromMock.mockReturnValue(builder({ data: { is_available: false }, error: null }));
    await expect(getMyAvailability()).resolves.toBe(false);
  });

  it('setMyAvailability resolves the active org then upserts availability', async () => {
    mocks.getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    const membershipBuilder = builder({ data: [{ organization_id: 'org1' }], error: null });
    const availabilityBuilder = builder({ data: null, error: null });
    mocks.fromMock.mockImplementation((table: string) => (table === 'memberships' ? membershipBuilder : availabilityBuilder));
    await setMyAvailability(false);
    expect(availabilityBuilder.upsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'u1', organization_id: 'org1', is_available: false }));
  });
});

describe('ai-assignment-service', () => {
  it('autoAssignWorkOrder maps the RPC row', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [{ mode: 'internal', assigned_user_id: 'tech1', assigned_name: 'Jane', vendor_email: null }], error: null });
    const result = await autoAssignWorkOrder('wo1');
    expect(mocks.rpcMock).toHaveBeenCalledWith('auto_assign_work_order', { target_work_order: 'wo1' });
    expect(result).toEqual({ mode: 'internal', assignedUserId: 'tech1', assignedName: 'Jane', vendorEmail: null });
  });

  it('autoAssignWorkOrder throws when the RPC returns no row', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [], error: null });
    await expect(autoAssignWorkOrder('wo1')).rejects.toThrow(/auto-assignment failed/i);
  });

  it('autoAssignAllUnassignedWorkOrders forwards the organization id and returns a count', async () => {
    mocks.rpcMock.mockResolvedValue({ data: 3, error: null });
    await expect(autoAssignAllUnassignedWorkOrders('org1')).resolves.toBe(3);
    expect(mocks.rpcMock).toHaveBeenCalledWith('auto_assign_all_unassigned_work_orders', { target_organization: 'org1' });
  });

  it('getVendorRequest returns null when no request exists', async () => {
    mocks.fromMock.mockReturnValue(builder({ data: null, error: null }));
    await expect(getVendorRequest('wo1')).resolves.toBeNull();
  });

  it('sendVendorRequestEmail invokes the edge function and surfaces payload errors', async () => {
    mocks.invokeMock.mockResolvedValue({ data: { error: 'RESEND_FAILED' }, error: null });
    await expect(sendVendorRequestEmail('wo1')).rejects.toThrow('RESEND_FAILED');
    expect(mocks.invokeMock).toHaveBeenCalledWith('send-vendor-request-email', { body: { workOrderId: 'wo1' } });
  });
});

describe('asset-service.setAssetServiceProvider', () => {
  it('calls set_asset_service_provider with the provider and vendor email', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await setAssetServiceProvider('a1', 'external', 'vendor@example.com');
    expect(mocks.rpcMock).toHaveBeenCalledWith('set_asset_service_provider', { target_asset: 'a1', provider: 'external', vendor_email: 'vendor@example.com' });
  });

  it('passes null vendor email for internal provider', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await setAssetServiceProvider('a1', 'internal');
    expect(mocks.rpcMock).toHaveBeenCalledWith('set_asset_service_provider', { target_asset: 'a1', provider: 'internal', vendor_email: null });
  });
});

describe('dashboard-tiles domain helpers', () => {
  it('sortByTileOrder orders listed ids first, keeping unlisted ids in their original relative order', () => {
    const items = [{ id: 'b' }, { id: 'a' }, { id: 'c' }];
    expect(sortByTileOrder(items, ['a', 'b']).map(i => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('moveTile swaps adjacent items and no-ops at the boundaries', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(moveTile(items, 1, -1).map(i => i.id)).toEqual(['b', 'a', 'c']);
    expect(moveTile(items, 0, -1).map(i => i.id)).toEqual(['a', 'b', 'c']);
    expect(moveTile(items, 2, 1).map(i => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('every tile id has both pt and en labels', () => {
    Object.values(DASHBOARD_TILE_LABELS).forEach(label => {
      expect(label.pt).toBeTruthy();
      expect(label.en).toBeTruthy();
    });
  });
});
