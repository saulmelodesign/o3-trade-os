import type { SupabaseClient } from "@supabase/supabase-js";

type Ctx = { supabase: SupabaseClient; userId: string };
const ctx = (c: unknown) => c as Ctx;

/** O grupo (chat_key) precisa pertencer a uma empresa da qual o usuário é membro (RLS); vendedores não acessam grupos. */
export async function assertGroupAccess(context: unknown, chatKey: string, manage = false): Promise<string> {
  const { supabase: sb } = ctx(context);
  const { data: g } = await sb.from("community_groups").select("tenant_id").eq("chat_key", chatKey).limit(1).maybeSingle();
  if (!g) throw new Error("Grupo não encontrado");
  const tenant = (g as { tenant_id: string }).tenant_id;
  const { data: seller } = await sb.rpc("is_seller", { _tenant: tenant });
  if (seller) throw new Error("Sem acesso a este grupo");
  if (manage) {
    const { data: ok } = await sb.rpc("has_tenant_role", { _tenant: tenant, _roles: ["admin", "gestor"] });
    if (!ok) throw new Error("Somente administradores e gestores");
  }
  return tenant;
}

/** Visões que ainda leem as tabelas legadas (globais): exige um vínculo ativo que não seja de vendedor. */
export async function assertStaff(context: unknown): Promise<void> {
  const { supabase: sb, userId } = ctx(context);
  const { data } = await sb.from("memberships").select("role").eq("user_id", userId).eq("status", "active");
  if (!(data ?? []).some((m: { role: string }) => m.role !== "vendedor")) throw new Error("Sem acesso");
}
