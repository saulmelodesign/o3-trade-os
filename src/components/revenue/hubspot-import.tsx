import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { importContext, importHubspotRows, prepareHubspotColumns, type ImportResult } from "@/lib/hubspot-import.functions";
import { autoMap, ownerName } from "@/lib/hubspot-import-core";
import { ENTITY_LABEL, NATIVE_PROPERTIES, fold, type CrmEntity } from "@/lib/crm-properties-core";
import { readSheetFile, type Sheet } from "@/lib/sheet-reader";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Configurações → Importar do HubSpot: arquivo → colunas → proprietários → teste → importação.

const BATCH = 40;

export function HubspotImport() {
  const tenant = useActiveTenant();
  const qc = useQueryClient();
  const [entity, setEntity] = useState<CrmEntity>("company");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [owners, setOwners] = useState<Record<string, string>>({});
  const [showEmpty, setShowEmpty] = useState(false);
  const [running, setRunning] = useState<null | { dry: boolean; done: number }>(null);
  const [results, setResults] = useState<{ dry: boolean; list: ImportResult[] } | null>(null);
  const ctxFn = useServerFn(importContext);
  const run = useServerFn(importHubspotRows);
  const prepare = useServerFn(prepareHubspotColumns);
  const ctx = useQuery({ queryKey: ["hubspot-import-ctx", tenant.id, entity], queryFn: () => ctxFn({ data: { tenantId: tenant.id, entity } }) });
  const canEdit = tenant.role === "admin" || tenant.role === "gestor";

  const fill = useMemo(() => (sheet ? sheet.headers.map((_, i) => sheet.rows.filter((r) => (r[i] ?? "").trim()).length) : []), [sheet]);
  const targets = useMemo(() => {
    const list: { value: string; label: string; group: string }[] = NATIVE_PROPERTIES[entity].filter((n) => !["created_at"].includes(n.key) || true).map((n) => ({ value: `native:${n.key}`, label: n.label, group: "Campos do sistema" }));
    for (const f of ctx.data?.fields ?? []) if (!f.archived) list.push({ value: `prop:${f.id}`, label: f.label, group: "Propriedades" });
    if (entity === "deal") {
      list.push({ value: "pipeline", label: "Pipeline", group: "Pipeline" });
      for (const s of ctx.data?.stages ?? []) list.push({ value: `stage:${s.id}`, label: `Data de entrada em ${s.name} (${s.pipeline ?? "pipeline"})`, group: "Datas das etapas" });
    }
    return list;
  }, [ctx.data, entity]);

  async function onFile(file: File) {
    try {
      const s = await readSheetFile(file);
      if (!s.rows.length) throw new Error("A planilha está vazia");
      // Exportações reais podem repetir o mesmo nome de coluna. O mapa usa o cabeçalho como chave.
      const seen = new Map<string, number>();
      s.headers = s.headers.map((h, i) => {
        if (!h) return `Coluna ${i + 1}`;
        const n = (seen.get(h) ?? 0) + 1;
        seen.set(h, n);
        return n === 1 ? h : `${h} [coluna ${i + 1}]`;
      });
      setSheet(s);
      setResults(null);
      const m = autoMap(entity, s.headers, ctx.data?.fields ?? [], ctx.data?.stages ?? []);
      setMapping(m);
      const ownerCol = Object.entries(m).find(([, t]) => t === "native:owner_id")?.[0];
      const idx = ownerCol ? s.headers.indexOf(ownerCol) : -1;
      const names = idx >= 0 ? [...new Set(s.rows.map((r) => (r[idx] ?? "").trim()).filter(Boolean))] : [];
      setOwners(Object.fromEntries(names.map((nm) => [nm, ctx.data?.users.find((u) => fold(u.name) === fold(ownerName(nm)))?.id ?? ""])));
      toast.success(`${s.rows.length} linhas e ${s.headers.length} colunas lidas; ${Object.keys(m).length} colunas mapeadas`);
    } catch (e) { toast.error((e as Error).message); }
  }

  async function addMissingFields() {
    if (!sheet) return;
    const columns = sheet.headers.map((header, i) => ({ header, i })).filter(({ header, i }) => fill[i] > 0 && !mapping[header]).map(({ header, i }) => {
      const values = sheet.rows.map((row) => row[i] ?? "").filter((v) => v.trim());
      return { header, samples: [...values.slice(0, 11), [...values].sort((a, b) => b.length - a.length)[0] ?? ""] };
    });
    if (!columns.length) return;
    setRunning({ dry: true, done: 0 });
    try {
      const result = await prepare({ data: { tenantId: tenant.id, entity, columns } });
      const refreshed = await ctx.refetch();
      if (refreshed.data) setMapping(autoMap(entity, sheet.headers, refreshed.data.fields, refreshed.data.stages));
      toast.success(`${result.created} propriedades criadas; confira os tipos antes de importar`);
    } catch (e) { toast.error((e as Error).message); }
    finally { setRunning(null); }
  }

  async function start(dry: boolean) {
    if (!sheet) return;
    if (!Object.values(mapping).includes("native:hubspot_id")) { toast.error("Associe a coluna ID do registro antes de importar"); return; }
    if (unmappedCount) { toast.error(`Ainda há ${unmappedCount} colunas preenchidas sem destino. Crie ou associe os campos antes de importar.`); return; }
    const rows = sheet.rows.map((r) => Object.fromEntries(Object.keys(mapping).map((h) => [h, r[sheet.headers.indexOf(h)] ?? ""])));
    const list: ImportResult[] = [];
    setRunning({ dry, done: 0 });
    try {
      for (let i = 0; i < rows.length; i += BATCH) {
        const r = await run({ data: { tenantId: tenant.id, entity, rows: rows.slice(i, i + BATCH), mapping, ownerMap: owners, dryRun: dry, start: i } });
        list.push(...r.results);
        setRunning({ dry, done: Math.min(rows.length, i + BATCH) });
      }
      setResults({ dry, list });
      if (!dry) { toast.success("Importação concluída"); void qc.invalidateQueries(); }
    } catch (e) { toast.error((e as Error).message); setResults({ dry, list }); }
    finally { setRunning(null); }
  }

  if (!canEdit) return <section className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground lg:col-span-2">Somente administradores e gestores importam dados.</section>;
  const cols = sheet ? sheet.headers.map((h, i) => ({ h, i, n: fill[i] })).filter((c) => c.h && (showEmpty || c.n > 0)) : [];
  const mapped = Object.keys(mapping).length;
  const filledCount = fill.filter((n) => n > 0).length;
  const unmappedCount = sheet ? sheet.headers.filter((h, i) => fill[i] > 0 && !mapping[h]).length : 0;
  const ownerMapped = Object.values(mapping).includes("native:owner_id");
  const idMapped = Object.values(mapping).includes("native:hubspot_id");
  const counts = results ? { criar: results.list.filter((r) => r.action === "criar").length, atualizar: results.list.filter((r) => r.action === "atualizar").length, erro: results.list.filter((r) => r.action === "erro").length } : null;
  const warnGroups = results ? [...results.list.flatMap((r) => r.warnings.map((w) => w.replace(/\d{6,}/g, "#").replace(/"[^"]*"/g, (m) => (m.length > 40 ? '"…"' : m))))].reduce((m, w) => m.set(w, (m.get(w) ?? 0) + 1), new Map<string, number>()) : null;
  return (
    <section className="space-y-5 rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
      <div>
        <h2 className="font-semibold">Importar do HubSpot</h2>
        <p className="text-xs text-muted-foreground">Use a exportação do HubSpot (.xlsx ou .csv). Importe na ordem Empresas → Contatos → Negócios; ligações que apontam para registros ainda não importados entram sozinhas depois. Reimportar o mesmo arquivo atualiza pelo ID do registro.</p>
      </div>
      <ol className="space-y-5">
        <li className="space-y-2">
          <p className="text-sm font-medium">1. O que você vai importar</p>
          <div className="flex flex-wrap gap-2">{(["company", "contact", "deal"] as CrmEntity[]).map((e) => <button key={e} type="button" onClick={() => { setEntity(e); setSheet(null); setResults(null); setMapping({}); }} className={cn("rounded-lg border px-4 py-2 text-sm", entity === e ? "border-primary bg-primary/10 font-semibold text-primary" : "hover:border-primary/40")}>{ENTITY_LABEL[e].many}</button>)}</div>
        </li>
        <li className="space-y-2">
          <p className="text-sm font-medium">2. Arquivo</p>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed p-4 text-sm hover:border-primary">
            <Upload className="h-5 w-5 text-muted-foreground" />
            <span>{sheet ? `${sheet.name}: ${sheet.rows.length} linhas, ${sheet.headers.length} colunas` : "Escolher exportação do HubSpot (.xlsx ou .csv)"}</span>
            <input type="file" accept=".xlsx,.csv" className="sr-only" disabled={ctx.isLoading} onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
          </label>
          {ctx.error && <p role="alert" className="text-sm text-destructive">{(ctx.error as Error).message}</p>}
        </li>
        {sheet && (
          <li className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">3. Colunas → propriedades <span className="font-normal text-muted-foreground">({filledCount - unmappedCount} de {filledCount} colunas preenchidas mapeadas; {unmappedCount} sem destino)</span></p>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={showEmpty} onChange={(e) => setShowEmpty(e.target.checked)} /> Mostrar colunas vazias</label>
            </div>
            {unmappedCount > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              <span>{unmappedCount} colunas preenchidas ainda não têm destino. Crie propriedades adicionais para preservar esses dados e depois confira os tipos em Configurações → Propriedades.</span>
              <Button type="button" variant="outline" disabled={!!running} onClick={() => void addMissingFields()}>Criar campos faltantes</Button>
            </div>}
            {!idMapped && <p role="alert" className="text-sm text-destructive">Associe “ID do registro” ao campo do sistema antes de importar. É esse ID que evita duplicatas e mantém os vínculos.</p>}
            <div className="max-h-[28rem] overflow-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-3 py-2">Coluna no arquivo</th><th className="px-3 py-2">Preenchidas</th><th className="px-3 py-2">Exemplo</th><th className="px-3 py-2">Importar como</th></tr></thead>
                <tbody>
                  {cols.map(({ h, i, n }) => {
                    const ex = sheet.rows.find((r) => (r[i] ?? "").trim())?.[i] ?? "";
                    return (
                      <tr key={`${h}-${i}`} className={cn("border-t", mapping[h] && "bg-primary/5")}>
                        <td className="max-w-72 px-3 py-1.5 align-top"><span className="line-clamp-2 break-words">{h}</span></td>
                        <td className="px-3 py-1.5 align-top text-muted-foreground">{n}</td>
                        <td className="max-w-56 px-3 py-1.5 align-top text-xs text-muted-foreground"><span className="line-clamp-2 break-words">{ex}</span></td>
                        <td className="px-3 py-1.5 align-top">
                          <select aria-label={`Destino de ${h}`} value={mapping[h] ?? ""} onChange={(e) => { const v = e.target.value; const next = { ...mapping }; for (const [k, t] of Object.entries(next)) if (t === v && k !== h) delete next[k]; if (v) next[h] = v; else delete next[h]; setMapping(next); }} className="h-8 w-64 rounded border bg-background px-2 text-xs">
                            <option value="">Não importar</option>
                            {["Campos do sistema", "Propriedades", "Pipeline", "Datas das etapas"].map((g) => { const items = targets.filter((x) => x.group === g); return items.length ? <optgroup key={g} label={g}>{items.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</optgroup> : null; })}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </li>
        )}
        {sheet && ownerMapped && (
          <li className="space-y-2">
            <p className="text-sm font-medium">4. Proprietários do HubSpot → usuários do Azify OS</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.keys(owners).map((nm) => (
                <label key={nm} className="flex items-center justify-between gap-2 rounded-lg border p-2 text-sm">
                  <span className={cn("truncate", /deactivated/i.test(nm) && "text-muted-foreground")}>{nm}</span>
                  <select value={owners[nm]} onChange={(e) => setOwners({ ...owners, [nm]: e.target.value })} className="h-8 w-48 rounded border bg-background px-2 text-xs"><option value="">Sem proprietário</option>{ctx.data?.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
                </label>
              ))}
            </div>
          </li>
        )}
        {sheet && (
          <li className="space-y-3">
            <p className="text-sm font-medium">{ownerMapped ? "5" : "4"}. Testar e importar</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" disabled={!!running || !mapped || !idMapped || !!unmappedCount} onClick={() => void start(true)}>Testar sem gravar</Button>
              <Button disabled={!!running || !mapped || !idMapped || !!unmappedCount} onClick={() => { if (window.confirm(`Importar ${sheet.rows.length} ${ENTITY_LABEL[entity].many.toLowerCase()}? Registros com o mesmo ID do HubSpot são atualizados.`)) void start(false); }}>Importar {sheet.rows.length} registros</Button>
              {running && <span className="text-sm text-muted-foreground">{running.dry ? "Testando" : "Importando"}… {running.done}/{sheet.rows.length}</span>}
            </div>
            {running && <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${(running.done / sheet.rows.length) * 100}%` }} /></div>}
            {results && counts && (
              <div className="space-y-3 rounded-lg border p-4">
                <p className="text-sm font-semibold">{results.dry ? "Resultado do teste (nada foi gravado)" : "Resultado da importação"}</p>
                <div className="flex flex-wrap gap-3 text-sm">
                  <span className="rounded-md bg-success/10 px-2 py-1 text-success">{counts.criar} {results.dry ? "a criar" : "criados"}</span>
                  <span className="rounded-md bg-primary/10 px-2 py-1 text-primary">{counts.atualizar} {results.dry ? "a atualizar" : "atualizados"}</span>
                  <span className={cn("rounded-md px-2 py-1", counts.erro ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground")}>{counts.erro} com erro</span>
                </div>
                {counts.erro > 0 && (
                  <details open><summary className="cursor-pointer text-sm font-medium">Linhas com erro</summary>
                    <ul className="mt-2 max-h-56 space-y-1 overflow-auto text-xs">{results.list.filter((r) => r.action === "erro").slice(0, 300).map((r) => <li key={r.index}>Linha {r.index + 2}: {r.error}</li>)}</ul>
                  </details>
                )}
                {warnGroups && warnGroups.size > 0 && (
                  <details><summary className="cursor-pointer text-sm font-medium">Avisos ({[...warnGroups.values()].reduce((a, b) => a + b, 0)})</summary>
                    <ul className="mt-2 max-h-56 space-y-1 overflow-auto text-xs">{[...warnGroups.entries()].sort((a, b) => b[1] - a[1]).slice(0, 200).map(([w, n]) => <li key={w}>{n}× {w}</li>)}</ul>
                  </details>
                )}
              </div>
            )}
          </li>
        )}
      </ol>
    </section>
  );
}
