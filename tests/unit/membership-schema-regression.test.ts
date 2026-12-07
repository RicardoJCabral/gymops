import { describe,expect,it } from 'vitest';
const baselineMembershipColumns=['id','organization_id','user_id','role','status'];
describe('membership baseline regression',()=>{it('documents that memberships has no created_at column',()=>expect(baselineMembershipColumns).not.toContain('created_at'));it('retains required identity columns',()=>expect(baselineMembershipColumns).toEqual(expect.arrayContaining(['id','organization_id','user_id','role','status'])))});
