import { supabase } from '@/lib/supabase';
import { errorMessage } from '@/lib/error-message';

export const automationTriggers = ['corrective_frequency','pm_overdue','cost_replacement_ratio'] as const;
export type AutomationTrigger = typeof automationTriggers[number];
export const automationRecipientRoles = ['maintenance_manager','gym_manager','organization_admin'] as const;

export type AutomationRule = {
  id: string;
  name: string;
  trigger_type: AutomationTrigger;
  threshold_count: number | null;
  window_days: number | null;
  threshold_days: number | null;
  threshold_percent: number | null;
  recipient_role: string;
  flag_equipment: boolean;
  is_active: boolean;
};

export type AutomationExecution = {
  id: string;
  rule_id: string;
  entity_type: string;
  entity_id: string;
  occurred_at: string;
  status: 'pending' | 'success' | 'failed';
  action_summary: string | null;
  error_message: string | null;
  retry_count: number;
  created_at: string;
};

const ruleSelect = 'id,name,trigger_type,threshold_count,window_days,threshold_days,threshold_percent,recipient_role,flag_equipment,is_active';

export async function listAutomationRules() {
  const { data, error } = await supabase.from('automation_rules').select(ruleSelect).order('created_at', { ascending: false });
  if (error) throw new Error(errorMessage(error));
  return (data ?? []) as AutomationRule[];
}

export async function saveAutomationRule(input: {
  id?: string;
  organizationId: string;
  name: string;
  triggerType: AutomationTrigger;
  thresholdCount?: number | null;
  windowDays?: number | null;
  thresholdDays?: number | null;
  thresholdPercent?: number | null;
  recipientRole: string;
  flagEquipment: boolean;
  isActive: boolean;
}) {
  const { data, error } = await supabase.rpc('save_automation_rule', {
    target_id: input.id || null,
    rule_organization: input.organizationId,
    rule_name: input.name,
    rule_trigger: input.triggerType,
    rule_threshold_count: input.thresholdCount ?? null,
    rule_window_days: input.windowDays ?? null,
    rule_threshold_days: input.thresholdDays ?? null,
    rule_threshold_percent: input.thresholdPercent ?? null,
    rule_recipient: input.recipientRole,
    rule_flag_equipment: input.flagEquipment,
    rule_active: input.isActive,
  });
  if (error) throw new Error(errorMessage(error));
  return data as string;
}

export async function deleteAutomationRule(id: string) {
  const { error } = await supabase.from('automation_rules').delete().eq('id', id);
  if (error) throw new Error(errorMessage(error));
}

export async function listAutomationExecutions(ruleId?: string) {
  let query = supabase.from('automation_executions').select('id,rule_id,entity_type,entity_id,occurred_at,status,action_summary,error_message,retry_count,created_at').order('created_at', { ascending: false }).limit(100);
  if (ruleId) query = query.eq('rule_id', ruleId);
  const { data, error } = await query;
  if (error) throw new Error(errorMessage(error));
  return (data ?? []) as AutomationExecution[];
}

export async function clearEquipmentFlag(assetId: string) {
  const { error } = await supabase.rpc('clear_equipment_flag', { target_asset: assetId });
  if (error) throw new Error(errorMessage(error));
}
