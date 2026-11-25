import { AccountSettings } from "@/components/revenue/account-settings";
import { requestAccessEmail } from "@/lib/access-email.functions";
import { useServerFn } from "@tanstack/react-start";
import { previewAutoLogin } from "@/lib/preview-login.functions";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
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
  const [busy, setBusy] = useState<"google" | "email" | null>(null);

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

  async function handleGoogle() {
    setBusy("google");
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin + "/auth",
      });
      if (result.error) {
        toast.error("Falha no login Google", {
          description: result.error instanceof Error ? result.error.message : String(result.error),
        });
        return;
      }
      if (result.redirected) return;
      navigate({ to: "/visao-geral", search: { period: "all" }, replace: true });
    } finally {
      setBusy(null);
    }
  }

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
            Acesso restrito. Fale com o administrador para obter uma conta.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handleGoogle}
            disabled={busy !== null}
          >
            {busy === "google" ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
              </svg>
            )}
            Continuar com Google
          </Button>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <div className="h-px flex-1 bg-border" /> ou <div className="h-px flex-1 bg-border" />
          </div>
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
