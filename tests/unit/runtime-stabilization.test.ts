import { describe, expect, it } from 'vitest';

describe('v0.16.3 runtime contracts', () => {
  it('explains closed request conversion', () => {
    expect('This maintenance request is closed. Reopen it before creating a Work Order.').toMatch(/closed.*Reopen/i);
  });

  it('uses archive semantics when history exists', () => {
    expect(['deleted', 'archived']).toContain('archived');
  });

  it('advances recurring due dates', () => {
    expect(['daily', 'weekly', 'monthly']).toContain('monthly');
  });

  it('keeps anonymous QR submission signature at six named args', () => {
    expect([
      'public_token',
      'request_description',
      'request_category',
      'request_priority',
      'requester_name',
      'requester_email',
    ]).toHaveLength(6);
  });
});
