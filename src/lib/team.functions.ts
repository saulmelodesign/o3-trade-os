// Usuários da empresa (tenant): só administradores. Último admin protegido.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { memberChangeError } from "./forecast-core";

type DB = SupabaseClient<Database>;
const ROLES = ["admin", "gestor", "vendedor", "atendente"] as const;
type Role = (typeof ROLES)[number];
const s = (v: unknown, m = 200) => (typeof v === "string" ? v.trim().slice(0, m) : "");

async function assertAdmin(sb: DB, tenantId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(tenantId)) throw new Error("Empresa inválida");
  const { data } = await sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin"] });
  if (!data) throw new Error("Somente administradores gerenciam usuários");
}

export const createTeamUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({
    tenantId: s(i.tenantId, 64), email: s(i.email, 200).toLowerCase(), name: s(i.name, 120), password: typeof i.password === "string" ? i.password : "",
    role: (ROLES as readonly string[]).includes(i.role as string) ? (i.role as Role) : "atendente",
  }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, data.tenantId);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) throw new Error("E-mail inválido");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Reaproveita a conta se a pessoa já existir (uma conta, várias empresas).
    const { data: prof } = await supabaseAdmin.from("profiles").select("id").ilike("email", data.email).maybeSingle();
    let userId = prof?.id ?? null;
    let created = false;
    if (!userId) {
      if (data.password.length < 8) throw new Error("Senha provisória precisa ter pelo menos 8 caracteres");
      const { data: u, error } = await supabaseAdmin.auth.admin.createUser({ email: data.email, password: data.password, email_confirm: true, user_metadata: { full_name: data.name || data.email } });
      if (error || !u.user) throw new Error(error?.message?.includes("registered") ? "Este e-mail já tem conta" : "Não foi possível criar o usuário");
      userId = u.user.id; created = true;
      await supabaseAdmin.from("profiles").upsert({ id: userId, email: data.email, display_name: data.name || null });
    }
    const { data: existing } = await supabaseAdmin.from("memberships").select("id").eq("tenant_id", data.tenantId).eq("user_id", userId).maybeSingle();
    if (existing) throw new Error("Esta pessoa já faz parte da empresa");
    const { error } = await supabaseAdmin.from("memberships").insert({ tenant_id: data.tenantId, user_id: userId, role: data.role, status: "active" });
    if (error) throw new Error(error.message);
    return { ok: true, created };
  });

export const updateTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({
    tenantId: s(i.tenantId, 64), membershipId: s(i.membershipId, 64),
    role: (ROLES as readonly string[]).includes(i.role as string) ? (i.role as Role) : undefined,
    status: i.status === "active" || i.status === "disabled" ? (i.status as "active" | "disabled") : undefined,
  }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertAdmin(sb, data.tenantId);
    const { data: members } = await sb.from("memberships").select("id,user_id,role,status").eq("tenant_id", data.tenantId);
    const err = memberChangeError(members ?? [], data.membershipId, { role: data.role, status: data.status }, context.userId);
    if (err) throw new Error(err);
    const patch: Database["public"]["Tables"]["memberships"]["Update"] = { updated_at: new Date().toISOString() };
    if (data.role) patch.role = data.role;
    if (data.status) patch.status = data.status;
    const { error } = await sb.from("memberships").update(patch).eq("tenant_id", data.tenantId).eq("id", data.membershipId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
