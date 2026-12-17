import { supabase } from '@/lib/supabase';import type { Language } from '@/i18n/catalog';
// Unauthenticated visitors (e.g. scanning a public QR code to report a problem) have no profile to
// read a saved preference from, so we detect the device/browser locale instead: Portuguese if the
// device is set to any Portuguese locale, English for anything else.
export function detectDeviceLanguage():Language{try{if(typeof navigator!=='undefined'&&navigator.language&&navigator.language.toLowerCase().startsWith('pt'))return 'pt-PT'}catch{}try{const locale=Intl.DateTimeFormat().resolvedOptions().locale;if(locale&&locale.toLowerCase().startsWith('pt'))return 'pt-PT'}catch{}return 'en'}
export async function getPreferredLanguage(){const{data:{user}}=await supabase.auth.getUser();if(!user)return detectDeviceLanguage();const{data,error}=await supabase.from('profiles').select('preferred_language').eq('id',user.id).single();if(error)throw error;return(data?.preferred_language==='en'?'en':'pt-PT') as Language}export async function setPreferredLanguage(language:Language){const{error}=await supabase.rpc('update_my_language',{new_language:language});if(error)throw error}
