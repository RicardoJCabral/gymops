import { supabase } from '@/lib/supabase';import type { Role } from '@/services/user-service';
export type ActiveMembership={membership_id:string;organization_id:string;role:Role;status:'active'|'inactive'};
export async function getMyMembership(){const{data,error}=await supabase.rpc('get_my_active_membership');if(error)throw error;return(data?.[0]??null) as ActiveMembership|null}
export type MyAccessStatus={hasActiveMembership:boolean;organizationDeactivated:boolean};
export async function getMyAccessStatus(){const{data,error}=await supabase.rpc('get_my_access_status');if(error)throw error;const row=data?.[0];return{hasActiveMembership:row?.has_active_membership??false,organizationDeactivated:row?.organization_deactivated??false} as MyAccessStatus}
