import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpcMock: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpcMock } }));

import { ownerDeleteOrganization, ownerListOrganizationGyms, ownerListOrganizationMembers, ownerMoveUserToOrganization } from '../../src/services/owner-service';

describe('v0.34 owner org cleanup and user move contract', () => {
  it('ownerListOrganizationMembers forwards the org and returns the member list', async () => {
    const members = [{ membership_id: 'm1', user_id: 'u1', email: 'a@b.com', full_name: 'A B', role: 'technician', status: 'active' }];
    mocks.rpcMock.mockResolvedValue({ data: members, error: null });
    const result = await ownerListOrganizationMembers('org-1');
    expect(mocks.rpcMock).toHaveBeenCalledWith('owner_list_organization_members', { target_org: 'org-1' });
    expect(result).toEqual(members);
  });

  it('ownerListOrganizationGyms forwards the org and returns the gym list', async () => {
    mocks.rpcMock.mockResolvedValue({ data: [{ id: 'g1', name: 'Downtown Gym' }], error: null });
    const result = await ownerListOrganizationGyms('org-1');
    expect(mocks.rpcMock).toHaveBeenCalledWith('owner_list_organization_gyms', { target_org: 'org-1' });
    expect(result[0].name).toBe('Downtown Gym');
  });

  it('ownerMoveUserToOrganization forwards the membership, destination, role and gyms', async () => {
    mocks.rpcMock.mockResolvedValue({ data: 'new-membership-1', error: null });
    const result = await ownerMoveUserToOrganization({ membershipId: 'm1', destinationOrgId: 'org-2', newRole: 'technician', destinationGymIds: ['g1', 'g2'] });
    expect(mocks.rpcMock).toHaveBeenCalledWith('owner_move_user_to_organization', { target_membership_id: 'm1', destination_org_id: 'org-2', new_role: 'technician', destination_gym_ids: ['g1', 'g2'] });
    expect(result).toBe('new-membership-1');
  });

  it('ownerMoveUserToOrganization sends null gym ids when none are given', async () => {
    mocks.rpcMock.mockResolvedValue({ data: 'new-membership-2', error: null });
    await ownerMoveUserToOrganization({ membershipId: 'm1', destinationOrgId: 'org-2', newRole: 'organization_admin' });
    expect(mocks.rpcMock).toHaveBeenCalledWith('owner_move_user_to_organization', { target_membership_id: 'm1', destination_org_id: 'org-2', new_role: 'organization_admin', destination_gym_ids: null });
  });

  it('ownerMoveUserToOrganization throws on RPC error', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: new Error('Membership not found') });
    await expect(ownerMoveUserToOrganization({ membershipId: 'm1', destinationOrgId: 'org-2', newRole: 'technician' })).rejects.toThrow('Membership not found');
  });

  it('ownerDeleteOrganization forwards the target org and the typed confirmation name', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await ownerDeleteOrganization('org-1', 'Wrong Gym Ltd');
    expect(mocks.rpcMock).toHaveBeenCalledWith('owner_delete_organization', { target_org_id: 'org-1', confirm_name: 'Wrong Gym Ltd' });
  });

  it('ownerDeleteOrganization throws on RPC error (e.g. organization still has data)', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: new Error('Organization still has active members. Move them to another organization first.') });
    await expect(ownerDeleteOrganization('org-1', 'Wrong Gym Ltd')).rejects.toThrow('Organization still has active members');
  });

  it('ownerDeleteOrganization throws when the confirmation name does not match', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: new Error('Confirmation name does not match the organization name') });
    await expect(ownerDeleteOrganization('org-1', 'typo')).rejects.toThrow('Confirmation name does not match');
  });
});
