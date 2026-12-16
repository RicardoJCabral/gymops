import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { experiments: { baseUrl: '/gymops/app' } } } }));

import { getPublicReportUrl } from '../../src/lib/public-url';

describe('getPublicReportUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.EXPO_PUBLIC_APP_URL;
  });

  it('includes the configured baseUrl subpath (e.g. GitHub Pages "/gymops/app") so the generated QR/report link is never 404', () => {
    vi.stubGlobal('window', { location: { origin: 'https://example.github.io' } });
    expect(getPublicReportUrl('abc123')).toBe('https://example.github.io/gymops/app/report/abc123');
  });

  it('falls back to EXPO_PUBLIC_APP_URL plus the baseUrl when window is unavailable (native builds)', () => {
    process.env.EXPO_PUBLIC_APP_URL = 'https://gymops.app';
    expect(getPublicReportUrl('abc123')).toBe('https://gymops.app/gymops/app/report/abc123');
  });
});
