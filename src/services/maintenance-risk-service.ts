import { supabase } from '@/lib/supabase';

// Deterministic, fully explainable equipment risk signal (see supabase/migrations/20261201090000_v024_ai_maintenance_assistant.sql).
// Each row's `reasons` array cites the exact underlying GymOps records/counts the score is based on
// — this is advisory output, not an automatic maintenance decision.
export type EquipmentRisk = {
  asset_id: string;
  asset_name: string;
  asset_code: string;
  gym_id: string;
  gym_name: string;
  risk_score: number;
  corrective_wo_count: number;
  recurring_issue: boolean;
  overdue_pm_days: number;
  cost_window: number;
  cost_prior_window: number;
  cost_trend_pct: number | null;
  last_incident_at: string | null;
  reasons: string[];
};

export async function getEquipmentRiskAssessment(windowDays = 30) {
  const { data, error } = await supabase.rpc('get_equipment_risk_assessment', { window_days: windowDays });
  if (error) throw error;
  return (data ?? []) as EquipmentRisk[];
}
