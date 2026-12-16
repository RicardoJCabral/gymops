import { supabase } from '@/lib/supabase';
export type OwnerOrganization={id:string;name:string;slug:string;status:string;plan_tier:string;created_at:string;gym_count:number;member_count:number;work_order_count:number};
export async function listOrganizationsForOwner(){const{data,error}=await supabase.rpc('list_organizations_for_owner');if(error)throw error;return (data??[]) as OwnerOrganization[]}
export async function setOrganizationPlanTier(targetOrg:string,newPlanTier:'free'|'premium'|'gold'){const{error}=await supabase.rpc('set_organization_plan_tier',{target_org:targetOrg,new_plan_tier:newPlanTier});if(error)throw error}
export async function ownerCreateOrganization(input:{organizationName:string;gymName:string}){const{data,error}=await supabase.rpc('owner_create_organization',{organization_name:input.organizationName,gym_name:input.gymName});if(error)throw error;return data as {organization_id:string;gym_id:string}}
export async function ownerEnterOrganization(targetOrg:string){const{data,error}=await supabase.rpc('owner_enter_organization',{target_org:targetOrg});if(error)throw error;return data as string}
export async function ownerExitSupportSession(){const{error}=await supabase.rpc('owner_exit_support_session');if(error)throw error}
export type OwnerOrgMember={membership_id:string;user_id:string;email:string;full_name:string|null;role:string;status:string};
export type OwnerOrgGym={id:string;name:string};
export async function ownerListOrganizationMembers(targetOrg:string){const{data,error}=await supabase.rpc('owner_list_organization_members',{target_org:targetOrg});if(error)throw error;return (data??[]) as OwnerOrgMember[]}
export async function ownerListOrganizationGyms(targetOrg:string){const{data,error}=await supabase.rpc('owner_list_organization_gyms',{target_org:targetOrg});if(error)throw error;return (data??[]) as OwnerOrgGym[]}
export async function ownerMoveUserToOrganization(input:{membershipId:string;destinationOrgId:string;newRole:string;destinationGymIds?:string[]}){const{data,error}=await supabase.rpc('owner_move_user_to_organization',{target_membership_id:input.membershipId,destination_org_id:input.destinationOrgId,new_role:input.newRole,destination_gym_ids:input.destinationGymIds&&input.destinationGymIds.length>0?input.destinationGymIds:null});if(error)throw error;return data as string}
export async function ownerDeleteOrganization(targetOrg:string,confirmName:string){const{error}=await supabase.rpc('owner_delete_organization',{target_org_id:targetOrg,confirm_name:confirmName});if(error)throw error}
export type OwnerDeletedOrganization={id:string;name:string;slug:string;plan_tier:string;deleted_at:string;deleted_by_email:string|null;gym_count:number;area_count:number};
export async function ownerListDeletedOrganizations(){const{data,error}=await supabase.rpc('owner_list_deleted_organizations');if(error)throw error;return (data??[]) as OwnerDeletedOrganization[]}
export async function ownerRestoreOrganization(targetOrg:string){const{error}=await supabase.rpc('owner_restore_organization',{target_org_id:targetOrg});if(error)throw error}
