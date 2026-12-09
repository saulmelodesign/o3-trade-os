import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Bot, CheckCircle2, Download, FileSpreadsheet, Layers, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { forumBootstrap, forumExportData, forumOccurrences, importForum, runForumNow, saveForumSettings } from "@/lib/forum.functions";
import { forumStats, type OccLite } from "@/lib/forum-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { Page, PageHeading, StatGrid } from "@/components/revenue/page";
import { ErrorState, LoadingState } from "@/components/revenue/states";
import { BaseTab, EvidenceTab, ParamsTab, ReportTab, RunsTab, ThemesTab, type Occ, type Partner, type Run, type Theme } from "@/components/revenue/forum-panels";
import { downloadForumXlsx, importForumFile } from "@/components/revenue/forum-io";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const TABS = [
  { key: "base", label: "Base tratada" },
  { key: "evidencias", label: "Evidências" },
  { key: "temas", label: "Temas relevantes" },
  { key: "report", label: "Report executivo" },
  { key: "parametros", label: "Parâmetros" },
  { key: "sessoes", label: "Sessões da Gabi" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export const Route = createFileRoute("/_authenticated/forum")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => ({ tab: TABS.some((t) => t.key === s.tab) ? (s.tab as Tab) : undefined }),
  head: () => ({ meta: [{ title: "Fórum de Clientes — O3 Trade OS" }, { name: "description", content: "Inteligência dos grupos de suporte: evidências, base tratada, temas relevantes e report executivo." }] }),
  component: Forum,
});

function Forum() {
  const tenant = useActiveTenant();
  const qc = useQueryClient();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab: Tab = search.tab ?? "base";
  const boot = useServerFn(forumBootstrap), occFn = useServerFn(forumOccurrences), exp = useServerFn(forumExportData), run = useServerFn(runForumNow);
  const importer = useServerFn(importForum), saveSettings = useServerFn(saveForumSettings);
  const b = useQuery({ queryKey: ["forum-boot", tenant.id], queryFn: () => boot({ data: { tenantId: tenant.id } }), refetchInterval: (q) => (q.state.data?.sessionQueued ? 15000 : false) });
  const occ = useQuery({ queryKey: ["forum-occ", tenant.id], queryFn: () => occFn({ data: { tenantId: tenant.id } }), staleTime: 30000 });
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("forum") });

  if (b.isLoading) return <Page><LoadingState /></Page>;
  if (b.error) return <Page><ErrorState message={(b.error as Error).message} /></Page>;
  const d = b.data!;
  const rows = (occ.data ?? []) as unknown as Occ[];
  const st = forumStats(rows as unknown as OccLite[]);
  const lastRun = (d.runs as Run[]).find((r) => r.status === "concluido");
  const days = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

  const doExport = async () => {
    setBusy("export");
    try { const data = await exp({ data: { tenantId: tenant.id } }); await downloadForumXlsx(data as never); toast.success("Excel gerado"); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };
  const doImport = async (file: File) => {
    setBusy("import"); setProgress("Lendo a planilha…");
    try {
      const r = await importForumFile(file, tenant.id, d.settings, { importer: importer as never, saveSettings: saveSettings as never }, setProgress);
      toast.success(`Aprendizado da Gabi carregado: ${r.occurrences} ocorrências e ${r.evidence} evidências do histórico, ${r.partners} parceiros e ${r.themes} temas. As telas mostram só o que for registrado daqui em diante.`, { duration: 9000 });
      refresh();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); setProgress(null); if (fileRef.current) fileRef.current.value = ""; }
  };

  return (
    <Page>
      <PageHeading title="Fórum de Clientes"
        meta={<p className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground"><Bot className="h-3.5 w-3.5" />
          {d.sessionQueued ? "Sessão da Gabi na fila — começa em até 1 minuto." : lastRun ? `Última sessão da Gabi: ${new Date(lastRun.created_at).toLocaleString("pt-BR", { timeZone: d.timezone, dateStyle: "short", timeStyle: "short" })}` : "A Gabi ainda não rodou nenhuma sessão."}
          {d.settings.enabled && ` · automática a partir das ${String(d.settings.hour).padStart(2, "0")}h (${d.settings.weekdays.map((w) => days[w]).join(", ")})`}
        </p>}
        actions={<>
          {d.canManage && <>
            <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
            <Button variant="outline" disabled={!!busy} onClick={() => fileRef.current?.click()}>{busy === "import" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Importar aprendizado</Button>
          </>}
          <Button variant="outline" disabled={!!busy} onClick={doExport}>{busy === "export" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}Exportar Excel</Button>
          {d.canManage && <Button disabled={!!busy || d.sessionQueued} onClick={async () => { try { await run({ data: { tenantId: tenant.id } }); toast.success("Sessão na fila. A Gabi começa em até 1 minuto."); refresh(); } catch (e) { toast.error((e as Error).message); } }}><Bot className="h-4 w-4" />Rodar sessão agora</Button>}
        </>} />
      <StatGrid items={[
        { label: "Ocorrências na base", value: st.total.toLocaleString("pt-BR"), hint: `${d.partners.length} parceiros · ${d.evidenceCount.toLocaleString("pt-BR")} evidências`, icon: Layers },
        { label: "Sem conclusão", value: st.open.toLocaleString("pt-BR"), hint: "status diferente de Concluído", icon: FileSpreadsheet },
        { label: "Incidentes", value: st.incidents, hint: `${st.incidentsTotal} com paralisação total`, icon: AlertTriangle, tone: st.incidentsTotal ? "warn" : "default" },
        { label: "Validadas pela equipe", value: `${st.validated}/${st.total}`, hint: "validação humana", icon: CheckCircle2 },
      ]} />
      <div className="mb-4 flex flex-wrap gap-1 rounded-xl border bg-muted/40 p-1 text-[13px]" role="tablist">
        {TABS.map((t) => <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => navigate({ search: { tab: t.key } })} className={tab === t.key ? "rounded-lg bg-card px-3 py-1.5 font-semibold shadow-sm" : "rounded-lg px-3 py-1.5 text-muted-foreground hover:text-foreground"}>{t.label}</button>)}
      </div>
      {tab === "base" && <BaseTab rows={rows} loading={occ.isLoading} partners={d.partners as Partner[]} settings={d.settings} onChanged={refresh} />}
      {tab === "evidencias" && <EvidenceTab partners={d.partners as Partner[]} />}
      {tab === "temas" && <ThemesTab themes={d.themes as Theme[]} occurrences={rows} settings={d.settings} canManage={d.canManage} onChanged={refresh} />}
      {tab === "report" && <ReportTab reports={d.reports} onChanged={refresh} />}
      {tab === "parametros" && <ParamsTab settings={d.settings} partners={d.partners as Partner[]} groups={d.groups} canManage={d.canManage} learning={d.learning} onImport={() => fileRef.current?.click()} onChanged={refresh} />}
      {tab === "sessoes" && <RunsTab runs={d.runs as Run[]} />}
      <Dialog open={!!progress}>
        <DialogContent className="max-w-sm" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader><DialogTitle>Carregando o aprendizado</DialogTitle><DialogDescription className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />{progress}</DialogDescription></DialogHeader>
        </DialogContent>
      </Dialog>
    </Page>
  );
}
