import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
export const requestAccessEmail=createServerFn({method:'POST'}).inputValidator((i:{email:string})=>({email:String(i.email??'').trim().toLowerCase().slice(0,200)})).handler(async({data})=>{
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email))throw new Error('Informe um e-mail válido');
  const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');
  const {createHash}=await import('node:crypto');
  const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
  const ip=getRequest().headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'unknown';
  const {data:allowed,error}=await db.rpc('reserve_access_email' as never,{_email:hash(data.email),_ip:hash(ip)} as never);
  if(error||!allowed)return {ok:true};
  const {data:profile}=await db.from('profiles').select('id').eq('email',data.email).maybeSingle();
  if(profile){
    const {data:account}=await db.auth.admin.getUserById(profile.id);
    if(account.user?.email?.toLowerCase()!==data.email)return {ok:true};
    const {data:member}=await db.from('memberships').select('tenant_id').eq('user_id',profile.id).eq('status','active').limit(1).maybeSingle();
    if(member){try{const {sendAccessLink}=await import('./access-email.server');await sendAccessLink(member.tenant_id,data.email,'magiclink');}catch{/* Same response prevents account enumeration. */}}
  }
  return {ok:true};
});
