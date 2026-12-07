import {useState,useEffect} from 'react';
import {supabase} from '@/integrations/supabase/client';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {toast} from 'sonner';
export function AccountSettings({onDone}:{onDone?:()=>void}) {
 const [email,setEmail]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{supabase.auth.getUser().then(({data})=>setEmail(data.user?.email??''));},[]);
 return <section className={`rounded-2xl border bg-card p-6 ${onDone?"mx-auto max-w-xl":""}`}><h2 className="font-semibold">{onDone?"Minha conta":"Senha de acesso"}</h2><p className="my-3 text-sm text-muted-foreground">{email}</p><form className="space-y-4" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const f=new FormData(form);if(f.get('password')!==f.get('confirm')){toast.error('As senhas precisam ser iguais');return;}setBusy(true);try{const {error}=await supabase.auth.updateUser({password:String(f.get('password'))});if(error)throw error;toast.success('Senha alterada');form.reset();onDone?.();}catch(err){toast.error((err as Error).message);}finally{setBusy(false);}}}><label className="grid gap-1 text-sm">Nova senha<Input name="password" type="password" autoComplete="new-password" minLength={12} required/></label><label className="grid gap-1 text-sm">Confirmar senha<Input name="confirm" type="password" autoComplete="new-password" minLength={12} required/></label><p className="text-xs text-muted-foreground">Use pelo menos 12 caracteres. Você também pode entrar pela opção de verificação por e-mail na tela de acesso.</p><Button disabled={busy} type="submit">Salvar nova senha</Button></form></section>;
}
