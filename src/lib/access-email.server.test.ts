import {afterEach,describe,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({generateLink:vi.fn(),send:vi.fn()}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{auth:{admin:{generateLink:mocks.generateLink}}}}));
vi.mock('./email.server',()=>({appOrigin:()=> 'https://example.test',sendAccountEmail:mocks.send}));
import {sendAccessLink} from './access-email.server';
afterEach(()=>vi.resetAllMocks());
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
 it('não declara sucesso quando o provedor recusa o envio',async()=>{
  mocks.generateLink.mockResolvedValue({data:{properties:{hashed_token:'fixture-only'}},error:null});
  mocks.send.mockRejectedValue(new Error('Falha do provedor'));
  await expect(sendAccessLink('tenant','member@example.test','magiclink')).rejects.toThrow('Falha do provedor');
 });
});
