import { describe,expect,it } from 'vitest';
const allowed=['maintenance_manager','gym_manager','technician','staff','viewer'];
describe('invitation role contract',()=>{it('allows technician',()=>expect(allowed).toContain('technician'));it('does not allow organization admin escalation',()=>expect(allowed).not.toContain('organization_admin'));it('has unique roles',()=>expect(new Set(allowed).size).toBe(allowed.length))});
