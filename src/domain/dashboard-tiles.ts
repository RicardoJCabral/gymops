export type DashboardTileId =
  | 'm_active_equipment' | 'm_out_of_service' | 'm_open_requests' | 'm_active_wo' | 'm_overdue_wo'
  | 'm_maintenance_cost' | 'm_preventive_compliance' | 'm_downtime'
  | 'l_equipment' | 'l_preventive' | 'l_requests' | 'l_work_orders' | 'l_parts' | 'l_tech_schedule'
  | 'l_team' | 'l_checklists' | 'l_notifications_inbox' | 'l_notification_rules' | 'l_sla'
  | 'l_reports' | 'l_gym_comparison' | 'l_maintenance_risk' | 'l_automation';

export const DASHBOARD_TILE_LABELS: Record<DashboardTileId, { en: string; pt: string }> = {
  m_active_equipment: { en: 'Active equipment', pt: 'Equipamento ativo' },
  m_out_of_service: { en: 'Out of service equipment', pt: 'Equipamento fora de serviço' },
  m_open_requests: { en: 'Open requests', pt: 'Pedidos abertos' },
  m_active_wo: { en: 'Active work orders', pt: 'Ordens de trabalho ativas' },
  m_overdue_wo: { en: 'Overdue work orders', pt: 'Ordens de trabalho atrasadas' },
  m_maintenance_cost: { en: 'Maintenance cost (30d)', pt: 'Custo de manutenção (30d)' },
  m_preventive_compliance: { en: 'Preventive compliance (30d)', pt: 'Conformidade preventiva (30d)' },
  m_downtime: { en: 'Downtime (30d)', pt: 'Tempo de inatividade (30d)' },
  l_equipment: { en: 'Equipment', pt: 'Equipamento' },
  l_preventive: { en: 'Preventive', pt: 'Preventiva' },
  l_requests: { en: 'Requests', pt: 'Pedidos' },
  l_work_orders: { en: 'Work orders', pt: 'Ordens de trabalho' },
  l_parts: { en: 'Parts & Inventory', pt: 'Peças e inventário' },
  l_tech_schedule: { en: 'Technician schedule', pt: 'Escala de técnicos' },
  l_team: { en: 'Team', pt: 'Equipa' },
  l_checklists: { en: 'Maintenance checklists', pt: 'Checklists de manutenção' },
  l_notifications_inbox: { en: 'My notifications', pt: 'As minhas notificações' },
  l_notification_rules: { en: 'Notification rules', pt: 'Regras de notificações' },
  l_sla: { en: 'SLA targets', pt: 'Metas de SLA' },
  l_reports: { en: 'Costs & reports', pt: 'Custos e relatórios' },
  l_gym_comparison: { en: 'Gym comparison', pt: 'Comparação de ginásios' },
  l_maintenance_risk: { en: 'Equipment to watch', pt: 'Equipamento a vigiar' },
  l_automation: { en: 'Automation engine', pt: 'Motor de automação' },
};

export type PlanTier = 'free' | 'premium' | 'gold';
const PLAN_RANK: Record<PlanTier, number> = { free: 0, premium: 1, gold: 2 };

/** Minimum subscription plan required to see each tile. Tiles not listed are available on every plan (free included). */
export const DASHBOARD_TILE_MIN_PLAN: Partial<Record<DashboardTileId, PlanTier>> = {
  m_maintenance_cost: 'premium',
  m_preventive_compliance: 'premium',
  m_downtime: 'premium',
  l_reports: 'premium',
  l_gym_comparison: 'premium',
  l_maintenance_risk: 'premium',
  l_automation: 'gold',
};

/** True when `orgPlan` meets or exceeds the minimum plan required for `tileId` (tiles with no entry are allowed on any plan). */
export function planAllowsTile(orgPlan: PlanTier, tileId: DashboardTileId): boolean {
  const required = DASHBOARD_TILE_MIN_PLAN[tileId];
  if (!required) return true;
  return PLAN_RANK[orgPlan] >= PLAN_RANK[required];
}

/** Reorders `items` (each carrying a stable `id`) by `order`, unlisted ids keep their relative order at the end. */
export function sortByTileOrder<T extends { id: string }>(items: T[], order: string[]): T[] {
  const index = new Map(order.map((id, i) => [id, i]));
  return [...items]
    .map((item, originalIndex) => ({ item, originalIndex }))
    .sort((a, b) => {
      const ai = index.has(a.item.id) ? (index.get(a.item.id) as number) : Number.MAX_SAFE_INTEGER;
      const bi = index.has(b.item.id) ? (index.get(b.item.id) as number) : Number.MAX_SAFE_INTEGER;
      if (ai !== bi) return ai - bi;
      return a.originalIndex - b.originalIndex;
    })
    .map((x) => x.item);
}

/** Moves the item at `index` one slot up (-1) or down (+1); no-op at the boundaries. */
export function moveTile<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const copy = [...items];
  [copy[index], copy[target]] = [copy[target], copy[index]];
  return copy;
}
