// @ts-nocheck
import{createClient}from'https://esm.sh/@supabase/supabase-js@2';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type'};
const send=(b:any,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{...cors,'Content-Type':'application/json'}});
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:req.headers.get('Authorization')||''}}});
  let workOrderId:string|undefined;
  try{
    const auth=req.headers.get('Authorization');if(!auth)throw new Error('Authentication required');
    const key=Deno.env.get('RESEND_API_KEY');if(!key)throw new Error('RESEND_API_KEY is not configured');
    const body=await req.json();workOrderId=body.workOrderId;
    if(!workOrderId)throw new Error('workOrderId is required');
    const{data:wo,error}=await db.from('work_orders').select('id,work_order_number,title,description,priority,gyms(name),assets(name,asset_code,external_vendor_email)').eq('id',workOrderId).single();
    if(error)throw error;
    const vendorEmail=wo.assets?.external_vendor_email;
    if(!vendorEmail||!/^\S+@\S+\.\S+$/.test(vendorEmail))throw new Error('Invalid or missing vendor e-mail for this equipment');
    const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
    const rr=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({
      from:Deno.env.get('VENDOR_REQUEST_FROM_EMAIL')||'GymOps <onboarding@resend.dev>',
      to:[vendorEmail],
      subject:`Support request ${wo.work_order_number}: ${wo.title}`,
      html:`<h2>GymOps support request</h2><p><b>${esc(wo.work_order_number)}</b> — ${esc(wo.title)}</p><p>Gym: ${esc(wo.gyms?.name||'-')}<br/>Equipment: ${esc(wo.assets?.name||'-')} (${esc(wo.assets?.asset_code||'-')})<br/>Priority: ${esc(wo.priority)}</p><p>${esc(wo.description||'')}</p>`,
    })});
    const ok=rr.ok;
    const errText=ok?null:await rr.text();
    const{error:markError}=await db.rpc('mark_vendor_request_sent',{target_work_order:workOrderId,ok,err:errText});
    if(markError)throw markError;
    if(!ok)throw new Error(`Resend failed: ${errText}`);
    return send({ok:true});
  }catch(e){
    const message=e instanceof Error?e.message:String(e);
    if(workOrderId)await db.rpc('mark_vendor_request_sent',{target_work_order:workOrderId,ok:false,err:message}).catch(()=>undefined);
    return send({error:message},400);
  }
});
