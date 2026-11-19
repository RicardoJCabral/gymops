import { supabase } from '@/lib/supabase';
export const roles=['organization_admin','maintenance_manager','gym_manager','technician','staff','viewer'] as const;export type Role=typeof roles[number];
export type Member={membership_id:string;user_id:string;full_name:string;email:string;role:Role;status:'active'|'inactive';organization_id:string};
export async function listMembers(){const{data,error}=await supabase.rpc('list_organization_members');if(error)throw error;return(data??[]) as Member[]}
export async function updateMember(id:string,role:Role,status:'active'|'inactive'){const{error}=await supabase.rpc('update_organization_member',{target_membership:id,new_role:role,new_status:status});if(error)throw error}
export async function inviteUser(input:{email:string;fullName:string;role:Role;organizationId:string}){
 const{data,error}=await supabase.functions.invoke('invite-user',{body:{...input,redirectTo:typeof window!=='undefined'?window.location.origin:process.env.EXPO_PUBLIC_APP_URL}});
 if(error){let detail:any=null;try{detail=await error.context?.json?.()}catch{};throw new Error(detail?.error||detail?.message||error.message||'Unable to call invite-user Edge Function')}
 if(data?.error)throw new Error([data.error,data.code,data.details,data.hint].filter(Boolean).join(' | '));
 return data;
}
