import { createFileRoute, Link } from "@tanstack/react-router";
import {PipelineManager,CaseAssociations} from '@/components/revenue/operations-management';
import {OperationsBoard} from '@/components/revenue/operations-board';
import { SelectOptionsEditor } from '@/components/revenue/select-options-editor';
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Plus, Settings2, Upload } from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { Page, PageHeading, Section, Badge } from "@/components/revenue/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorState, LoadingState } from "@/components/revenue/states";
import {
  getProcesses,
  listProcessCases,
  getProcessCase,
  processCommand,
  processLookup,
  uploadProcessDocument,
  openProcessDocument,
  complianceIntake,
  type Definition,
} from "@/lib/process.functions";
import {
  FIELD_LABELS,
  fieldApplies,
  missingRequirements,
  type ProcessField,
  type FieldType,
} from "@/lib/process-core";

export const Route = createFileRoute("/_authenticated/operacoes")({
  validateSearch: (s: Record<string, unknown>): { case?: string; deal?: string; configurar?: string; novoCampo?: "document" } => ({
    case: typeof s.case === "string" ? s.case : undefined,
    deal: typeof s.deal === "string" ? s.deal : undefined,
    // atalho: abre a configuração do processo (e, opcionalmente, o formulário de novo campo de Documento)
    configurar: typeof s.configurar === "string" ? s.configurar : undefined,
    novoCampo: s.novoCampo === "document" ? "document" : undefined,
  }),
  head: () => ({ meta: [{ title: "Compliance, Jurídico e Onboarding — Azify" }] }),
  component: Operations,
});
const selectClass = "h-9 w-full rounded-lg border bg-background px-2 text-sm";

function ComplianceInbox({definitionId,edit,onStart}:{definitionId:string;edit:boolean;onStart:(d:{id:string;title:string})=>void}){
 const tenant=useActiveTenant(),load=useServerFn(complianceIntake);const[page,setPage]=useState(0);
 const q=useQuery({queryKey:['process-intake',tenant.id,definitionId,page],queryFn:()=>load({data:{tenantId:tenant.id,definitionId,page}}),refetchOnWindowFocus:true,refetchInterval:60000});
 return <Section title="Entradas do CRM · Compliance"><p className="mb-4 text-xs text-muted-foreground">Negócios na etapa Compliance aparecem aqui automaticamente. Inicie a análise preenchendo os campos obrigatórios; empresa, contato e oportunidade são compartilhados com o CRM.</p>{q.isLoading?<LoadingState/>:q.error?<ErrorState message={(q.error as Error).message}/>:q.data?.rows.length?<div className="space-y-3">{q.data.rows.map(d=><div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"><div><Link to="/crm/oportunidades/$id" params={{id:d.id}} className="font-semibold text-primary">{d.title}</Link><p className="text-sm text-muted-foreground">{d.company?.name??'Empresa não informada'} · {d.contact?.name??'Contato não informado'}</p><p className="text-xs text-muted-foreground">{d.owner_name??'Responsável não informado'} · Aguardando início da análise</p></div>{edit&&<Button onClick={()=>onStart({id:d.id,title:d.title})}>Iniciar análise</Button>}</div>)}</div>:<p className="text-sm text-muted-foreground">Nenhuma nova entrada nesta página.</p>}{(page>0||q.data?.hasMore)&&<div className="mt-3 flex items-center gap-3"><Button variant="outline" disabled={!page} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span className="text-xs">Página {page+1}</span><Button variant="outline" disabled={!q.data?.hasMore} onClick={()=>setPage(p=>p+1)}>Próxima</Button></div>}</Section>;
}
type Config = Awaited<ReturnType<typeof getProcesses>>;
type Values = Record<string, import("@/integrations/supabase/types").Json>;
const priorityLabels: Record<string, string> = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
  urgente: "Urgente",
};
function useActions(definitionId: string) {
  const tenant = useActiveTenant();
  const fn = useServerFn(processCommand);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    run: async (action: string, input: Values) => {
      setBusy(true);
      try {
        const r = await fn({ data: { tenantId: tenant.id, definitionId, action, input } });
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["processes"] }),
          qc.invalidateQueries({ queryKey: ["process-cases"] }),
          qc.invalidateQueries({ queryKey: ["process-intake"] }),
          qc.invalidateQueries({ queryKey: ["process-case"] }),
          qc.invalidateQueries({ queryKey: ["deal"] }),
        ]);
        toast.success("Alteração salva");
        return r;
      } catch (e) {
        toast.error((e as Error).message);
        throw e;
      } finally {
        setBusy(false);
      }
    },
  };
}
function Operations() {
  const tenant = useActiveTenant();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const load = useServerFn(getProcesses);
  const q = useQuery({
    queryKey: ["processes", tenant.id],
    queryFn: () => load({ data: { tenantId: tenant.id } }),
  });
  const [kind, setKind] = useState(search.configurar ?? "");
  const [config, setConfig] = useState(!!search.configurar);
  // o atalho chega com a tela já aberta (vindo de um caso): reage à mudança da URL
  useEffect(() => { if (search.configurar) { setKind(search.configurar); setConfig(true); setCreate(false); } }, [search.configurar]);
  const [view,setView]=useState<'list'|'board'>('board');
  const [create, setCreate] = useState(false);
  const [intake, setIntake] = useState<{id:string;title:string}|null>(null);
  const [f, setF] = useState({ q: "", stage: "", owner: "", status: "open", page: 0 });
  const list = useServerFn(listProcessCases);
  const def = q.data?.definitions.find((d) => d.id === kind) ?? q.data?.definitions.find(d=>d.kind==="compliance") ?? q.data?.definitions[0];
  const rows = useQuery({
    queryKey: ["process-cases", tenant.id, def?.id, f, search.deal],
    enabled: !!def && !search.case,
    queryFn: () =>
      list({ data: { tenantId: tenant.id, definitionId: def!.id, ...f, dealId: search.deal } }),
  });
  if (q.isLoading) return <LoadingState />;
  if (q.error)
    return (
      <Page>
        <ErrorState message={(q.error as Error).message} />
      </Page>
    );
  const cfg = q.data!;
  const fields = cfg.fields.filter((x) => x.definition_id === def?.id);
  const grant = cfg.grants.find((g) => g.definition_id === def?.id && g.user_id === cfg.actor);
  const edit = cfg.manage || !!grant?.can_edit;
  if (search.case)
    return (
      <Page>
        <CaseDetail
          key={tenant.id + search.case}
          id={search.case}
          cfg={cfg}
          back={() => navigate({ search: { deal: search.deal, case: undefined } })}
        />
      </Page>
    );
  return (
    <Page>
      <PageHeading
        title="Operações"
        subtitle="Compliance, Jurídico e Onboarding conectados ao CRM."
        actions={
          <>
            {cfg.manage && def && (
              <Button variant="outline" onClick={() => setConfig(!config)}>
                <Settings2 className="mr-2 h-4 w-4" />
                Configurar processo
              </Button>
            )}
            {edit && def && (
              <Button
                onClick={() => {
                  setCreate(true);
                  setIntake(null);
                  setConfig(false);
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Novo caso
              </Button>
            )}
          </>
        }
      />
      {cfg.manage&&<PipelineManager tenantId={tenant.id} current={def} onSelect={setKind}/>}<div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Processos">
        {cfg.definitions.map((d) => (
          <Button
            key={d.id}
            role="tab"
            aria-selected={d.id === def?.id}
            variant={d.id === def?.id ? "default" : "outline"}
            onClick={() => {
              setKind(d.id);
              setCreate(false);
              setConfig(false);
              setF({ ...f, stage: "", page: 0 });
            }}
          >
            {d.label}
          </Button>
        ))}
      </div>
      {!def ? (
        <Section title="Nenhum processo disponível">
          <p className="text-sm text-muted-foreground">Solicite acesso ao administrador.</p>
        </Section>
      ) : config ? (
        <ProcessConfig key={def.id} def={def} fields={fields} cfg={cfg} startWith={search.configurar === def.id ? search.novoCampo : undefined} />
      ) : create ? (
        <CreateCase
          key={tenant.id + def.id}
          def={def}
          fields={fields}
          cfg={cfg}
          dealId={intake?.id??search.deal}
          initialTitle={intake?.title}
          onCancel={() => setCreate(false)}
          onCreated={(id) => navigate({ search: { case: id, deal: search.deal } })}
        />
      ) : (
        <>
          {def.kind==='compliance'&&<ComplianceInbox definitionId={def.id} edit={edit} onStart={d=>{setIntake(d);setCreate(true);}}/>}
          <div className="mb-4 grid gap-2 md:grid-cols-4">
            <Input
              aria-label="Buscar caso"
              placeholder="Buscar caso…"
              value={f.q}
              onChange={(e) => setF({ ...f, q: e.target.value, page: 0 })}
            />
            <select
              aria-label="Etapa"
              className={selectClass}
              value={f.stage}
              onChange={(e) => setF({ ...f, stage: e.target.value, page: 0 })}
            >
              <option value="">Todas as etapas</option>
              {def.stages.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Responsável"
              className={selectClass}
              value={f.owner}
              onChange={(e) => setF({ ...f, owner: e.target.value, page: 0 })}
            >
              <option value="">Todos os responsáveis</option>
              {cfg.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Situação"
              className={selectClass}
              value={f.status}
              onChange={(e) => setF({ ...f, status: e.target.value, page: 0 })}
            >
              <option value="">Todas as situações</option>
              <option value="open">Em andamento</option>
              <option value="approved">Aprovados</option>
              <option value="rejected">Negados</option>
              <option value="completed">Concluídos</option>
              <option value="cancelled">Cancelados</option>
            </select>
          </div>
          <Section title={def.label} actions={<Badge>{rows.data?.total ?? 0} casos</Badge>}>
            <div className="mb-4 flex gap-2"><Button variant={view==='board'?'default':'outline'} onClick={()=>setView('board')}>Kanban</Button><Button variant={view==='list'?'default':'outline'} onClick={()=>setView('list')}>Lista</Button></div>
            {view==="board"?<OperationsBoard stages={def.stages} definitionId={def.id} tenantId={tenant.id} filters={{q:f.q,owner:f.owner,status:f.status,dealId:search.deal,stage:f.stage}} editable={edit} onOpen={id=>navigate({search:{case:id,deal:search.deal}})}/> : rows.isLoading ? (
              <LoadingState />
            ) : rows.error ? (
              <ErrorState message={(rows.error as Error).message} />
            ) : !rows.data?.rows.length ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Nenhum caso encontrado com estes filtros.
              </p>
            ) : (
              <div className="overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th className="p-3">Caso</th>
                      <th>Etapa</th>
                      <th>Responsável</th>
                      <th>Prazo</th>
                      <th>Prioridade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.data.rows.map((c) => (
                      <tr key={c.id} className="border-t">
                        <td className="p-3">
                          <button
                            className="font-medium text-primary hover:underline"
                            onClick={() => navigate({ search: { case: c.id, deal: search.deal } })}
                          >
                            {c.title}
                          </button>
                        </td>
                        <td>
                          {def.stages.find((s) => s.key === c.stage_key)?.label ?? c.stage_key}
                        </td>
                        <td>
                          {cfg.members.find((m) => m.id === c.owner_id)?.name ?? "Não informado"}
                        </td>
                        <td>
                          {c.due_at
                            ? new Date(c.due_at + "T12:00").toLocaleDateString("pt-BR")
                            : "—"}
                        </td>
                        <td>
                          <Badge
                            tone={
                              c.priority === "urgente"
                                ? "red"
                                : c.priority === "alta"
                                  ? "orange"
                                  : "muted"
                            }
                          >
                            {priorityLabels[c.priority]}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {view==='list'&&<Pagination
              page={f.page}
              total={rows.data?.total ?? 0}
              onChange={(page) => setF({ ...f, page })}
            />}
          </Section>
        </>
      )}
    </Page>
  );
}
function Pagination({
  page,
  total,
  onChange,
}: {
  page: number;
  total: number;
  onChange: (n: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / 25));
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs text-muted-foreground">
      <span>
        {total
          ? `${page * 25 + 1}–${Math.min(total, (page + 1) * 25)} de ${total}`
          : "Nenhum registro"}{" "}
        · Página {page + 1} de {pages}
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" disabled={page <= 0} onClick={() => onChange(page - 1)}>
          Anterior
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={page + 1 >= pages}
          onClick={() => onChange(page + 1)}
        >
          Próxima
        </Button>
      </div>
    </div>
  );
}
function FieldInputs({
  fields,
  values,
  onChange,
  stage,
  creating = false,
  disabled = false,
}: {
  fields: ProcessField[];
  values: Values;
  onChange: (v: Values) => void;
  stage: string;
  creating?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {fields
        .filter((f) => !f.archived && f.type !== "document" && fieldApplies(f, values))
        .map((f) => {
          const required = creating ? f.required_create : f.required_stages.includes(stage);
          const value = values[f.key];
          const set = (v: import("@/integrations/supabase/types").Json) =>
            onChange({ ...values, [f.key]: v });
          return (
            <label
              key={f.id}
              className={
                f.type === "textarea" ? "grid gap-1 text-sm md:col-span-2" : "grid gap-1 text-sm"
              }
            >
              <span className="font-medium">
                {f.label}
                {required && <span className="ml-1 text-destructive">*</span>}
              </span>
              {f.type === "boolean" ? (
                <select
                  disabled={disabled}
                  required={creating && required}
                  className={selectClass}
                  value={typeof value === "boolean" ? String(value) : ""}
                  onChange={(e) => set(e.target.value === "" ? null : e.target.value === "true")}
                >
                  <option value="">Escolher…</option>
                  <option value="true">Sim</option>
                  <option value="false">Não</option>
                </select>
              ) : f.type === "select" || f.type === "multiselect" ? (
                <select
                  disabled={disabled}
                  required={creating && required}
                  multiple={f.type === "multiselect"}
                  className={
                    f.type === "multiselect"
                      ? "min-h-24 rounded-lg border bg-background p-2 text-sm"
                      : selectClass
                  }
                  value={
                    f.type === "multiselect"
                      ? Array.isArray(value)
                        ? (value as string[])
                        : []
                      : String(value ?? "")
                  }
                  onChange={(e) =>
                    set(
                      f.type === "multiselect"
                        ? Array.from(e.target.selectedOptions, (o) => o.value)
                        : e.target.value,
                    )
                  }
                >
                  {f.type === "select" && <option value="">Escolher…</option>}
                  {f.options.map((o) => (
                    <option key={o} value={o} disabled={!(f.form_options ?? f.options).includes(o) && !(Array.isArray(value) ? value.includes(o) : value === o)}>{f.option_labels?.[o] ?? o}</option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea
                  disabled={disabled}
                  required={creating && required}
                  maxLength={f.validation.maxLength ?? 10000}
                  className="min-h-24 rounded-lg border bg-background p-2"
                  value={String(value ?? "")}
                  onChange={(e) => set(e.target.value)}
                />
              ) : (
                <Input
                  disabled={disabled}
                  required={creating && required}
                  type={
                    f.type === "number" || f.type === "money"
                      ? "number"
                      : f.type === "date"
                        ? "date"
                        : f.type === "email"
                          ? "email"
                          : "text"
                  }
                  step={f.type === "money" ? "0.01" : f.type === "number" ? "any" : undefined}
                  min={f.type === "money" ? Math.max(0, f.validation.min ?? 0) : f.validation.min}
                  max={f.validation.max}
                  maxLength={f.validation.maxLength ?? 2000}
                  value={String(value ?? "")}
                  onChange={(e) =>
                    set(
                      f.type === "number" || f.type === "money"
                        ? e.target.value === ""
                          ? null
                          : Number(e.target.value)
                        : e.target.value,
                    )
                  }
                />
              )}
              <span className="text-[11px] text-muted-foreground">
                {required
                  ? creating
                    ? "Obrigatório para criar"
                    : "Obrigatório ao entrar nesta etapa"
                  : "Opcional"}
              </span>
            </label>
          );
        })}
    </div>
  );
}
function CreateCase({
  def,
  fields,
  cfg,
  onCancel,
  onCreated,
  dealId,
  initialTitle,
}: {
  def: Definition;
  fields: ProcessField[];
  cfg: Config;
  onCancel: () => void;
  onCreated: (id: string) => void;
  dealId?: string;
  initialTitle?:string;
}) {
  const tenant = useActiveTenant();
  const { busy, run } = useActions(def.id);
  const [key] = useState(() => crypto.randomUUID());
  const [values, setValues] = useState<Values>({});
  const [query, setQuery] = useState("");
  const [link, setLink] = useState<{
    company_id?: string;
    contact_id?: string;
    deal_id?: string;
    label: string;
  } | null>(dealId ? { deal_id: dealId, label: "Oportunidade vinculada" } : null);
  const lookup = useServerFn(processLookup);
  const q = useQuery({
    queryKey: ["process-lookup", tenant.id, query],
    enabled: query.trim().length >= 2,
    queryFn: () => lookup({ data: { tenantId: tenant.id, q: query } }),
  });
  return (
    <Section title={`Novo caso · ${def.label}`}>
      <form
        className="space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!link) {
            toast.error("Vincule uma empresa, lead ou oportunidade");
            return;
          }
          const missing = missingRequirements(fields, values, def.stages[0].key, [], [], true);
          if (missing.length) {
            toast.error("Preencha: " + missing.join(", "));
            return;
          }
          const f = Object.fromEntries(new FormData(e.currentTarget));
          try {
            const r = (await run("create", {
              request_key: key,
              title: String(f.title ?? ""),
              owner_id: String(f.owner_id ?? ""),
              due_at: String(f.due_at ?? ""),
              priority: String(f.priority ?? "media"),
              values,
              ...link,
            })) as { id: string };
            onCreated(r.id);
          } catch {
            /* toast handled */
          }
        }}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-1 text-sm">
            Título *<Input name="title" required maxLength={200} defaultValue={initialTitle??''}/>
          </label>
          <label className="grid gap-1 text-sm">
            Responsável
            <select className={selectClass} name="owner_id" defaultValue={cfg.actor}>
              {cfg.members
                .filter((m) => m.role !== "vendedor")
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Prazo
            <Input type="date" name="due_at" />
          </label>
          <label className="grid gap-1 text-sm">
            Prioridade
            <select name="priority" className={selectClass} defaultValue="media">
              {Object.entries(priorityLabels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="rounded-xl border p-4">
          <label className="grid gap-2 text-sm">
            Empresa, lead ou oportunidade *
            <Input
              placeholder="Digite pelo menos 2 caracteres…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {link && <p className="mt-2 text-sm font-medium text-primary">Vinculado: {link.label}</p>}
          {q.isFetching ? (
            <p className="mt-2 text-xs">Buscando…</p>
          ) : q.error ? (
            <ErrorState message={(q.error as Error).message} />
          ) : (
            query.length >= 2 && (
              <ul className="mt-2 max-h-48 overflow-auto text-sm">
                {q.data?.deals.map((d) => (
                  <li key={d.id}>
                    <button
                      type="button"
                      className="w-full rounded p-2 text-left hover:bg-muted"
                      onClick={() => {
                        setLink({
                          deal_id: d.id,
                          company_id: d.company_id ?? undefined,
                          contact_id: d.primary_contact_id ?? undefined,
                          label: d.title,
                        });
                        setQuery("");
                      }}
                    >
                      Oportunidade · {d.title}
                    </button>
                  </li>
                ))}
                {q.data?.companies.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="w-full rounded p-2 text-left hover:bg-muted"
                      onClick={() => {
                        setLink({ company_id: c.id, label: c.name });
                        setQuery("");
                      }}
                    >
                      Empresa · {c.name}
                    </button>
                  </li>
                ))}
                {q.data?.contacts.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="w-full rounded p-2 text-left hover:bg-muted"
                      onClick={() => {
                        setLink({
                          contact_id: c.id,
                          company_id: c.company_id ?? undefined,
                          label: c.name,
                        });
                        setQuery("");
                      }}
                    >
                      Lead · {c.name}
                    </button>
                  </li>
                ))}
              </ul>
            )
          )}
        </div>
        <FieldInputs
          fields={fields}
          values={values}
          onChange={setValues}
          stage={def.stages[0].key}
          creating
        />
        <p className="text-xs text-muted-foreground">
          Documentos podem ser anexados após criar o caso. As exigências de avanço são verificadas
          ao mudar de etapa.
        </p>
        <div className="flex gap-2">
          <Button disabled={busy} type="submit">
            Criar caso
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        </div>
      </form>
    </Section>
  );
}
function CaseDetail({ id, cfg, back }: { id: string; cfg: Config; back: () => void }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(getProcessCase);
  const [historyPage, setHistoryPage] = useState(0);
  const [activeTab, setActiveTab] = useState("dados");
  const q = useQuery({
    queryKey: ["process-case", tenant.id, id, historyPage],
    queryFn: () => fn({ data: { tenantId: tenant.id, id, historyPage } }),
  });
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState message={(q.error as Error).message} />;
  const r = q.data!;
  const def = cfg.definitions.find((d) => d.id === r.row.definition_id);
  if (!def) return <ErrorState message="Processo indisponível" />;
  return (
    <>
      <Button variant="ghost" className="mb-4" onClick={back}>
        <ArrowLeft className="mr-2 h-4 w-4" />
        Voltar aos processos
      </Button>
      <CaseEditor
        key={r.row.id + ":" + r.row.version}
        cfg={cfg}
        def={def}
        r={r}
        historyPage={historyPage}
        setHistoryPage={setHistoryPage}
        tab={activeTab}
        setTab={setActiveTab}
      />
    </>
  );
}
function CaseEditor({
  cfg,
  def,
  r,
  historyPage,
  setHistoryPage,
  tab,
  setTab,
}: {
  tab: string;
  setTab: (s: string) => void;
  cfg: Config;
  def: Definition;
  r: Awaited<ReturnType<typeof getProcessCase>>;
  historyPage: number;
  setHistoryPage: (n: number) => void;
}) {
  const tenant = useActiveTenant();
  const { busy, run } = useActions(def.id);
  const [c, setC] = useState(r.row);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskStage, setTaskStage] = useState("");
  const [note, setNote] = useState("");
  const [uploading, setUploading] = useState(false);
  const qc = useQueryClient();
  const upload = useServerFn(uploadProcessDocument);
  const download = useServerFn(openProcessDocument);
  const fields = cfg.fields.filter((f) => f.definition_id === def.id);
  const grant = cfg.grants.find((g) => g.definition_id === def.id && g.user_id === cfg.actor);
  const edit = cfg.manage || !!grant?.can_edit;
  const decide = cfg.manage || !!grant?.can_decide;
  const closed = r.row.status !== "open";
  const pending = missingRequirements(fields, c.values, c.stage_key, r.documents, r.tasks);
  const stageChanged = c.stage_key !== r.row.stage_key;
  const submit = async () => {
    if (stageChanged && pending.length) {
      toast.error("Pendências: " + pending.join(", "));
      return;
    }
    try {
      await run("save", {
        id: c.id,
        version: r.row.version,
        title: c.title,
        stage_key: c.stage_key,
        values: c.values,
        owner_id: c.owner_id,
        due_at: c.due_at,
        priority: c.priority,
      });
    } catch {}
  };
  return (
    <>
      <PageHeading
        title={r.row.title}
        subtitle={`${def.label} · ${def.stages.find((s) => s.key === r.row.stage_key)?.label ?? r.row.stage_key}`}
        actions={
          <Badge
            tone={
              r.row.status === "rejected" || r.row.status === "cancelled"
                ? "red"
                : closed
                  ? "green"
                  : "blue"
            }
          >
            {closed ? "Encerrado" : "Em andamento"}
          </Badge>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[240px_minmax(0,1fr)_270px]">
        <aside className="space-y-4">
          <Section title="Registro do processo">
            <p className="font-display text-lg font-bold">{r.row.title}</p>
            <p className="mt-1 text-xs text-muted-foreground">{def.label}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setTab("historico")}>
                Anotar
              </Button>
              <Button size="sm" variant="outline" onClick={() => setTab("tarefas")}>
                Tarefa
              </Button>
              <Button size="sm" variant="outline" onClick={() => setTab("documentos")}>
                Documento
              </Button>
            </div>
          </Section>
          <Section title="Etapa e responsabilidade">
            <div className="grid gap-3 text-sm">
              <label>
                Etapa
                <select
                  aria-label="Etapa do caso"
                  disabled={!edit}
                  className={selectClass}
                  value={c.stage_key}
                  onChange={(e) => setC({ ...c, stage_key: e.target.value })}
                >
                  {def.stages.map((s) => (
                    <option key={s.key} value={s.key} disabled={!!s.result && !decide}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Responsável
                <select
                  disabled={!edit || closed}
                  className={selectClass}
                  value={c.owner_id ?? ""}
                  onChange={(e) => setC({ ...c, owner_id: e.target.value || null })}
                >
                  <option value="">Não informado</option>
                  {cfg.members
                    .filter((m) => m.role !== "vendedor")
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Prazo
                <Input
                  disabled={!edit || closed}
                  type="date"
                  value={c.due_at ?? ""}
                  onChange={(e) => setC({ ...c, due_at: e.target.value || null })}
                />
              </label>
              <label>
                Prioridade
                <select
                  disabled={!edit || closed}
                  className={selectClass}
                  value={c.priority}
                  onChange={(e) => setC({ ...c, priority: e.target.value })}
                >
                  {Object.entries(priorityLabels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              {edit && (
                <Button disabled={busy || (closed && !stageChanged)} onClick={submit}>
                  {closed ? "Reabrir / alterar etapa" : "Salvar alterações"}
                </Button>
              )}
              <p className="text-[11px] text-muted-foreground">
                {closed
                  ? "Decisões preservadas. Somente um revisor pode reabrir."
                  : "Salvar rascunho é permitido. Avançar exige resolver as pendências da etapa de destino."}
              </p>
            </div>
          </Section>
        </aside>
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              ["dados", "Visão geral"],
              ["tarefas", "Tarefas"],
              ["documentos", "Documentos"],
              ["historico", "Atividades"],
            ].map(([k, v]) => (
              <Button key={k} variant={tab === k ? "default" : "outline"} onClick={() => setTab(k)}>
                {v}
              </Button>
            ))}
          </div>
          {pending.length > 0 && (
            <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
              <p className="font-semibold">
                Pendências para {def.stages.find((s) => s.key === c.stage_key)?.label}
              </p>
              <ul className="mt-2 list-disc pl-4">
                {pending.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          {tab === "dados" && (
            <Section title="Dados do processo">
              <label className="mb-4 grid gap-1 text-sm">
                Título
                <Input
                  disabled={!edit || closed}
                  value={c.title}
                  maxLength={200}
                  onChange={(e) => setC({ ...c, title: e.target.value })}
                />
              </label>
              {fields.some((f) => !f.archived && f.type !== "document") ? (
                <FieldInputs
                  fields={fields}
                  values={c.values}
                  stage={c.stage_key}
                  disabled={!edit || closed}
                  onChange={(values) => setC({ ...c, values })}
                />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nenhum campo adicional configurado. O administrador pode criar campos e exigências
                  para este processo.
                </p>
              )}
            </Section>
          )}
          {tab === "tarefas" && (
            <Section title="Tarefas compartilhadas">
              <ul className="space-y-3">
                {r.tasks.map((t) => (
                  <li key={t.id} className="flex items-start gap-3 rounded-lg border p-3">
                    <input
                      type="checkbox"
                      aria-label={`Concluir ${t.title}`}
                      disabled={!edit || closed || busy}
                      checked={t.done}
                      onChange={(e) =>
                        void run("task", { id: c.id, task_id: t.id, done: e.target.checked }).catch(
                          () => {},
                        )
                      }
                    />
                    <div className="text-sm">
                      <p className={t.done ? "line-through text-muted-foreground" : ""}>
                        {t.title}
                      </p>
                      {t.required_stages.length > 0 && (
                        <p className="text-xs text-muted-foreground">
                          Obrigatória em:{" "}
                          {t.required_stages
                            .map((k) => def.stages.find((s) => s.key === k)?.label ?? k)
                            .join(", ")}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {edit && !closed && (
                <form
                  className="mt-4 flex flex-wrap gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await run("task", {
                        id: c.id,
                        title: taskTitle,
                        required_stages: taskStage ? [taskStage] : [],
                      });
                      setTaskTitle("");
                    } catch {}
                  }}
                >
                  <Input
                    className="min-w-48 flex-1"
                    required
                    maxLength={300}
                    placeholder="Nova tarefa"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                  />
                  <select
                    aria-label="Etapa obrigatória da tarefa"
                    className={selectClass + " md:w-64"}
                    value={taskStage}
                    onChange={(e) => setTaskStage(e.target.value)}
                  >
                    <option value="">Sem bloqueio de etapa</option>
                    {def.stages.map((s) => (
                      <option key={s.key} value={s.key}>
                        Obrigatória: {s.label}
                      </option>
                    ))}
                  </select>
                  <Button disabled={busy}>Adicionar</Button>
                </form>
              )}
            </Section>
          )}
          {tab === "documentos" && (
            <Section title="Documentos e versões">
              <p className="mb-4 text-xs text-muted-foreground">
                Arquivos privados, até 10 MB. Cada envio preserva a versão anterior.
              </p>
              {fields
                .filter((f) => !f.archived && f.type === "document")
                .map((f) => (
                  <div key={f.id} className="mb-4 rounded-xl border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium">
                        {f.label}
                        {f.required_stages.includes(c.stage_key) ? " *" : ""}
                      </span>
                      {edit && !closed && (
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs">
                          <Upload className="h-3 w-3" />
                          {uploading ? "Enviando…" : "Anexar versão"}
                          <input
                            disabled={uploading}
                            className="sr-only"
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,.docx"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const data = new FormData();
                              data.set("tenantId", tenant.id);
                              data.set("caseId", c.id);
                              data.set("definitionId", def.id);
                              data.set("fieldId", f.id);
                              data.set("file", file);
                              setUploading(true);
                              try {
                                await upload({ data });
                                await qc.invalidateQueries({ queryKey: ["process-case"] });
                                toast.success("Documento anexado");
                              } catch (err) {
                                toast.error((err as Error).message);
                              } finally {
                                setUploading(false);
                              }
                            }}
                          />
                        </label>
                      )}
                    </div>
                    <ul className="mt-3 space-y-2">
                      {r.documents
                        .filter((d) => d.field_id === f.id)
                        .map((d, i) => (
                          <li
                            key={d.id}
                            className="flex items-center justify-between gap-3 text-xs"
                          >
                            <span>
                              {d.name} · {new Date(d.created_at).toLocaleString("pt-BR")}{" "}
                              {i === 0 && <Badge>Atual</Badge>}
                            </span>
                            <button
                              className="text-primary hover:underline"
                              onClick={async () => {
                                try {
                                  const x = await download({
                                    data: { tenantId: tenant.id, id: d.id },
                                  });
                                  window.location.assign(x.url);
                                } catch (err) {
                                  toast.error((err as Error).message);
                                }
                              }}
                            >
                              Baixar
                            </button>
                          </li>
                        ))}
                    </ul>
                    {!r.documents.some((d) => d.field_id === f.id) && (
                      <p className="mt-2 text-xs text-muted-foreground">Ainda não anexado.</p>
                    )}
                  </div>
                ))}
              {!fields.some((f) => !f.archived && f.type === "document") && (
                <p className="text-sm text-muted-foreground">
                  Crie um campo do tipo Documento na configuração do processo para habilitar anexos.{" "}
                  {cfg.manage ? (
                    <Link to="/operacoes" search={{ configurar: def.id, novoCampo: "document" }} className="font-medium text-primary hover:underline">
                      Criar campo de Documento agora
                    </Link>
                  ) : (
                    <span>Peça a um administrador ou gestor.</span>
                  )}
                </p>
              )}
            </Section>
          )}
          {tab === "historico" && (
            <>
              <Section title="Histórico e decisões">
                <ul className="space-y-4">
                  {r.events.map((ev) => (
                    <li key={ev.id} className="border-l-2 border-primary/20 pl-4 text-sm">
                      <p className="font-medium">{ev.description}</p>
                      {ev.kind === "stage_changed" && (
                        <p className="text-xs">
                          {def.stages.find((s) => s.key === ev.data.from)?.label ??
                            String(ev.data.from)}{" "}
                          →{" "}
                          {def.stages.find((s) => s.key === ev.data.to)?.label ??
                            String(ev.data.to)}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {cfg.members.find((m) => m.id === ev.actor_id)?.name ?? "Usuário"} ·{" "}
                        {new Date(ev.created_at).toLocaleString("pt-BR")}
                      </p>
                    </li>
                  ))}
                </ul>
                <Pagination page={historyPage} total={r.eventCount} onChange={setHistoryPage} />
              </Section>
              <Section
                title="Anotações internas recentes"
                subtitle="Exibindo até 100 anotações. O histórico de eventos permanece paginado."
              >
                <ul className="space-y-3">
                  {r.notes.map((n) => (
                    <li key={n.id} className="whitespace-pre-wrap rounded-lg border p-3 text-sm">
                      {n.body}
                      <span className="mt-2 block text-xs text-muted-foreground">
                        {cfg.members.find((m) => m.id === n.author_id)?.name ?? "Usuário"} ·{" "}
                        {new Date(n.created_at).toLocaleString("pt-BR")}
                      </span>
                    </li>
                  ))}
                </ul>
                {edit && (
                  <form
                    className="mt-4 space-y-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await run("note", { id: c.id, body: note });
                        setNote("");
                      } catch {}
                    }}
                  >
                    <textarea
                      required
                      maxLength={10000}
                      aria-label="Anotação interna"
                      className="min-h-24 w-full rounded-lg border bg-background p-3 text-sm"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Registrar contexto, decisão ou próximo passo…"
                    />
                    <Button disabled={busy}>Adicionar anotação</Button>
                  </form>
                )}
              </Section>
            </>
          )}
        </div>
        <aside className="space-y-4">
          <CaseAssociations tenantId={tenant.id} caseId={c.id} definitions={cfg.definitions} editable={edit} onOpen={id=>{window.location.assign("/operacoes?case="+id);}}/><Section title="Registros associados">
            <div className="space-y-3 text-sm">
              {r.company && (
                <div>
                  <p className="text-xs text-muted-foreground">Empresa</p>
                  <p className="font-medium">{r.company.name}</p>
                </div>
              )}
              {r.contact && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                    Contato principal
                  </p>
                  <Link
                    className="mt-1 block rounded-lg border border-primary/25 bg-accent/50 p-3 font-semibold text-primary hover:underline"
                    to="/crm/leads/$id"
                    params={{ id: r.contact.id }}
                  >
                    {r.contact.name}
                  </Link>
                </div>
              )}
              {r.deal && (
                <div>
                  <p className="text-xs text-muted-foreground">Oportunidade</p>
                  <Link
                    className="font-medium text-primary hover:underline"
                    to="/crm/oportunidades/$id"
                    params={{ id: r.deal.id }}
                  >
                    {r.deal.title}
                  </Link>
                </div>
              )}
            </div>
          </Section>
          <Section title="Resumo do processo">
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Tarefas concluídas</dt>
                <dd>
                  {r.tasks.filter((t) => t.done).length} de {r.tasks.length}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Documentos anexados</dt>
                <dd>{r.documents.length}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Pendências da etapa</dt>
                <dd>
                  <Badge tone={pending.length ? "orange" : "green"}>{pending.length}</Badge>
                </dd>
              </div>
            </dl>
            <p className="mt-4 border-t pt-3 text-[11px] text-muted-foreground">
              Última atualização: {new Date(r.row.updated_at).toLocaleString("pt-BR")}
            </p>
          </Section>
        </aside>
      </div>
    </>
  );
}
function ProcessConfig({
  def,
  fields,
  cfg,
  startWith,
}: {
  def: Definition;
  fields: ProcessField[];
  cfg: Config;
  startWith?: FieldType;
}) {
  const { run, busy } = useActions(def.id);
  const [editing, setEditing] = useState<ProcessField | null>(null);
  const [editingOptions, setEditingOptions] = useState<ProcessField | null>(null);
  const [formOpen, setFormOpen] = useState(!!startWith);
  const [stages, setStages] = useState(def.stages);
  const [newStage, setNewStage] = useState("");
  const [stagePosition, setStagePosition] = useState(0);
  useEffect(() => setStages(def.stages), [def.stages]);
  return (
    <div className="space-y-5">
      <Section
        title="Campos e obrigatoriedade"
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus className="mr-1 h-4 w-4" />
            Criar campo
          </Button>
        }
      >
        <p className="mb-4 text-xs text-muted-foreground">
          Campos são compartilhados por todos os casos deste processo. Arquivar preserva o histórico
          e os valores existentes.
        </p>
        <div className="space-y-2">
          {fields.map((f) => (
            <div
              key={f.id}
              className="flex items-center justify-between gap-2 rounded-lg border p-3"
            >
              <div className="text-sm">
                <p className="font-medium">
                  {f.label} {f.archived && <Badge>Arquivado</Badge>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {FIELD_LABELS[f.type]} ·{" "}
                  {f.required_create
                    ? "Obrigatório ao criar"
                    : f.required_stages.length
                      ? `Obrigatório em ${f.required_stages.length} etapa(s)`
                      : "Opcional"}
                </p>
              </div>
              <div className="flex gap-2">{["select", "multiselect"].includes(f.type) && <Button size="sm" variant="outline" onClick={() => setEditingOptions(f)}>Opções</Button>}<Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditing(f);
                  setFormOpen(true);
                }}
              >
                Editar
              </Button></div>
            </div>
          ))}
        </div>
        {editingOptions && <div className="mt-5 rounded-xl border bg-muted/20 p-4"><div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">Opções · {editingOptions.label}</h3><Button size="sm" variant="ghost" onClick={() => setEditingOptions(null)}>Fechar</Button></div><SelectOptionsEditor kind="process" fieldId={editingOptions.id} /></div>}
        {formOpen && (
          <FieldConfig
            key={editing?.id ?? "new"}
            def={def}
            fields={fields}
            field={editing}
            initialType={editing ? undefined : startWith}
            busy={busy}
            onCancel={() => setFormOpen(false)}
            onSave={async (f) => {
              try {
                await run("field", f as unknown as Values);
                setFormOpen(false);
              } catch {}
            }}
          />
        )}
      </Section>
      <Section title="Etapas do processo">
        <p className="mb-3 text-xs text-muted-foreground">
          Reordene e renomeie etapas. Etapas existentes e seus resultados são preservados para
          manter o histórico.
        </p>
        <div className="space-y-2">
          {stages.map((s, i) => (
            <div key={s.key} className="flex items-center gap-2">
              <Input
                aria-label={`Nome da etapa ${i + 1}`}
                value={s.label}
                maxLength={120}
                onChange={(e) =>
                  setStages(stages.map((v, j) => (i === j ? { ...v, label: e.target.value } : v)))
                }
              />
              {s.result && <Badge>Decisão</Badge>}
              <Button
                variant="outline"
                size="sm"
                disabled={i === 0}
                onClick={() => {
                  const n = [...stages];
                  [n[i - 1], n[i]] = [n[i], n[i - 1]];
                  setStages(n);
                }}
              >
                ↑
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={i === stages.length - 1}
                onClick={() => {
                  const n = [...stages];
                  [n[i + 1], n[i]] = [n[i], n[i + 1]];
                  setStages(n);
                }}
              >
                ↓
              </Button>
            </div>
          ))}
        </div>
        <div className="my-3 flex flex-wrap gap-2">
          <Input
            className="min-w-40 flex-1"
            placeholder="Nome de uma nova etapa"
            value={newStage}
            onChange={(e) => setNewStage(e.target.value)}
          />
          <select
            className={selectClass + " md:w-52"}
            value={stagePosition}
            onChange={(e) => setStagePosition(Number(e.target.value))}
          >
            {stages.map((s, i) => (
              <option key={s.key} value={i}>
                Antes de {s.label}
              </option>
            ))}
            <option value={stages.length}>No final</option>
          </select>
          <Button
            variant="outline"
            disabled={!newStage.trim() || stages.length >= 30}
            onClick={() => {
              const n = [...stages];
              n.splice(stagePosition, 0, {
                key: "etapa_" + crypto.randomUUID().slice(0, 8),
                label: newStage.trim(),
              });
              setStages(n);
              setNewStage("");
            }}
          >
            Adicionar etapa
          </Button>
        </div>
        <Button disabled={busy} onClick={() => void run("stages", { stages }).catch(() => {})}>
          Salvar etapas
        </Button>
      </Section>
      <Section title="Acesso por processo">
        <p className="mb-4 text-sm text-muted-foreground">
          Administradores e gestores gerenciam os processos. Vendedores permanecem restritos a
          Conversas. Revisores podem concluir e reabrir casos.
        </p>
        {cfg.members
          .filter((m) => !["admin", "gestor", "vendedor"].includes(m.role))
          .map((m) => (
            <GrantEditor
              key={m.id}
              name={m.name}
              userId={m.id}
              grant={cfg.grants.find((g) => g.user_id === m.id && g.definition_id === def.id)}
              busy={busy}
              save={(input) => run("grant", input)}
            />
          ))}
      </Section>
    </div>
  );
}
function GrantEditor({
  name,
  userId,
  grant,
  busy,
  save,
}: {
  name: string;
  userId: string;
  grant?: { can_edit: boolean; can_decide: boolean };
  busy: boolean;
  save: (v: Values) => Promise<unknown>;
}) {
  const [value, setValue] = useState(
    grant ? (grant.can_decide ? "decide" : grant.can_edit ? "edit" : "read") : "none",
  );
  return (
    <div className="mb-2 flex items-center gap-3 text-sm">
      <span className="flex-1">{name}</span>
      <select
        aria-label={`Permissão de ${name}`}
        className={selectClass + " max-w-48"}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      >
        <option value="none">Sem acesso</option>
        <option value="read">Consultar</option>
        <option value="edit">Editar</option>
        <option value="decide">Editar e decidir</option>
      </select>
      <Button
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={() =>
          void save({
            user_id: userId,
            enabled: value !== "none",
            can_edit: ["edit", "decide"].includes(value),
            can_decide: value === "decide",
          }).catch(() => {})
        }
      >
        Salvar
      </Button>
    </div>
  );
}
function FieldConfig({
  def,
  fields,
  field,
  initialType,
  busy,
  onCancel,
  onSave,
}: {
  def: Definition;
  fields: ProcessField[];
  field: ProcessField | null;
  initialType?: FieldType;
  busy: boolean;
  onCancel: () => void;
  onSave: (f: Partial<ProcessField>) => Promise<void>;
}) {
  const [f, setF] = useState<Partial<ProcessField>>(
    field ?? {
      key: initialType === "document" ? "documento" : "",
      label: initialType === "document" ? "Documento" : "",
      type: initialType ?? "text",
      options: [],
      required_create: false,
      required_stages: [],
      validation: {},
      position: fields.length,
      archived: false,
    },
  );
  const [options, setOptions] = useState(field?.options.join("\n") ?? "");
  const [whenKey, setWhenKey] = useState(field?.validation.when?.key ?? "");
  const [whenValue, setWhenValue] = useState(field?.validation.when?.equals ?? "");
  return (
    <form
      className="mt-5 space-y-4 rounded-xl border bg-muted/30 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        await onSave({
          ...f,
          options: ["select", "multiselect"].includes(f.type ?? "")
            ? [
                ...new Set(
                  (field ? field.options.join("\n") : options)
                    .split("\n")
                    .map((x) => x.trim())
                    .filter(Boolean),
                ),
              ]
            : [],
          validation: {
            ...f.validation,
            when: whenKey ? { key: whenKey, equals: whenValue } : undefined,
          },
        });
      }}
    >
      <h3 className="font-semibold">{field ? "Editar campo" : "Criar campo"}</h3>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Nome *
          <Input
            required
            maxLength={120}
            value={f.label}
            onChange={(e) =>
              setF({
                ...f,
                label: e.target.value,
                ...(!field
                  ? {
                      key: e.target.value
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "")
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "_")
                        .replace(/_$/, "")
                        .slice(0, 55),
                    }
                  : {}),
              })
            }
          />
        </label>
        <label className="grid gap-1 text-sm">
          Tipo
          <select
            disabled={!!field}
            className={selectClass}
            value={f.type}
            onChange={(e) =>
              setF({
                ...f,
                type: e.target.value as FieldType,
                required_create: e.target.value === "document" ? false : f.required_create,
              })
            }
          >
            {Object.entries(FIELD_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Chave única *
          <Input
            disabled={!!field}
            required
            pattern="[a-z][a-z0-9_]{1,63}"
            value={f.key}
            onChange={(e) => setF({ ...f, key: e.target.value })}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!f.archived}
            onChange={(e) => setF({ ...f, archived: e.target.checked })}
          />
          Arquivar campo
        </label>
      </div>
      {["select", "multiselect"].includes(f.type ?? "") && !field && (
        <label className="grid gap-1 text-sm">
          Opções, uma por linha *
          <textarea
            required
            className="min-h-28 rounded-lg border bg-background p-2"
            value={options}
            onChange={(e) => setOptions(e.target.value)}
          />
        </label>
      )}
      {["number", "money"].includes(f.type ?? "") && (
        <div className="grid grid-cols-2 gap-3">
          {(["min", "max"] as const).map((k) => (
            <label key={k} className="grid gap-1 text-sm">
              {k === "min" ? "Mínimo" : "Máximo"}
              <Input
                type="number"
                step="any"
                value={f.validation?.[k] ?? ""}
                onChange={(e) =>
                  setF({
                    ...f,
                    validation: {
                      ...f.validation,
                      [k]: e.target.value === "" ? undefined : Number(e.target.value),
                    },
                  })
                }
              />
            </label>
          ))}
        </div>
      )}
      <fieldset className="rounded-lg border p-3">
        <legend className="px-1 text-sm font-medium">Preenchimento obrigatório</legend>
        <label className="mb-2 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            disabled={f.type === "document"}
            checked={!!f.required_create}
            onChange={(e) => setF({ ...f, required_create: e.target.checked })}
          />
          Ao criar o caso
        </label>
        <p className="mb-2 text-xs text-muted-foreground">Para entrar nas etapas:</p>
        <div className="grid gap-2 md:grid-cols-2">
          {def.stages.map((s) => (
            <label key={s.key} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={f.required_stages?.includes(s.key) ?? false}
                onChange={(e) =>
                  setF({
                    ...f,
                    required_stages: e.target.checked
                      ? [...(f.required_stages ?? []), s.key]
                      : (f.required_stages ?? []).filter((k) => k !== s.key),
                  })
                }
              />
              {s.label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-2 rounded-lg border p-3 md:grid-cols-2">
        <legend className="px-1 text-sm font-medium">Condição opcional</legend>
        <label className="grid gap-1 text-xs">
          Exigir / mostrar quando
          <select
            className={selectClass}
            value={whenKey}
            onChange={(e) => setWhenKey(e.target.value)}
          >
            <option value="">Sempre</option>
            {fields
              .filter(
                (x) =>
                  x.id !== field?.id &&
                  !x.archived &&
                  ["text", "number", "money", "date", "email", "select", "boolean"].includes(
                    x.type,
                  ),
              )
              .map((x) => (
                <option key={x.id} value={x.key}>
                  {x.label}
                </option>
              ))}
          </select>
        </label>
        {whenKey && (
          <label className="grid gap-1 text-xs">
            For igual a
            <Input
              value={whenValue}
              required
              onChange={(e) => setWhenValue(e.target.value)}
              placeholder="Valor exato; booleanos: true / false"
            />
          </label>
        )}
      </fieldset>
      <div className="flex gap-2">
        <Button disabled={busy}>Salvar campo</Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
