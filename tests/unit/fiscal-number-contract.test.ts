import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpcMock: vi.fn(), invokeMock: vi.fn() }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: mocks.rpcMock,
    functions: { invoke: mocks.invokeMock },
    auth: { updateUser: vi.fn().mockResolvedValue({ error: null }) },
  },
}));
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));


import { updateMyProfile } from '../../src/services/profile-service';
import { sendWorkReport } from '../../src/services/work-report-service';

describe('fiscal number contract', () => {
  it('updateMyProfile forwards the fiscal number to update_my_profile', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await updateMyProfile({ fullName: 'Ricardo Cabral', countryCode: '+351', phone: '912345678', fiscalNumber: '123456789' });
    expect(mocks.rpcMock).toHaveBeenCalledWith('update_my_profile', {
      new_full_name: 'Ricardo Cabral',
      new_phone_country_code: '+351',
      new_international_phone: '+351912345678',
      new_fiscal_number: '123456789',
      new_hourly_rate: null,
    });
  });

  it('updateMyProfile sends null when no fiscal number is provided', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await updateMyProfile({ fullName: 'Ricardo Cabral', countryCode: '+351', phone: '912345678' });
    expect(mocks.rpcMock).toHaveBeenCalledWith('update_my_profile', expect.objectContaining({ new_fiscal_number: null }));
  });

  it('updateMyProfile forwards the technician hourly rate to update_my_profile', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await updateMyProfile({ fullName: 'Ricardo Cabral', countryCode: '+351', phone: '912345678', hourlyRate: 12.5 });
    expect(mocks.rpcMock).toHaveBeenCalledWith('update_my_profile', expect.objectContaining({ new_hourly_rate: 12.5 }));
  });

  it('updateMyProfile sends null hourly rate when none is provided', async () => {
    mocks.rpcMock.mockResolvedValue({ data: null, error: null });
    await updateMyProfile({ fullName: 'Ricardo Cabral', countryCode: '+351', phone: '912345678' });
    expect(mocks.rpcMock).toHaveBeenCalledWith('update_my_profile', expect.objectContaining({ new_hourly_rate: null }));
  });

  it('sendWorkReport forwards the (possibly overridden) fiscal number to the Edge Function', async () => {
    mocks.invokeMock.mockResolvedValue({ data: { ok: true }, error: null });
    await sendWorkReport('wo-1', 'manager@example.com', '999888777');
    expect(mocks.invokeMock).toHaveBeenCalledWith('send-work-report', {
      body: { workOrderId: 'wo-1', email: 'manager@example.com', fiscalNumber: '999888777' },
    });
  });

  it('sendWorkReport falls back to an empty fiscal number when none is supplied', async () => {
    mocks.invokeMock.mockResolvedValue({ data: { ok: true }, error: null });
    await sendWorkReport('wo-1', 'manager@example.com');
    expect(mocks.invokeMock).toHaveBeenCalledWith('send-work-report', {
      body: { workOrderId: 'wo-1', email: 'manager@example.com', fiscalNumber: '' },
    });
  });

  it('sendWorkReport surfaces the Edge Function response body instead of the generic "non-2xx" message', async () => {
    const error: any = new Error('Edge Function returned a non-2xx status code');
    error.context = { json: async () => ({ error: 'You can only send testing emails to your own email address.' }) };
    mocks.invokeMock.mockResolvedValue({ data: null, error });
    await expect(sendWorkReport('wo-1', 'client@example.com')).rejects.toThrow('You can only send testing emails to your own email address.');
  });
});
