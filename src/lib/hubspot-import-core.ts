// Regras puras do importador do HubSpot: mapeamento automático de colunas e leitura de associações.
import { NATIVE_PROPERTIES, fold, type CrmEntity } from "./crm-properties-core";

/** Destino de uma coluna: "native:<chave>", "prop:<id do campo>", "stage:<id da etapa>", "pipeline" ou "skip". */
export type Target = string;
export type FieldRef = { id: string; label: string; source_label: string | null; archived: boolean; internal_name?: string };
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

// O HubSpot muda alguns títulos entre exportações e a planilha de configuração.
const HEADER_ALIASES: Partial<Record<CrmEntity, Record<string, string>>> = {
  company: {
    "nome de dominio da empresa": "native:domain",
    "associated contact ids": `field:${ASSOC_KEYS.company.contactIds}`,
    "associated deal ids": `field:${ASSOC_KEYS.company.dealIds}`,
  },
  contact: {
    "associated company ids": `field:${ASSOC_KEYS.contact.companyIds}`,
    "associated company ids (primary)": `field:${ASSOC_KEYS.contact.companyIds}`,
  },
  deal: {
    "associated contact ids": `field:${ASSOC_KEYS.deal.contactIds}`,
    "associated company ids": `field:${ASSOC_KEYS.deal.companyId}`,
    "associated company ids (primary)": `field:${ASSOC_KEYS.deal.companyId}`,
  },
};

/** Sugestão conservadora: preservar o conteúdo bruto quando o tipo não é inequívoco. */
export function importPropertyType(header: string, samples: string[]) {
  const values = samples.map((v) => v.trim()).filter(Boolean);
  const h = fold(header);
  if (!values.length) return "text" as const;
  if (/\b(?:id|ids|codigo postal|cep|cnpj|cpf|telefone|whatsapp)\b/i.test(h)) return "text" as const;
  if (values.some((v) => v.length > 1000 || v.includes("\n"))) return "textarea" as const;
  if (values.every((v) => /^(?:true|false|sim|não|nao|yes|no)$/i.test(v))) return "boolean" as const;
  if (values.every((v) => /^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/.test(v))) return values.some((v) => v.length > 10) ? "datetime" as const : "date" as const;
  if (values.every((v) => /^-?(?:R\$\s*)?[\d.,]+$/.test(v))) {
    if (/\b(?:valor|setup|mrr|acv|ltv|receita|faturamento|tpv|preco|custo|capital|pipeline)\b/i.test(h)) return "currency" as const;
    return "number" as const;
  }
  if (values.every((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))) return "email" as const;
  if (values.every((v) => /^https?:\/\//i.test(v))) return "url" as const;
  return "text" as const;
}

export function isHubspotCalculated(header: string) {
  return /^(?:date entered|date exited|cumulative time|latest time|tempo |data que entrou|data que saiu|numero de |contagem |probabilidade |fonte de trafego |detalhamento da fonte|dados da fonte|atualizado por|criado por|data da ultima modificacao|hubspot weighted)/i.test(fold(header));
}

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
    if (!t) {
      // Quando o arquivo traz as duas listas, a empresa principal determina o vínculo.
      const hasPrimary = (entity === "contact" || entity === "deal") && n === "associated company ids" && headers.some((x) => fold(x) === "associated company ids (primary)");
      const alias = hasPrimary ? undefined : HEADER_ALIASES[entity]?.[n];
      if (alias?.startsWith("native:")) t = alias;
      else if (alias?.startsWith("field:")) {
        const f = fields.find((x) => !x.archived && x.internal_name === alias.slice(6));
        if (f) t = `prop:${f.id}`;
      }
    }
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
