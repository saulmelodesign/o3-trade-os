// Usuários da empresa (tenant): só administradores. Último admin protegido.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { generatePassword, memberChangeError } from "./forecast-core";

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
    tenantId: s(i.tenantId, 64), email: s(i.email, 200).toLowerCase(), name: s(i.name, 120),
    role: (ROLES as readonly string[]).includes(i.role as string) ? (i.role as Role) : "atendente",
  }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, data.tenantId);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) throw new Error("E-mail inválido");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Reaproveita a conta se a pessoa já existir (uma conta, várias empresas).
    const { data: prof } = await supabaseAdmin.from("profiles").select("id").eq("email", data.email).maybeSingle();
    let userId = prof?.id ?? null;
    if(userId){const {data:account}=await supabaseAdmin.auth.admin.getUserById(userId);if(account.user?.email?.toLowerCase()!==data.email)throw new Error('Não foi possível validar a conta existente');}
    let created = false;
    let password: string | null = null;
    const { accountEmailReady, sendAccountEmail, appOrigin } = await import('./email.server');
    // Sem remetente próprio verificado, o convite sai pelo e-mail provisório do Lovable: a pessoa cria a senha pelo link.
    const useLovable = !(await accountEmailReady(data.tenantId));
    let invited = false;
    if (!userId && useLovable) {
      const { lovableRedirect } = await import('./access-email.server');
      const { data: u, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, { data: { full_name: data.name || data.email }, redirectTo: lovableRedirect('invite') });
      if (error || !u.user) throw new Error(error?.message?.includes("registered") ? "Este e-mail já tem conta" : "Não foi possível convidar o usuário: " + (error?.message ?? ""));
      userId = u.user.id; created = true; invited = true;
      await supabaseAdmin.from("profiles").upsert({ id: userId, email: data.email, display_name: data.name || null });
    }
    if (!userId) {
      password = generatePassword();
      const { data: u, error } = await supabaseAdmin.auth.admin.createUser({ email: data.email, password, email_confirm: true, user_metadata: { full_name: data.name || data.email } });
      if (error || !u.user) throw new Error(error?.message?.includes("registered") ? "Este e-mail já tem conta" : "Não foi possível criar o usuário");
      userId = u.user.id; created = true;
      await supabaseAdmin.from("profiles").upsert({ id: userId, email: data.email, display_name: data.name || null });
    }
    const { data: existing } = await supabaseAdmin.from("memberships").select("id").eq("tenant_id", data.tenantId).eq("user_id", userId).maybeSingle();
    if (existing) throw new Error("Esta pessoa já faz parte da empresa");
    const { error } = await supabaseAdmin.from("memberships").insert({ tenant_id: data.tenantId, user_id: userId, role: data.role, status: "active" });
    if (error) throw new Error(error.message);
    if (invited) return { ok: true, created, emailSent: true, warning: null };
    if (useLovable) return { ok: true, created, emailSent: false, warning: 'Pessoa adicionada. Ela já tinha conta e entra com a senha atual; se esqueceu, use "Enviar acesso".' };
    try {
      await sendAccountEmail(data.tenantId,data.email,'Seu acesso ao O3 Trade','Olá, '+(data.name||data.email)+'!\n\nSeu acesso foi liberado.\nE-mail: '+data.email+(password?'\nSenha provisória: '+password+'\nTroque a senha em Minha conta após entrar.':'\nUse sua senha atual ou a verificação por e-mail.')+'\n\nAcesse: '+appOrigin()+'/auth');
      return {ok:true,created,emailSent:true,warning:null};
    }catch{return {ok:true,created,emailSent:false,warning:'Usuário criado, mas o e-mail não foi enviado. Confira o remetente e use Enviar acesso.'};}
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

export const resetTeamPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: s(i.tenantId, 64), membershipId: s(i.membershipId, 64) }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, data.tenantId);
    const { data: m } = await context.supabase.from("memberships").select("user_id").eq("status", "active").eq("tenant_id", data.tenantId).eq("id", data.membershipId).maybeSingle();
    if (!m) throw new Error("Usuário não encontrado nesta empresa");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
const {data: account} = await supabaseAdmin.auth.admin.getUserById(m.user_id);
    if (!account.user?.email) throw new Error('E-mail do usuário não encontrado');
    const {sendAccessLink} = await import('./access-email.server');
    await sendAccessLink(data.tenantId, account.user.email, 'recovery');
    return {emailSent:true};
  });
