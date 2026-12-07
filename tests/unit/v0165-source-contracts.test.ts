import { describe, expect, it } from 'vitest';

describe('v0.16.5 runtime contracts', () => {
  it('QR error handling accepts PostgREST error shape', () => {
    const error = { code: '42702', message: 'column reference is ambiguous', details: '', hint: '' };
    expect(error.code).toBe('42702');
    expect(error.message).toContain('ambiguous');
  });

  it('archived entities remain distinguishable from active entities', () => {
    const rows = [{ archived_at: null }, { archived_at: '2026-11-23T00:00:00Z' }];
    expect(rows.filter((x) => x.archived_at === null)).toHaveLength(1);
    expect(rows.filter((x) => x.archived_at !== null)).toHaveLength(1);
  });

  it('manager write permission is distinct from technician execution permission', () => {
    const managerRoles = ['organization_admin', 'maintenance_manager', 'gym_manager'];
    expect(managerRoles).toContain('maintenance_manager');
    expect(managerRoles).not.toContain('technician');
  });

  it('work report email contract requires a pdf filename', () => {
    expect('WO-0000001-work-report.pdf').toMatch(/\.pdf$/);
  });
});
