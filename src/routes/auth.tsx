import { AccountSettings } from "@/components/revenue/account-settings";
import { requestAccessEmail } from "@/lib/access-email.functions";
import { useServerFn } from "@tanstack/react-start";
import { previewAutoLogin } from "@/lib/preview-login.functions";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AzifyMark } from "@/components/azify-mark";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Azify Sales Hub" },
      { name: "description", content: "Acesse a plataforma Azify com sua conta." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const requestLink=useServerFn(requestAccessEmail);
  const [changePassword,setChangePassword]=useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"email" | null>(null);

  const loginStarted=useRef(false);
  useEffect(() => {
    if(loginStarted.current)return;loginStarted.current=true;
    (async()=>{
      const params=new URLSearchParams(window.location.search);
      const token=params.get('token_hash'),type=params.get('type');
      if(token&&(type==='magiclink'||type==='recovery')){
        window.history.replaceState(null,'','/auth');
        const {error}=await supabase.auth.verifyOtp({token_hash:token,type});
        if(error){toast.error('Link inválido ou expirado. Solicite outro e-mail.');return;}
        if(type==='recovery'){setChangePassword(true);return;}
      }
      const {data}=await supabase.auth.getSession();
      if(data.session){if(params.get('mode')==='password'){setChangePassword(true);return;}return navigate({to:'/visao-geral',search:{period:'all'},replace:true});}
      try{const {tokenHash}=await previewAutoLogin();const {error}=await supabase.auth.verifyOtp({token_hash:tokenHash,type:'magiclink'});if(!error)navigate({to:'/visao-geral',search:{period:'all'},replace:true});}catch{/* normal public login */}
    })();

  }, [navigate]);

  async function handleEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Informe e-mail e senha");
      return;
    }
    setBusy("email");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      navigate({ to: "/visao-geral", search: { period: "all" }, replace: true });
    } catch (err) {
      toast.error("Falha", { description: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(null);
    }
  }

  if(changePassword)return <div className="min-h-screen bg-background p-8"><AccountSettings onDone={()=>navigate({to:'/visao-geral',search:{period:'all'}})}/></div>;
  return (
    <div className="flex min-h-screen items-center justify-center bg-[image:var(--gradient-subtle)] p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-lg bg-[image:var(--gradient-primary)] text-primary-foreground shadow">
            <AzifyMark className="h-6 w-6" />
          </div>
          <CardTitle>Entrar no Azify</CardTitle>
          <p className="text-xs text-muted-foreground">
            Acesso exclusivo para usuários convidados pelo administrador.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleEmail} className="space-y-3">
            <div>
              <Label htmlFor="email">E-mail</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="password">Senha</Label>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
            </div>
            <Button type="submit" className="w-full" disabled={busy !== null}>
              {busy === "email" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Entrar
            </Button>
          </form>
          <Button className="w-full" variant="ghost" disabled={busy!==null} onClick={async()=>{if(!email){toast.error('Informe seu e-mail acima');return;}setBusy('email');try{await requestLink({data:{email}});toast.success('Se houver acesso ativo para este e-mail, você receberá um link para entrar. Confira também o spam.');}catch(err){toast.error((err as Error).message);}finally{setBusy(null);}}}>Entrar por verificação de e-mail</Button>
        </CardContent>
      </Card>
    </div>
  );
}
