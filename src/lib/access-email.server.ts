import { supabaseAdmin as db } from '@/integrations/supabase/client.server';
import { accountEmailReady, appOrigin, sendAccountEmail } from './email.server';
/** Para onde o link do e-mail do Lovable leva: recuperação abre direto a troca de senha. */
export function lovableRedirect(type:'magiclink'|'recovery'|'invite') {
  const url=new URL('/auth',appOrigin());
  if(type!=='magiclink')url.searchParams.set('mode','password');
  return url.toString();
}
/** E-mail provisório do Lovable (Auth da Lovable Cloud): usado enquanto o remetente próprio não está verificado. */
export async function sendLovableAccessEmail(email:string,type:'magiclink'|'recovery') {
  const redirectTo=lovableRedirect(type);
  const {error}=type==='recovery'
    ?await db.auth.resetPasswordForEmail(email,{redirectTo})
    :await db.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:redirectTo}});
  if(error)throw new Error('O e-mail do Lovable não foi enviado: '+error.message);
}
export async function sendAccessLink(tenantId:string,email:string,type:'magiclink'|'recovery') {
  if(!(await accountEmailReady(tenantId)))return sendLovableAccessEmail(email,type);
  const {data,error}=await db.auth.admin.generateLink({type,email});
  if(error||!data.properties?.hashed_token)throw new Error('Não foi possível gerar o acesso');
  const link=new URL('/auth',appOrigin());
  link.searchParams.set('token_hash',data.properties.hashed_token);
  link.searchParams.set('type',type);
  await sendAccountEmail(tenantId,email,type==='recovery'?'Defina sua senha no O3 Trade':'Verificação de acesso ao O3 Trade','Use o link abaixo para '+(type==='recovery'?'definir sua senha':'entrar')+'. Ele é pessoal, de uso único e expira em breve.\n\n'+link.toString()+'\n\nSe não solicitou, ignore esta mensagem. Sua senha atual continua válida.');
}
