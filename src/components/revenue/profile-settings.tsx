// Configurações → Minha conta: nome e foto do usuário (aparecem no topo do app).
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Camera, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Initials } from "@/components/revenue/page";
import { useActiveTenant } from "@/hooks/use-tenant";
import { ROLE_LABELS } from "@/lib/crm-core";
import { MY_PROFILE_KEY, profileName, useMyProfile } from "@/hooks/use-my-profile";
import { removeMyAvatar, saveMyProfile, uploadMyAvatar } from "@/lib/profile.functions";

export function UserAvatar({ url, name, className }: { url: string | null | undefined; name: string; className?: string }) {
  return url
    ? <img src={url} alt="" className={`shrink-0 rounded-full object-cover ${className ?? "h-8 w-8"}`} />
    : <Initials name={name} className={className} />;
}

export function ProfileSettings() {
  const tenant = useActiveTenant();
  const q = useMyProfile();
  const qc = useQueryClient();
  const save = useServerFn(saveMyProfile);
  const upload = useServerFn(uploadMyAvatar);
  const remove = useServerFn(removeMyAvatar);
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const p = q.data;
  const name = profileName(p);

  async function run<T>(task: () => Promise<T>, ok: string) {
    setBusy(true);
    try { await task(); await qc.invalidateQueries({ queryKey: MY_PROFILE_KEY }); toast.success(ok); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    if (f.size > 1_000_000) { toast.error("Imagem acima de 1 MB"); return; }
    const base64 = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
      r.onerror = () => reject(new Error("Não foi possível ler a imagem"));
      r.readAsDataURL(f);
    });
    await run(() => upload({ data: { mime: f.type, base64 } }), "Foto atualizada");
    if (file.current) file.current.value = "";
  }

  return (
    <section className="rounded-2xl border bg-card p-6">
      <h2 className="font-semibold">Perfil</h2>
      <p className="mt-1 text-sm text-muted-foreground">Seu nome e sua foto aparecem no topo do app e para a equipe.</p>
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <UserAvatar url={p?.avatarUrl} name={name} className="h-16 w-16 text-lg" />
        <div className="flex flex-wrap gap-2">
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => file.current?.click()}><Camera className="h-4 w-4" />{p?.avatarUrl ? "Trocar foto" : "Enviar foto"}</Button>
          {p?.avatarUrl && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => run(() => remove(), "Foto removida")}><Trash2 className="h-4 w-4" />Remover</Button>}
        </div>
      </div>
      <form
        key={p?.displayName ?? ""}
        className="mt-5 grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get("name") ?? ""); void run(() => save({ data: { displayName: v } }), "Nome salvo"); }}
      >
        <label className="grid gap-1 text-sm">Nome<Input name="name" defaultValue={p?.displayName ?? ""} placeholder="Seu nome" required minLength={2} maxLength={80} /></label>
        <label className="grid gap-1 text-sm">E-mail<Input value={p?.email ?? ""} disabled readOnly /></label>
        <p className="text-xs text-muted-foreground sm:col-span-2">{tenant.name} · {ROLE_LABELS[tenant.role] ?? tenant.role} · foto PNG, JPG ou WebP até 1 MB.</p>
        <div className="sm:col-span-2"><Button type="submit" disabled={busy}>Salvar perfil</Button></div>
      </form>
    </section>
  );
}
