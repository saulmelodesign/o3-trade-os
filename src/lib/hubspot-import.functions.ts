import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import { idSchema } from "./ids";
import type { CrmEntity } from "./crm-properties-core";
import { fold, slugKey } from "./crm-properties-core";
import { ensureCrmPresets } from "./crm-properties.functions";
import type { ImportResult } from "./hubspot-import.server";
export type { ImportResult };
import { importPropertyType, isHubspotCalculated } from "./hubspot-import-core";

// Importador do HubSpot (Configurações → Importar do HubSpot). Cada lote chega já lido no navegador
// (cabeçalho → valor) com o mapeamento de colunas. Grava por hubspot_id (reimportar atualiza),
// liga empresa/contato/negócio pelos IDs do HubSpot e resolve ligações pendentes quando o outro lado chega.

const fail = (e: { message: string } | null) => {
  if (e) throw new Error(e.message);
};

async function managerAccess(sb: SupabaseClient, tenantId: string) {
  const [m, s, r] = await Promise.all([
    sb.rpc("is_tenant_member", { _tenant: tenantId }),
    sb.rpc("is_seller", { _tenant: tenantId }),
    sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin", "gestor"] }),
  ]);
  if (m.error || !m.data || s.data || r.error || !r.data)
    throw new Error("Somente administradores e gestores importam dados");
}

/** Dados de apoio para a tela: campos, etapas e usuários ativos (para o de-para de proprietários). */
export const importContext = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({
    tenantId: idSchema.parse(i.tenantId),
    entity: (["contact", "company", "deal"].includes(String(i.entity))
      ? i.entity
      : "contact") as CrmEntity,
  }))
  .handler(async ({ data, context }) => {
    await managerAccess(context.supabase as unknown as SupabaseClient, data.tenantId);
    await ensureCrmPresets(data.tenantId);
    const { supabaseAdmin: a } = await import("@/integrations/supabase/client.server");
    const db = a as unknown as SupabaseClient;
    const [f, st, m] = await Promise.all([
      db
        .from("crm_select_fields")
        .select("id,label,source_label,archived,field_type,internal_name")
        .eq("tenant_id", data.tenantId)
        .eq("entity_type", data.entity)
        .order("position"),
      db
        .from("stages")
        .select("id,name,pipeline_id,position,pipeline:pipelines(name)")
        .eq("tenant_id", data.tenantId)
        .order("position"),
      a.from("memberships").select("user_id").eq("tenant_id", data.tenantId).eq("status", "active"),
    ]);
    fail(f.error);
    fail(st.error);
    fail(m.error);
    const ids = (m.data ?? []).map((x) => x.user_id);
    const p = ids.length
      ? await a.from("profiles").select("id,display_name,email").in("id", ids)
      : {
          data: [] as { id: string; display_name: string | null; email: string | null }[],
          error: null,
        };
    return {
      fields: (f.data ?? []) as {
        id: string;
        label: string;
        source_label: string | null;
        archived: boolean;
        field_type: string;
        internal_name: string;
      }[],
      stages: (
        (st.data ?? []) as unknown as {
          id: string;
          name: string;
          pipeline_id: string;
          pipeline: { name: string } | { name: string }[] | null;
        }[]
      ).map((x) => ({
        id: x.id,
        name: x.name,
        pipeline_id: x.pipeline_id,
        pipeline: (Array.isArray(x.pipeline) ? x.pipeline[0]?.name : x.pipeline?.name) ?? null,
      })),
      users: (p.data ?? []).map((u) => ({
        id: u.id,
        name: u.display_name || u.email || u.id.slice(0, 8),
        email: u.email,
      })),
    };
  });

/** Cria as propriedades extras da exportação antes da importação, sem descartar colunas preenchidas. */
export const prepareHubspotColumns = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({
    tenantId: idSchema.parse(i.tenantId),
    entity: (["contact", "company", "deal"].includes(String(i.entity)) ? i.entity : "contact") as CrmEntity,
    columns: Array.isArray(i.columns) ? i.columns.slice(0, 500).map((c: unknown) => {
      const x = c as Record<string, unknown>;
      return { header: String(x.header ?? "").trim().slice(0, 400), samples: Array.isArray(x.samples) ? x.samples.slice(0, 12).map((v: unknown) => String(v ?? "").slice(0, 20000)) : [] };
    }) : [],
  }))
  .handler(async ({ data, context }) => {
    await managerAccess(context.supabase as unknown as SupabaseClient, data.tenantId);
    await ensureCrmPresets(data.tenantId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as unknown as SupabaseClient;
    const query = await db.from("crm_select_fields").select("internal_name,source_label,label,entity_type").eq("tenant_id", data.tenantId).eq("entity_type", data.entity);
    fail(query.error);
    const existing = query.data ?? [];
    const used = new Set(existing.map((f: { internal_name: string }) => f.internal_name));
    const seen = new Set<string>();
    const rows: Record<string, unknown>[] = [];
    for (const col of data.columns) {
      const normalized = fold(col.header);
      if (!normalized || !col.samples.some((v: string) => v.trim()) || seen.has(normalized)) continue;
      seen.add(normalized);
      if (existing.some((f: { source_label: string | null; label: string }) => fold(f.source_label ?? "") === normalized || fold(f.label) === normalized)) continue;
      const base = slugKey(col.header);
      let key = base, n = 2;
      while (used.has(key)) key = `${base.slice(0, 57)}_${n++}`;
      used.add(key);
      const fieldType = importPropertyType(col.header, col.samples);
      rows.push({
        tenant_id: data.tenantId, entity_type: data.entity, internal_name: key,
        label: col.header.slice(0, 120), description: col.header.length > 120 ? col.header : null,
        source_label: col.header, field_type: fieldType, multiple: false,
        group_name: "Dados adicionais do HubSpot", position: 2000 + rows.length * 10,
        read_only: isHubspotCalculated(col.header),
      });
    }
    // Lotes pequenos evitam estourar o tamanho da requisição quando a exportação tem centenas de colunas.
    for (let i = 0; i < rows.length; i += 50) {
      const result = await db.from("crm_select_fields").insert(rows.slice(i, i + 50));
      fail(result.error);
    }
    return { created: rows.length };
  });

export const importHubspotRows = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => {
    const rows = Array.isArray(i.rows)
      ? (i.rows as unknown[])
          .slice(0, 60)
          .map((r) =>
            Object.fromEntries(
              Object.entries((r ?? {}) as Record<string, unknown>).map(([k, v]) => [
                String(k).slice(0, 400),
                String(v ?? "").slice(0, 20000),
              ]),
            ),
          )
      : [];
    const mapping = Object.fromEntries(
      Object.entries((i.mapping ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v)]),
    );
    const ownerMap = Object.fromEntries(
      Object.entries((i.ownerMap ?? {}) as Record<string, unknown>).map(([k, v]) => [
        k,
        v ? idSchema.parse(v) : "",
      ]),
    );
    return {
      tenantId: idSchema.parse(i.tenantId),
      entity: (["contact", "company", "deal"].includes(String(i.entity))
        ? i.entity
        : "contact") as CrmEntity,
      rows,
      mapping,
      ownerMap,
      dryRun: i.dryRun !== false,
      start: Math.max(0, Number(i.start) || 0),
    };
  })
  .handler(async ({ data, context }) => {
    await managerAccess(context.supabase as unknown as SupabaseClient, data.tenantId);
    await ensureCrmPresets(data.tenantId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as unknown as SupabaseClient;
    const t = data.tenantId;
    const mem = await db
      .from("memberships")
      .select("user_id")
      .eq("tenant_id", t)
      .eq("status", "active");
    fail(mem.error);
    const active = new Set((mem.data ?? []).map((x: { user_id: string }) => x.user_id));
    for (const v of Object.values(data.ownerMap))
      if (v && !active.has(v))
        throw new Error("Proprietário escolhido não é um usuário ativo desta empresa");
    const { loadImportCtx, importRow } = await import("./hubspot-import.server");
    const ctx = await loadImportCtx(db, t, data.entity, {
      dry: data.dryRun,
      userId: context.userId,
      ownerMap: data.ownerMap,
    });
    const results: ImportResult[] = [];
    for (let i = 0; i < data.rows.length; i++)
      results.push(await importRow(ctx, data.entity, data.rows[i], data.mapping, data.start + i));
    return { results };
  });
