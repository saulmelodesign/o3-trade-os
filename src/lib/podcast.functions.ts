// Podcast management: episodes, guests and reminders (3-day/1-day/1-hour
// before recording). Reminders are flushed by /api/public/hooks/run-podcast-reminders.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export type PodcastEpisode = {
  id: string;
  title: string;
  description: string | null;
  record_at: string | null;
  publish_at: string | null;
  location: string | null;
  status: string;
  guests_count: number;
};

export type PodcastGuest = {
  id: string;
  episode_id: string;
  name: string;
  phone: string | null;
  role: string;
  confirmed: boolean;
};

export type PodcastReminder = {
  id: string;
  episode_id: string;
  guest_id: string;
  send_at: string;
  kind: string;
  message: string;
  status: string;
  sent_at: string | null;
};

export type PodcastEpisodeDetail = {
  episode: PodcastEpisode;
  guests: PodcastGuest[];
  reminders: PodcastReminder[];
};

export const listEpisodes = createServerFn({ method: "GET" }).handler(
  async (): Promise<PodcastEpisode[]> => {
    const sb = await admin();
    const { data, error } = await sb.from("podcast_episodes")
      .select("*").order("record_at", { ascending: true, nullsFirst: false });
    if (error) throw new Error(error.message);
    const ids = (data ?? []).map((e) => e.id);
    const counts = new Map<string, number>();
    if (ids.length) {
      const { data: gs } = await sb.from("podcast_guests").select("episode_id").in("episode_id", ids);
      for (const g of gs ?? []) counts.set(g.episode_id, (counts.get(g.episode_id) ?? 0) + 1);
    }
    return (data ?? []).map((e) => ({
      id: e.id, title: e.title, description: e.description,
      record_at: e.record_at, publish_at: e.publish_at,
      location: e.location, status: e.status,
      guests_count: counts.get(e.id) ?? 0,
    }));
  },
);

export const getEpisodeDetail = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<PodcastEpisodeDetail> => {
    const sb = await admin();
    const [{ data: ep, error: e1 }, { data: gs }, { data: rs }] = await Promise.all([
      sb.from("podcast_episodes").select("*").eq("id", data.id).maybeSingle(),
      sb.from("podcast_guests").select("*").eq("episode_id", data.id).order("created_at"),
      sb.from("podcast_reminders").select("*").eq("episode_id", data.id).order("send_at"),
    ]);
    if (e1 || !ep) throw new Error("Episódio não encontrado");
    return {
      episode: {
        id: ep.id, title: ep.title, description: ep.description,
        record_at: ep.record_at, publish_at: ep.publish_at,
        location: ep.location, status: ep.status, guests_count: (gs ?? []).length,
      },
      guests: (gs ?? []) as PodcastGuest[],
      reminders: (rs ?? []) as PodcastReminder[],
    };
  });

export const upsertEpisode = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid().optional(),
    title: z.string().min(1).max(200),
    description: z.string().nullable().optional(),
    record_at: z.string().nullable().optional(),
    publish_at: z.string().nullable().optional(),
    location: z.string().nullable().optional(),
    status: z.enum(["scheduled", "recorded", "published"]).default("scheduled"),
  }).parse(d))
  .handler(async ({ data }): Promise<{ id: string }> => {
    const sb = await admin();
    if (data.id) {
      const { error } = await sb.from("podcast_episodes")
        .update({
          title: data.title, description: data.description ?? null,
          record_at: data.record_at ?? null, publish_at: data.publish_at ?? null,
          location: data.location ?? null, status: data.status,
        } as never).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: row, error } = await sb.from("podcast_episodes").insert({
      title: data.title, description: data.description ?? null,
      record_at: data.record_at ?? null, publish_at: data.publish_at ?? null,
      location: data.location ?? null, status: data.status,
    } as never).select("id").single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const deleteEpisode = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const { error } = await sb.from("podcast_episodes").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const addGuest = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({
    episode_id: z.string().uuid(),
    name: z.string().min(1).max(120),
    phone: z.string().nullable().optional(),
    role: z.enum(["host", "convidado"]).default("convidado"),
  }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const phone = data.phone ? data.phone.replace(/\D/g, "") : null;
    const { error } = await sb.from("podcast_guests").insert({
      episode_id: data.episode_id, name: data.name, phone, role: data.role,
    } as never);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeGuest = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const { error } = await sb.from("podcast_guests").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const toggleGuestConfirmed = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), confirmed: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const { error } = await sb.from("podcast_guests").update({ confirmed: data.confirmed } as never).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const REMINDER_KINDS = [
  { kind: "D-3", offsetMs: -3 * 86_400_000 },
  { kind: "D-1", offsetMs: -1 * 86_400_000 },
  { kind: "H-1", offsetMs: -60 * 60_000 },
];

export const generateReminders = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ episode_id: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<{ created: number }> => {
    const sb = await admin();
    const { data: ep } = await sb.from("podcast_episodes")
      .select("title, record_at, location").eq("id", data.episode_id).maybeSingle();
    if (!ep?.record_at) throw new Error("Defina a data de gravação primeiro");

    const { data: guests } = await sb.from("podcast_guests")
      .select("id, name, phone").eq("episode_id", data.episode_id);
    if (!guests?.length) throw new Error("Adicione convidados primeiro");

    const { data: existing } = await sb.from("podcast_reminders")
      .select("guest_id, kind").eq("episode_id", data.episode_id);
    const existsKey = new Set((existing ?? []).map((r) => `${r.guest_id}|${r.kind}`));

    const recordAt = new Date(ep.record_at).getTime();
    const recordIso = new Date(recordAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
    const loc = ep.location ? ` em ${ep.location}` : "";

    const rows: Array<{
      episode_id: string; guest_id: string; send_at: string;
      kind: string; message: string; status: string;
    }> = [];
    for (const g of guests) {
      if (!g.phone) continue;
      for (const r of REMINDER_KINDS) {
        if (existsKey.has(`${g.id}|${r.kind}`)) continue;
        const sendAt = new Date(recordAt + r.offsetMs);
        if (sendAt.getTime() < Date.now() - 60_000) continue;
        const intro = r.kind === "H-1" ? "Em 1 hora" : r.kind === "D-1" ? "Amanhã" : "Em 3 dias";
        const message = `Olá ${g.name}! ${intro} é a gravação de "${ep.title}"${loc}, em ${recordIso} (horário de Brasília). Avise se precisar de algo. 🎙️`;
        rows.push({
          episode_id: data.episode_id, guest_id: g.id,
          send_at: sendAt.toISOString(), kind: r.kind, message, status: "pending",
        });
      }
    }
    if (rows.length === 0) return { created: 0 };
    const { error } = await sb.from("podcast_reminders").insert(rows as never);
    if (error) throw new Error(error.message);
    return { created: rows.length };
  });

export const updateReminderSendAt = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), send_at: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const iso = new Date(data.send_at).toISOString();
    const { error } = await sb.from("podcast_reminders").update({ send_at: iso, status: "pending" } as never).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const broadcastToGuests = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({
    guest_ids: z.array(z.string().uuid()).min(1),
    message: z.string().min(1).max(2000),
  }).parse(d))
  .handler(async ({ data }): Promise<{ sent: number; failed: number }> => {
    const sb = await admin();
    const { sendText } = await import("./zapi.server");
    const { data: guests } = await sb.from("podcast_guests").select("id, phone").in("id", data.guest_ids);
    let sent = 0, failed = 0;
    for (const g of guests ?? []) {
      const phone = (g.phone ?? "").replace(/\D/g, "");
      if (!phone) { failed++; continue; }
      try {
        const r = await sendText(phone, data.message, 1);
        if (r.ok) sent++; else failed++;
      } catch { failed++; }
    }
    return { sent, failed };
  });

export const updateReminderMessage = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), message: z.string().min(1).max(2000) }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const { error } = await sb.from("podcast_reminders").update({ message: data.message } as never).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteReminder = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const { error } = await sb.from("podcast_reminders").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const suggestPodcastMessage = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({
    episode_id: z.string().uuid(),
    kind: z.enum(["invite", "D-3", "D-1", "H-1", "thanks"]),
    guest_name: z.string().optional(),
  }).parse(d))
  .handler(async ({ data }): Promise<{ ok: true; message: string } | { ok: false; error: string }> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) return { ok: false, error: "LOVABLE_API_KEY ausente" };
    const sb = await admin();
    const { data: ep } = await sb.from("podcast_episodes")
      .select("title, description, record_at, location").eq("id", data.episode_id).maybeSingle();
    if (!ep) return { ok: false, error: "Episódio não encontrado" };

    const { createLovableAiGatewayProvider } = await import("./ai-gateway.server");
    const { generateText } = await import("ai");
    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-3-flash-preview");
    const when = ep.record_at ? `${new Date(ep.record_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" })} (BRT)` : "(data a definir)";
    const kindMap: Record<string, string> = {
      invite: "convite formal para participar do episódio",
      "D-3": "lembrete 3 dias antes da gravação",
      "D-1": "lembrete na véspera da gravação",
      "H-1": "lembrete 1 hora antes da gravação",
      thanks: "agradecimento pós-gravação",
    };
    const prompt = `Crie uma mensagem de WhatsApp em pt-BR, tom profissional e cordial, com 1-2 emojis.
Contexto: ${kindMap[data.kind]}.
Episódio: "${ep.title}". Descrição: ${ep.description ?? "—"}.
Data/hora: ${when}. Local: ${ep.location ?? "—"}.
${data.guest_name ? `Destinatário: ${data.guest_name}` : ""}
Responda APENAS o texto da mensagem (sem aspas).`;
    try {
      const { text } = await generateText({ model, prompt, temperature: 0.7 });
      return { ok: true, message: text.trim() };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  });

// Send all reminders whose send_at <= now and status = pending. Used by cron.
export const runDuePodcastReminders = async (): Promise<{ ran: number; sent: number; failed: number }> => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { sendText } = await import("./zapi.server");
  const { data: due } = await supabaseAdmin.from("podcast_reminders")
    .select("id, guest_id, message")
    .eq("status", "pending")
    .lte("send_at", new Date().toISOString())
    .limit(50);
  if (!due?.length) return { ran: 0, sent: 0, failed: 0 };

  const guestIds = Array.from(new Set(due.map((d) => d.guest_id)));
  const { data: guests } = await supabaseAdmin.from("podcast_guests")
    .select("id, phone").in("id", guestIds);
  const phoneById = new Map((guests ?? []).map((g) => [g.id, g.phone] as const));

  let sent = 0, failed = 0;
  for (const r of due) {
    const phone = phoneById.get(r.guest_id);
    if (!phone) {
      await supabaseAdmin.from("podcast_reminders").update({ status: "failed", error: "sem telefone" } as never).eq("id", r.id);
      failed++;
      continue;
    }
    try {
      const res = await sendText(phone.replace(/\D/g, ""), r.message, 1);
      if (res.ok) {
        await supabaseAdmin.from("podcast_reminders").update({
          status: "sent", sent_at: new Date().toISOString(),
        } as never).eq("id", r.id);
        sent++;
      } else {
        await supabaseAdmin.from("podcast_reminders").update({
          status: "failed", error: res.raw.slice(0, 200),
        } as never).eq("id", r.id);
        failed++;
      }
    } catch (e) {
      await supabaseAdmin.from("podcast_reminders").update({
        status: "failed", error: e instanceof Error ? e.message : String(e),
      } as never).eq("id", r.id);
      failed++;
    }
  }
  return { ran: due.length, sent, failed };
};
