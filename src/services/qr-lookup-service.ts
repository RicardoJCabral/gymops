import { supabase } from '@/lib/supabase';
export type ScannedAsset = { asset_id: string; asset_name: string; asset_code: string; organization_id: string; gym_id: string };
// Equipment QR stickers encode a full "<origin>/report/<token>" URL (see app/(app)/equipment/[id].tsx and
// print-qrs.tsx) for the public walk-in report flow. A technician's camera scan returns that same string,
// so extract the token segment before looking it up; falls back to treating the whole value as the token
// so a bare token still works (e.g. typed manually, or scanned from a non-URL QR format).
export function extractQrToken(scannedValue: string) {
  const match = scannedValue.match(/\/report\/([^/?#]+)/);
  return (match?.[1] ?? scannedValue).trim();
}
export async function lookupAssetByQrToken(token: string) {
  const { data, error } = await supabase.rpc('lookup_asset_by_qr_token', { public_token: extractQrToken(token) });
  if (error) throw error;
  return (data?.[0] ?? null) as ScannedAsset | null;
}
