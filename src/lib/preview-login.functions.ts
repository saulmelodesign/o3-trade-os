import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

const PREVIEW_EMAIL = "teste@azify-preview.local";

function isTestHost(host: string) {
  return host.startsWith("localhost") || host.startsWith("127.0.0.1") || host.startsWith("id-preview--") || host.includes("lovableproject.com");
}

// Test-environment only: creates (once) a test account and returns a one-time login token.
export const previewAutoLogin = createServerFn({ method: "POST" }).handler(async () => {
  const req = getRequest();
  const host = req.headers.get("x-forwarded-host") ?? new URL(req.url).host;
  if (!isTestHost(host)) throw new Error("Login automático indisponível neste ambiente");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: link, error } = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email: PREVIEW_EMAIL });
  let result: any = link;
  if (error) {
    await supabaseAdmin.auth.admin.createUser({ email: PREVIEW_EMAIL, email_confirm: true, user_metadata: { full_name: "Usuário de Teste" } });
    const again = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email: PREVIEW_EMAIL });
    if (again.error) throw new Error(again.error.message);
    result = again.data;
  }
  const userId = result.user!.id;
  const { data: tenants } = await supabaseAdmin.from("tenants").select("id");
  for (const t of tenants ?? []) {
    await supabaseAdmin.from("memberships").upsert(
      { tenant_id: t.id, user_id: userId, role: "admin", status: "active" } as never,
      { onConflict: "tenant_id,user_id", ignoreDuplicates: true },
    );
  }
  return { tokenHash: result.properties!.hashed_token };
});
