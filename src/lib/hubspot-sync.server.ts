// Sincronização automática HubSpot → Azify OS (só servidor). Roda em fatias pelo revenue-worker:
// cada volta passa empresas → contatos → negócios, buscando o que mudou desde a volta anterior
// (a primeira volta traz o histórico inteiro). Grava pelo mesmo motor do importador de planilhas.
// Token: segredo HUBSPOT_PRIVATE_APP_TOKEN (app privado do HubSpot, só leitura do CRM).
import type { SupabaseClient } from "@supabase/supabase-js";
import { importRow, loadImportCtx, prefetchHubspot } from "./hubspot-import.server";
import { fold } from "./crm-properties-core";
import { ownerName } from "./hubspot-import-core";
import {
  buildSyncMapping,
  dueForRound,
  HS_OBJECT,
  nextPhase,
  readState,
  toSyncRow,
  type HsProperty,
  type HsStage,
  type SyncEntity,
  type SyncField,
  type SyncState,
} from "./hubspot-sync-core";

const API = "https://api.hubapi.com";
const PAGE = 50;
const LOCK_MS = 55_000;

export const hubspotToken = () => process.env.HUBSPOT_PRIVATE_APP_TOKEN?.trim() || null;

async function hs<T>(path: string, init?: RequestInit): Promise<T> {
  const token = hubspotToken();
  if (!token) throw new Error("Segredo HUBSPOT_PRIVATE_APP_TOKEN não configurado");
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`${API}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
    if (r.status === 429 && attempt < 3) {
      await new Promise((ok) => setTimeout(ok, 1500 * (attempt + 1)));
      continue;
    }
    if (!r.ok) {
      const body = await r.text().catch(() => "");
      throw new Error(
        r.status === 401
          ? "Token do HubSpot recusado (401): confira o app privado"
          : r.status === 403
            ? "Token do HubSpot sem permissão (403): faltam escopos de leitura do CRM"
            : `HubSpot ${r.status}: ${body.slice(0, 200)}`,
      );
    }
    return (await r.json()) as T;
  }
}

/** Teste de conexão: lê um contato e os proprietários. */
export async function testHubspotToken() {
  await hs("/crm/v3/objects/contacts?limit=1");
  const o = await hs<{ results: unknown[] }>("/crm/v3/owners?limit=100");
  return { owners: o.results.length };
}

async function loadState(db: SupabaseClient, t: string) {
  const r = await db.from("tenants").select("settings").eq("id", t).single();
  if (r.error) throw new Error(r.error.message);
  return readState(r.data?.settings);
}

/** Grava só a chave hubspotSync, relendo as configurações na hora (não apaga outras chaves). */
export async function saveState(db: SupabaseClient, t: string, patch: Partial<SyncState>) {
  const merged = await db.rpc("merge_hubspot_sync_state", { _tenant: t, _patch: patch });
  if (!merged.error) return readState({ hubspotSync: merged.data });
  if (!["PGRST202", "42883"].includes(merged.error.code)) throw new Error(merged.error.message);
  // Compatibilidade enquanto a migração 0027 não estiver aplicada.
  const r = await db.from("tenants").select("settings").eq("id", t).single();
  if (r.error) throw new Error(r.error.message);
  const settings = (r.data?.settings ?? {}) as Record<string, unknown>;
  const next = { ...readState(settings), ...patch };
  const u = await db
    .from("tenants")
    .update({ settings: { ...settings, hubspotSync: next } })
    .eq("id", t);
  if (u.error) throw new Error(u.error.message);
  return next;
}

export async function getSyncState(db: SupabaseClient, t: string) {
  return loadState(db, t);
}

// ---------- metadados do HubSpot ----------
async function properties(obj: string) {
  const r = await hs<{ results: HsProperty[] }>(`/crm/v3/properties/${obj}?archived=false`);
  return r.results.map((p) => ({
    name: p.name,
    label: p.label,
    type: p.type,
    options: p.options?.map((o) => ({ label: o.label, value: o.value })),
  }));
}

async function dealPipelines() {
  const r = await hs<{
    results: { id: string; label: string; stages: { id: string; label: string }[] }[];
  }>("/crm/v3/pipelines/deals");
  const hsStages: HsStage[] = r.results.flatMap((p) =>
    p.stages.map((s) => ({ id: s.id, label: s.label, pipeline: p.label })),
  );
  return { hsStages, pipelines: new Map(r.results.map((p) => [p.id, p.label])) };
}

async function hsOwners() {
  const out: { id: string; name: string; email: string | null }[] = [];
  for (const archived of [false, true]) {
    let after: string | undefined;
    do {
      const r = await hs<{
        results: { id: string; firstName?: string; lastName?: string; email?: string }[];
        paging?: { next?: { after: string } };
      }>(`/crm/v3/owners?limit=100&archived=${archived}${after ? `&after=${after}` : ""}`);
      for (const o of r.results)
        out.push({
          id: o.id,
          name: [o.firstName, o.lastName].filter(Boolean).join(" ").trim() || o.email || o.id,
          email: o.email?.toLowerCase() ?? null,
        });
      after = r.paging?.next?.after;
    } while (after);
  }
  return out;
}

/** Proprietário do HubSpot → usuário ativo do Azify OS, pelo e-mail e depois pelo nome. */
async function ownerMapping(
  db: SupabaseClient,
  t: string,
  owners: { id: string; name: string; email: string | null }[],
) {
  const m = await db
    .from("memberships")
    .select("user_id")
    .eq("tenant_id", t)
    .eq("status", "active");
  if (m.error) throw new Error(m.error.message);
  const ids = (m.data ?? []).map((x: { user_id: string }) => x.user_id);
  const p = ids.length
    ? await db.from("profiles").select("id,display_name,email").in("id", ids)
    : { data: [], error: null };
  if (p.error) throw new Error(p.error.message);
  const users = (p.data ?? []) as {
    id: string;
    display_name: string | null;
    email: string | null;
  }[];
  const map: Record<string, string> = {};
  for (const o of owners) {
    const u =
      users.find((x) => o.email && x.email?.toLowerCase() === o.email) ??
      users.find((x) => x.display_name && fold(x.display_name) === fold(ownerName(o.name)));
    map[o.name] = u?.id ?? "";
  }
  return map;
}

async function dealAssociations(ids: string[]) {
  const out = new Map<string, { contacts: string[]; company?: string }>();
  if (!ids.length) return out;
  for (const id of ids) out.set(id, { contacts: [] });
  type Batch = {
    results: {
      from: { id: string };
      to: {
        toObjectId: number | string;
        associationTypes?: { label?: string | null; typeId: number }[];
      }[];
    }[];
  };
  const body = JSON.stringify({ inputs: ids.map((id) => ({ id })) });
  const [c, co] = await Promise.all([
    hs<Batch>("/crm/v4/associations/deals/contacts/batch/read", { method: "POST", body }),
    hs<Batch>("/crm/v4/associations/deals/companies/batch/read", { method: "POST", body }),
  ]);
  for (const r of c.results) out.get(r.from.id)!.contacts = r.to.map((x) => String(x.toObjectId));
  for (const r of co.results) {
    // Empresa principal (tipo 5 / rótulo "Primary"); sem principal, a primeira.
    const primary =
      r.to.find((x) =>
        x.associationTypes?.some((a) => a.typeId === 5 || /primary/i.test(a.label ?? "")),
      ) ?? r.to[0];
    if (primary) out.get(r.from.id)!.company = String(primary.toObjectId);
  }
  return out;
}

// ---------- uma fatia ----------
type Meta = {
  props: HsProperty[];
  mapping: Record<string, string>;
  request: string[];
  owners: Map<string, string>;
  ownerMap: Record<string, string>;
  hsStages: HsStage[];
  pipelines: Map<string, string>;
};

async function prepare(db: SupabaseClient, t: string, entity: SyncEntity): Promise<Meta> {
  const [props, pipes, owners, fields, stages] = await Promise.all([
    properties(HS_OBJECT[entity]),
    entity === "deal"
      ? dealPipelines()
      : Promise.resolve({ hsStages: [] as HsStage[], pipelines: new Map<string, string>() }),
    hsOwners(),
    db
      .from("crm_select_fields")
      .select("id,label,source_label,archived,internal_name")
      .eq("tenant_id", t)
      .eq("entity_type", entity),
    db.from("stages").select("id,name,pipeline:pipelines(name)").eq("tenant_id", t),
  ]);
  if (fields.error) throw new Error(fields.error.message);
  if (stages.error) throw new Error(stages.error.message);
  const stageRefs = (
    (stages.data ?? []) as unknown as {
      id: string;
      name: string;
      pipeline: { name: string } | { name: string }[] | null;
    }[]
  ).map((s) => ({
    id: s.id,
    name: s.name,
    pipeline: (Array.isArray(s.pipeline) ? s.pipeline[0]?.name : s.pipeline?.name) ?? null,
  }));
  const { mapping, request } = buildSyncMapping(
    entity,
    props,
    (fields.data ?? []) as SyncField[],
    stageRefs,
    pipes.hsStages,
  );
  return {
    props,
    mapping,
    request,
    hsStages: pipes.hsStages,
    pipelines: pipes.pipelines,
    owners: new Map(owners.map((o) => [o.id, o.name])),
    ownerMap: await ownerMapping(db, t, owners),
  };
}

type SearchPage = {
  total: number;
  results: { id: string; properties: Record<string, string | null>; updatedAt?: string }[];
  paging?: { next?: { after: string } };
};

/** Processa páginas da fase atual até acabar o tempo. Devolve o estado novo. */
async function runPhase(
  db: SupabaseClient,
  t: string,
  s: SyncState,
  deadline: number,
): Promise<SyncState> {
  const entity = s.phase as SyncEntity;
  const meta = await prepare(db, t, entity);
  const ctx = await loadImportCtx(db, t, entity, {
    dry: false,
    userId: s.actorId!,
    ownerMap: meta.ownerMap,
  });
  ctx.skipPending = true;
  const propMap = new Map(meta.props.map((p) => [p.name, p]));
  // Contatos usam "lastmodifieddate"; empresas e negócios, "hs_lastmodifieddate".
  const modProp = entity === "contact" ? "lastmodifieddate" : "hs_lastmodifieddate";
  let state = s;
  while (Date.now() < deadline) {
    const since = state.since[entity];
    const page = await hs<SearchPage>(`/crm/v3/objects/${HS_OBJECT[entity]}/search`, {
      method: "POST",
      body: JSON.stringify({
        filterGroups: since
          ? [
              {
                filters: [
                  { propertyName: modProp, operator: "GTE", value: String(Date.parse(since)) },
                ],
              },
            ]
          : [],
        sorts: [{ propertyName: modProp, direction: "ASCENDING" }],
        properties: meta.request,
        limit: PAGE,
        ...(state.after ? { after: state.after } : {}),
      }),
    });
    const assoc = entity === "deal" ? await dealAssociations(page.results.map((r) => r.id)) : null;
    // Uma consulta por página para os registros que já existem e para as ligações, em vez de uma por linha.
    if (entity !== "deal")
      await prefetchHubspot(
        ctx,
        entity === "company" ? "companies" : "contacts",
        page.results.map((r) => r.id),
      );
    if (entity === "contact")
      await prefetchHubspot(
        ctx,
        "companies",
        page.results.map((r) => r.properties.associatedcompanyid ?? "").filter(Boolean),
      );
    if (assoc) {
      const list = [...assoc.values()];
      await prefetchHubspot(
        ctx,
        "contacts",
        list.flatMap((a) => a.contacts),
      );
      await prefetchHubspot(ctx, "companies", list.map((a) => a.company ?? "").filter(Boolean));
    }
    const counts = { ok: 0, err: 0, ...(state.counts[entity] ?? {}) };
    const errors = [...state.lastErrors];
    let lastModified: string | null = null;
    for (const rec of page.results) {
      const row = toSyncRow(entity, rec, propMap, {
        owners: meta.owners,
        hsStages: meta.hsStages,
        pipelines: meta.pipelines,
        assoc: assoc?.get(rec.id),
      });
      const res = await importRow(ctx, entity, row, meta.mapping, 0);
      if (res.action === "erro") {
        counts.err++;
        errors.unshift(`${entity} ${rec.id}: ${res.error}`);
      } else counts.ok++;
      lastModified = rec.updatedAt ?? rec.properties[modProp] ?? lastModified;
    }
    const next = page.paging?.next?.after ?? null;
    // A busca do HubSpot para em 10 mil resultados: perto disso, recomeça da última data vista.
    const restart = next && Number(next) >= 9_900 && lastModified;
    state = await saveState(db, t, {
      after: restart ? null : next,
      since: restart
        ? {
            ...state.since,
            [entity]: new Date(Date.parse(lastModified!) || Date.now()).toISOString(),
          }
        : state.since,
      counts: { ...state.counts, [entity]: counts },
      lastErrors: errors.slice(0, 20),
      lastRunAt: new Date().toISOString(),
      error: null,
      lockedUntil: new Date(Date.now() + LOCK_MS).toISOString(),
    });
    if (!next) {
      // Fase concluída: a próxima volta pega só o que mudou desde o início desta.
      const phase = nextPhase(entity);
      return saveState(db, t, {
        phase,
        after: null,
        since: { ...state.since, [entity]: state.phaseStartedAt ?? new Date().toISOString() },
        phaseStartedAt: new Date().toISOString(),
        ...(phase === "idle" ? { lastFullAt: new Date().toISOString() } : {}),
      });
    }
  }
  return state;
}

/** Chamado pelo revenue-worker a cada minuto. Avança a sincronização de cada tenant ligado. */
export async function runHubspotSyncTick(budgetMs = 35_000) {
  if (!hubspotToken()) return { tenants: 0 };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as SupabaseClient;
  const r = await db.from("tenants").select("id,settings").not("settings->hubspotSync", "is", null);
  if (r.error) throw new Error(r.error.message);
  let ran = 0;
  for (const row of (r.data ?? []) as { id: string; settings: unknown }[]) {
    const s = readState(row.settings);
    if (!s.enabled || !s.actorId) continue;
    const now = new Date();
    if (s.lockedUntil && Date.parse(s.lockedUntil) > now.getTime()) continue;
    if (s.phase === "idle" && !dueForRound(s, now)) continue;
    await syncTenant(db, row.id, budgetMs);
    ran++;
  }
  return { tenants: ran };
}

/** Avança a sincronização de um tenant (worker ou "Sincronizar agora"). */
export async function syncTenant(db: SupabaseClient, t: string, budgetMs: number) {
  const deadline = Date.now() + budgetMs;
  let s = await loadState(db, t);
  if (!s.enabled || !s.actorId) return s;
  if (s.lockedUntil && Date.parse(s.lockedUntil) > Date.now()) return s;
  s = await saveState(db, t, { lockedUntil: new Date(Date.now() + LOCK_MS).toISOString() });
  try {
    if (s.phase === "idle")
      s = await saveState(db, t, {
        phase: "company",
        after: null,
        phaseStartedAt: new Date().toISOString(),
        counts: {},
        lastErrors: [],
      });
    while (s.phase !== "idle" && Date.now() < deadline) s = await runPhase(db, t, s, deadline);
    return await saveState(db, t, { lockedUntil: null });
  } catch (e) {
    return await saveState(db, t, {
      lockedUntil: null,
      error: (e as Error).message,
      lastRunAt: new Date().toISOString(),
    });
  }
}
