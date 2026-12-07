import { supabase } from '@/lib/supabase';

export type GymQr = {
  asset_id: string;
  asset_code: string;
  asset_name: string;
  public_token: string | null;
};

export async function getGymPermanentQrs(gymId: string) {
  if (!gymId) {
    throw new Error('gymId is required to load permanent QR codes');
  }

  const { data, error } = await supabase.rpc('get_gym_permanent_qrs', {
    target_gym: gymId,
  });

  if (error) throw error;
  return (data ?? []) as GymQr[];
}
