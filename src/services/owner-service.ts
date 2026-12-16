import { supabase } from '@/lib/supabase';
export type OwnerOrganization={id:string;name:string;slug:string;status:string;plan_tier:string;created_at:string;gym_count:number;member_count:number;work_order_count:number};
export async function listOrganizationsForOwner(){const{data,error}=await supabase.rpc('list_organizations_for_owner');if(error)throw error;return (data??[]) as OwnerOrganization[]}
export async function setOrganizationPlanTier(targetOrg:string,newPlanTier:'free'|'premium'|'gold'){const{error}=await supabase.rpc('set_organization_plan_tier',{target_org:targetOrg,new_plan_tier:newPlanTier});if(error)throw error}
export async function ownerCreateOrganization(input:{organizationName:string;gymName:string}){const{data,error}=await supabase.rpc('owner_create_organization',{organization_name:input.organizationName,gym_name:input.gymName});if(error)throw error;return data as {organization_id:string;gym_id:string}}
export async function ownerEnterOrganization(targetOrg:string){const{data,error}=await supabase.rpc('owner_enter_organization',{target_org:targetOrg});if(error)throw error;return data as string}
export async function ownerExitSupportSession(){const{error}=await supabase.rpc('owner_exit_support_session');if(error)throw error}
