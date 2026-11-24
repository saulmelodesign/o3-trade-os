import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
async function crmAccess(sb:import('@supabase/supabase-js').SupabaseClient<import('@/integrations/supabase/types').Database>,tenantId:string){const[m,s]=await Promise.all([sb.rpc('is_tenant_member',{_tenant:tenantId}),sb.rpc('is_seller',{_tenant:tenantId})]);if(m.error||s.error||!m.data||s.data)throw new Error('Sem acesso ao CRM');}
const text=(v:unknown,max=200)=>typeof v==='string'?v.trim().slice(0,max):'';
export const crmOwners=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((i:{tenantId:string})=>i).handler(async({data,context})=>{
 const sb=context.supabase;await crmAccess(sb,data.tenantId);
 const m=await sb.from('memberships').select('user_id').eq('tenant_id',data.tenantId).eq('status','active');if(m.error)throw new Error(m.error.message);const ids=(m.data??[]).map(x=>x.user_id);if(!ids.length)return[];const p=await sb.from('profiles').select('id,display_name,email').in('id',ids);if(p.error)throw new Error(p.error.message);return ids.map(id=>({id,name:p.data?.find(p=>p.id===id)?.display_name||p.data?.find(p=>p.id===id)?.email||id.slice(0,8)}));
});
export const getCompany=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((i:{tenantId:string;id:string})=>i).handler(async({data,context})=>{
 const sb=context.supabase;await crmAccess(sb,data.tenantId);
 const [c,contacts,deals]=await Promise.all([sb.from('companies').select('*').eq('tenant_id',data.tenantId).eq('id',data.id).single(),sb.from('contacts').select('id,name,role,owner_id').eq('tenant_id',data.tenantId).eq('company_id',data.id).order('name'),sb.from('deals').select('id,title,amount,currency,status,stage:stages(name)').eq('tenant_id',data.tenantId).eq('company_id',data.id).order('updated_at',{ascending:false}).limit(100)]);for(const r of [c,contacts,deals])if(r.error)throw new Error(r.error.message);return{company:c.data!,contacts:contacts.data??[],deals:deals.data??[]};
});
export const saveCompany=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((i:Record<string,unknown>)=>({tenantId:text(i.tenantId,64),id:text(i.id,64),name:text(i.name),domain:text(i.domain),segment:text(i.segment),description:text(i.description,10000),employees:i.employees===''||i.employees==null?null:Number(i.employees),annual_revenue:i.annual_revenue===''||i.annual_revenue==null?null:Number(i.annual_revenue)})).handler(async({data,context})=>{
 const {tenantId,id,...row}=data;const sb=context.supabase;await crmAccess(sb,tenantId);if(!row.name)throw new Error('Informe o nome da empresa');for(const n of [row.employees,row.annual_revenue])if(n!==null&&(!Number.isFinite(n)||n<0))throw new Error('Valor numérico inválido');if(row.employees!==null&&!Number.isInteger(row.employees))throw new Error('Informe um número inteiro de funcionários');
 const r=await sb.from('companies').update({...row,updated_at:new Date().toISOString()}).eq('tenant_id',tenantId).eq('id',id).select('id').single();if(r.error)throw new Error(r.error.message);return{ok:true};
});
