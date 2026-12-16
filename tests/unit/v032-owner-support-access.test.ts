import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpcMock: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpcMock } }));

import { ownerCreateOrganization, ownerEnterOrganization, ownerExitSupportSession } from '../../src/services/owner-service';

describe('v0.32 owner support access contract', () => {
  it('ownerCreateOrganization forwards names to owner_create_organization and returns the new ids', async () => {
    mocks.rpcMock.mockResolvedValue({ data: { organization_id: 'org-1', gym_id: 'gym-1' }, error: null });
    const result = await ownerCreateOrganization({ organizationName: 'Fitness Club', gymName: 'Downtown Gym' });
    expect(mocks.rpcMock).toHaveBeenCalledWith('owner_create_organization', { organization_name: 'Fitness Club', gym_name: 'Downtown Gym' });
    expect(result).toEqual({ organization_id: 'org-1', gym_id: 'gym-1' });
  });

  it('ownerCreateOrganization throws on RPC error', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: new Error('Not authorized') });
    await expect(ownerCreateOrganization({ organizationName: 'X', gymName: 'Y' })).rejects.toThrow('Not authorized');
  });

  it('ownerEnterOrganization forwards the target org and returns the membership id', async () => {
    mocks.rpcMock.mockResolvedValue({ data: 'membership-1', error: null });
    const result = await ownerEnterOrganization('org-1');
    expect(mocks.rpcMock).toHaveBeenCalledWith('owner_enter_organization', { target_org: 'org-1' });
    expect(result).toBe('membership-1');
  });

  it('ownerExitSupportSession calls owner_exit_support_session with no arguments', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await ownerExitSupportSession();
    expect(mocks.rpcMock).toHaveBeenCalledWith('owner_exit_support_session');
  });

  it('ownerExitSupportSession throws on RPC error', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: new Error('boom') });
    await expect(ownerExitSupportSession()).rejects.toThrow('boom');
  });
});
