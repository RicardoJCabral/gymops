import { describe,expect,it,vi } from 'vitest';
vi.mock('@/lib/supabase',()=>({supabase:{rpc:vi.fn(),functions:{invoke:vi.fn()}}}));
import { roles } from '../../src/services/user-service';
describe('user management contract',()=>{
  it('contains technician role',()=>expect(roles).toContain('technician'));
  it('keeps organization admin as a domain role',()=>expect(roles).toContain('organization_admin'));
  it('has no duplicate roles',()=>expect(new Set(roles).size).toBe(roles.length));
});
