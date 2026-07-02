import { createMiddleware } from "@tanstack/react-start";

const TEST_ADMIN_EMAIL = "saul.melo@azify.com";
const FALLBACK_TEST_USER_ID = "00000000-0000-0000-0000-000000000001";

async function getPreviewAdminContext() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("email", TEST_ADMIN_EMAIL)
    .maybeSingle();

  return {
    supabase: supabaseAdmin,
    userId: data?.id ?? FALLBACK_TEST_USER_ID,
    claims: { sub: data?.id ?? FALLBACK_TEST_USER_ID, role: "admin_master" },
    previewAdmin: true,
  };
}

// MODO DE TESTE: libera server functions no preview mesmo sem sessão.
// Trocar de volta para requireSupabaseAuth antes de publicar com auth obrigatório.
export const previewAdminAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const context = await getPreviewAdminContext();
  return next({ context });
});