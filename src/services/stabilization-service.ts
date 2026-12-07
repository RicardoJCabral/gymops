import { supabase } from '@/lib/supabase';
import { errorMessage } from '@/lib/error-message';
export type RemovalResult='deleted'|'archived';
async function rpc<T>(name:string,args:Record<string,unknown>):Promise<T>{const{data,error}=await supabase.rpc(name,args);if(error)throw new Error(errorMessage(error));return data as T}
export const reopenRequest=(id:string)=>rpc<void>('reopen_maintenance_request',{target_request:id});
export const removeAsset=(id:string)=>rpc<RemovalResult>('remove_asset_safe',{target_asset:id});
export const archivePlan=(id:string)=>rpc<void>('archive_pm_plan',{target_plan:id});
export const reactivatePlan=(id:string)=>rpc<void>('reactivate_pm_plan',{target_plan:id});
export const deletePlanPermanently=(id:string)=>rpc<void>('delete_pm_plan_permanently',{target_plan:id});
