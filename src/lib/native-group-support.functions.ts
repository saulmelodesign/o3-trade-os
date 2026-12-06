import {createServerFn} from '@tanstack/react-start';
import {requireSupabaseAuth} from '@/integrations/supabase/auth-middleware';
import {z} from 'zod';
const uuid=z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
export const supportGroupActivity=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
 .inputValidator((i:unknown)=>z.object({tenantId:uuid}).parse(i))
 .handler(async({data,context})=>{
  type Activity={id:string;tenant_id:string;chat_key:string;name:string;monitored:boolean;last_received_at:string|null};
  // Additive RPC schema; regenerate generated database types after applying migration 0020.
  const result=await (context.supabase.rpc as unknown as (fn:string,args:{_tenant:string})=>Promise<{data:Activity[]|null;error:{message:string}|null}>)('support_group_activity',{_tenant:data.tenantId});
  if(result.error)throw new Error(result.error.message);
  return result.data??[];
 });
export const nativeGroupSupport=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
 .inputValidator((i:unknown)=>z.object({tenantId:uuid,groupId:uuid,days:z.number().int().min(1).max(90).default(7),reply:z.boolean().default(false),force:z.boolean().default(false)}).parse(i))
 .handler(async({data,context})=>{
  const sb=context.supabase;
  const [member,seller]=await Promise.all([sb.rpc('is_tenant_member',{_tenant:data.tenantId}),sb.rpc('is_seller',{_tenant:data.tenantId})]);
  if(member.error||seller.error||!member.data||seller.data)throw new Error('Sem acesso a este grupo');
  const g=await sb.from('community_groups').select('chat_key').eq('tenant_id',data.tenantId).eq('id',data.groupId).single();
  if(g.error||!g.data)throw new Error('Grupo não encontrado');
  const conv=await sb.from('conversations').select('id').eq('tenant_id',data.tenantId).eq('chat_key',g.data.chat_key).maybeSingle();
  if(conv.error)throw new Error(conv.error.message);
  const r=conv.data?await sb.from('messages').select('body,sender_name,sender_phone,from_me,sent_at').eq('tenant_id',data.tenantId).eq('conversation_id',conv.data.id).eq('internal_note',false).gte('sent_at',new Date(Date.now()-data.days*86400000).toISOString()).order('sent_at',{ascending:false}).limit(data.reply?40:300):{data:[],error:null};
  if(r.error)throw new Error(r.error.message);
  const messages=(r.data??[]).filter(m=>m.body?.trim()).reverse();
  const {data:teamConnections,error:teamError}=await sb.from('integrations').select('phone').eq('tenant_id',data.tenantId).not('phone','is',null);
  if(teamError)throw new Error(teamError.message);
  const scope={messages,userId:context.userId,sourceId:`${data.tenantId}:${data.groupId}`,teamPhones:(teamConnections??[]).flatMap(x=>x.phone?[x.phone]:[])};
  const impl=await import('./support-insights.server');
  if(!data.reply){
    const insights=await impl.getSupportInsightsImpl(g.data.chat_key,data.days,data.force,scope);
    // leitura de 7 dias vira o humor guardado do grupo (lista do Suporte e resumo diário)
    if(data.days===7&&!insights.error){const {moodIndex,moodTone}=await import('./gauge-core');const idx=moodIndex(insights.sentiment);await sb.from('community_groups').update({mood_index:idx,mood_label:idx===null?null:moodTone(idx).label,mood_at:new Date().toISOString()}).eq('tenant_id',data.tenantId).eq('id',data.groupId).then(()=>null,()=>null);}
    return {insights,reply:'',target:null};
  }
  const k=await sb.from('knowledge_sources').select('title,content').eq('tenant_id',data.tenantId).eq('status','aprovado').limit(8);
  if(k.error)throw new Error(k.error.message);
  return {insights:null,...await impl.suggestSupportReplyImpl(g.data.chat_key,{...scope,playbook:(k.data??[]).map(x=>`${x.title}: ${x.content}`).join('\n').slice(0,12000)})};
 });
