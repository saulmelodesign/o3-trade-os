import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  CalendarDays, CheckSquare, ChevronDown, ChevronLeft, ChevronRight, Copy, FileText, Lock, Mail, MessageCircle,
  MoreHorizontal, Pencil, Plus, Search, Settings2, StickyNote, ArrowRightLeft, Activity, ClipboardList,
} from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { getRecordProperties, saveRecordProperty, type PropertyField, type PropertyOption } from "@/lib/crm-properties.functions";
import { getRecordTimeline, type TimelineItem, type TimelineKind } from "@/lib/record-timeline.functions";
import { ENTITY_LABEL, GROUP_ORDER, NATIVE_PROPERTIES, displayPropertyValue, fold, type CrmEntity, type PropertyType } from "@/lib/crm-properties-core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// Página de registro no modelo do HubSpot: coluna de propriedades à esquerda (cartões por grupo,
// edição no próprio campo), abas Visão geral / Atividades no centro e associações à direita.

// ---------- layout ----------
export function RecordShell({ left, center, right }: { left: ReactNode; center: ReactNode; right: ReactNode }) {
  return (
    <div className="grid min-h-full gap-4 bg-muted/30 p-4 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_320px]">
      <aside className="space-y-3 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto lg:pb-6">{left}</aside>
      <main className="min-w-0">{center}</main>
      <aside className="space-y-3 lg:col-span-2 xl:col-span-1 xl:sticky xl:top-4 xl:max-h-[calc(100dvh-2rem)] xl:overflow-y-auto xl:pb-6">{right}</aside>
    </div>
  );
}

export type QuickAction = { key: string; label: string; icon: typeof Mail; onClick: () => void; disabled?: boolean };

export function RecordHeader(p: {
  back: ReactNode;
  title: string;
  subtitle?: string | null;
  copy?: string | null;
  icon?: ReactNode;
  extra?: ReactNode;
  actions?: { label: string; onClick: () => void; danger?: boolean }[];
  quick: QuickAction[];
}) {
  return (
    <section className="rounded-lg border bg-card shadow-sm">
      <div className="flex items-center justify-between border-b px-4 py-2.5 text-sm">
        {p.back}
        {!!p.actions?.length && (
          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">Ações <ChevronDown className="h-4 w-4" /></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {p.actions.map((a) => <DropdownMenuItem key={a.label} onClick={a.onClick} className={a.danger ? "text-destructive" : undefined}>{a.label}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="px-4 pb-4 pt-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">{p.icon}</span>
          <div className="min-w-0">
            <h1 className="break-words text-xl font-semibold leading-tight">{p.title}</h1>
            {p.subtitle && (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-primary">
                <span className="truncate">{p.subtitle}</span>
                {p.copy && <button type="button" aria-label="Copiar" onClick={() => { void navigator.clipboard?.writeText(p.copy!); toast.success("Copiado"); }} className="text-muted-foreground hover:text-foreground"><Copy className="h-3.5 w-3.5" /></button>}
              </p>
            )}
            {p.extra}
          </div>
        </div>
        <div className="mt-4 flex justify-between gap-1">
          {p.quick.map((q) => (
            <button key={q.key} type="button" disabled={q.disabled} onClick={q.onClick} className="group flex w-14 flex-col items-center gap-1 text-[11px] text-muted-foreground disabled:opacity-40">
              <span className="flex h-9 w-9 items-center justify-center rounded-full border bg-background transition group-hover:border-primary group-hover:text-primary"><q.icon className="h-4 w-4" /></span>
              <span className="w-full truncate text-center">{q.label}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Card({ title, count, defaultOpen = true, actions, children, id }: { title: string; count?: number; defaultOpen?: boolean; actions?: ReactNode; children: ReactNode; id?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section id={id} className="rounded-lg border bg-card shadow-sm">
      <header className="flex items-center justify-between gap-2 px-4 py-3">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-w-0 items-center gap-2 text-left text-[15px] font-semibold">
          {open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
          <span className="truncate">{title}{count != null && ` (${count})`}</span>
        </button>
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      </header>
      {open && <div className="px-4 pb-4">{children}</div>}
    </section>
  );
}

// ---------- propriedades ----------
export type NativeValue = { value: string; display?: string; options?: { value: string; label: string }[] };
type Row =
  | { kind: "native"; key: string; label: string; type: PropertyType | "owner" | "stage" | "lifecycle"; group: string; readOnly?: boolean; native: NativeValue | undefined }
  | { kind: "custom"; field: PropertyField; options: PropertyOption[]; value: string[] | undefined; group: string };

export function useRecordProperties(entity: CrmEntity, recordId: string) {
  const tenant = useActiveTenant();
  const load = useServerFn(getRecordProperties);
  return useQuery({ queryKey: ["record-properties", tenant.id, entity, recordId], queryFn: () => load({ data: { tenantId: tenant.id, entity, recordId } }) });
}

function buildRows(entity: CrmEntity, data: Awaited<ReturnType<typeof getRecordProperties>> | undefined, native: Record<string, NativeValue>) {
  const rows: Row[] = NATIVE_PROPERTIES[entity].map((n) => ({ kind: "native" as const, key: n.key, label: n.label, type: n.type, group: n.group, readOnly: n.readOnly, native: native[n.key] }));
  for (const f of data?.fields ?? []) if (!f.archived) rows.push({ kind: "custom", field: f, options: (data?.options ?? []).filter((o) => o.crm_field_id === f.id), value: data?.values[f.id], group: f.group_name });
  const groups = [...GROUP_ORDER[entity]];
  for (const r of rows) if (!groups.includes(r.group)) groups.splice(groups.length - 1, 0, r.group);
  return groups.map((g) => ({ group: g, rows: rows.filter((r) => r.group === g) }));
}

export function PropertyCards({ entity, recordId, native, onSaveNative, stageDates, onlyGroups }: {
  entity: CrmEntity; recordId: string; native: Record<string, NativeValue>;
  onSaveNative: (key: string, value: string) => Promise<void>;
  stageDates?: boolean; onlyGroups?: string[];
}) {
  const q = useRecordProperties(entity, recordId);
  const [all, setAll] = useState(false);
  if (q.isLoading) return <section className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Carregando propriedades…</section>;
  if (q.error) return <section role="alert" className="rounded-lg border bg-card p-4 text-sm text-destructive">{(q.error as Error).message}</section>;
  const groups = buildRows(entity, q.data, native).filter((g) => (g.rows.length || (stageDates && g.group === "Datas das etapas")) && (!onlyGroups || onlyGroups.includes(g.group)));
  const cardActions = (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">Ações <ChevronDown className="h-3.5 w-3.5" /></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setAll(true)}>Ver todas as propriedades</DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/configuracoes" search={{ tab: "propriedades", entity } as never}>Gerenciar propriedades</Link></DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Link to="/configuracoes" search={{ tab: "propriedades", entity } as never} aria-label="Configurar propriedades" className="flex h-7 w-7 items-center justify-center rounded-full border text-muted-foreground hover:text-foreground"><Settings2 className="h-3.5 w-3.5" /></Link>
    </>
  );
  return (
    <>
      {groups.map((g, i) => (
        <Card key={g.group} title={i === 0 ? ENTITY_LABEL[entity].about : g.group} defaultOpen={i < 3} actions={cardActions}>
          <dl className="space-y-1">
            {g.rows.map((r) => <PropertyRow key={r.kind === "native" ? `n:${r.key}` : r.field.id} row={r} recordId={recordId} entity={entity} onSaveNative={onSaveNative} />)}
            {stageDates && g.group === "Datas das etapas" && (q.data?.stageDates ?? []).map((s) => (
              <div key={s.stage_id} className="rounded-md px-2 py-1.5">
                <dt className="flex items-center gap-1 text-[13px] text-muted-foreground">Data de entrada em {s.name} <Lock className="h-3 w-3" aria-label="Calculado pelo histórico de etapas" /></dt>
                <dd className="text-sm">{s.entered_at ? new Date(s.entered_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }) : "--"}</dd>
              </div>
            ))}
          </dl>
        </Card>
      ))}
      <Sheet open={all} onOpenChange={setAll}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader><SheetTitle>Todas as propriedades</SheetTitle></SheetHeader>
          <AllProperties groups={buildRows(entity, q.data, native)} recordId={recordId} entity={entity} onSaveNative={onSaveNative} />
        </SheetContent>
      </Sheet>
    </>
  );
}

function AllProperties({ groups, recordId, entity, onSaveNative }: { groups: { group: string; rows: Row[] }[]; recordId: string; entity: CrmEntity; onSaveNative: (k: string, v: string) => Promise<void> }) {
  const [term, setTerm] = useState("");
  const [filled, setFilled] = useState(false);
  const n = fold(term);
  const match = (r: Row) => (!n || fold(r.kind === "native" ? r.label : r.field.label).includes(n)) && (!filled || (r.kind === "native" ? !!r.native?.value : !!r.value?.length));
  return (
    <div className="mt-4 space-y-4">
      <label className="flex h-9 items-center gap-2 rounded-lg border px-3"><Search className="h-4 w-4 text-muted-foreground" /><input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Pesquisar propriedades" aria-label="Pesquisar propriedades" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={filled} onChange={(e) => setFilled(e.target.checked)} /> Só preenchidas</label>
      {groups.map((g) => { const rows = g.rows.filter(match); return rows.length ? (
        <section key={g.group}><h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.group}</h3><dl className="space-y-1">{rows.map((r) => <PropertyRow key={r.kind === "native" ? `n:${r.key}` : r.field.id} row={r} recordId={recordId} entity={entity} onSaveNative={onSaveNative} />)}</dl></section>
      ) : null; })}
    </div>
  );
}

function PropertyRow({ row, recordId, entity, onSaveNative }: { row: Row; recordId: string; entity: CrmEntity; onSaveNative: (k: string, v: string) => Promise<void> }) {
  const tenant = useActiveTenant();
  const save = useServerFn(saveRecordProperty);
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const label = row.kind === "native" ? row.label : row.field.label;
  const type = row.kind === "native" ? row.type : row.field.field_type;
  const readOnly = row.kind === "native" ? !!row.readOnly || !row.native : row.field.read_only;
  const options = row.kind === "native" ? row.native?.options : row.options.filter((o) => !o.archived || row.value?.includes(o.internal_name)).map((o) => ({ value: o.internal_name, label: o.label }));
  const display = row.kind === "native" ? (row.native?.display ?? (row.native?.value || "--")) : displayPropertyValue({ label, type: row.field.field_type, options: row.options }, row.value);
  const current = row.kind === "native" ? (row.native?.value ? [row.native.value] : []) : (row.value ?? []);
  const required = row.kind === "custom" && row.field.required;

  async function commit(next: string[]) {
    setBusy(true);
    try {
      if (row.kind === "native") await onSaveNative(row.key, next[0] ?? "");
      else {
        await save({ data: { tenantId: tenant.id, recordId, fieldId: row.field.id, value: next } });
        await qc.invalidateQueries({ queryKey: ["record-properties", tenant.id, entity, recordId] });
        void qc.invalidateQueries({ queryKey: ["record-timeline"] });
      }
      setEditing(false);
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className={cn("group rounded-md px-2 py-1.5", !readOnly && !editing && "cursor-pointer hover:bg-muted/60")} onClick={() => !readOnly && !editing && setEditing(true)}>
      <dt className="flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
        <span className="break-words">{label}{required && <span className="text-destructive"> *</span>}</span>
        {readOnly ? <Lock className="h-3 w-3 shrink-0 opacity-60" aria-label="Somente leitura" /> : !editing && <Pencil className="h-3 w-3 shrink-0 opacity-0 group-hover:opacity-70" />}
      </dt>
      {editing ? (
        <PropertyEditor type={type} options={options} initial={current} busy={busy} onCancel={() => setEditing(false)} onSave={commit} />
      ) : (
        <dd className={cn("whitespace-pre-wrap break-words text-sm", display === "--" && "text-muted-foreground", type === "url" && display !== "--" && "text-primary")}>
          {display.length > 400 ? `${display.slice(0, 400)}…` : display}
        </dd>
      )}
    </div>
  );
}

function PropertyEditor({ type, options, initial, busy, onSave, onCancel }: {
  type: PropertyType | "owner" | "stage" | "lifecycle"; options?: { value: string; label: string }[]; initial: string[]; busy: boolean;
  onSave: (v: string[]) => void; onCancel: () => void;
}) {
  const toInput = (v: string) => (type === "datetime" && v ? new Date(v).toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 16).replace(" ", "T") : v);
  const [val, setVal] = useState(initial.length ? toInput(initial[0]) : "");
  const [multi, setMulti] = useState<string[]>(initial);
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement & HTMLSelectElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  const out = () => (type === "multiselect" ? multi : val.trim() ? [type === "datetime" ? `${val}:00-03:00` : val.trim()] : []);
  const keys = (e: React.KeyboardEvent) => { if (e.key === "Escape") onCancel(); if (e.key === "Enter" && type !== "textarea" && type !== "multiselect") { e.preventDefault(); onSave(out()); } };
  const cls = "w-full rounded-md border bg-background px-2 text-sm";
  let input: ReactNode;
  if (type === "multiselect") input = (
    <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border bg-background p-2">
      {options?.map((o) => <label key={o.value} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={multi.includes(o.value)} onChange={(e) => setMulti(e.target.checked ? [...multi, o.value] : multi.filter((x) => x !== o.value))} />{o.label}</label>)}
    </div>
  );
  else if (type === "select" || type === "owner" || type === "stage" || type === "lifecycle") input = (
    <select ref={ref} className={cn(cls, "h-9")} value={val} onKeyDown={keys} onChange={(e) => setVal(e.target.value)}>
      <option value="">{type === "owner" ? "Nenhum proprietário" : "--"}</option>
      {options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
  else if (type === "boolean") input = (
    <select ref={ref} className={cn(cls, "h-9")} value={val} onKeyDown={keys} onChange={(e) => setVal(e.target.value)}><option value="">--</option><option value="true">Sim</option><option value="false">Não</option></select>
  );
  else if (type === "textarea") input = <Textarea ref={ref} rows={4} value={val} onKeyDown={keys} onChange={(e) => setVal(e.target.value)} />;
  else input = (
    <Input ref={ref} className="h-9" value={val} onKeyDown={keys} onChange={(e) => setVal(e.target.value)}
      type={type === "date" ? "date" : type === "datetime" ? "datetime-local" : type === "email" ? "email" : ["number", "currency"].includes(type) ? "text" : "text"}
      inputMode={["number", "currency"].includes(type) ? "decimal" : undefined}
      placeholder={type === "currency" ? "R$ 0,00" : type === "cnpj" ? "00.000.000/0000-00" : type === "phone" ? "+55 11 99999-9999" : undefined} />
  );
  return (
    <div className="mt-1 space-y-2" onClick={(e) => e.stopPropagation()}>
      {input}
      <div className="flex gap-2">
        <Button size="sm" className="h-7" disabled={busy} onClick={() => onSave(out())}>{busy ? "Salvando…" : "Salvar"}</Button>
        <Button size="sm" variant="ghost" className="h-7" disabled={busy} onClick={onCancel}>Cancelar</Button>
      </div>
    </div>
  );
}

// ---------- atividades ----------
const TABS: { key: "all" | TimelineKind; label: string; kinds?: TimelineKind[] }[] = [
  { key: "all", label: "Todas as atividades" },
  { key: "note", label: "Observações", kinds: ["note"] },
  { key: "email", label: "E-mails", kinds: ["email"] },
  { key: "whatsapp", label: "WhatsApp", kinds: ["whatsapp"] },
  { key: "task", label: "Tarefas", kinds: ["task"] },
  { key: "meeting", label: "Reuniões", kinds: ["meeting"] },
];
const KIND: Record<TimelineKind, { label: string; icon: typeof Mail }> = {
  note: { label: "Observação", icon: StickyNote }, task: { label: "Tarefa", icon: CheckSquare }, email: { label: "E-mail", icon: Mail },
  whatsapp: { label: "WhatsApp", icon: MessageCircle }, meeting: { label: "Reunião", icon: CalendarDays }, form: { label: "Envio de formulário", icon: FileText },
  stage: { label: "Etapa do negócio", icon: ArrowRightLeft }, activity: { label: "Atividade", icon: Activity },
};

export function ActivityTimeline({ entity, recordId, composer, tab, onTab }: { entity: CrmEntity; recordId: string; composer?: ReactNode; tab: string; onTab: (t: string) => void }) {
  const tenant = useActiveTenant();
  const load = useServerFn(getRecordTimeline);
  const q = useQuery({ queryKey: ["record-timeline", tenant.id, entity, recordId], queryFn: () => load({ data: { tenantId: tenant.id, entity, recordId } }) });
  const [term, setTerm] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const kinds = TABS.find((t) => t.key === tab)?.kinds;
  const items = useMemo(() => (q.data?.items ?? []).filter((i) => (!kinds || kinds.includes(i.kind)) && (!term || fold(`${i.title} ${i.body ?? ""} ${i.meta ?? ""}`).includes(fold(term)))), [q.data, kinds, term]);
  const months = useMemo(() => {
    const m = new Map<string, TimelineItem[]>();
    for (const i of items) { const k = new Date(i.at).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" }); m.set(k, [...(m.get(k) ?? []), i]); }
    return [...m.entries()];
  }, [items]);
  return (
    <div>
      <nav className="flex gap-5 overflow-x-auto border-b" aria-label="Tipos de atividade">
        {TABS.map((t) => <button key={t.key} type="button" onClick={() => onTab(t.key)} className={cn("-mb-px whitespace-nowrap border-b-2 px-0.5 pb-2.5 text-sm", tab === t.key ? "border-primary font-semibold" : "border-transparent text-muted-foreground hover:text-foreground")}>{t.label}</button>)}
      </nav>
      <div className="my-4 flex flex-wrap items-center justify-between gap-3">
        <label className="flex h-9 w-64 items-center gap-2 rounded-full border bg-background px-3"><input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Pesquisar atividades" aria-label="Pesquisar atividades" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /><Search className="h-4 w-4 text-muted-foreground" /></label>
        <button type="button" onClick={() => setCollapsed(!collapsed)} className="text-sm font-medium">{collapsed ? "Expandir tudo" : "Recolher tudo"}</button>
      </div>
      {composer}
      {q.isLoading ? <p className="text-sm text-muted-foreground">Carregando atividades…</p> : q.error ? <p role="alert" className="text-sm text-destructive">{(q.error as Error).message}</p> : !items.length ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Nenhuma atividade {tab === "all" ? "registrada" : "deste tipo"}.</p>
      ) : (
        <div className="space-y-5">
          {months.map(([month, list]) => (
            <section key={month}>
              <h3 className="mb-2 text-base capitalize">{month}</h3>
              <ol className="space-y-2">{list.map((i) => <TimelineCard key={i.id} item={i} collapsed={collapsed} />)}</ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function TimelineCard({ item, collapsed }: { item: TimelineItem; collapsed: boolean }) {
  const k = KIND[item.kind];
  const [open, setOpen] = useState(false);
  const long = (item.body?.length ?? 0) > 280;
  const when = new Date(item.at).toLocaleString("pt-BR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  return (
    <li className="rounded-lg border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="flex items-center gap-2 text-sm"><k.icon className="h-4 w-4 text-muted-foreground" /><span className="font-semibold">{k.label}</span>{item.kind !== "note" && <span className="text-muted-foreground">· {item.title}</span>}</p>
        <span className="text-xs text-muted-foreground">{when}</span>
      </div>
      {!collapsed && (
        <>
          {item.meta && <p className="mt-1.5 text-sm text-muted-foreground">{item.meta}</p>}
          {item.body && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{long && !open ? `${item.body.replaceAll("\\n", "\n").slice(0, 280)}…` : item.body.replaceAll("\\n", "\n")}</p>}
          {long && <button type="button" onClick={() => setOpen(!open)} className="mt-1 text-xs font-medium text-primary">{open ? "Mostrar menos" : "Mostrar mais"}</button>}
          {item.link && (item.link.to === "/conversas"
            ? <Link to="/conversas" search={{ c: item.link.id } as never} className="mt-2 inline-block text-xs font-medium text-primary hover:underline">Abrir conversa</Link>
            : <Link to={item.link.to as "/crm/oportunidades/$id"} params={{ id: item.link.id! }} className="mt-2 inline-block text-xs font-medium text-primary hover:underline">Abrir negócio</Link>)}
        </>
      )}
    </li>
  );
}

// ---------- associações ----------
export function AssociationCard({ title, count, onAdd, addLabel = "Adicionar", children, empty }: { title: string; count: number; onAdd?: () => void; addLabel?: string; children?: ReactNode; empty: string }) {
  return (
    <Card title={title} count={count} actions={onAdd && <button type="button" onClick={onAdd} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"><Plus className="h-3.5 w-3.5" />{addLabel}</button>}>
      {count ? <div className="space-y-2">{children}</div> : <p className="text-sm text-muted-foreground">{empty}</p>}
    </Card>
  );
}

export function AssociationItem({ to, id, title, lines }: { to: "/crm/leads/$id" | "/crm/empresa/$id" | "/crm/oportunidades/$id"; id: string; title: string; lines: (string | null | undefined)[] }) {
  return (
    <Link to={to} params={{ id }} className="block rounded-lg border p-3 text-sm hover:border-primary">
      <span className="font-semibold text-primary">{title}</span>
      {lines.filter(Boolean).map((l, i) => <span key={i} className="block text-xs text-muted-foreground">{l}</span>)}
    </Link>
  );
}

export { ChevronLeft, MoreHorizontal, ClipboardList };
