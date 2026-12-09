import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ImageUp, Palette, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { getBrand, saveBrand, uploadBrandLogo } from "@/lib/brand.functions";
import { DEFAULT_BRAND, contrastRatio, renderSimpleEmail, type EmailBrand } from "@/lib/email-core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorState, LoadingState } from "./states";

export function BrandSettingsSection() {
  const tenant = useActiveTenant();
  const get = useServerFn(getBrand);
  const q = useQuery({ queryKey: ["brand", tenant.id], queryFn: () => get({ data: { tenantId: tenant.id } }) });
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
      <header className="mb-5 flex items-center gap-3"><Palette className="h-5 w-5 text-primary" /><div><h2 className="text-lg font-semibold">Marca</h2><p className="text-sm text-muted-foreground">Logotipo, cores e assinatura usados em todos os e-mails: campanhas, transacionais e respostas de suporte.</p></div></header>
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : q.data && <BrandEditor key={q.dataUpdatedAt} initial={q.data.brand} canEdit={tenant.role === "admin" || tenant.role === "gestor"} />}
    </section>
  );
}

function ColorField({ label, value, onChange, disabled, hint }: { label: string; value: string; onChange: (v: string) => void; disabled: boolean; hint?: string }) {
  const [draft, setDraft] = useState(value);
  return (
    <label className="grid gap-1.5 text-sm font-medium">{label}
      <span className="flex items-center gap-2">
        <input type="color" value={value} disabled={disabled} onChange={(e) => { onChange(e.target.value); setDraft(e.target.value); }} aria-label={`${label}: seletor`} className="h-9 w-12 cursor-pointer rounded border bg-background p-0.5" />
        <Input value={draft} disabled={disabled} maxLength={7} aria-label={`${label}: código`} className="w-28 font-mono uppercase" onChange={(e) => { setDraft(e.target.value); if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(e.target.value.toLowerCase()); }} />
      </span>
      {hint && <span className="text-xs font-normal text-muted-foreground">{hint}</span>}
    </label>
  );
}

function BrandEditor({ initial, canEdit }: { initial: EmailBrand; canEdit: boolean }) {
  const tenant = useActiveTenant();
  const qc = useQueryClient();
  const save = useServerFn(saveBrand);
  const upload = useServerFn(uploadBrandLogo);
  const [b, setB] = useState<EmailBrand>(initial);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<EmailBrand>) => setB((x) => ({ ...x, ...patch }));
  const ratio = contrastRatio("#ffffff", b.primaryColor);
  const preview = useMemo(() => renderSimpleEmail({ title: "Sua reunião está confirmada", text: "Olá, Ana!\n\nSua reunião com o nosso time está confirmada para quinta-feira, às 15h.", buttonLabel: "Ver detalhes", buttonUrl: "https://exemplo.com", footer: "Você recebeu este e-mail por causa de uma ação sua conosco." }, "", { brand: b }), [b]);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (!["image/png", "image/jpeg"].includes(f.type)) return toast.error("Use PNG ou JPG. SVG não aparece no Gmail.");
    if (f.size > 500_000) return toast.error("Logo acima de 500 KB");
    setBusy(true);
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      const r = await upload({ data: { tenantId: tenant.id, mime: f.type, base64: btoa(bin) } });
      set({ logoUrl: r.url }); toast.success("Logo enviado. Salve para aplicar.");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); if (file.current) file.current.value = ""; }
  };
  return (
    <form className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try { await save({ data: { tenantId: tenant.id, brand: b } }); toast.success("Marca salva. Os próximos e-mails já saem com ela."); await qc.invalidateQueries({ queryKey: ["brand", tenant.id] }); }
      catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
    }}>
      <div className="min-w-0 space-y-5">
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-semibold">Logotipo</legend>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-16 w-40 items-center justify-center rounded-lg p-2" style={{ background: b.primaryColor }}><img src={b.logoUrl} alt="Logo atual" className="max-h-full max-w-full object-contain" /></div>
            <input ref={file} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            <Button type="button" variant="outline" size="sm" disabled={!canEdit || busy} onClick={() => file.current?.click()}><ImageUp className="mr-1 h-4 w-4" />Enviar logo</Button>
            {b.logoUrl !== DEFAULT_BRAND.logoUrl && <Button type="button" variant="ghost" size="sm" disabled={!canEdit} onClick={() => set({ logoUrl: DEFAULT_BRAND.logoUrl })}>Usar padrão</Button>}
          </div>
          <p className="text-xs text-muted-foreground">PNG ou JPG até 500 KB, de preferência branco ou com fundo transparente: ele aparece sobre a cor principal e sobre a cor escura do rodapé.</p>
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <legend className="mb-2 text-sm font-semibold sm:col-span-2 xl:col-span-4">Cores</legend>
          <ColorField label="Principal" value={b.primaryColor} onChange={(v) => set({ primaryColor: v })} disabled={!canEdit} hint="Cabeçalho e botão" />
          <ColorField label="Rodapé" value={b.darkColor} onChange={(v) => set({ darkColor: v })} disabled={!canEdit} hint="Fundo do rodapé" />
          <ColorField label="Destaque" value={b.accentColor} onChange={(v) => set({ accentColor: v })} disabled={!canEdit} hint="Fundo do bloco “Precisa de ajuda?”" />
          <ColorField label="Secundária" value={b.secondaryColor} onChange={(v) => set({ secondaryColor: v })} disabled={!canEdit} hint="Título do bloco “Precisa de ajuda?”" />
          {ratio < 4.5 && <p role="alert" className="rounded-lg bg-warning/15 p-2 text-xs sm:col-span-2 xl:col-span-4">Texto branco sobre a cor principal fica difícil de ler (contraste {ratio}:1; o mínimo recomendado é 4,5:1). Escolha um tom mais escuro.</p>}
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold sm:col-span-2">Textos</legend>
          <label className="grid gap-1.5 text-sm font-medium">Nome da empresa<Input value={b.companyName} maxLength={80} disabled={!canEdit} onChange={(e) => set({ companyName: e.target.value })} /></label>
          <label className="grid gap-1.5 text-sm font-medium">Assinatura<Input value={b.signature} maxLength={80} disabled={!canEdit} placeholder="Equipe O3 Trade" onChange={(e) => set({ signature: e.target.value })} /></label>
          <label className="grid gap-1.5 text-sm font-medium">Site (link do logo)<Input type="url" value={b.siteUrl} maxLength={500} disabled={!canEdit} placeholder="https://" onChange={(e) => set({ siteUrl: e.target.value })} /></label>
          <label className="grid gap-1.5 text-sm font-medium">Frase do rodapé (opcional)<Input value={b.tagline} maxLength={120} disabled={!canEdit} onChange={(e) => set({ tagline: e.target.value })} /></label>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">Redes no rodapé</legend>
          {b.social.map((l, i) => (
            <div key={i} className="flex gap-2">
              <Input value={l.label} maxLength={30} aria-label={`Nome da rede ${i + 1}`} disabled={!canEdit} className="w-32" onChange={(e) => set({ social: b.social.map((x, j) => j === i ? { ...x, label: e.target.value } : x) })} />
              <Input type="url" value={l.url} maxLength={500} aria-label={`Link da rede ${i + 1}`} placeholder="https://" disabled={!canEdit} onChange={(e) => set({ social: b.social.map((x, j) => j === i ? { ...x, url: e.target.value } : x) })} />
              <Button type="button" variant="ghost" size="icon" aria-label={`Remover rede ${i + 1}`} disabled={!canEdit} onClick={() => set({ social: b.social.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
          {b.social.length < 6 && <Button type="button" variant="outline" size="sm" disabled={!canEdit} onClick={() => set({ social: [...b.social, { label: "", url: "" }] })}><Plus className="mr-1 h-4 w-4" />Adicionar rede</Button>}
        </fieldset>
        <div className="flex items-center gap-3 border-t pt-4">
          <Button type="submit" disabled={!canEdit || busy}><Save className="mr-2 h-4 w-4" />{busy ? "Salvando…" : "Salvar marca"}</Button>
          {!canEdit && <span className="text-xs text-muted-foreground">Somente admin ou gestor pode editar.</span>}
        </div>
      </div>
      <div className="min-w-0">
        <h3 className="mb-2 text-sm font-semibold">Pré-visualização do e-mail</h3>
        <iframe title="Pré-visualização do e-mail com a marca" srcDoc={preview} sandbox="" className="h-[720px] w-full rounded-lg border bg-white" />
        <p className="mt-2 text-xs text-muted-foreground">Modelos em HTML próprio não mudam: a marca vale para o layout padrão.</p>
      </div>
    </form>
  );
}
