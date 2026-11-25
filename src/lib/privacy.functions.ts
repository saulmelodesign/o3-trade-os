import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PrivacySettings, publicPrivacyConfig } from "./privacy-core";

export const getPrivacySettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenantId: z.string().regex(/^[0-9a-f-]{36}$/i, "Empresa inválida") }))
  .handler(async ({ data, context }) => {
    const { data: member, error: denied } = await context.supabase.rpc("is_tenant_member", { _tenant: data.tenantId });
    if (denied || !member) throw new Error("Sem acesso a esta empresa");
    const { data: t, error } = await context.supabase.from("tenants").select("name,settings").eq("id", data.tenantId).single();
    if (error) throw new Error(error.message);
    return publicPrivacyConfig(t.settings, t.name);
  });

export const savePrivacySettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenantId: z.string().regex(/^[0-9a-f-]{36}$/i, "Empresa inválida"), config: PrivacySettings }))
  .handler(async ({ data, context }) => {
    const { data: allowed, error: denied } = await context.supabase.rpc("has_tenant_role", { _tenant: data.tenantId, _roles: ["admin", "gestor"] });
    if (denied || !allowed) throw new Error("Somente admin ou gestor pode editar a privacidade");
    const { error } = await context.supabase.rpc("save_site_privacy", { _tenant: data.tenantId, _config: data.config });
    if (error) throw new Error(error.message);
    return { ok: true };
  });