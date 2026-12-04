import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import { idSchema } from "./ids";

// Configurações → Importar do HubSpot → Sincronização automática (admin/gestor).

async function managerAccess(sb: SupabaseClient, tenantId: string) {
  const [m, s, r] = await Promise.all([
    sb.rpc("is_tenant_member", { _tenant: tenantId }),
    sb.rpc("is_seller", { _tenant: tenantId }),
    sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin", "gestor"] }),
  ]);
  if (m.error || !m.data || s.data || r.error || !r.data)
    throw new Error("Somente administradores e gestores mexem na sincronização");
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as SupabaseClient;
}

function view(s: import("./hubspot-sync-core").SyncState, tokenConfigured: boolean) {
  const { lockedUntil, actorId: _a, ...rest } = s;
  return {
    ...rest,
    running: !!lockedUntil && Date.parse(lockedUntil) > Date.now(),
    tokenConfigured,
  };
}

export const hubspotSyncStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: idSchema.parse(i.tenantId) }))
  .handler(async ({ data, context }) => {
    await managerAccess(context.supabase as unknown as SupabaseClient, data.tenantId);
    const { getSyncState, hubspotToken } = await import("./hubspot-sync.server");
    return view(await getSyncState(await admin(), data.tenantId), !!hubspotToken());
  });

export const hubspotSyncControl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({
    tenantId: idSchema.parse(i.tenantId),
    action: (["enable", "disable", "test", "run", "restart"].includes(String(i.action))
      ? i.action
      : "test") as "enable" | "disable" | "test" | "run" | "restart",
  }))
  .handler(async ({ data, context }) => {
    await managerAccess(context.supabase as unknown as SupabaseClient, data.tenantId);
    const srv = await import("./hubspot-sync.server");
    const db = await admin();
    const t = data.tenantId;
    if (data.action === "test")
      return {
        ...view(await srv.getSyncState(db, t), !!srv.hubspotToken()),
        test: await srv.testHubspotToken(),
      };
    if (data.action === "enable") {
      await srv.testHubspotToken();
      // Quem liga vira o autor do histórico de etapas gravado pela sincronização.
      await srv.saveState(db, t, { enabled: true, actorId: context.userId, error: null });
    }
    if (data.action === "disable") await srv.saveState(db, t, { enabled: false });
    if (data.action === "restart")
      await srv.saveState(db, t, {
        phase: "idle",
        after: null,
        since: {},
        lastFullAt: null,
        counts: {},
        lastErrors: [],
        error: null,
      });
    // "Sincronizar agora" (e ligar) já roda uma fatia curta; o worker continua a cada minuto.
    if (data.action === "run" || data.action === "enable" || data.action === "restart") {
      const s = await srv.getSyncState(db, t);
      if (s.enabled) await srv.syncTenant(db, t, 20_000);
    }
    return view(await srv.getSyncState(db, t), !!srv.hubspotToken());
  });
