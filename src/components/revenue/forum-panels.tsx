import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Loader2, Plus, Save, Search, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  clearForumLearning, deleteForumOccurrence, deleteForumTheme, forumEvidence, forumOccurrenceEvidence, generateForumReport, getForumReport, reclassifyForumIncidents,
  saveForumEvidenceLinks, saveForumOccurrence, saveForumPartner, saveForumSettings, saveForumTheme,
} from "@/lib/forum.functions";
import {
  DEFAULT_BANDS, LIST_LABELS, LIST_LIMITS, OCC_FIELDS, criticalityBand, criticalityScore,
  type ForumListKey, type ForumReport, type ForumSettings, type MatrixBand, type OccField,
} from "@/lib/forum-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { Card, NativeSelect, Pill } from "./kit";
import { Badge } from "./page";
import { EmptyState, LoadingState } from "./states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type Occ = Record<string, unknown> & { id: string; code: string; partner_id: string | null; partner_name: string | null; needs_review: boolean; updated_at: string };
export type Partner = { id: string; name: string; model: string | null; status: string | null; setup_started_on: string | null; note: string | null; code_prefix: string | null; chat_keys: string[] };
export type Theme = { id: string; name: string; description: string | null; relevance_type: string | null; impact_category: string | null; impact: number | null; probability: number | null; status: string | null; owner: string | null; next_step: string | null; updated_on: string | null; source: string | null; notes: string | null };
export type Run = { id: string; day: string; group_name: string | null; messages: number; candidates: number; evidences: number; occurrences_new: number; occurrences_linked: number; status: string; error: string | null; trigger: string; created_at: string };

const fmt = (iso: unknown, time = true) => {
  if (!iso) return "—";
  const s = String(iso);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
  return new Date(s).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", ...(time ? { timeStyle: "short" } : {}) }).replace(",", "");
};
const typeTone = (t: unknown): "red" | "orange" | "blue" => (t === "Incidente Total" ? "red" : t === "Incidente Parcial" ? "orange" : "blue");
const validTone = (v: unknown): "green" | "orange" | "muted" => (v === "Validado" ? "green" : v === "Ajustar" ? "orange" : "muted");

// ---------------- Base tratada ----------------
export function BaseTab({ rows, loading, partners, settings, onChanged }: { rows: Occ[]; loading: boolean; partners: Partner[]; settings: ForumSettings; onChanged: () => void }) {
  const tenant = useActiveTenant();
  const reclass = useServerFn(reclassifyForumIncidents);
  const [q, setQ] = useState("");
  const [f, setF] = useState({ partner: "", type: "", status: "", validation: "", review: false });
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<Occ | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setPage(0), [q, f]);
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) =>
      (!f.partner || r.partner_id === f.partner) && (!f.type || (f.type === "__none" ? !r.occurrence_type : r.occurrence_type === f.type)) &&
      (!f.status || (r.theme_status ?? "") === f.status) && (!f.validation || r.human_validation === f.validation) && (!f.review || r.needs_review) &&
      (!t || [r.code, r.partner_name, r.description, r.recurring_theme, r.category, r.subcategory].some((v) => String(v ?? "").toLowerCase().includes(t))),
    ).sort((a, b) => String(b.first_report_at ?? "").localeCompare(String(a.first_report_at ?? "")));
  }, [rows, q, f]);
  const review = rows.filter((r) => r.needs_review).length;
  const pageRows = filtered.slice(page * 50, page * 50 + 50);
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por ID, parceiro, descrição, tema…" className="pl-8" aria-label="Buscar ocorrências" /></div>
        <NativeSelect value={f.partner} onChange={(e) => setF({ ...f, partner: e.target.value })} aria-label="Parceiro" className="max-w-[200px]"><option value="">Todos os parceiros</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</NativeSelect>
        <NativeSelect value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} aria-label="Tipo" className="max-w-[190px]"><option value="">Todos os tipos</option>{settings.lists.occurrenceTypes.map((t) => <option key={t}>{t}</option>)}<option value="__none">Sem tipo</option></NativeSelect>
        <NativeSelect value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} aria-label="Status do tema"><option value="">Todos os status</option>{settings.lists.themeStatus.map((t) => <option key={t}>{t}</option>)}</NativeSelect>
        <NativeSelect value={f.validation} onChange={(e) => setF({ ...f, validation: e.target.value })} aria-label="Validação"><option value="">Validação: todas</option>{settings.lists.validation.map((t) => <option key={t}>{t}</option>)}</NativeSelect>
        <Button onClick={() => setOpen("new")}><Plus className="h-4 w-4" />Nova ocorrência</Button>
      </div>
      {review > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm dark:border-amber-900 dark:bg-amber-950">
          <span className="flex-1"><b>{review}</b> incidentes antigos estão sem a paralisação (Parcial ou Total) e precisam ser reclassificados.</span>
          <Button size="sm" variant="outline" onClick={() => setF({ ...f, review: !f.review })}>{f.review ? "Mostrar todos" : "Ver só esses"}</Button>
          <Button size="sm" disabled={busy} onClick={async () => { setBusy(true); try { const r = await reclass({ data: { tenantId: tenant.id } }); toast.success(`${r.updated} reclassificados pela Gabi${r.left ? ` · faltam ${r.left}` : ""}. Confirme na validação.`); onChanged(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } }}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Reclassificar com a Gabi (60 por vez)</Button>
        </div>
      )}
      {loading ? <LoadingState /> : !filtered.length ? <EmptyState title="Nenhuma ocorrência nova ainda">Aparecem aqui as ocorrências que a Gabi registrar nas sessões (ou que a equipe criar). O histórico da planilha fica como aprendizado, em Parâmetros.</EmptyState> : (
        <div className="overflow-x-auto rounded-[14px] border bg-card">
          <table className="w-full min-w-[980px] text-[12px]">
            <thead className="border-b bg-muted/40 text-left text-[10px] uppercase tracking-wide text-muted-foreground"><tr>
              {["ID", "Parceiro", "Tipo", "Tema recorrente", "Descrição", "Crit.", "Status do tema", "Validação", "1º relato"].map((h) => <th key={h} className="px-3 py-2.5 font-medium">{h}</th>)}
            </tr></thead>
            <tbody>{pageRows.map((r) => (
              <tr key={r.id} onClick={() => setOpen(r)} className="cursor-pointer border-b last:border-0 hover:bg-muted/40">
                <td className="whitespace-nowrap px-3 py-2.5 font-semibold">{r.code}{r.origin === "gabi" && <Bot className="ml-1 inline h-3 w-3 text-primary" aria-label="Criada pela Gabi" />}</td>
                <td className="px-3 py-2.5">{r.partner_name ?? "—"}</td>
                <td className="px-3 py-2.5">{r.occurrence_type ? <Badge tone={typeTone(r.occurrence_type)}>{String(r.occurrence_type)}</Badge> : r.needs_review ? <Badge tone="orange">Reclassificar</Badge> : "—"}</td>
                <td className="max-w-[180px] truncate px-3 py-2.5">{String(r.recurring_theme ?? "—")}</td>
                <td className="max-w-[340px] px-3 py-2.5"><p className="line-clamp-2">{String(r.description ?? "")}</p></td>
                <td className="px-3 py-2.5 text-center">{r.criticality ? String(r.criticality) : "—"}</td>
                <td className="px-3 py-2.5">{String(r.theme_status ?? "—")}</td>
                <td className="px-3 py-2.5"><Badge tone={validTone(r.human_validation)}>{String(r.human_validation ?? "Pendente")}</Badge></td>
                <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">{fmt(r.first_report_at, false)}</td>
              </tr>))}</tbody>
          </table>
          <div className="flex items-center justify-between border-t px-3 py-2 text-[11px] text-muted-foreground">
            <span>{filtered.length} ocorrências · página {page + 1} de {Math.max(1, Math.ceil(filtered.length / 50))}</span>
            <div className="flex gap-2"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</Button><Button size="sm" variant="outline" disabled={(page + 1) * 50 >= filtered.length} onClick={() => setPage(page + 1)}>Próxima</Button></div>
          </div>
        </div>
      )}
      <OccurrenceSheet occ={open} partners={partners} settings={settings} onClose={() => setOpen(null)} onSaved={onChanged} />
    </>
  );
}

function FieldInput({ f, value, onChange, lists }: { f: OccField; value: unknown; onChange: (v: string) => void; lists: ForumSettings["lists"] }) {
  const v = value == null ? "" : String(value);
  if (f.kind === "list" && f.list) {
    const opts = lists[f.list];
    return <NativeSelect value={v} onChange={(e) => onChange(e.target.value)} className="w-full" aria-label={f.label}><option value="">—</option>{v && !opts.includes(v) && <option value={v}>{v} (fora da lista)</option>}{opts.map((o) => <option key={o}>{o}</option>)}</NativeSelect>;
  }
  if (f.kind === "date") return <Input type="date" value={v ? new Date(v).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) : ""} onChange={(e) => onChange(e.target.value ? new Date(`${e.target.value}T12:00:00-03:00`).toISOString() : "")} aria-label={f.label} />;
  if (f.kind === "long") return <Textarea rows={3} value={v} onChange={(e) => onChange(e.target.value)} aria-label={f.label} />;
  return <Input value={v} onChange={(e) => onChange(e.target.value)} aria-label={f.label} />;
}

function OccurrenceSheet({ occ, partners, settings, onClose, onSaved }: { occ: Occ | "new" | null; partners: Partner[]; settings: ForumSettings; onClose: () => void; onSaved: () => void }) {
  const tenant = useActiveTenant();
  const save = useServerFn(saveForumOccurrence), del = useServerFn(deleteForumOccurrence), evFn = useServerFn(forumOccurrenceEvidence);
  const isNew = occ === "new";
  const base = (occ && occ !== "new" ? occ : {}) as Record<string, unknown>;
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft({}), [occ]);
  const code = occ && occ !== "new" ? occ.code : null;
  const ev = useQuery({ queryKey: ["forum-occ-ev", tenant.id, code], enabled: !!code, queryFn: () => evFn({ data: { tenantId: tenant.id, code: code! } }) });
  const val = (k: string) => (k in draft ? draft[k] : base[k]);
  const set = (k: string, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const fields = OCC_FIELDS.filter((f) => f.key !== "code" && f.key !== "partner_name");
  const ai = fields.filter((f) => !f.manual), manual = fields.filter((f) => f.manual);
  const submit = async () => {
    setBusy(true);
    try {
      const patch = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v === "" ? null : (v as string)]));
      await save({ data: { tenantId: tenant.id, id: isNew ? undefined : (occ as Occ).id, patch } });
      toast.success(isNew ? "Ocorrência criada" : "Ocorrência salva");
      onSaved(); onClose();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const block = (title: ReactNode, list: OccField[], manualBlock: boolean) => (
    <div className={cn("rounded-xl border p-3", manualBlock && "border-emerald-300 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30")}>
      <p className="mb-2 text-[12px] font-semibold">{title}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {list.map((f) => (
          <label key={f.key} className={cn("grid gap-1 text-[11px] font-medium text-muted-foreground", f.kind === "long" && "sm:col-span-2")}>
            <span>{f.label}</span>
            <FieldInput f={f} value={val(f.key)} onChange={(v) => set(f.key, v)} lists={settings.lists} />
          </label>))}
      </div>
    </div>
  );
  return (
    <Sheet open={!!occ} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader><SheetTitle className="flex flex-wrap items-center gap-2">{isNew ? "Nova ocorrência" : `${code} · ${base.partner_name ?? ""}`}{!isNew && base.origin === "gabi" && <Pill tone="primary">Criada pela Gabi</Pill>}</SheetTitle></SheetHeader>
        <div className="mt-4 space-y-4">
          {isNew && (
            <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">Parceiro
              <NativeSelect value={String(val("partner_id") ?? "")} onChange={(e) => set("partner_id", e.target.value)} aria-label="Parceiro"><option value="">Escolha…</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</NativeSelect>
            </label>)}
          {!isNew && base.ai_notes ? <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-[12px]"><p className="mb-1 flex items-center gap-1.5 font-semibold"><Sparkles className="h-3.5 w-3.5 text-primary" />Sugestões da Gabi (não alteram o status)</p><p className="whitespace-pre-line text-muted-foreground">{String(base.ai_notes)}</p></div> : null}
          {block(<>Classificação <span className="font-normal text-muted-foreground">· preenchida pela Gabi, a equipe pode corrigir</span></>, ai, false)}
          {block(<>Preenchimento manual <span className="font-normal text-muted-foreground">· campos verdes da planilha; a Gabi nunca altera</span></>, manual, true)}
          {!isNew && (
            <div className="rounded-xl border p-3">
              <p className="mb-2 text-[12px] font-semibold">Evidências ({ev.data?.length ?? 0})</p>
              {ev.isLoading ? <LoadingState /> : !ev.data?.length ? <p className="text-[12px] text-muted-foreground">Nenhuma evidência ligada.</p> : (
                <ul className="space-y-2">{ev.data.map((e) => (
                  <li key={e.id} className="rounded-lg bg-muted/40 p-2 text-[12px]">
                    <p className="text-[11px] text-muted-foreground">{fmt(e.sent_at)} · {e.author ?? "—"} · {e.role ?? "—"} · {e.code}</p>
                    <p className="mt-0.5 whitespace-pre-line">{e.excerpt}</p>
                  </li>))}</ul>)}
            </div>)}
          <div className="sticky bottom-0 flex items-center justify-between gap-2 border-t bg-background py-3">
            {!isNew ? <Button variant="ghost" className="text-destructive" onClick={async () => { if (!confirm(`Excluir ${code}?`)) return; try { await del({ data: { tenantId: tenant.id, id: (occ as Occ).id } }); toast.success("Excluída"); onSaved(); onClose(); } catch (e) { toast.error((e as Error).message); } }}><Trash2 className="h-4 w-4" />Excluir</Button> : <span />}
            <div className="flex gap-2"><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={busy || !Object.keys(draft).length} onClick={submit}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Salvar</Button></div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ---------------- Evidências ----------------
export function EvidenceTab({ partners }: { partners: Partner[] }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(forumEvidence), link = useServerFn(saveForumEvidenceLinks);
  const [q, setQ] = useState(""), [term, setTerm] = useState(""), [partner, setPartner] = useState(""), [unlinked, setUnlinked] = useState(false), [page, setPage] = useState(0);
  useEffect(() => { const t = setTimeout(() => { setTerm(q); setPage(0); }, 350); return () => clearTimeout(t); }, [q]);
  const r = useQuery({ queryKey: ["forum-ev", tenant.id, term, partner, unlinked, page], queryFn: () => fn({ data: { tenantId: tenant.id, q: term, partnerId: partner || null, page, unlinked } }) });
  const total = r.data?.total ?? 0;
  const pName = (id: string | null) => partners.find((p) => p.id === id)?.name ?? "—";
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar no trecho, autor ou ID (ex.: EVR-0012)…" className="pl-8" aria-label="Buscar evidências" /></div>
        <NativeSelect value={partner} onChange={(e) => { setPartner(e.target.value); setPage(0); }} aria-label="Parceiro" className="max-w-[200px]"><option value="">Todos os parceiros</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</NativeSelect>
        <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" checked={unlinked} onChange={(e) => { setUnlinked(e.target.checked); setPage(0); }} />Só sem vínculo</label>
      </div>
      {r.isLoading ? <LoadingState /> : !r.data?.rows.length ? <EmptyState title="Nenhuma evidência" /> : (
        <div className="overflow-x-auto rounded-[14px] border bg-card">
          <table className="w-full min-w-[980px] text-[12px]">
            <thead className="border-b bg-muted/40 text-left text-[10px] uppercase tracking-wide text-muted-foreground"><tr>{["Ocorrências", "Evidência", "Data/hora", "Parceiro", "Autor", "Papel", "Trecho", "Origem", "Triagem"].map((h) => <th key={h} className="px-3 py-2.5 font-medium">{h}</th>)}</tr></thead>
            <tbody>{r.data.rows.map((e) => (
              <tr key={e.id} className="border-b align-top last:border-0">
                <td className="whitespace-nowrap px-3 py-2.5"><button type="button" className="text-left font-semibold text-primary underline-offset-2 hover:underline" title="Editar vínculos" onClick={async () => {
                  const v = prompt("IDs de ocorrência ligados (separados por vírgula)", e.occurrence_codes.join(", "));
                  if (v === null) return;
                  try { await link({ data: { tenantId: tenant.id, id: e.id, codes: v.split(/[,;\s]+/).filter(Boolean), triage: "Vínculo revisado pela equipe" } }); toast.success("Vínculos salvos"); r.refetch(); } catch (err) { toast.error((err as Error).message); }
                }}>{e.occurrence_codes.length ? e.occurrence_codes.join(", ") : "ligar…"}</button></td>
                <td className="px-3 py-2.5">{e.code}{e.origin === "gabi" && <Bot className="ml-1 inline h-3 w-3 text-primary" aria-label="Gabi" />}</td>
                <td className="whitespace-nowrap px-3 py-2.5">{fmt(e.sent_at)}</td>
                <td className="px-3 py-2.5">{pName(e.partner_id)}</td>
                <td className="px-3 py-2.5">{e.author ?? "—"}</td>
                <td className="px-3 py-2.5">{e.role ?? "—"}</td>
                <td className="max-w-[420px] px-3 py-2.5"><p className="line-clamp-4 whitespace-pre-line">{e.excerpt}</p></td>
                <td className="max-w-[160px] truncate px-3 py-2.5 text-muted-foreground" title={e.source ?? ""}>{e.source ?? "—"}</td>
                <td className="px-3 py-2.5 text-muted-foreground">{e.triage_status ?? "—"}</td>
              </tr>))}</tbody>
          </table>
          <div className="flex items-center justify-between border-t px-3 py-2 text-[11px] text-muted-foreground">
            <span>{total} evidências · página {page + 1} de {Math.max(1, Math.ceil(total / 100))}</span>
            <div className="flex gap-2"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</Button><Button size="sm" variant="outline" disabled={(page + 1) * 100 >= total} onClick={() => setPage(page + 1)}>Próxima</Button></div>
          </div>
        </div>
      )}
    </>
  );
}

// ---------------- Temas relevantes + matriz ----------------
const LEVEL_BG: Record<string, string> = { Baixo: "bg-slate-100 dark:bg-slate-800", Moderado: "bg-blue-100 dark:bg-blue-950", Alto: "bg-amber-100 dark:bg-amber-950", Crítico: "bg-red-100 dark:bg-red-950" };

export function ThemesTab({ themes, occurrences, settings, canManage, onChanged }: { themes: Theme[]; occurrences: Occ[]; settings: ForumSettings; canManage: boolean; onChanged: () => void }) {
  const [edit, setEdit] = useState<Theme | "new" | null>(null);
  const linked = (name: string) => occurrences.filter((o) => String(o.relevant_theme ?? "").toLowerCase() === name.toLowerCase()).length;
  const sorted = [...themes].sort((a, b) => (criticalityScore(b.impact, b.probability) ?? 0) - (criticalityScore(a.impact, a.probability) ?? 0));
  const at = (imp: number, prob: number) => themes.filter((t) => t.impact === imp && t.probability === prob);
  return (
    <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
      <Card title="Matriz de criticidade">
        <p className="mb-3 text-[11px] text-muted-foreground">Score = Impacto × Probabilidade. Cada quadrado mostra os temas posicionados.</p>
        <div className="grid grid-cols-[28px_repeat(5,1fr)] gap-1 text-[10px]">
          {[5, 4, 3, 2, 1].map((p) => (
            <div key={p} className="contents">
              <span className="flex items-center justify-center font-semibold text-muted-foreground">{p}</span>
              {[1, 2, 3, 4, 5].map((i) => { const b = criticalityBand(i * p, settings.bands); const ts = at(i, p); return (
                <div key={i} title={ts.map((t) => t.name).join(", ")} className={cn("flex h-14 flex-col items-center justify-center rounded-md p-1 text-center", LEVEL_BG[b?.level ?? ""] ?? "bg-muted")}>
                  <span className="font-semibold">{i * p}</span>{ts.length > 0 && <span className="mt-0.5 line-clamp-2 text-[9px] leading-tight">{ts.length === 1 ? ts[0].name : `${ts.length} temas`}</span>}
                </div>); })}
            </div>))}
          <span />{[1, 2, 3, 4, 5].map((i) => <span key={i} className="text-center font-semibold text-muted-foreground">{i}</span>)}
        </div>
        <p className="mt-1 text-center text-[10px] text-muted-foreground">Impacto →  ·  Probabilidade ↑</p>
        <ul className="mt-3 space-y-1 text-[11px]">{settings.bands.map((b) => <li key={b.level} className="flex items-center gap-2"><span className={cn("h-3 w-3 rounded-sm", LEVEL_BG[b.level] ?? "bg-muted")} /><b>{b.level}</b> {b.min}–{b.max} · {b.reading}</li>)}</ul>
      </Card>
      <Card title={`Temas relevantes (${themes.length})`} actions={<Button size="sm" onClick={() => setEdit("new")}><Plus className="h-4 w-4" />Novo tema</Button>}>
        {!themes.length ? <EmptyState title="Nenhum tema relevante">Cadastre os assuntos que merecem acompanhamento diferenciado.</EmptyState> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-[12px]">
            <thead className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground"><tr>{["Tema", "Apontamentos", "Impacto", "Prob.", "Score", "Nível", "Status", "Owner", "Próximo passo"].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>{sorted.map((t) => { const s = criticalityScore(t.impact, t.probability); const b = criticalityBand(s, settings.bands); return (
              <tr key={t.id} onClick={() => setEdit(t)} className="cursor-pointer border-b last:border-0 hover:bg-muted/40">
                <td className="px-2 py-2"><p className="font-semibold">{t.name}</p><p className="line-clamp-1 text-muted-foreground">{t.description}</p></td>
                <td className="px-2 py-2 text-center">{linked(t.name)}</td><td className="px-2 py-2 text-center">{t.impact ?? "—"}</td><td className="px-2 py-2 text-center">{t.probability ?? "—"}</td>
                <td className="px-2 py-2 text-center font-semibold">{s ?? "—"}</td>
                <td className="px-2 py-2">{b ? <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", LEVEL_BG[b.level])}>{b.level}</span> : "—"}</td>
                <td className="px-2 py-2">{t.status ?? "—"}</td><td className="px-2 py-2">{t.owner ?? "—"}</td><td className="max-w-[200px] px-2 py-2"><p className="line-clamp-2">{t.next_step ?? "—"}</p></td>
              </tr>); })}</tbody>
          </table></div>)}
      </Card>
      <ThemeDialog theme={edit} canManage={canManage} onClose={() => setEdit(null)} onSaved={onChanged} />
    </div>
  );
}

function ThemeDialog({ theme, canManage, onClose, onSaved }: { theme: Theme | "new" | null; canManage: boolean; onClose: () => void; onSaved: () => void }) {
  const tenant = useActiveTenant();
  const save = useServerFn(saveForumTheme), del = useServerFn(deleteForumTheme);
  const [t, setT] = useState<Partial<Theme>>({});
  useEffect(() => setT(theme && theme !== "new" ? theme : {}), [theme]);
  const txt = (k: keyof Theme, label: string, long = false) => (
    <label className={cn("grid gap-1 text-[11px] font-medium text-muted-foreground", long && "sm:col-span-2")}>{label}
      {long ? <Textarea rows={2} value={String(t[k] ?? "")} onChange={(e) => setT({ ...t, [k]: e.target.value })} /> : <Input value={String(t[k] ?? "")} onChange={(e) => setT({ ...t, [k]: e.target.value })} />}
    </label>);
  const num = (k: "impact" | "probability", label: string) => (
    <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">{label}
      <NativeSelect value={t[k] ?? ""} onChange={(e) => setT({ ...t, [k]: e.target.value ? Number(e.target.value) : null })}><option value="">—</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</NativeSelect>
    </label>);
  const score = criticalityScore(t.impact, t.probability);
  return (
    <Dialog open={!!theme} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{theme === "new" ? "Novo tema relevante" : t.name}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {txt("name", "Tema")}{txt("relevance_type", "Tipo de relevância")}{txt("description", "Descrição", true)}{txt("impact_category", "Categoria de impacto")}
          {txt("status", "Status")}{num("impact", "Impacto (1–5)")}{num("probability", "Probabilidade (1–5)")}
          <p className="text-[12px] sm:col-span-2">Score: <b>{score ?? "—"}</b> · Nível: <b>{criticalityBand(score)?.level ?? "—"}</b></p>
          {txt("owner", "Área / owner")}{txt("source", "Fonte")}{txt("next_step", "Próximo passo", true)}{txt("notes", "Observações", true)}
        </div>
        <DialogFooter className="gap-2">
          {theme !== "new" && canManage && <Button variant="ghost" className="mr-auto text-destructive" onClick={async () => { if (!confirm("Excluir o tema?")) return; try { await del({ data: { tenantId: tenant.id, id: (theme as Theme).id } }); onSaved(); onClose(); } catch (e) { toast.error((e as Error).message); } }}><Trash2 className="h-4 w-4" />Excluir</Button>}
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={async () => {
            try {
              const { id: _id, ...rest } = t as Theme;
              await save({ data: { tenantId: tenant.id, id: theme !== "new" ? (theme as Theme).id : undefined, theme: { ...rest, name: String(rest.name ?? "") } as never } });
              toast.success("Tema salvo"); onSaved(); onClose();
            } catch (e) { toast.error((e as Error).message); }
          }}><Save className="h-4 w-4" />Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Report executivo ----------------
export function ReportTab({ reports, onChanged }: { reports: { id: string; title: string; period_start: string | null; period_end: string | null; created_at: string }[]; onChanged: () => void }) {
  const tenant = useActiveTenant();
  const gen = useServerFn(generateForumReport), get = useServerFn(getForumReport);
  const [sel, setSel] = useState<string | null>(reports[0]?.id ?? null);
  const [period, setPeriod] = useState({ start: "", end: "" });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!sel && reports[0]) setSel(reports[0].id); }, [reports, sel]);
  const r = useQuery({ queryKey: ["forum-report", tenant.id, sel], enabled: !!sel, queryFn: () => get({ data: { tenantId: tenant.id, id: sel! } }) });
  const c = r.data?.content as ForumReport | undefined;
  return (
    <div className="grid gap-5 xl:grid-cols-[300px_1fr]">
      <Card title="Gerar report">
        <p className="mb-3 text-[12px] text-muted-foreground">A Gabi lê a Base tratada e os Temas relevantes e transforma em inteligência operacional: problemas recorrentes, causas estruturais, oportunidades e plano de ação.</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="grid gap-1 text-[11px] text-muted-foreground">De<Input type="date" value={period.start} onChange={(e) => setPeriod({ ...period, start: e.target.value })} /></label>
          <label className="grid gap-1 text-[11px] text-muted-foreground">Até<Input type="date" value={period.end} onChange={(e) => setPeriod({ ...period, end: e.target.value })} /></label>
        </div>
        <Button className="mt-3 w-full" disabled={busy} onClick={async () => { setBusy(true); try { const x = await gen({ data: { tenantId: tenant.id, start: period.start || null, end: period.end || null } }); toast.success("Report gerado"); setSel(x.id); onChanged(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } }}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" />Analisando a base…</> : <><Sparkles className="h-4 w-4" />Gerar report executivo</>}</Button>
        {reports.length > 0 && <div className="mt-4"><p className="mb-1 text-[11px] font-semibold text-muted-foreground">Anteriores</p><ul className="space-y-1">{reports.map((x) => <li key={x.id}><button type="button" onClick={() => setSel(x.id)} className={cn("w-full rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-muted", sel === x.id && "bg-muted font-semibold")}>{x.title}<span className="block text-[10px] text-muted-foreground">{x.period_start ? `${fmt(x.period_start)} a ${fmt(x.period_end)}` : "toda a base"}</span></button></li>)}</ul></div>}
      </Card>
      <div className="space-y-4">
        {!sel ? <EmptyState title="Nenhum report ainda">Gere o primeiro para ver a leitura executiva. Ele também entra no Excel exportado, na aba Report Executivo.</EmptyState> : r.isLoading || !c ? <LoadingState /> : (
          <>
            <Card title={r.data?.title}><p className="text-[15px] font-semibold">{c.headline}</p><ul className="mt-2 list-disc space-y-1 pl-5 text-[13px]">{c.summary.map((s) => <li key={s}>{s}</li>)}</ul></Card>
            <Card title="Problemas recorrentes"><Rows head={["Tema", "Ocorrências", "Parceiros", "Leitura"]} rows={c.recurring.map((x) => [x.theme, x.occurrences, x.partners, x.reading])} /></Card>
            <Card title="Causas estruturais"><Rows head={["Causa", "Temas", "Explicação"]} rows={c.causes.map((x) => [x.cause, x.themes.join(", "), x.explanation])} /></Card>
            <Card title="Oportunidades de melhoria"><Rows head={["Frente", "Oportunidade", "Impacto esperado"]} rows={c.opportunities.map((x) => [x.front, x.opportunity, x.impact])} /></Card>
            <Card title="Plano de ação"><Rows head={["Ação", "Frente", "Área", "Prioridade", "Prazo", "Indicador"]} rows={c.actions.map((x) => [x.action, x.front, x.area, x.priority, x.deadline, x.indicator])} /></Card>
            {c.risks.length > 0 && <Card title="Riscos"><ul className="list-disc space-y-1 pl-5 text-[13px]">{c.risks.map((s) => <li key={s}>{s}</li>)}</ul></Card>}
          </>)}
      </div>
    </div>
  );
}
function Rows({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  if (!rows.length) return <p className="text-[12px] text-muted-foreground">Sem itens.</p>;
  return <div className="overflow-x-auto"><table className="w-full text-[12px]"><thead className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground"><tr>{head.map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className="border-b align-top last:border-0">{r.map((c, j) => <td key={j} className={cn("px-2 py-2", j === 0 && "font-semibold")}>{c}</td>)}</tr>)}</tbody></table></div>;
}

// ---------------- Parâmetros ----------------
const DAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export function ParamsTab({ settings, partners, groups, canManage, learning, onImport, onChanged }: { settings: ForumSettings; partners: Partner[]; groups: { chat_key: string; name: string; monitored: boolean }[]; canManage: boolean; learning: { occurrences: number; evidence: number }; onImport: () => void; onChanged: () => void }) {
  const tenant = useActiveTenant();
  const qc = useQueryClient();
  const save = useServerFn(saveForumSettings), clear = useServerFn(clearForumLearning);
  const [cfg, setCfg] = useState(settings);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [editP, setEditP] = useState<Partner | "new" | null>(null);
  useEffect(() => { setCfg(settings); setTexts({}); }, [settings]);
  const listText = (k: ForumListKey) => texts[k] ?? cfg.lists[k].join("\n");
  const submit = async () => {
    setBusy(true);
    try {
      const lists = { ...cfg.lists };
      for (const [k, v] of Object.entries(texts)) lists[k as ForumListKey] = v.split("\n").map((x) => x.trim()).filter(Boolean);
      await save({ data: { tenantId: tenant.id, forum: { ...cfg, lists } } });
      toast.success("Parâmetros salvos"); qc.invalidateQueries({ queryKey: ["forum-boot"] }); onChanged();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const setBand = (i: number, b: Partial<MatrixBand>) => setCfg({ ...cfg, bands: cfg.bands.map((x, k) => (k === i ? { ...x, ...b } : x)) });
  return (
    <div className="space-y-5">
      <Card title="Aprendizado da Gabi" actions={canManage && <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={onImport}>Importar planilha</Button>
        {learning.occurrences + learning.evidence > 0 && <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => { if (!confirm("Apagar o aprendizado importado? O que a Gabi e a equipe registraram continua.")) return; try { await clear({ data: { tenantId: tenant.id } }); toast.success("Aprendizado apagado"); onChanged(); } catch (e) { toast.error((e as Error).message); } }}>Apagar aprendizado</Button>}
      </div>}>
        <p className="text-[13px]">{learning.occurrences ? <><b>{learning.occurrences.toLocaleString("pt-BR")}</b> ocorrências e <b>{learning.evidence.toLocaleString("pt-BR")}</b> evidências do histórico servem de referência para a Gabi.</> : "Nenhum histórico carregado ainda."}</p>
        <p className="mt-1 text-[12px] text-muted-foreground">A planilha importada não aparece na Base tratada, nas Evidências, no Excel nem no report: a Gabi usa os casos já classificados pela equipe (de preferência os validados) como exemplo para classificar as conversas novas, e continua a numeração dos IDs a partir do histórico. Parâmetros, parceiros e temas relevantes da planilha entram como configuração.</p>
      </Card>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Sessão diária da Gabi">
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={cfg.enabled} disabled={!canManage} onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })} />Rodar a sessão automaticamente</label>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
            <span>A partir de</span>
            <NativeSelect value={cfg.hour} disabled={!canManage} onChange={(e) => setCfg({ ...cfg, hour: Number(e.target.value) })} aria-label="Hora">{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}h</option>)}</NativeSelect>
            <span>nos dias</span>
            {DAYS.map((d, i) => <button key={d} type="button" disabled={!canManage} aria-pressed={cfg.weekdays.includes(i)} onClick={() => setCfg({ ...cfg, weekdays: cfg.weekdays.includes(i) ? cfg.weekdays.filter((x) => x !== i) : [...cfg.weekdays, i].sort() })} className={cfg.weekdays.includes(i) ? "rounded-md bg-primary px-2 py-1 text-[12px] text-primary-foreground" : "rounded-md border px-2 py-1 text-[12px] text-muted-foreground"}>{d}</button>)}
          </div>
          <p className="mt-3 text-[12px] text-muted-foreground">Uma vez por dia, depois da hora escolhida, a Gabi lê as mensagens novas de cada grupo de suporte monitorado, grava as Evidências e depois a Base tratada (só campos não verdes). Mensagens que continuam um assunto aberto viram evidência da ocorrência existente.</p>
        </Card>
        <Card title="Matriz de criticidade · faixas">
          <table className="w-full text-[12px]"><thead className="text-left text-[10px] uppercase text-muted-foreground"><tr><th className="py-1">De</th><th>Até</th><th>Nível</th><th>Leitura de gestão</th></tr></thead>
            <tbody>{cfg.bands.map((b, i) => <tr key={i}><td className="py-1 pr-1"><Input type="number" min={1} max={25} value={b.min} disabled={!canManage} onChange={(e) => setBand(i, { min: Number(e.target.value) })} className="h-8 w-16" /></td><td className="pr-1"><Input type="number" min={1} max={25} value={b.max} disabled={!canManage} onChange={(e) => setBand(i, { max: Number(e.target.value) })} className="h-8 w-16" /></td><td className="pr-1"><Input value={b.level} disabled={!canManage} onChange={(e) => setBand(i, { level: e.target.value })} className="h-8" /></td><td><Input value={b.reading} disabled={!canManage} onChange={(e) => setBand(i, { reading: e.target.value })} className="h-8" /></td></tr>)}</tbody></table>
          {canManage && <Button size="sm" variant="ghost" className="mt-2" onClick={() => setCfg({ ...cfg, bands: DEFAULT_BANDS })}>Voltar ao padrão</Button>}
        </Card>
      </div>
      <Card title="Listas" actions={canManage && <Button onClick={submit} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Salvar parâmetros</Button>}>
        <p className="mb-3 text-[12px] text-muted-foreground">Uma opção por linha. Elas delimitam o que a Gabi e a equipe podem escolher e viram listas suspensas no Excel. "Tipo de ocorrência" já traz Incidente Parcial e Incidente Total no lugar da antiga coluna Paralização.</p>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(Object.keys(LIST_LABELS) as ForumListKey[]).map((k) => { const n = listText(k).split("\n").filter((x) => x.trim()).length; const lim = LIST_LIMITS[k]; return (
            <label key={k} className="grid gap-1 text-[11px] font-medium text-muted-foreground">
              <span className="flex justify-between"><span>{LIST_LABELS[k]}</span><span className={cn(lim && n > lim && "text-destructive")}>{n}{lim ? ` / ${lim}` : ""}</span></span>
              <Textarea rows={6} value={listText(k)} disabled={!canManage} onChange={(e) => setTexts({ ...texts, [k]: e.target.value })} className="text-[12px]" />
            </label>); })}
        </div>
      </Card>
      <Card title={`Cadastro de parceiros (${partners.length})`} actions={<Button size="sm" onClick={() => setEditP("new")}><Plus className="h-4 w-4" />Novo parceiro</Button>}>
        <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-[12px]">
          <thead className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground"><tr>{["Parceiro", "Modelo", "Status", "Início do setup", "Prefixo", "Grupos de suporte"].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{partners.map((p) => (
            <tr key={p.id} onClick={() => setEditP(p)} className="cursor-pointer border-b last:border-0 hover:bg-muted/40">
              <td className="px-2 py-2 font-semibold">{p.name}</td><td className="px-2 py-2">{p.model ?? "—"}</td><td className="px-2 py-2">{p.status ?? "—"}</td><td className="px-2 py-2">{fmt(p.setup_started_on, false)}</td><td className="px-2 py-2">{p.code_prefix ?? "—"}</td>
              <td className="px-2 py-2 text-muted-foreground">{p.chat_keys.map((k) => groups.find((g) => g.chat_key === k)?.name ?? "grupo").join(", ") || "—"}</td>
            </tr>))}</tbody>
        </table></div>
      </Card>
      <PartnerDialog partner={editP} settings={cfg} groups={groups} onClose={() => setEditP(null)} onSaved={onChanged} />
    </div>
  );
}

function PartnerDialog({ partner, settings, groups, onClose, onSaved }: { partner: Partner | "new" | null; settings: ForumSettings; groups: { chat_key: string; name: string }[]; onClose: () => void; onSaved: () => void }) {
  const tenant = useActiveTenant();
  const save = useServerFn(saveForumPartner);
  const [p, setP] = useState<Partial<Partner>>({});
  useEffect(() => setP(partner && partner !== "new" ? partner : { chat_keys: [] }), [partner]);
  const keys = p.chat_keys ?? [];
  return (
    <Dialog open={!!partner} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader><DialogTitle>{partner === "new" ? "Novo parceiro" : p.name}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">Nome<Input value={p.name ?? ""} onChange={(e) => setP({ ...p, name: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">Modelo<NativeSelect value={p.model ?? ""} onChange={(e) => setP({ ...p, model: e.target.value || null })}><option value="">—</option>{settings.lists.models.map((m) => <option key={m}>{m}</option>)}</NativeSelect></label>
            <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">Status<NativeSelect value={p.status ?? ""} onChange={(e) => setP({ ...p, status: e.target.value || null })}><option value="">—</option>{settings.lists.partnerStatus.map((m) => <option key={m}>{m}</option>)}</NativeSelect></label>
            <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">Início do setup<Input type="date" value={p.setup_started_on ?? ""} onChange={(e) => setP({ ...p, setup_started_on: e.target.value || null })} /></label>
            <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">Prefixo dos IDs<Input value={p.code_prefix ?? ""} maxLength={6} onChange={(e) => setP({ ...p, code_prefix: e.target.value.toUpperCase() })} placeholder="ex.: ATL" /></label>
          </div>
          <div className="grid gap-1 text-[11px] font-medium text-muted-foreground">Grupos de suporte deste parceiro
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border p-2">{groups.map((g) => <label key={g.chat_key} className="flex items-center gap-2 text-[12px] font-normal text-foreground"><input type="checkbox" checked={keys.includes(g.chat_key)} onChange={(e) => setP({ ...p, chat_keys: e.target.checked ? [...keys, g.chat_key] : keys.filter((k) => k !== g.chat_key) })} />{g.name}</label>)}</div>
          </div>
          <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">Fonte / observação<Textarea rows={2} value={p.note ?? ""} onChange={(e) => setP({ ...p, note: e.target.value })} /></label>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button onClick={async () => {
          try { await save({ data: { tenantId: tenant.id, id: partner !== "new" ? (partner as Partner).id : undefined, partner: { name: p.name ?? "", model: p.model ?? null, status: p.status ?? null, setup_started_on: p.setup_started_on ?? null, note: p.note ?? null, code_prefix: p.code_prefix ?? null, chat_keys: keys } } }); toast.success("Parceiro salvo"); onSaved(); onClose(); }
          catch (e) { toast.error((e as Error).message); }
        }}><Save className="h-4 w-4" />Salvar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Sessões ----------------
export function RunsTab({ runs }: { runs: Run[] }) {
  if (!runs.length) return <EmptyState title="Nenhuma sessão ainda">A primeira roda hoje depois do horário configurado, ou agora pelo botão "Rodar sessão agora".</EmptyState>;
  return (
    <div className="overflow-x-auto rounded-[14px] border bg-card">
      <table className="w-full min-w-[820px] text-[12px]">
        <thead className="border-b bg-muted/40 text-left text-[10px] uppercase tracking-wide text-muted-foreground"><tr>{["Quando", "Grupo", "Mensagens", "Candidatas", "Evidências", "Ocorrências novas", "Atualizadas", "Situação", "Origem"].map((h) => <th key={h} className="px-3 py-2.5 font-medium">{h}</th>)}</tr></thead>
        <tbody>{runs.map((r) => (
          <tr key={r.id} className="border-b last:border-0">
            <td className="whitespace-nowrap px-3 py-2.5">{fmt(r.created_at)}</td><td className="px-3 py-2.5">{r.group_name ?? "—"}</td>
            <td className="px-3 py-2.5 text-center">{r.messages}</td><td className="px-3 py-2.5 text-center">{r.candidates}</td><td className="px-3 py-2.5 text-center">{r.evidences}</td>
            <td className="px-3 py-2.5 text-center">{r.occurrences_new}</td><td className="px-3 py-2.5 text-center">{r.occurrences_linked}</td>
            <td className="px-3 py-2.5">{r.status === "falhou" ? <span title={r.error ?? ""}><Badge tone="red">Falhou</Badge></span> : <Badge tone="green">Concluída</Badge>}</td>
            <td className="px-3 py-2.5 text-muted-foreground">{r.trigger === "manual" ? "Manual" : "Agendada"}</td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}
