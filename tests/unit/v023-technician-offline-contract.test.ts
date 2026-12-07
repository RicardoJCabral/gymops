import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  storageFromMock: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpcMock, storage: { from: mocks.storageFromMock } } }));

// In-memory fake of the two expo-sqlite tables used by offline-service.ts, just enough surface
// (execAsync/runAsync/getAllAsync/getFirstAsync) to exercise the queue/sync logic without a real DB.
type Row = { id: string; operation_type: string; payload: string; work_order_id: string | null; created_at: string; status: string; last_error: string | null };
const state = vi.hoisted(() => ({ pending: [] as Row[], blobs: [] as { cache_key: string; data: string; cached_at: string }[] }));

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: vi.fn(async () => ({
    execAsync: vi.fn(async () => {}),
    runAsync: vi.fn(async (sql: string, params: unknown[] = []) => {
      if (sql.startsWith('insert into pending_operations')) {
        const [id, operation_type, payload, work_order_id, created_at, status] = params as string[];
        state.pending.push({ id, operation_type, payload, work_order_id, created_at, status, last_error: null });
      } else if (sql.startsWith('delete from pending_operations')) {
        const [id] = params as string[];
        state.pending = state.pending.filter((r) => r.id !== id);
      } else if (sql.startsWith('update pending_operations')) {
        const [status, last_error, id] = params as string[];
        const row = state.pending.find((r) => r.id === id);
        if (row) {
          row.status = status;
          row.last_error = last_error;
        }
      } else if (sql.startsWith('insert or replace into cached_blobs')) {
        const [cache_key, data, cached_at] = params as string[];
        state.blobs = state.blobs.filter((r) => r.cache_key !== cache_key);
        state.blobs.push({ cache_key, data, cached_at });
      }
    }),
    getAllAsync: vi.fn(async () => [...state.pending].sort((a, b) => a.created_at.localeCompare(b.created_at))),
    getFirstAsync: vi.fn(async (sql: string, params: unknown[] = []) => {
      if (sql.includes('cached_blobs')) {
        const [key] = params as string[];
        return state.blobs.find((r) => r.cache_key === key) ?? null;
      }
      return null;
    }),
  })),
}));

const networkState = vi.hoisted(() => ({ value: { isConnected: true, isInternetReachable: true as boolean | null } }));
vi.mock('expo-network', () => ({ getNetworkStateAsync: vi.fn(async () => networkState.value) }));

import { extractQrToken, lookupAssetByQrToken } from '../../src/services/qr-lookup-service';
import { getPhotoSignedUrl, getWorkOrderPhotos, uploadWorkOrderPhoto } from '../../src/services/photo-service';
import { cacheBlob, countPendingOperations, enqueueOperation, getCachedBlob, isOnline, listPendingOperations, syncPendingOperations } from '../../src/services/offline-service';

describe('v0.23 QR lookup contract', () => {
  it('extractQrToken pulls the token out of a /report/<token> URL', () => {
    expect(extractQrToken('https://gymops.app/report/abc123')).toBe('abc123');
    expect(extractQrToken('https://gymops.app/report/abc123?x=1')).toBe('abc123');
  });

  it('extractQrToken falls back to the raw value when it is not a URL', () => {
    expect(extractQrToken('bare-token-xyz')).toBe('bare-token-xyz');
  });

  it('lookupAssetByQrToken extracts the token and forwards it to lookup_asset_by_qr_token', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [{ asset_id: 'a1', asset_name: 'Treadmill', asset_code: 'T-1', organization_id: 'org-1', gym_id: 'gym-1' }], error: null });
    const result = await lookupAssetByQrToken('https://gymops.app/report/tok-1');
    expect(mocks.rpcMock).toHaveBeenCalledWith('lookup_asset_by_qr_token', { public_token: 'tok-1' });
    expect(result?.asset_id).toBe('a1');
  });

  it('lookupAssetByQrToken returns null when no row matches', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [], error: null });
    const result = await lookupAssetByQrToken('unknown-token');
    expect(result).toBeNull();
  });
});

describe('v0.23 photo-service contract', () => {
  it('getWorkOrderPhotos forwards the work order id and returns rows', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [{ id: 'p1', storage_path: 'org/wo/1.jpg', caption: null, created_at: '2025-01-01' }], error: null });
    const rows = await getWorkOrderPhotos('wo-1');
    expect(mocks.rpcMock).toHaveBeenCalledWith('get_work_order_photos', { target_work_order: 'wo-1' });
    expect(rows).toHaveLength(1);
  });

  it('getPhotoSignedUrl requests a signed url from the private bucket', async () => {
    const createSignedUrl = vi.fn().mockResolvedValue({ data: { signedUrl: 'https://signed/url' }, error: null });
    mocks.storageFromMock.mockReturnValue({ createSignedUrl });
    const url = await getPhotoSignedUrl('org/wo/1.jpg');
    expect(mocks.storageFromMock).toHaveBeenCalledWith('work-order-photos');
    expect(createSignedUrl).toHaveBeenCalledWith('org/wo/1.jpg', 3600);
    expect(url).toBe('https://signed/url');
  });

  it('uploadWorkOrderPhoto uploads to storage then records metadata via add_work_order_photo', async () => {
    const upload = vi.fn().mockResolvedValue({ data: { path: 'org-1/wo-1/x.jpg' }, error: null });
    mocks.storageFromMock.mockReturnValue({ upload });
    mocks.rpcMock.mockResolvedValue({ data: 'photo-1', error: null });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({ arrayBuffer: async () => new ArrayBuffer(4) }) as unknown as typeof fetch;
    const result = await uploadWorkOrderPhoto('org-1', 'wo-1', 'file:///local/photo.jpg', 'Broken belt');
    globalThis.fetch = originalFetch;
    expect(upload).toHaveBeenCalled();
    expect(mocks.rpcMock).toHaveBeenCalledWith('add_work_order_photo', expect.objectContaining({ target_work_order: 'wo-1', caption: 'Broken belt', client_operation_id: null }));
    expect(result.photoId).toBe('photo-1');
  });
});

describe('v0.23 offline-service contract', () => {
  beforeEach(() => {
    state.pending = [];
    state.blobs = [];
    networkState.value = { isConnected: true, isInternetReachable: true };
    mocks.rpcMock.mockReset();
  });
  afterEach(() => vi.clearAllMocks());

  it('isOnline reflects the device network state', async () => {
    networkState.value = { isConnected: false, isInternetReachable: null };
    expect(await isOnline()).toBe(false);
    networkState.value = { isConnected: true, isInternetReachable: true };
    expect(await isOnline()).toBe(true);
  });

  it('enqueueOperation stores a pending op that listPendingOperations/countPendingOperations can read back', async () => {
    const id = await enqueueOperation('checklist_item', { workOrderId: 'wo-1', itemId: 'item-1', value: { value: true } }, 'wo-1');
    expect(await countPendingOperations()).toBe(1);
    const ops = await listPendingOperations();
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ id, operation_type: 'checklist_item', work_order_id: 'wo-1' });
    expect(ops[0].payload).toEqual({ workOrderId: 'wo-1', itemId: 'item-1', value: { value: true } });
  });

  it('syncPendingOperations applies queued operations in creation order and clears them on success', async () => {
    mocks.rpcMock.mockResolvedValue({ error: null });
    await enqueueOperation('work_order_transition', { workOrderId: 'wo-1', status: 'in_progress' }, 'wo-1');
    await enqueueOperation('checklist_item', { workOrderId: 'wo-1', itemId: 'item-1', value: { value: true } }, 'wo-1');
    const res = await syncPendingOperations();
    expect(res).toEqual({ synced: 2, remaining: 0, failedError: null });
    expect(mocks.rpcMock).toHaveBeenNthCalledWith(1, 'transition_work_order', expect.objectContaining({ target_work_order: 'wo-1', target_status: 'in_progress' }));
    expect(mocks.rpcMock).toHaveBeenNthCalledWith(2, 'complete_checklist_item', expect.objectContaining({ target_work_order: 'wo-1', target_item: 'item-1' }));
  });

  it('syncPendingOperations stops at the first failure, leaving later ops queued and marking the failed one', async () => {
    mocks.rpcMock.mockResolvedValueOnce({ error: new Error('boom') }).mockResolvedValueOnce({ error: null });
    await enqueueOperation('work_order_transition', { workOrderId: 'wo-1', status: 'in_progress' }, 'wo-1');
    await enqueueOperation('checklist_item', { workOrderId: 'wo-1', itemId: 'item-1', value: { value: true } }, 'wo-1');
    const res = await syncPendingOperations();
    expect(res.synced).toBe(0);
    expect(res.remaining).toBe(2);
    expect(res.failedError).toBe('boom');
    expect(mocks.rpcMock).toHaveBeenCalledTimes(1);
    const ops = await listPendingOperations();
    expect(ops[0].status).toBe('failed');
    expect(ops[0].last_error).toBe('boom');
  });

  it('syncPendingOperations is a no-op while offline', async () => {
    networkState.value = { isConnected: false, isInternetReachable: null };
    await enqueueOperation('part_consumption', { workOrderId: 'wo-1', partId: 'p1', quantity: 2 }, 'wo-1');
    const res = await syncPendingOperations();
    expect(res).toEqual({ synced: 0, remaining: 1, failedError: null });
    expect(mocks.rpcMock).not.toHaveBeenCalled();
  });

  it('cacheBlob/getCachedBlob round-trips arbitrary JSON data', async () => {
    await cacheBlob('today-focus', [{ id: 'wo-1' }]);
    expect(await getCachedBlob<{ id: string }[]>('today-focus')).toEqual([{ id: 'wo-1' }]);
    expect(await getCachedBlob('missing-key')).toBeNull();
  });
});
