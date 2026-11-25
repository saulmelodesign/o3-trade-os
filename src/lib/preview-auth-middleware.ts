import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Funções da comunidade legada (gcom_*) leem tabelas globais com o cliente de serviço.
// Antes liberavam qualquer chamada sem sessão; agora exigem login real e vínculo ativo que não seja de vendedor.
export const previewAdminAuth = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { data } = await context.supabase.from("memberships").select("role").eq("user_id", context.userId).eq("status", "active");
    if (!(data ?? []).some((m) => m.role !== "vendedor")) throw new Error("Sem acesso");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return next({ context: { supabase: supabaseAdmin, userId: context.userId, claims: context.claims, previewAdmin: false } });
  });
