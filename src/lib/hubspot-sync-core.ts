// Regras puras da sincronização automática HubSpot → Azify OS: quais propriedades pedir à API,
// para onde cada uma vai e como os valores da API viram o texto que o importador já entende.
import type { CrmEntity } from "./crm-properties-core";
import { autoMap, type FieldRef, type StageRef, type Target } from "./hubspot-import-core";

export type HsProperty = {
  name: string;
  label: string;
  type: string;
  options?: { label: string; value: string }[];
};
export type HsStage = { id: string; label: string; pipeline: string };
export type SyncField = FieldRef & { internal_name: string };

export const SYNC_ENTITIES = ["company", "contact", "deal"] as const;
export type SyncEntity = (typeof SYNC_ENTITIES)[number];
export const HS_OBJECT: Record<SyncEntity, string> = {
  company: "companies",
  contact: "contacts",
  deal: "deals",
};

/** Colunas sintéticas (associações vindas da API de associações). */
export const ASSOC_COL = {
  dealContacts: "__assoc_contacts",
  dealCompany: "__assoc_company",
} as const;

/** Propriedades padrão do HubSpot (rótulo em inglês na API) → destino. "field:<nome interno>" é um campo do catálogo. */
const EXPLICIT: Record<SyncEntity, Record<string, string>> = {
  company: {
    hs_object_id: "native:hubspot_id",
    createdate: "native:created_at",
    name: "native:name",
    domain: "native:domain",
    city: "native:city",
    state: "native:state",
    numberofemployees: "native:employees",
    description: "native:description",
  },
  contact: {
    hs_object_id: "native:hubspot_id",
    createdate: "native:created_at",
    firstname: "native:name",
    lastname: "field:sobrenome",
    email: "native:email",
    phone: "native:phone",
    hs_whatsapp_phone_number: "native:whatsapp",
    jobtitle: "native:role",
    lifecyclestage: "native:lifecycle",
    hubspot_owner_id: "native:owner_id",
    hubspotscore: "native:score",
    hs_email_optout: "native:opted_out",
    associatedcompanyid: "field:hs_associated_company_ids_primary",
  },
  deal: {
    hs_object_id: "native:hubspot_id",
    createdate: "native:created_at",
    dealname: "native:title",
    dealstage: "native:stage_id",
    amount: "native:mrr_amount",
    closedate: "native:expected_close_at",
    hubspot_owner_id: "native:owner_id",
    pipeline: "pipeline",
    origem_do_lead_s: "native:source",
    motivo_de_perdido: "native:loss_reason",
    setup: "native:setup_amount",
    [ASSOC_COL.dealContacts]: "field:hs_associated_contact_ids",
    [ASSOC_COL.dealCompany]: "field:hs_associated_company_id_primary",
  },
};

/** Datas de entrada nas etapas: hs_v2_date_entered_<id da etapa>. */
export const dateEnteredProp = (stageId: string) => `hs_v2_date_entered_${stageId}`;

/**
 * Mapeamento por nome interno do HubSpot: as propriedades padrão pelo nome, as demais pelo rótulo
 * (o mesmo casamento do importador de planilhas). Devolve também a lista de propriedades a pedir.
 */
export function buildSyncMapping(
  entity: SyncEntity,
  props: HsProperty[],
  fields: SyncField[],
  stages: StageRef[],
  hsStages: HsStage[],
) {
  const mapping: Record<string, Target> = {};
  const used = new Set<string>();
  const byInternal = new Map(fields.filter((f) => !f.archived).map((f) => [f.internal_name, f.id]));
  for (const [name, t] of Object.entries(EXPLICIT[entity])) {
    const target = t.startsWith("field:")
      ? byInternal.get(t.slice(6))
        ? `prop:${byInternal.get(t.slice(6))}`
        : null
      : t;
    if (target && !used.has(target)) {
      mapping[name] = target;
      used.add(target);
    }
  }
  // Campos comerciais personalizados conservam o nome interno do HubSpot.
  // Esse identificador é mais estável que o rótulo, que pode mudar na conta.
  for (const p of props) {
    if (p.name in mapping) continue;
    const id = byInternal.get(p.name);
    const target = id ? `prop:${id}` : null;
    if (target && !used.has(target)) {
      mapping[p.name] = target;
      used.add(target);
    }
  }
  // Demais propriedades pelo rótulo, sem repetir destino já tomado.
  const rest = props.filter(
    (p) =>
      !(p.name in mapping) &&
      !p.name.startsWith("hs_v2_date_entered_") &&
      !p.name.startsWith("hs_date_entered_"),
  );
  const byLabel = autoMap(
    entity,
    rest.map((p) => p.label),
    fields,
    [],
  );
  for (const p of rest) {
    const t = byLabel[p.label];
    if (t && !used.has(t)) {
      mapping[p.name] = t;
      used.add(t);
    }
  }
  if (entity === "deal") {
    const have = new Set(props.map((p) => p.name));
    for (const s of hsStages) {
      const prop = dateEnteredProp(s.id);
      if (!have.has(prop)) continue;
      const ours = stages.find(
        (x) =>
          x.pipeline && norm(x.pipeline) === norm(s.pipeline) && norm(x.name) === norm(s.label),
      );
      if (ours && !used.has(`stage:${ours.id}`)) {
        mapping[prop] = `stage:${ours.id}`;
        used.add(`stage:${ours.id}`);
      }
    }
  }
  const request = Object.keys(mapping).filter((n) => !n.startsWith("__"));
  return { mapping, request };
}

const norm = (v: string) =>
  v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** "2026-03-04T15:20:00.000Z" → "2026-03-04 12:20:00" (hora de São Paulo, que o importador lê sem fuso). */
export function spDateTime(iso: string) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  const d = new Date(t - 3 * 3600_000);
  return d.toISOString().slice(0, 19).replace("T", " ");
}

/** Valor da API → texto da planilha: datas em SP, número com vírgula decimal, opções pelo rótulo. */
export function formatValue(p: HsProperty | undefined, raw: string | null | undefined) {
  const v = (raw ?? "").trim();
  if (!v || !p) return v;
  if (p.type === "datetime")
    return /^\d{4}-\d{2}-\d{2}T/.test(v)
      ? spDateTime(v)
      : /^\d{10,}$/.test(v)
        ? spDateTime(new Date(Number(v)).toISOString())
        : v;
  if (p.type === "date")
    return /^\d{10,}$/.test(v) ? new Date(Number(v)).toISOString().slice(0, 10) : v.slice(0, 10);
  if (p.type === "number") return /^-?\d+(\.\d+)?$/.test(v) ? v.replace(".", ",") : v;
  if (p.type === "enumeration" && p.options?.length) {
    return v
      .split(";")
      .map((x) => p.options!.find((o) => o.value === x)?.label ?? x)
      .join(";");
  }
  return v;
}

/** Registro da API → linha (nome interno → texto), com proprietário, etapa e pipeline pelo nome. */
export function toSyncRow(
  entity: SyncEntity,
  rec: { id: string; properties: Record<string, string | null> },
  props: Map<string, HsProperty>,
  extra: {
    owners: Map<string, string>;
    hsStages: HsStage[];
    pipelines: Map<string, string>;
    assoc?: { contacts: string[]; company?: string };
  },
) {
  const row: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec.properties)) {
    if (v === null || v === undefined || v === "") continue;
    if (k === "hubspot_owner_id") row[k] = extra.owners.get(v) ?? v;
    else if (entity === "deal" && k === "dealstage")
      row[k] = extra.hsStages.find((s) => s.id === v)?.label ?? v;
    else if (entity === "deal" && k === "pipeline") row[k] = extra.pipelines.get(v) ?? v;
    else row[k] = formatValue(props.get(k), v);
  }
  row.hs_object_id = rec.id;
  if (extra.assoc) {
    if (extra.assoc.contacts.length) row[ASSOC_COL.dealContacts] = extra.assoc.contacts.join(";");
    if (extra.assoc.company) row[ASSOC_COL.dealCompany] = extra.assoc.company;
  }
  return row;
}

export type SyncState = {
  enabled: boolean;
  actorId: string | null;
  phase: SyncEntity | "idle";
  after: string | null;
  /** Início da volta atual por entidade: na próxima volta busca o que mudou desde então. */
  since: Partial<Record<SyncEntity, string>>;
  phaseStartedAt: string | null;
  counts: Partial<Record<SyncEntity, { ok: number; err: number }>>;
  lastErrors: string[];
  lastRunAt: string | null;
  lastFullAt: string | null;
  lockedUntil: string | null;
  error: string | null;
};

export const EMPTY_STATE: SyncState = {
  enabled: false,
  actorId: null,
  phase: "idle",
  after: null,
  since: {},
  phaseStartedAt: null,
  counts: {},
  lastErrors: [],
  lastRunAt: null,
  lastFullAt: null,
  lockedUntil: null,
  error: null,
};

export function readState(settings: unknown): SyncState {
  const s = ((settings ?? {}) as Record<string, unknown>).hubspotSync as
    Partial<SyncState> | undefined;
  return { ...EMPTY_STATE, ...(s ?? {}) };
}

/** Próxima fase da volta: empresas → contatos → negócios → espera. */
export function nextPhase(p: SyncState["phase"]): SyncState["phase"] {
  return p === "company" ? "contact" : p === "contact" ? "deal" : p === "deal" ? "idle" : "company";
}

/** Uma volta nova começa quando a anterior terminou há pelo menos `everyMin` minutos. */
export function dueForRound(s: SyncState, now: Date, everyMin = 15) {
  if (!s.enabled || s.phase !== "idle") return false;
  return !s.lastFullAt || now.getTime() - Date.parse(s.lastFullAt) >= everyMin * 60_000;
}
