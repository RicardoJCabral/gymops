import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpcMock: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpcMock } }));

import { ownerListDeletedOrganizations, ownerRestoreOrganization } from '../../src/services/owner-service';

describe('v0.37 soft-delete and restore organizations contract', () => {
  it('ownerListDeletedOrganizations calls the RPC with no arguments and returns the list', async () => {
    const deleted = [{ id: 'org-1', name: 'Wrong Gym Ltd', slug: 'wrong-gym-ltd-abc123', plan_tier: 'free', deleted_at: '2026-12-16T10:00:00Z', deleted_by_email: 'owner@gymops.app', gym_count: 1, area_count: 0 }];
    mocks.rpcMock.mockResolvedValue({ data: deleted, error: null });
    const result = await ownerListDeletedOrganizations();
    expect(mocks.rpcMock).toHaveBeenCalledWith('owner_list_deleted_organizations');
    expect(result).toEqual(deleted);
  });

  it('ownerListDeletedOrganizations returns an empty array when data is null', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    const result = await ownerListDeletedOrganizations();
    expect(result).toEqual([]);
  });

  it('ownerListDeletedOrganizations throws on RPC error', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: new Error('Not authorized') });
    await expect(ownerListDeletedOrganizations()).rejects.toThrow('Not authorized');
  });

  it('ownerRestoreOrganization forwards the target org', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await ownerRestoreOrganization('org-1');
    expect(mocks.rpcMock).toHaveBeenCalledWith('owner_restore_organization', { target_org_id: 'org-1' });
  });

  it('ownerRestoreOrganization throws on RPC error', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: new Error('Deleted organization not found') });
    await expect(ownerRestoreOrganization('org-1')).rejects.toThrow('Deleted organization not found');
  });
});
