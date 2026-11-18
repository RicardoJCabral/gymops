import { supabase } from '@/lib/supabase';
import { assetInput, type AssetInput } from '@/domain/asset';

export type AssetRecord = {
  id: string; asset_code: string; name: string; category: string;
  manufacturer: string | null; model: string | null; serial_number: string | null;
  operational_status: AssetInput['operationalStatus']; description: string | null;
  gym_id: string; area_id: string | null; archived_at: string | null;
  gyms?: { name: string } | null; areas?: { name: string } | null;
};
export type GymOption = { id: string; name: string; organization_id: string };
export type AreaOption = { id: string; name: string; gym_id: string };

export async function getWorkspace() {
  const { data: memberships, error: membershipError } = await supabase
    .from('memberships').select('organization_id').eq('status', 'active').limit(1);
  if (membershipError) throw membershipError;
  const organizationId = memberships?.[0]?.organization_id;
  if (!organizationId) throw new Error('No active organization found.');
  const [{ data: gyms, error: gymError }, { data: areas, error: areaError }] = await Promise.all([
    supabase.from('gyms').select('id,name,organization_id').eq('organization_id', organizationId).eq('status', 'active').order('name'),
    supabase.from('areas').select('id,name,gym_id').eq('organization_id', organizationId).order('name'),
  ]);
  if (gymError) throw gymError;
  if (areaError) throw areaError;
  return { organizationId, gyms: (gyms ?? []) as GymOption[], areas: (areas ?? []) as AreaOption[] };
}

export async function listAssets() {
  const { data, error } = await supabase.from('assets')
    .select('id,asset_code,name,category,manufacturer,model,serial_number,operational_status,description,gym_id,area_id,archived_at,gyms(name),areas(name)')
    .is('archived_at', null).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as AssetRecord[];
}

export async function getAsset(id: string) {
  const { data, error } = await supabase.from('assets')
    .select('id,asset_code,name,category,manufacturer,model,serial_number,operational_status,description,gym_id,area_id,archived_at,gyms(name),areas(name)')
    .eq('id', id).single();
  if (error) throw error;
  return data as unknown as AssetRecord;
}

export async function createAsset(input: AssetInput & { serialNumber?: string; description?: string }) {
  const parsed = assetInput.parse(input);
  const { data: code, error: codeError } = await supabase.rpc('next_asset_code');
  if (codeError) throw codeError;
  const { data: gyms, error: gymError } = await supabase.from('gyms').select('organization_id').eq('id', parsed.gymId).single();
  if (gymError) throw gymError;
  const { data, error } = await supabase.from('assets').insert({
    organization_id: gyms.organization_id, gym_id: parsed.gymId, area_id: parsed.areaId || null,
    asset_code: code, name: parsed.name, category: parsed.category,
    manufacturer: parsed.manufacturer || null, model: parsed.model || null,
    serial_number: input.serialNumber?.trim() || null, description: input.description?.trim() || null,
    operational_status: parsed.operationalStatus,
  }).select('id').single();
  if (error) throw error;
  return data;
}

export async function updateAsset(id: string, input: AssetInput & { serialNumber?: string; description?: string }) {
  const parsed = assetInput.parse(input);
  const { error } = await supabase.from('assets').update({
    gym_id: parsed.gymId, area_id: parsed.areaId || null, name: parsed.name, category: parsed.category,
    manufacturer: parsed.manufacturer || null, model: parsed.model || null,
    serial_number: input.serialNumber?.trim() || null, description: input.description?.trim() || null,
    operational_status: parsed.operationalStatus, updated_at: new Date().toISOString(),
  }).eq('id', id);
  if (error) throw error;
}

export async function archiveAsset(id: string) {
  const { error } = await supabase.from('assets').update({ archived_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
}
