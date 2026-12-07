// Excel do Fórum de Clientes no navegador: exportar (todas as abas) e importar a planilha modelo.
import { readWorkbook } from "@/lib/sheet-reader";
import { buildXlsx } from "@/lib/sheet-writer";
import { buildForumSheets, parseForumWorkbook, type ExportData } from "@/lib/forum-sheets";
import type { ForumSettings } from "@/lib/forum-core";

export async function downloadForumXlsx(data: ExportData) {
  const bytes = await buildXlsx(buildForumSheets(data));
  const blob = new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Forum_de_Clientes_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

type Importer = (args: { data: { tenantId: string; kind: "partners" | "occurrences" | "evidence" | "themes"; rows: Record<string, unknown>[] } }) => Promise<{ imported: number }>;
type SettingsSaver = (args: { data: { tenantId: string; forum: Record<string, unknown> } }) => Promise<unknown>;

/** Lê a planilha, grava parâmetros, parceiros, base tratada, evidências e temas em lotes. */
export async function importForumFile(file: File, tenantId: string, current: ForumSettings, fns: { importer: Importer; saveSettings: SettingsSaver }, progress: (msg: string) => void) {
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw new Error("Envie a planilha em .xlsx");
  progress("Lendo a planilha…");
  const parsed = parseForumWorkbook(await readWorkbook(new Uint8Array(await file.arrayBuffer())));
  if (!parsed.occurrences.length && !parsed.evidence.length) throw new Error(parsed.warnings.join(" · ") || "Nenhuma ocorrência ou evidência encontrada");
  if (Object.keys(parsed.lists).length) {
    progress("Gravando parâmetros…");
    await fns.saveSettings({ data: { tenantId, forum: { ...current, lists: { ...current.lists, ...parsed.lists } } } });
  }
  const send = async (kind: "partners" | "occurrences" | "evidence" | "themes", rows: Record<string, unknown>[], size: number, label: string) => {
    let done = 0;
    for (let i = 0; i < rows.length; i += size) {
      const r = await fns.importer({ data: { tenantId, kind, rows: rows.slice(i, i + size) } });
      done += r.imported;
      progress(`${label}: ${done} de ${rows.length}`);
    }
    return done;
  };
  const partners = await send("partners", parsed.partners, 100, "Parceiros");
  const occurrences = await send("occurrences", parsed.occurrences as unknown as Record<string, unknown>[], 150, "Histórico de ocorrências");
  const evidence = await send("evidence", parsed.evidence, 300, "Histórico de evidências");
  const themes = await send("themes", parsed.themes, 50, "Temas relevantes");
  return { partners, occurrences, evidence, themes, review: parsed.occurrences.filter((o) => o.record.needs_review).length, warnings: parsed.warnings };
}
