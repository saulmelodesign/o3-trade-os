import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Ctx = { supabase: any; userId: string };
const UUID = /^[0-9a-f-]{36}$/i;

// Acesso à conversa é conferido com o cliente do usuário (RLS escopa vendedor à própria conexão).
async function ownConversation(sb: any, tenantId: string, conversationId: string) {
  if (!UUID.test(tenantId) || !UUID.test(conversationId)) throw new Error("Dados inválidos");
  const { data: ok } = await sb.rpc("is_tenant_member", { _tenant: tenantId });
  if (!ok) throw new Error("Sem acesso a esta empresa");
  const { data } = await sb.from("conversations").select("id").eq("tenant_id", tenantId).eq("id", conversationId).maybeSingle();
  if (!data) throw new Error("Conversa não encontrada");
}

type In = { tenantId: string; conversationId: string; date: string; time: string; durationMin: number; title: string; location?: string; meetingUrl?: string; appointmentId?: string | null };
export const scheduleInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: In) => {
    if (i.appointmentId && !UUID.test(i.appointmentId)) throw new Error("Agendamento inválido");
    if (String(i.title ?? "").length > 120 || String(i.location ?? "").length > 300 || String(i.meetingUrl ?? "").length > 500) throw new Error("Texto longo demais");
    return i;
  })
  .handler(async ({ data, context }) => {
    const { supabase: sb, userId } = context as Ctx;
    await ownConversation(sb, data.tenantId, data.conversationId);
    const { data: prof } = await sb.from("profiles").select("display_name,email").eq("id", userId).maybeSingle();
    const { data: mine } = await sb.rpc("my_membership", { _tenant: data.tenantId });
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { scheduleInviteCore } = await import("./invites.server");
    void mine;
    return scheduleInviteCore(supabaseAdmin, { ...data, actor: prof?.display_name || prof?.email || "Equipe" });
  });

export const cancelInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; conversationId: string; appointmentId: string }) => { if (!UUID.test(i.appointmentId)) throw new Error("Agendamento inválido"); return i; })
  .handler(async ({ data, context }) => {
    await ownConversation((context as Ctx).supabase, data.tenantId, data.conversationId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { cancelInviteCore } = await import("./invites.server");
    return cancelInviteCore(supabaseAdmin, data.tenantId, data.conversationId, data.appointmentId);
  });

export const listConversationInvites = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; conversationId: string }) => i)
  .handler(async ({ data, context }) => {
    const sb = (context as Ctx).supabase;
    await ownConversation(sb, data.tenantId, data.conversationId);
    const { data: aps } = await sb.from("appointments").select("id,title,starts_at,ends_at,status,version,public_token,location,meeting_url,owner_membership_id").eq("tenant_id", data.tenantId).eq("conversation_id", data.conversationId).order("starts_at", { ascending: false }).limit(10);
    const ids = (aps ?? []).map((a: any) => a.id);
    const { data: dels } = ids.length ? await sb.from("appointment_deliveries").select("appointment_id,version,recipient,channel,kind,status,reason").in("appointment_id", ids).order("created_at", { ascending: false }) : { data: [] };
    const { inviteLink } = await import("./invites.server");
    return (aps ?? []).map((a: any) => ({ ...a, public_token: undefined, link: a.public_token ? inviteLink(a.public_token) : null, deliveries: (dels ?? []).filter((d: any) => d.appointment_id === a.id && d.version === a.version) }));
  });

// Página pública do convite: só dados essenciais, por link opaco com validade.
export const getPublicInvite = createServerFn({ method: "GET" })
  .inputValidator((i: { token: string }) => { if (!/^[0-9a-f]{48}$/.test(i.token)) throw new Error("Link inválido"); return i; })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ap } = await supabaseAdmin.from("appointments").select("title,starts_at,ends_at,status,location,meeting_url,token_expires_at").eq("public_token", data.token).maybeSingle();
    if (!ap || (ap.token_expires_at && new Date(ap.token_expires_at).getTime() < Date.now())) return null;
    return { title: ap.title as string, startsAt: ap.starts_at as string, endsAt: ap.ends_at as string, status: ap.status as string, location: ap.location as string | null, meetingUrl: ap.meeting_url as string | null };
  });
