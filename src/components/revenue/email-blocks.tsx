import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Monitor, Smartphone } from "lucide-react";
import { getBrand } from "@/lib/brand.functions";
import { DEFAULT_BRAND, EMAIL_LOGO_PATH, renderSimpleEmail, type SimpleEmail } from "@/lib/email-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

/** Renderiza o editor simples no layout real dos e-mails (transacionais e campanhas), com a marca da empresa. */
export function useEmailRenderer() {
  const tenant = useActiveTenant();
  const brandFn = useServerFn(getBrand);
  const q = useQuery({ queryKey: ["brand", tenant.id], queryFn: () => brandFn({ data: { tenantId: tenant.id } }), staleTime: 60_000 });
  const brand = q.data?.brand;
  // logo padrão vem do próprio app na prévia; logo enviado já é URL pública
  return (b: SimpleEmail, preheader = "") => renderSimpleEmail(b, preheader, { brand, logoUrl: !brand || brand.logoUrl === DEFAULT_BRAND.logoUrl ? EMAIL_LOGO_PATH : brand.logoUrl });
}

/** Os mesmos campos do editor simples de E-mail → Transacionais. */
export function SimpleEmailFields({ value, onChange }: { value: SimpleEmail; onChange: (b: SimpleEmail) => void }) {
  const set = (k: keyof SimpleEmail) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="grid gap-2 text-sm">
      <div className="flex gap-2"><Input placeholder="https://… imagem do topo" value={value.headerImage ?? ""} onChange={set("headerImage")} aria-label="Imagem do topo" /><Input placeholder="Descrição da imagem" value={value.headerAlt ?? ""} onChange={set("headerAlt")} aria-label="Descrição da imagem" /></div>
      <div className="flex gap-2"><Input className="w-48" placeholder="Etiqueta (ex.: Operação O3 Trade)" value={value.label ?? ""} onChange={set("label")} aria-label="Etiqueta" /><Input placeholder="Título" value={value.title ?? ""} onChange={set("title")} aria-label="Título" /></div>
      <Textarea rows={8} placeholder="Texto" value={value.text ?? ""} onChange={set("text")} aria-label="Texto" />
      <div className="flex gap-2"><Input placeholder="Texto do botão" value={value.buttonLabel ?? ""} onChange={set("buttonLabel")} aria-label="Texto do botão" /><Input placeholder="https://… link do botão" value={value.buttonUrl ?? ""} onChange={set("buttonUrl")} aria-label="Link do botão" /></div>
      <Input placeholder="Texto de “Precisa de ajuda?” (opcional)" value={value.help ?? ""} onChange={set("help")} aria-label="Texto de ajuda" />
      <Input placeholder="Rodapé" value={value.footer ?? ""} onChange={set("footer")} aria-label="Rodapé" />
    </div>
  );
}

/** Prévia em computador ou celular, sem scripts (iframe com sandbox). */
export function EmailPreviewFrame({ html, subject, height = 560 }: { html: string; subject?: string; height?: number }) {
  const [device, setDevice] = useState<"desk" | "mob">("desk");
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-xs text-muted-foreground">Assunto: <span className="font-medium text-foreground">{subject || "—"}</span></p>
        <div className="flex gap-1"><Button size="sm" variant={device === "desk" ? "default" : "ghost"} aria-label="Computador" onClick={() => setDevice("desk")}><Monitor className="h-4 w-4" /></Button><Button size="sm" variant={device === "mob" ? "default" : "ghost"} aria-label="Celular" onClick={() => setDevice("mob")}><Smartphone className="h-4 w-4" /></Button></div>
      </div>
      <div className="flex justify-center rounded-lg bg-muted p-2">
        <iframe title="Prévia do e-mail" sandbox="" srcDoc={html} className="rounded border bg-card" style={{ width: device === "desk" ? "100%" : 375, height }} />
      </div>
    </div>
  );
}

/** Balão de WhatsApp com botões, como o contato vê. Botões viram opções numeradas se a Z-API recusar botões. */
export function WhatsAppPreview({ text, buttons }: { text: string; buttons: string[] }) {
  const lines = useMemo(() => text.split("\n"), [text]);
  return (
    <div className="rounded-lg bg-[#e5ddd5] p-4 dark:bg-[#0b141a]">
      <div className="ml-auto max-w-[85%] space-y-1">
        <div className="rounded-lg rounded-tr-none bg-[#d9fdd3] px-3 py-2 text-sm text-[#111b21] shadow-sm dark:bg-[#005c4b] dark:text-[#e9edef]">
          {lines.map((l, i) => <p key={i} className="min-h-[1.25rem] whitespace-pre-wrap">{l}</p>)}
          <p className="mt-1 text-right text-[10px] opacity-60">09:41</p>
        </div>
        {buttons.map((b) => <div key={b} className="rounded-lg bg-white px-3 py-2 text-center text-sm font-medium text-[#027eb5] shadow-sm dark:bg-[#202c33] dark:text-[#53bdeb]">{b}</div>)}
      </div>
    </div>
  );
}
