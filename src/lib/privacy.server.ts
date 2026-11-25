import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { publicPrivacyConfig } from "./privacy-core";

/** Anonymous RPC projects only safe public settings; never expose tenants.settings. */
export async function readSitePrivacy(key: string) {
  if (!/^[0-9a-f]{32}$/.test(key)) return null;
  const url = process.env["SUPABASE_URL"], publishable = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !publishable) throw new Error("Configuração pública indisponível");
  const db = createClient<Database>(url, publishable, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => {
    const headers = new Headers(init?.headers);
    if (publishable.startsWith("sb_") && headers.get("Authorization") === `Bearer ${publishable}`) headers.delete("Authorization");
    headers.set("apikey", publishable);
    return fetch(input, { ...init, headers });
  } } });
  const { data, error } = await db.rpc("get_site_privacy", { _key: key });
  if (error) throw new Error("Configuração pública indisponível");
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  return publicPrivacyConfig(data, typeof data.companyName === "string" ? data.companyName : "empresa");
}