import { supabase } from '@/lib/supabase';
export type OwnerOrganization={id:string;name:string;slug:string;status:string;plan_tier:string;created_at:string;gym_count:number;member_count:number;work_order_count:number};
export async function listOrganizationsForOwner(){const{data,error}=await supabase.rpc('list_organizations_for_owner');if(error)throw error;return (data??[]) as OwnerOrganization[]}
export async function setOrganizationPlanTier(targetOrg:string,newPlanTier:'free'|'premium'|'gold'){const{error}=await supabase.rpc('set_organization_plan_tier',{target_org:targetOrg,new_plan_tier:newPlanTier});if(error)throw error}
