import type { ComponentType, ReactNode } from 'react';
import { View } from 'react-native';
import { Circle, Line, Path, Polygon, Polyline, Rect, Svg } from 'react-native-svg';
import type { DashboardTileId } from '@/domain/dashboard-tiles';
import { colors } from '@/theme/tokens';

type IconProps = { size?: number; color?: string };

function Base({ size = 22, color = colors.brand, children }: IconProps & { children: ReactNode }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{children}</Svg>;
}

function Wrench({ size, color }: IconProps) {
  return <Base size={size} color={color}><Circle cx={7} cy={7} r={3} /><Line x1={9.2} y1={9.2} x2={19} y2={19} /></Base>;
}
function CalendarCheck({ size, color }: IconProps) {
  return <Base size={size} color={color}><Rect x={3} y={5} width={18} height={16} rx={2} /><Line x1={3} y1={10} x2={21} y2={10} /><Line x1={8} y1={3} x2={8} y2={7} /><Line x1={16} y1={3} x2={16} y2={7} /><Polyline points="8,15 11,18 16,12" /></Base>;
}
function Flag({ size, color }: IconProps) {
  return <Base size={size} color={color}><Line x1={5} y1={3} x2={5} y2={21} /><Path d="M5 4h12l-3 4 3 4H5" /></Base>;
}
function Clipboard({ size, color }: IconProps) {
  return <Base size={size} color={color}><Rect x={6} y={4} width={12} height={17} rx={2} /><Rect x={9} y={2} width={6} height={4} rx={1} /><Line x1={9} y1={11} x2={15} y2={11} /><Line x1={9} y1={15} x2={15} y2={15} /></Base>;
}
function Box({ size, color }: IconProps) {
  return <Base size={size} color={color}><Path d="M3 8l9-5 9 5-9 5-9-5z" /><Line x1={3} y1={8} x2={3} y2={16} /><Line x1={21} y1={8} x2={21} y2={16} /><Line x1={12} y1={13} x2={12} y2={21} /><Path d="M3 16l9 5 9-5" /></Base>;
}
function CalendarClock({ size, color }: IconProps) {
  return <Base size={size} color={color}><Rect x={3} y={5} width={18} height={16} rx={2} /><Line x1={3} y1={10} x2={21} y2={10} /><Circle cx={16} cy={16} r={3.2} /><Line x1={16} y1={14.4} x2={16} y2={16} /><Line x1={16} y1={16} x2={17.2} y2={16.8} /></Base>;
}
function Users({ size, color }: IconProps) {
  return <Base size={size} color={color}><Circle cx={8.5} cy={8} r={3} /><Path d="M3 20a5.5 5.5 0 0111 0" /><Circle cx={16.5} cy={9} r={2.3} /><Path d="M14.8 20a4.2 4.2 0 018 0" /></Base>;
}
function CheckSquare({ size, color }: IconProps) {
  return <Base size={size} color={color}><Rect x={4} y={4} width={16} height={16} rx={2} /><Polyline points="8,12 11,15 16,9" /></Base>;
}
function Bell({ size, color }: IconProps) {
  return <Base size={size} color={color}><Path d="M6 10a6 6 0 1112 0c0 4 1.5 5.5 1.5 5.5H4.5S6 14 6 10z" /><Path d="M10 19a2 2 0 004 0" /></Base>;
}
function Sliders({ size, color }: IconProps) {
  return <Base size={size} color={color}><Line x1={4} y1={6} x2={20} y2={6} /><Circle cx={9} cy={6} r={2} /><Line x1={4} y1={12} x2={20} y2={12} /><Circle cx={15} cy={12} r={2} /><Line x1={4} y1={18} x2={20} y2={18} /><Circle cx={7} cy={18} r={2} /></Base>;
}
function Target({ size, color }: IconProps) {
  return <Base size={size} color={color}><Circle cx={12} cy={12} r={8} /><Circle cx={12} cy={12} r={4.5} /><Circle cx={12} cy={12} r={1.2} fill={color ?? colors.brand} stroke="none" /></Base>;
}
function BarChart({ size, color }: IconProps) {
  return <Base size={size} color={color}><Line x1={4} y1={20} x2={20} y2={20} /><Rect x={6} y={12} width={3.2} height={8} /><Rect x={11} y={7} width={3.2} height={13} /><Rect x={16} y={3} width={3.2} height={17} /></Base>;
}
function Building({ size, color }: IconProps) {
  return <Base size={size} color={color}><Rect x={4} y={3} width={10} height={18} rx={1} /><Rect x={14} y={9} width={6} height={12} rx={1} /><Rect x={6.5} y={6} width={1.6} height={1.6} /><Rect x={10} y={6} width={1.6} height={1.6} /><Rect x={6.5} y={10} width={1.6} height={1.6} /><Rect x={10} y={10} width={1.6} height={1.6} /><Rect x={16} y={12} width={1.6} height={1.6} /><Rect x={16} y={16} width={1.6} height={1.6} /></Base>;
}
function AlertTriangle({ size, color }: IconProps) {
  return <Base size={size} color={color}><Path d="M12 3l9 16H3L12 3z" /><Line x1={12} y1={10} x2={12} y2={14} /><Line x1={12} y1={17} x2={12} y2={17.01} /></Base>;
}
function Zap({ size, color }: IconProps) {
  return <Base size={size} color={color}><Polygon points="13,2 4,14 11,14 10,22 20,9 13,9" fill={color ?? colors.brand} stroke="none" /></Base>;
}
function ClockAlert({ size, color }: IconProps) {
  return <Base size={size} color={color}><Circle cx={12} cy={12} r={8.5} /><Line x1={12} y1={12} x2={12} y2={7.5} /><Line x1={12} y1={12} x2={15.2} y2={13.8} /></Base>;
}
function Coin({ size, color }: IconProps) {
  return <Base size={size} color={color}><Circle cx={12} cy={12} r={8.5} /><Line x1={8} y1={9.5} x2={14.5} y2={9.5} /><Line x1={8} y1={13} x2={13} y2={13} /><Path d="M15 7.5c-4-2-7 1-7 4.5s3 6.5 7 4.5" /></Base>;
}
function CheckCircle({ size, color }: IconProps) {
  return <Base size={size} color={color}><Circle cx={12} cy={12} r={8.5} /><Polyline points="8,12.5 11,15.5 16,9" /></Base>;
}
function Clock({ size, color }: IconProps) {
  return <Base size={size} color={color}><Circle cx={12} cy={12} r={8.5} /><Line x1={12} y1={12} x2={12} y2={7} /><Line x1={12} y1={12} x2={16} y2={14} /></Base>;
}

/** Maps every dashboard tile id (KPI metric card or quick-access menu link) to a small, decorative line icon - purely visual navigation aid, no semantic meaning beyond what the tile's own label already conveys. */
export const DASHBOARD_TILE_ICONS: Record<DashboardTileId, ComponentType<IconProps>> = {
  m_active_equipment: Wrench,
  m_out_of_service: AlertTriangle,
  m_open_requests: Flag,
  m_active_wo: Clipboard,
  m_overdue_wo: ClockAlert,
  m_maintenance_cost: Coin,
  m_preventive_compliance: CheckCircle,
  m_downtime: Clock,
  l_equipment: Wrench,
  l_preventive: CalendarCheck,
  l_requests: Flag,
  l_work_orders: Clipboard,
  l_parts: Box,
  l_tech_schedule: CalendarClock,
  l_team: Users,
  l_checklists: CheckSquare,
  l_notifications_inbox: Bell,
  l_notification_rules: Sliders,
  l_sla: Target,
  l_reports: BarChart,
  l_gym_comparison: Building,
  l_maintenance_risk: AlertTriangle,
  l_automation: Zap,
};

/** Renders the icon for a given dashboard tile id. Decorative only (hidden from screen readers). */
export function TileIcon({ id, size, color }: { id: DashboardTileId } & IconProps) {
  const Icon = DASHBOARD_TILE_ICONS[id];
  return <View accessible={false} importantForAccessibility="no-hide-descendants"><Icon size={size} color={color} /></View>;
}
