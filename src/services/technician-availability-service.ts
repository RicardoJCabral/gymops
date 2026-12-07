import { supabase } from '@/lib/supabase';
import { errorMessage } from '@/lib/error-message';

export async function getMyAvailability(): Promise<boolean> {
  const { data, error } = await supabase.from('technician_availability').select('is_available').maybeSingle();
  if (error) throw new Error(errorMessage(error));
  return data?.is_available ?? true;
}

export async function setMyAvailability(isAvailable: boolean): Promise<void> {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(errorMessage(authError));
  const userId = auth.user?.id;
  if (!userId) throw new Error('Not authenticated');
  const { data: memberships, error: me } = await supabase.from('memberships').select('organization_id').eq('status', 'active').limit(1);
  if (me) throw new Error(errorMessage(me));
  const organizationId = memberships?.[0]?.organization_id;
  if (!organizationId) throw new Error('No active organization found.');
  const { error } = await supabase.from('technician_availability').upsert({
    user_id: userId,
    organization_id: organizationId,
    is_available: isAvailable,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(errorMessage(error));
}
