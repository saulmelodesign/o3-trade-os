// Regras puras do importador do HubSpot: mapeamento automático de colunas e leitura de associações.
import { NATIVE_PROPERTIES, fold, type CrmEntity } from "./crm-properties-core";

/** Destino de uma coluna: "native:<chave>", "prop:<id do campo>", "stage:<id da etapa>", "pipeline" ou "skip". */
export type Target = string;
export type FieldRef = { id: string; label: string; source_label: string | null; archived: boolean };
export type StageRef = { id: string; name: string; pipeline?: string | null };

/** Propriedades da planilha que guardam IDs de associação do HubSpot (viram ligações reais). */
export const ASSOC_KEYS = {
  contact: { companyIds: "hs_associated_company_ids_primary", companyName: "hs_associated_company_primary", dealIds: "hs_associated_deal_ids", taskIds: "hs_associated_task_ids" },
  deal: { contactIds: "hs_associated_contact_ids", companyId: "hs_associated_company_id_primary", ticketIds: "hs_associated_ticket_ids" },
  company: { dealIds: "hs_deal_ids_primary", contactIds: "hs_contact_ids_primary", ticketIds: "hs_ticket_ids" },
} as const;
export const ASSOC_ID_KEYS = new Set<string>([
  ASSOC_KEYS.contact.companyIds, ASSOC_KEYS.contact.dealIds, ASSOC_KEYS.contact.taskIds,
  ASSOC_KEYS.deal.contactIds, ASSOC_KEYS.deal.companyId, ASSOC_KEYS.deal.ticketIds,
  ASSOC_KEYS.company.dealIds, ASSOC_KEYS.company.contactIds, ASSOC_KEYS.company.ticketIds,
]);

/** "Date entered "Compliance (Azify - Pipeline de vendas)"" → "Compliance". */
export function stageFromHeader(h: string) {
  return stageAndPipeline(h)?.stage ?? null;
}
/** Etapa e pipeline do cabeçalho "Date entered "Etapa (Pipeline)"". */
export function stageAndPipeline(h: string) {
  const m = h.match(/^(?:Date entered|Data que entrou em|Data de entrada em)\s+"?(.+?)(?:\s*\(([^)]*)\))?"?\s*$/i);
  return m ? { stage: m[1].trim(), pipeline: m[2]?.trim() ?? null } : null;
}

export function autoMap(entity: CrmEntity, headers: string[], fields: FieldRef[], stages: StageRef[]): Record<string, Target> {
  const out: Record<string, Target> = {};
  const taken = new Set<string>();
  const natives = NATIVE_PROPERTIES[entity];
  for (const h of headers) {
    const n = fold(h);
    if (!n) continue;
    let t: Target | null = null;
    const nat = natives.find((x) => x.hubspot && fold(x.hubspot) === n);
    if (nat) t = `native:${nat.key}`;
    if (!t) { const f = fields.find((x) => !x.archived && x.source_label && fold(x.source_label) === n) ?? fields.find((x) => !x.archived && fold(x.label) === n); if (f) t = `prop:${f.id}`; }
    if (!t && entity === "deal") {
      if (n === "pipeline") t = "pipeline";
      // Mesmo nome de etapa existe em vários pipelines: usa o pipeline indicado no cabeçalho.
      const sp = stageAndPipeline(h);
      if (sp) {
        const same = stages.filter((x) => fold(x.name) === fold(sp.stage));
        const s = sp.pipeline ? same.find((x) => x.pipeline && fold(x.pipeline) === fold(sp.pipeline!)) : same.length === 1 ? same[0] : undefined;
        if (s) t = `stage:${s.id}`;
      }
    }
    if (t && !taken.has(t)) { out[h] = t; taken.add(t); }
  }
  return out;
}

/** Lista de IDs do HubSpot numa célula ("1;2 ; 3" → ["1","2","3"]). */
export function splitIds(v: string | null | undefined) {
  return (v ?? "").split(/[;,]/).map((x) => x.trim()).filter((x) => /^\d+$/.test(x));
}

/** Nome do proprietário sem o sufixo de usuário desativado. */
export function ownerName(v: string) {
  return v.replace(/\s*\((?:Deactivated User|Usuário desativado)\)\s*$/i, "").trim();
}

/** Histórico de etapas a partir das datas "Date entered": em ordem, cada linha vindo da anterior. */
export function stageHistory(entries: { stageId: string; at: string }[], currentStageId: string, createdAt: string) {
  const sorted = [...entries].filter((e) => e.at).sort((a, b) => a.at.localeCompare(b.at));
  if (!sorted.some((e) => e.stageId === currentStageId)) sorted.push({ stageId: currentStageId, at: sorted.at(-1)?.at && sorted.at(-1)!.at > createdAt ? sorted.at(-1)!.at : createdAt });
  if (sorted.length && sorted[sorted.length - 1].stageId !== currentStageId) {
    const cur = sorted.findIndex((e) => e.stageId === currentStageId);
    const [row] = sorted.splice(cur, 1);
    sorted.push({ ...row, at: row.at < sorted[sorted.length - 1].at ? sorted[sorted.length - 1].at : row.at });
  }
  return sorted.map((e, i) => ({ to: e.stageId, from: i ? sorted[i - 1].stageId : null, at: e.at }));
}
