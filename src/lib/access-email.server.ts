import { supabaseAdmin as db } from '@/integrations/supabase/client.server';
import { appOrigin, sendAccountEmail } from './email.server';
export async function sendAccessLink(tenantId:string,email:string,type:'magiclink'|'recovery') {
  const {data,error}=await db.auth.admin.generateLink({type,email});
  if(error||!data.properties?.hashed_token)throw new Error('Não foi possível gerar o acesso');
  const link=new URL('/auth',appOrigin());
  link.searchParams.set('token_hash',data.properties.hashed_token);
  link.searchParams.set('type',type);
  await sendAccountEmail(tenantId,email,type==='recovery'?'Defina sua senha no O3 Trade':'Verificação de acesso ao O3 Trade','Use o link abaixo para '+(type==='recovery'?'definir sua senha':'entrar')+'. Ele é pessoal, de uso único e expira em breve.\n\n'+link.toString()+'\n\nSe não solicitou, ignore esta mensagem. Sua senha atual continua válida.');
}
