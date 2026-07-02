// Admin-only user management: create users with server-generated passwords,
// list users, toggle active status, and assign roles. Callers must be admin_master.

import { createServerFn } from "@tanstack/react-start";
import { previewAdminAuth } from "@/lib/preview-auth-middleware";
import { z } from "zod";

type Role = "admin_master" | "analista";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function assertAdminMaster(context: { supabase: any; userId: string; previewAdmin?: boolean }) {
  if (context.previewAdmin) return;
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin_master",
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin_master role required");
}

function generatePassword(length = 16): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%*";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

// ---------- List ----------
export const listUsers = createServerFn({ method: "GET" })
  .middleware([previewAdminAuth])
  .handler(async ({ context }) => {
    await assertAdminMaster(context);
    const sb = await admin();
    const [{ data: profiles }, { data: roles }] = await Promise.all([
      sb.from("profiles").select("id, email, display_name, avatar_url, created_at").order("created_at", { ascending: false }),
      sb.from("user_roles").select("user_id, role"),
    ]);
    const rolesByUser = new Map<string, string[]>();
    for (const r of roles ?? []) {
      const list = rolesByUser.get(r.user_id) ?? [];
      list.push(r.role);
      rolesByUser.set(r.user_id, list);
    }
    return (profiles ?? []).map((p) => ({
      id: p.id,
      email: p.email,
      display_name: p.display_name,
      avatar_url: p.avatar_url,
      created_at: p.created_at,
      roles: rolesByUser.get(p.id) ?? [],
    }));
  });

// ---------- Create ----------
export const createUser = createServerFn({ method: "POST" })
  .middleware([previewAdminAuth])
  .inputValidator((d: unknown) =>
    z.object({
      email: z.string().email(),
      displayName: z.string().min(1),
      role: z.enum(["admin_master", "analista"]),
    }).parse(d),
  )
  .handler(async ({ data, context }): Promise<{ userId: string; email: string; password: string; role: Role }> => {
    await assertAdminMaster(context);
    const sb = await admin();
    const password = generatePassword(16);

    const { data: created, error } = await sb.auth.admin.createUser({
      email: data.email,
      password,
      email_confirm: true,
      user_metadata: { full_name: data.displayName },
    });
    if (error || !created.user) throw new Error(error?.message ?? "Falha ao criar usuário");

    await sb.from("profiles").upsert(
      { id: created.user.id, email: data.email, display_name: data.displayName },
      { onConflict: "id" },
    );

    // Replace any auto-assigned default role with the requested one.
    await sb.from("user_roles").delete().eq("user_id", created.user.id);
    const { error: roleErr } = await sb.from("user_roles").insert({
      user_id: created.user.id,
      role: data.role,
    });
    if (roleErr) throw new Error(roleErr.message);

    return { userId: created.user.id, email: data.email, password, role: data.role };
  });

// ---------- Set role ----------
export const setUserRole = createServerFn({ method: "POST" })
  .middleware([previewAdminAuth])
  .inputValidator((d: unknown) =>
    z.object({
      userId: z.string().uuid(),
      role: z.enum(["admin_master", "analista"]),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdminMaster(context);
    const sb = await admin();
    await sb.from("user_roles").delete().eq("user_id", data.userId);
    const { error } = await sb.from("user_roles").insert({ user_id: data.userId, role: data.role });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Delete ----------
export const deleteUser = createServerFn({ method: "POST" })
  .middleware([previewAdminAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdminMaster(context);
    if (data.userId === context.userId) throw new Error("Você não pode remover a si mesmo");
    const sb = await admin();
    const { error } = await sb.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Reset password ----------
export const resetUserPassword = createServerFn({ method: "POST" })
  .middleware([previewAdminAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<{ password: string }> => {
    await assertAdminMaster(context);
    const sb = await admin();
    const password = generatePassword(16);
    const { error } = await sb.auth.admin.updateUserById(data.userId, { password });
    if (error) throw new Error(error.message);
    return { password };
  });
