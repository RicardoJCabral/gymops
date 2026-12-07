import { supabase } from '@/lib/supabase';
import { errorMessage } from '@/lib/error-message';

export type DashboardPreferences = { tileOrder: string[]; hiddenTiles: string[] };

export async function getDashboardPreferences(): Promise<DashboardPreferences> {
  const { data, error } = await supabase.from('user_dashboard_preferences').select('tile_order,hidden_tiles').maybeSingle();
  if (error) throw new Error(errorMessage(error));
  return { tileOrder: data?.tile_order ?? [], hiddenTiles: data?.hidden_tiles ?? [] };
}

export async function saveDashboardPreferences(prefs: DashboardPreferences): Promise<void> {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(errorMessage(authError));
  const userId = auth.user?.id;
  if (!userId) throw new Error('Not authenticated');
  const { error } = await supabase.from('user_dashboard_preferences').upsert({
    user_id: userId,
    tile_order: prefs.tileOrder,
    hidden_tiles: prefs.hiddenTiles,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(errorMessage(error));
}
