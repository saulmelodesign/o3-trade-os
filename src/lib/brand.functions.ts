// Marca da empresa (logo, cores, assinatura) usada nos e-mails. Salva em tenants.settings.brand.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanBrand } from "./email-core";

// IDs de empresa podem não seguir a versão RFC do UUID (ex.: 00000000-…-00000000d001): só o formato importa
const uuid = z.string().regex(/^[0-9a-f-]{36}$/i, "Empresa inválida");
async function manager(sb: { rpc: (f: string, a: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> }, tenantId: string) {
  const { data, error } = await sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin", "gestor"] });
  if (error || !data) throw new Error("Somente admin ou gestor pode editar a marca");
}

export const getBrand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: member } = await context.supabase.rpc("is_tenant_member", { _tenant: data.tenantId });
    if (!member) throw new Error("Sem acesso a esta empresa");
    const { data: t, error } = await context.supabase.from("tenants").select("name,settings").eq("id", data.tenantId).single();
    if (error) throw new Error(error.message);
    const saved = (t.settings as { brand?: Record<string, unknown> } | null)?.brand;
    // empresa sem marca salva começa com o próprio nome, não com "O3 Trade"
    return { brand: cleanBrand(saved ?? { companyName: t.name, signature: `Equipe ${t.name}`, tagline: "" }), saved: !!saved };
  });

export const saveBrand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid, brand: z.record(z.string(), z.unknown()) }).parse(i))
  .handler(async ({ data, context }) => {
    await manager(context.supabase as never, data.tenantId);
    const brand = cleanBrand(data.brand);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: t } = await db.from("tenants").select("settings").eq("id", data.tenantId).single();
    const settings = { ...((t?.settings as Record<string, unknown> | null) ?? {}), brand };
    const { error } = await db.from("tenants").update({ settings: settings as never }).eq("id", data.tenantId);
    if (error) throw new Error(error.message);
    return { brand };
  });

const LOGO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg" };
/** Logo em PNG ou JPG até 500 KB, em bucket público (clientes de e-mail precisam de URL aberta). SVG não: o Gmail não exibe. */
export const uploadBrandLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid, mime: z.string(), base64: z.string().max(700_000) }).parse(i))
  .handler(async ({ data, context }) => {
    await manager(context.supabase as never, data.tenantId);
    const ext = LOGO_TYPES[data.mime];
    if (!ext) throw new Error("Use PNG ou JPG (SVG não aparece no Gmail)");
    const bytes = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0));
    if (bytes.length > 500_000) throw new Error("Logo acima de 500 KB");
    const sig = ext === "png" ? bytes[0] === 0x89 && bytes[1] === 0x50 : bytes[0] === 0xff && bytes[1] === 0xd8;
    if (!sig) throw new Error("O arquivo não é uma imagem válida");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const path = `${data.tenantId}/logo-${Date.now()}.${ext}`;
    const { error } = await db.storage.from("brand-assets").upload(path, bytes, { contentType: data.mime, upsert: false, cacheControl: "31536000" });
    if (error) throw new Error(`Não foi possível enviar o logo: ${error.message}`);
    return { url: db.storage.from("brand-assets").getPublicUrl(path).data.publicUrl };
  });
