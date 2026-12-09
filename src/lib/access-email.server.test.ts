import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({generateLink:vi.fn(),send:vi.fn(),ready:vi.fn(),reset:vi.fn(),otp:vi.fn()}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{auth:{admin:{generateLink:mocks.generateLink},resetPasswordForEmail:mocks.reset,signInWithOtp:mocks.otp}}}));
vi.mock('./email.server',()=>({appOrigin:()=> 'https://example.test',sendAccountEmail:mocks.send,accountEmailReady:mocks.ready}));
import {sendAccessLink} from './access-email.server';
afterEach(()=>vi.resetAllMocks());
beforeEach(()=>mocks.ready.mockResolvedValue(true));
describe('E-mail de acesso',()=>{
 it('envia recuperação com token de uso único apenas ao destinatário solicitado',async()=>{
  mocks.generateLink.mockResolvedValue({data:{properties:{hashed_token:'fixture-only'}},error:null});
  mocks.send.mockResolvedValue({emailSent:true});
  expect(await sendAccessLink('tenant','member@example.test','recovery')).toBeUndefined();
  expect(mocks.generateLink).toHaveBeenCalledWith({type:'recovery',email:'member@example.test'});
  expect(mocks.send).toHaveBeenCalledWith('tenant','member@example.test','Defina sua senha no O3 Trade',expect.stringContaining('https://example.test/auth?token_hash=fixture-only&type=recovery'));
 });
 it('não envia link inválido quando a autenticação falha',async()=>{
  mocks.generateLink.mockResolvedValue({data:{},error:{message:'failed'}});
  await expect(sendAccessLink('tenant','member@example.test','magiclink')).rejects.toThrow('Não foi possível');
  expect(mocks.send).not.toHaveBeenCalled();
 });
 it('sem remetente verificado, a senha sai pelo e-mail do Lovable e abre a troca de senha',async()=>{
  mocks.ready.mockResolvedValue(false);
  mocks.reset.mockResolvedValue({data:{},error:null});
  await sendAccessLink('tenant','member@example.test','recovery');
  expect(mocks.reset).toHaveBeenCalledWith('member@example.test',{redirectTo:'https://example.test/auth?mode=password'});
  expect(mocks.send).not.toHaveBeenCalled();
  expect(mocks.generateLink).not.toHaveBeenCalled();
 });
 it('sem remetente verificado, o link de entrada não cria conta nova',async()=>{
  mocks.ready.mockResolvedValue(false);
  mocks.otp.mockResolvedValue({data:{},error:null});
  await sendAccessLink('tenant','member@example.test','magiclink');
  expect(mocks.otp).toHaveBeenCalledWith({email:'member@example.test',options:{shouldCreateUser:false,emailRedirectTo:'https://example.test/auth'}});
 });
 it('erro do e-mail do Lovable não vira sucesso',async()=>{
  mocks.ready.mockResolvedValue(false);
  mocks.reset.mockResolvedValue({data:{},error:{message:'rate limit'}});
  await expect(sendAccessLink('tenant','member@example.test','recovery')).rejects.toThrow('rate limit');
 });
 it('não declara sucesso quando o provedor recusa o envio',async()=>{
  mocks.generateLink.mockResolvedValue({data:{properties:{hashed_token:'fixture-only'}},error:null});
  mocks.send.mockRejectedValue(new Error('Falha do provedor'));
  await expect(sendAccessLink('tenant','member@example.test','magiclink')).rejects.toThrow('Falha do provedor');
 });
});
