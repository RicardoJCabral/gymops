import { supabase } from '@/lib/supabase';
export type DashboardKpis={active_equipment:number;out_of_service_equipment:number;open_requests:number;active_work_orders:number;overdue_work_orders:number;maintenance_cost_total:number;preventive_compliance_pct:number|null;mttr_hours:number;downtime_hours:number};
export type CostRankingRow={asset_id:string;asset_name:string;gym_name:string;total_cost:number};
export type GymComparisonRow={gym_id:string;gym_name:string;active_work_orders:number;overdue_work_orders:number;maintenance_cost_total:number;preventive_compliance_pct:number|null};
export async function getDashboardKpis(windowDays=30){const{data,error}=await supabase.rpc('get_dashboard_kpis',{window_days:windowDays});if(error)throw error;const row=data?.[0];if(!row)throw new Error('No KPI data returned');return row as DashboardKpis}
export async function getCostRanking(windowDays=30,limit=5){const{data,error}=await supabase.rpc('get_cost_ranking',{window_days:windowDays,limit_count:limit});if(error)throw error;return(data??[]) as CostRankingRow[]}
export async function getGymComparison(windowDays=30){const{data,error}=await supabase.rpc('get_gym_comparison',{window_days:windowDays});if(error)throw error;return(data??[]) as GymComparisonRow[]}
