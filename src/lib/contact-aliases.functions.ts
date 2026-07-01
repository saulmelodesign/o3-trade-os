import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export type Alias = { phone: string; alias: string };

export const listAliases = createServerFn({ method: "GET" }).handler(async (): Promise<Alias[]> => {
  const sb = await admin();
  const { data, error } = await sb.from("whatsapp_contact_aliases").select("phone, alias");
  if (error) throw new Error(error.message);
  return (data ?? []) as Alias[];
});

export const upsertAlias = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ phone: z.string().min(3), alias: z.string().min(1).max(120) }).parse(d),
  )
  .handler(async ({ data }) => {
    const sb = await admin();
    const phone = data.phone.replace(/\D/g, "");
    const { error } = await sb
      .from("whatsapp_contact_aliases")
      .upsert({ phone, alias: data.alias.trim() }, { onConflict: "phone" });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });
