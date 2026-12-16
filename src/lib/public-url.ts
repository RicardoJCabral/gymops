import Constants from 'expo-constants';

// This app is deployed to GitHub Pages under a subpath (app.json's experiments.baseUrl, e.g.
// "/gymops/app") - the exported site actually lives at "<domain>/gymops/app/...", not at the
// domain root. `window.location.origin` only ever returns the bare domain, so any URL built as
// `${window.location.origin}/report/<token>` (used for printable/displayed equipment QR codes)
// silently drops that subpath prefix and 404s when scanned. Always build public, shareable app
// URLs (QR codes, printed labels, etc.) through this helper instead of window.location.origin
// directly, so the configured baseUrl is never forgotten again.
function getPublicBaseUrl(): string {
  const baseUrl = Constants.expoConfig?.experiments?.baseUrl ?? '';
  if (typeof window === 'undefined') return `${process.env.EXPO_PUBLIC_APP_URL ?? ''}${baseUrl}`;
  return `${window.location.origin}${baseUrl}`;
}

export function getPublicReportUrl(token: string): string {
  return `${getPublicBaseUrl()}/report/${token}`;
}
