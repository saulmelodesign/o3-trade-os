import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronDown, Loader2, Mail, Sparkles, X } from "lucide-react";
import { emailLists, generateEmailDraft } from "@/lib/email.functions";
import { LEGAL_BASES, type CampaignAudience, type LegalBasis, type SimpleEmail } from "@/lib/email-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "./kit";

type ListItem = { ref: string; group: string; label: string; count: number };

/** Seleção múltipla de listas de segmentação, agrupadas e com busca. */
function ListSelect({ id, lists, value, onChange, disabledRefs }: { id: string; lists: ListItem[]; value: string[]; onChange: (v: string[]) => void; disabledRefs?: string[] }) {
  const [q, setQ] = useState("");
  const byRef = useMemo(() => new Map(lists.map((l) => [l.ref, l])), [lists]);
  const shown = lists.filter((l) => !q || l.label.toLowerCase().includes(q.toLowerCase()));
  const groups = [...new Set(shown.map((l) => l.group))];
  const toggle = (ref: string) => onChange(value.includes(ref) ? value.filter((x) => x !== ref) : [...value, ref]);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button id={id} type="button" className="flex min-h-11 w-full items-center gap-2 rounded-xl border bg-background px-3 py-2 text-left text-sm hover:border-foreground/30">
          <span className="flex flex-1 flex-wrap gap-1.5">
            {value.length === 0 ? <span className="text-muted-foreground">Selecione uma lista</span> : value.map((ref) => (
              <span key={ref} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs">
                {byRef.get(ref)?.label ?? ref.split(":").slice(1).join(":")}
                <span role="button" tabIndex={0} aria-label={`Remover ${byRef.get(ref)?.label ?? ref}`} onClick={(e) => { e.stopPropagation(); toggle(ref); }} onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); toggle(ref); } }} className="opacity-60 hover:opacity-100"><X className="h-3 w-3" /></span>
              </span>))}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[--radix-popover-trigger-width] p-0">
        <div className="border-b p-2"><Input autoFocus placeholder="Buscar lista" value={q} onChange={(e) => setQ(e.target.value)} className="h-8" aria-label="Buscar lista" /></div>
        <div className="max-h-72 overflow-y-auto py-1">
          {!shown.length && <p className="px-3 py-4 text-sm text-muted-foreground">Nenhuma lista encontrada.</p>}
          {groups.map((g) => (
            <div key={g}>
              <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{g}</p>
              {shown.filter((l) => l.group === g).map((l) => {
                const on = value.includes(l.ref), off = disabledRefs?.includes(l.ref);
                return (
                  <button key={l.ref} type="button" disabled={off} onClick={() => toggle(l.ref)} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-40" title={off ? "Já está na outra seleção" : undefined}>
                    <span className={`flex h-4 w-4 items-center justify-center rounded border ${on ? "border-primary bg-primary text-primary-foreground" : ""}`}>{on && <Check className="h-3 w-3" />}</span>
                    <span className="flex-1 truncate">{l.label}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">{l.count}</span>
                  </button>);
              })}
            </div>))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Destinatários no padrão RD Station: incluir listas, deixar listas de fora, ou toda a base; e base legal. */
export function AudienceForm({ value, onChange, picker }: { value: CampaignAudience; onChange: (a: CampaignAudience) => void; picker: React.ReactNode }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(emailLists);
  const q = useQuery({ queryKey: ["email-lists", tenant.id], queryFn: () => fn({ data: { tenantId: tenant.id } }), staleTime: 60_000 });
  const lists = q.data?.lists ?? [];
  const mode = value.mode ?? "lists";
  const include = value.include ?? [], exclude = value.exclude ?? [];
  const basis = value.basis ?? "consent";
  const set = (p: Partial<CampaignAudience>) => onChange({ ...value, ...p });
  const Radio = ({ k, label }: { k: "lists" | "pick" | "all"; label: string }) => (
    <label className="flex cursor-pointer items-center gap-3 text-sm">
      <input type="radio" name="aud-mode" checked={mode === k} onChange={() => set({ mode: k })} className="h-4 w-4 accent-[hsl(var(--primary))]" />{label}
    </label>
  );
  const Exclude = (
    <div className="grid gap-1.5">
      <label htmlFor="aud-exclude" className="text-sm font-semibold"><span className="text-destructive">Quero deixar de fora</span> deste disparo os leads das seguintes segmentações:</label>
      <ListSelect id="aud-exclude" lists={lists} value={exclude} onChange={(v) => set({ exclude: v })} disabledRefs={include} />
    </div>
  );
  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-semibold">Destinatários</h3>
        <p className="mt-1 text-sm text-muted-foreground">Selecione as listas de segmentação para receber sua campanha.</p>
        <div className="mt-4 space-y-4">
          <Radio k="lists" label="Enviar para as listas de segmentação de leads" />
          {mode === "lists" && (
            <div className="ml-7 space-y-4">
              <div className="grid gap-1.5">
                <label htmlFor="aud-include" className="text-sm font-semibold"><span className="text-success">Desejo enviar</span> a campanha para os leads das seguintes segmentações:</label>
                <ListSelect id="aud-include" lists={lists} value={include} onChange={(v) => set({ include: v })} disabledRefs={exclude} />
                {q.isLoading && <p className="text-xs text-muted-foreground">Carregando listas…</p>}
                {!q.isLoading && !lists.length && <p className="text-xs text-muted-foreground">Nenhuma lista ainda: as listas vêm da etapa do funil, da origem e do segmento da empresa dos leads.</p>}
              </div>
              {Exclude}
            </div>)}
          <Radio k="pick" label="Escolher leads específicos" />
          {mode === "pick" && <div className="ml-7">{picker}</div>}
          <Radio k="all" label={`Enviar para toda a base de leads${q.data ? ` (${q.data.total})` : ""}`} />
          {mode === "all" && <div className="ml-7">{Exclude}</div>}
        </div>
      </div>
      <div>
        <h3 className="font-semibold">Base legal para comunicação</h3>
        <label className="mt-3 grid max-w-xl gap-1.5 text-sm font-semibold">Selecione uma base legal
          <NativeSelect value={basis} onChange={(e) => set({ basis: e.target.value as LegalBasis })} aria-describedby="basis-help">
            {LEGAL_BASES.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
          </NativeSelect>
        </label>
        <p id="basis-help" className="mt-1.5 max-w-xl text-xs text-muted-foreground">{LEGAL_BASES.find((b) => b.value === basis)?.help} {basis !== "consent" && "A base legal será registrada nos leads que ainda não têm essa informação, após o envio."}</p>
      </div>
    </div>
  );
}

const GOALS = ["Informar uma novidade", "Convidar para evento ou webinar", "Educar e nutrir", "Apresentar um produto", "Reativar contatos parados"];
const TONES = ["Profissional e próximo", "Direto e objetivo", "Institucional", "Leve e conversado"];

/** Criar com IA: briefing → assunto, pré-cabeçalho e corpo no editor simples. Nada é enviado. */
export function CreateEmailWithAI({ open, onOpenChange, onApply }: { open: boolean; onOpenChange: (v: boolean) => void; onApply: (r: { subject: string; preheader: string; blocks: SimpleEmail }) => void }) {
  const tenant = useActiveTenant();
  const gen = useServerFn(generateEmailDraft);
  const [brief, setBrief] = useState("");
  const [goal, setGoal] = useState(GOALS[0]);
  const [tone, setTone] = useState(TONES[0]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" />Criar com IA</DialogTitle>
          <DialogDescription>Descreva o e-mail. A IA preenche assunto, texto e botão no editor; você revisa antes de enviar.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <label className="grid gap-1.5 font-medium">Sobre o que é o e-mail?
            <Textarea rows={5} value={brief} onChange={(e) => { setBrief(e.target.value); setErr(""); }} placeholder="Convite para o webinar de 10/12 sobre Pix Automático para fintechs, com inscrição pelo link do botão." autoFocus />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 font-medium">Objetivo<NativeSelect value={goal} onChange={(e) => setGoal(e.target.value)}>{GOALS.map((g) => <option key={g}>{g}</option>)}</NativeSelect></label>
            <label className="grid gap-1.5 font-medium">Tom<NativeSelect value={tone} onChange={(e) => setTone(e.target.value)}>{TONES.map((t) => <option key={t}>{t}</option>)}</NativeSelect></label>
          </div>
          {err && <p role="alert" className="text-xs text-destructive">{err}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancelar</Button>
          <Button disabled={busy} onClick={async () => {
            if (brief.trim().length < 10) return setErr("Descreva o e-mail em pelo menos uma frase.");
            setBusy(true);
            try { onApply(await gen({ data: { tenantId: tenant.id, brief, goal, tone } })); onOpenChange(false); setBrief(""); }
            catch (e) { setErr((e as Error).message); }
            finally { setBusy(false); }
          }}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{busy ? "Escrevendo…" : "Gerar e-mail"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Teste no topo da página: vai para o seu e-mail ou para até 5 endereços que você informar. */
export function TestEmailButton({ onSend, disabled }: { onSend: (to: string[]) => Promise<void>; disabled?: boolean }) {
  const [me, setMe] = useState("");
  const [to, setTo] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (v && !me) import("@/integrations/supabase/client").then(({ supabase }) => supabase.auth.getUser()).then(({ data }) => { const e = data.user?.email ?? ""; setMe(e); setTo((t) => t || e); }); }}>
      <PopoverTrigger asChild><Button variant="outline" size="sm" disabled={disabled}><Mail className="mr-1 h-4 w-4" />Enviar teste</Button></PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-2 text-sm">
        <label htmlFor="test-to" className="font-medium">Enviar teste para</label>
        <Input id="test-to" value={to} onChange={(e) => { setTo(e.target.value); setErr(""); }} placeholder="voce@o3trade.com, outra@empresa.com" onKeyDown={(e) => { if (e.key === "Enter") (e.currentTarget.form ?? e.currentTarget.parentElement?.querySelector("button[data-send]") as HTMLButtonElement | null)?.click(); }} />
        <p className="text-xs text-muted-foreground">Separe por vírgula, até 5 e-mails. O assunto chega com "[Teste]".</p>
        {err && <p role="alert" className="text-xs text-destructive">{err}</p>}
        <Button data-send size="sm" className="w-full" disabled={busy} onClick={async () => {
          const list = to.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
          if (!list.length) return setErr("Informe ao menos um e-mail.");
          const bad = list.find((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
          if (bad) return setErr(`E-mail inválido: ${bad}`);
          if (list.length > 5) return setErr("No máximo 5 e-mails.");
          setBusy(true);
          try { await onSend(list); setOpen(false); } finally { setBusy(false); }
        }}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}{busy ? "Enviando…" : "Enviar teste"}</Button>
      </PopoverContent>
    </Popover>
  );
}
