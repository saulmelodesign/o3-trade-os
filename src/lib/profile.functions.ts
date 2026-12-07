// Perfil do próprio usuário (nome e foto) — mostrado no topo do app e em Configurações → Minha conta.
// Cada função só lê/grava a linha de profiles do usuário autenticado (id = claims.sub).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type MyProfile = { id: string; displayName: string | null; avatarUrl: string | null; email: string | null };

export const getMyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyProfile> => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data } = await db.from("profiles").select("id,display_name,avatar_url,email").eq("id", context.userId).maybeSingle();
    const email = data?.email ?? (context.claims as { email?: string }).email ?? null;
    return { id: context.userId, displayName: data?.display_name ?? null, avatarUrl: data?.avatar_url ?? null, email };
  });

export const saveMyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ displayName: z.string().trim().min(2, "Informe seu nome").max(80) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const email = (context.claims as { email?: string }).email ?? null;
    const { error } = await db.from("profiles").upsert({ id: context.userId, display_name: data.displayName, ...(email ? { email } : {}), updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    return { displayName: data.displayName };
  });

const AVATAR_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
/** Foto de perfil PNG, JPG ou WebP até 1 MB, no bucket público de marca (pasta avatars/<usuário>). */
export const uploadMyAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ mime: z.string(), base64: z.string().max(1_400_000) }).parse(i))
  .handler(async ({ data, context }) => {
    const ext = AVATAR_TYPES[data.mime];
    if (!ext) throw new Error("Use uma imagem PNG, JPG ou WebP");
    const bytes = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0));
    if (bytes.length > 1_000_000) throw new Error("Imagem acima de 1 MB");
    const sig =
      ext === "png" ? bytes[0] === 0x89 && bytes[1] === 0x50
      : ext === "jpg" ? bytes[0] === 0xff && bytes[1] === 0xd8
      : bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
    if (!sig) throw new Error("O arquivo não é uma imagem válida");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const path = `avatars/${context.userId}/${Date.now()}.${ext}`;
    const up = await db.storage.from("brand-assets").upload(path, bytes, { contentType: data.mime, upsert: false, cacheControl: "31536000" });
    if (up.error) throw new Error(`Não foi possível enviar a foto: ${up.error.message}`);
    const url = db.storage.from("brand-assets").getPublicUrl(path).data.publicUrl;
    const { error } = await db.from("profiles").upsert({ id: context.userId, avatar_url: url, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    return { url };
  });

export const removeMyAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { error } = await db.from("profiles").update({ avatar_url: null, updated_at: new Date().toISOString() }).eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
