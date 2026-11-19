import type { Session } from '@supabase/supabase-js';
import { invitationPasswordSchema } from '@/domain/invitation';
import { supabase } from '@/lib/supabase';
export async function establishInviteSessionFromUrl(url:string):Promise<Session|null>{
 const parsed=new URL(url);const hash=new URLSearchParams(parsed.hash.replace(/^#/,''));const query=parsed.searchParams;
 const errorDescription=hash.get('error_description')||query.get('error_description');if(errorDescription)throw new Error(decodeURIComponent(errorDescription));
 const code=query.get('code');if(code){const{data,error}=await supabase.auth.exchangeCodeForSession(code);if(error)throw error;return data.session}
 const accessToken=hash.get('access_token'),refreshToken=hash.get('refresh_token');
 if(accessToken&&refreshToken){const{data,error}=await supabase.auth.setSession({access_token:accessToken,refresh_token:refreshToken});if(error)throw error;return data.session}
 const{data}=await supabase.auth.getSession();return data.session;
}
export async function acceptInvitation(input:unknown){const value=invitationPasswordSchema.parse(input);const{data:{session}}=await supabase.auth.getSession();if(!session)throw new Error('Invitation session is missing or expired. Open the latest invitation link again.');const{error}=await supabase.auth.updateUser({password:value.password,data:{invitation_accepted_at:new Date().toISOString()}});if(error)throw error;}
