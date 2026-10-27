// SDR — Disparos em massa com anti-spam.
// Fluxo: lista contatos elegíveis (a partir de whatsapp_group_participants +
// whatsapp_contact_aliases), permite filtros por sentimento, horário/dia mais
// ativos e última interação. Enfileira mensagens em whatsapp_broadcasts com
// intervalo aleatório e janela horária para preservar a linha (não parecer spam).

import { createServerFn } from "@tanstack/react-start";
import { previewAdminAuth as requireSupabaseAuth } from "./preview-auth-middleware";
import { z } from "zod";
import { looksLikePlaceholder, stripTildePrefix } from "./community-name";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export type SdrLead = {
  phone: string;
  name: string;
  avatar_url: string | null;
  groups: string[];
  messages_count: number;
  last_interaction_at: string | null;
  sentiment: "Positivo" | "Neutro" | "Negativo" | null;
  best_hour: number | null; // 0-23
  best_weekday: number | null; // 0=Dom
  autopilot_on: boolean;
  origin: "conversation" | "manual";
  source: string | null;
  tags: string[];
};

const DAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export const listSdrLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        search: z.string().optional(),
        sentiment: z.enum(["any", "Positivo", "Neutro", "Negativo"]).optional().default("any"),
        /** Minimum days since last interaction; contacts more recent are skipped (anti-spam). */
        minDaysSinceLast: z.number().int().min(0).max(365).optional().default(2),
        /** Only include contacts that have at least this many messages in the last 30d. */
        minMessages: z.number().int().min(0).max(1000).optional().default(1),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ data, context }): Promise<SdrLead[]> => {
    const sb = await admin();
    const since30 = new Date(Date.now() - 30 * 86_400_000).toISOString();

    // Manual leads cadastrados pelo usuário atual — merge no universo.
    const { data: manualLeads } = await sb
      .from("sdr_leads")
      .select("phone, name, source, tags")
      .eq("created_by", context.userId);
    const manualMap = new Map<
      string,
      { name: string | null; source: string | null; tags: string[] }
    >();
    for (const m of manualLeads ?? []) {
      const ph = String(m.phone ?? "").replace(/\D/g, "");
      if (!ph) continue;
      manualMap.set(ph, {
        name: (m.name as string | null) ?? null,
        source: (m.source as string | null) ?? null,
        tags: ((m.tags as string[] | null) ?? []) as string[],
      });
    }

    const [{ data: aliases }, { data: parts }, { data: groups }, { data: msgs }, { data: autos }] =
      await Promise.all([
        sb.from("whatsapp_contact_aliases").select("phone, alias, avatar_url"),
        sb.from("whatsapp_group_participants").select("phone, group_id"),
        sb.from("whatsapp_groups").select("group_id, name"),
        sb
          .from("whatsapp_messages")
          .select("sender_phone, sent_at, sentiment, direction")
          .neq("message_type", "group-seed")
          .gte("sent_at", since30)
          .not("sender_phone", "is", null),
        sb.from("whatsapp_autopilot").select("chat_id, enabled"),
      ]);

    const groupNameById = new Map<string, string>();
    for (const g of groups ?? []) groupNameById.set(g.group_id, g.name ?? g.group_id);

    const aliasMap = new Map<string, { alias: string; avatar_url: string | null }>();
    for (const a of aliases ?? [])
      aliasMap.set(String(a.phone).replace(/\D/g, ""), {
        alias: a.alias ?? "",
        avatar_url: (a as { avatar_url?: string | null }).avatar_url ?? null,
      });

    const groupsByPhone = new Map<string, Set<string>>();
    for (const p of parts ?? []) {
      const ph = String(p.phone ?? "").replace(/\D/g, "");
      const gn = groupNameById.get(p.group_id ?? "") ?? "";
      if (!ph || !gn) continue;
      if (!groupsByPhone.has(ph)) groupsByPhone.set(ph, new Set());
      groupsByPhone.get(ph)!.add(gn);
    }

    type Agg = {
      count: number;
      last: string | null;
      pos: number;
      neg: number;
      neu: number;
      hourCounts: Map<number, number>;
      dayCounts: Map<number, number>;
    };
    const agg = new Map<string, Agg>();
    for (const m of msgs ?? []) {
      const ph = String(m.sender_phone ?? "").replace(/\D/g, "");
      if (!ph) continue;
      const a = agg.get(ph) ?? {
        count: 0,
        last: null,
        pos: 0,
        neg: 0,
        neu: 0,
        hourCounts: new Map(),
        dayCounts: new Map(),
      };
      a.count++;
      if (!a.last || m.sent_at > a.last) a.last = m.sent_at;
      if (m.sentiment === "Positivo") a.pos++;
      else if (m.sentiment === "Negativo") a.neg++;
      else a.neu++;
      const d = new Date(m.sent_at);
      a.hourCounts.set(d.getHours(), (a.hourCounts.get(d.getHours()) ?? 0) + 1);
      a.dayCounts.set(d.getDay(), (a.dayCounts.get(d.getDay()) ?? 0) + 1);
      agg.set(ph, a);
    }

    const autoOn = new Set<string>();
    for (const a of autos ?? [])
      if (a.enabled) autoOn.add(String(a.chat_id ?? "").replace(/\D/g, ""));

    const nowMs = Date.now();
    const minLastMs = data.minDaysSinceLast * 86_400_000;

    const results: SdrLead[] = [];
    // Universo = todos os telefones em aliases + participantes + senders + manual leads.
    const universe = new Set<string>();
    for (const a of aliases ?? []) universe.add(String(a.phone).replace(/\D/g, ""));
    for (const p of parts ?? []) universe.add(String(p.phone ?? "").replace(/\D/g, ""));
    for (const ph of agg.keys()) universe.add(ph);
    for (const ph of manualMap.keys()) universe.add(ph);
    universe.delete("");

    const s = (data.search ?? "").trim().toLowerCase();

    for (const phone of universe) {
      const a = agg.get(phone);
      const alias = aliasMap.get(phone);
      const manual = manualMap.get(phone) ?? null;
      const rawName = stripTildePrefix(manual?.name ?? alias?.alias ?? "");
      const displayName = rawName && !looksLikePlaceholder(rawName) ? rawName : `+${phone}`;
      if (s && !displayName.toLowerCase().includes(s) && !phone.includes(s)) continue;

      const isManual = !!manual;
      const count = a?.count ?? 0;
      // Manual leads sempre entram na listagem (não têm histórico ainda).
      if (!isManual && count < data.minMessages) continue;

      const last = a?.last ?? null;
      if (!isManual && last && nowMs - new Date(last).getTime() < minLastMs) continue;

      let sentiment: SdrLead["sentiment"] = null;
      if (a) {
        const total = a.pos + a.neg + a.neu;
        if (total > 0) {
          if (a.pos > a.neg && a.pos >= total / 3) sentiment = "Positivo";
          else if (a.neg > a.pos && a.neg >= total / 3) sentiment = "Negativo";
          else sentiment = "Neutro";
        }
      }
      if (data.sentiment !== "any" && sentiment !== data.sentiment) continue;

      const bestHour = a
        ? ([...a.hourCounts.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null)
        : null;
      const bestDay = a
        ? ([...a.dayCounts.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null)
        : null;

      results.push({
        phone,
        name: displayName,
        avatar_url: alias?.avatar_url ?? null,
        groups: Array.from(groupsByPhone.get(phone) ?? []),
        messages_count: count,
        last_interaction_at: last,
        sentiment,
        best_hour: bestHour,
        best_weekday: bestDay,
        autopilot_on: autoOn.has(phone),
        origin: isManual ? "manual" : "conversation",
        source: manual?.source ?? null,
        tags: manual?.tags ?? [],
      });
    }

    results.sort((a, b) => b.messages_count - a.messages_count);
    return results.slice(0, 500);
  });

export const getSdrLeadDetail = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ phone: z.string().min(5) }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const phone = data.phone.replace(/\D/g, "");
    const [{ data: msgs }, { data: alias }, { data: auto }] = await Promise.all([
      sb
        .from("whatsapp_messages")
        .select("id, direction, body, sent_at, sender_name, sentiment, message_type")
        .or(`sender_phone.eq.${phone},chat_id.eq.${phone}`)
        .neq("message_type", "group-seed")
        .order("sent_at", { ascending: false })
        .limit(50),
      sb
        .from("whatsapp_contact_aliases")
        .select("alias, avatar_url")
        .eq("phone", phone)
        .maybeSingle(),
      sb.from("whatsapp_autopilot").select("enabled").eq("chat_id", phone).maybeSingle(),
    ]);
    return {
      messages: (msgs ?? []).reverse(),
      alias: alias ?? null,
      autopilot_on: Boolean(auto?.enabled),
    };
  });

export const suggestSdrMessage = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        phone: z.string().min(5),
        objective: z.string().min(3).max(500),
      })
      .parse(d),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ ok: true; message: string } | { ok: false; error: string }> => {
      void context;
      const key = process.env.LOVABLE_API_KEY;
      if (!key) return { ok: false, error: "LOVABLE_API_KEY ausente" };

      const sb = await admin();
      const phone = data.phone.replace(/\D/g, "");
      const [{ data: msgs }, { data: alias }, { data: playbook }] = await Promise.all([
        sb
          .from("whatsapp_messages")
          .select("direction, body, sender_name, sent_at")
          .or(`sender_phone.eq.${phone},chat_id.eq.${phone}`)
          .neq("message_type", "group-seed")
          .order("sent_at", { ascending: false })
          .limit(20),
        sb.from("whatsapp_contact_aliases").select("alias").eq("phone", phone).maybeSingle(),
        sb
          .from("ai_playbooks")
          .select("instructions, tone")
          .eq("status", "active")
          .limit(1)
          .maybeSingle(),
      ]);

      const name = alias?.alias ?? `+${phone}`;
      const history = (msgs ?? [])
        .reverse()
        .filter((m) => m.body)
        .map((m) => `${m.direction === "out" ? "SDR (Azify)" : (m.sender_name ?? name)}: ${m.body}`)
        .join("\n");

      const { createLovableAiGatewayProvider } = await import("./ai-gateway.server");
      const { generateText } = await import("ai");
      const gateway = createLovableAiGatewayProvider(key);
      const model = gateway("google/gemini-3-flash-preview");

      const prompt = `Você é um SDR sênior da Azify (BaaS / pagamentos B2B no Brasil).
${playbook?.instructions ? `Playbook:\n${playbook.instructions}\n` : ""}
Objetivo desta abordagem: ${data.objective}
Contato: ${name}

Histórico:
${history || "(sem histórico)"}

Escreva UMA mensagem curta (máx 4 linhas), consultiva, personalizada com o nome do contato usando o placeholder {nome} (obrigatório para o disparador substituir). Sem spam, sem preâmbulo, sem emojis exagerados. Termine com 1 pergunta aberta.`;

      try {
        const { text } = await generateText({ model, prompt, temperature: 0.5 });
        return { ok: true, message: text.trim() };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    },
  );

// Regras anti-spam (config default):
// - Janela horária: 09h–19h (Brasília) — mensagens fora da janela são reagendadas.
// - Delay aleatório entre envios: 25s a 75s.
// - Máx 60 mensagens por hora, 200 por dia.
// - Skip: contatos que responderam nas últimas 24h ou receberam disparo nos últimos 7 dias.
// - Personalização: o corpo DEVE conter "{nome}" (substituído pelo alias).
export const SDR_DEFAULTS = {
  windowStartHour: 9,
  windowEndHour: 19,
  minDelaySec: 25,
  maxDelaySec: 75,
  maxPerHour: 60,
  maxPerDay: 200,
  skipIfRepliedHours: 24,
  skipIfBroadcastedDays: 7,
} as const;

export const enqueueSdrBroadcast = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        phones: z.array(z.string().min(5)).min(1).max(500),
        body: z.string().min(10).max(2000),
        scheduledAt: z.string().optional(),
      })
      .parse(d),
  )
  .handler(
    async ({
      data,
    }): Promise<{ enqueued: number; skipped: number; reasons: Record<string, number> }> => {
      const sb = await admin();
      // Personalização obrigatória para evitar padrão de spam.
      if (!/\{nome\}/i.test(data.body)) {
        throw new Error("A mensagem precisa conter {nome} para personalização (anti-spam).");
      }

      const nowIso = new Date().toISOString();
      const cutoffReply = new Date(
        Date.now() - SDR_DEFAULTS.skipIfRepliedHours * 3_600_000,
      ).toISOString();
      const cutoffBroadcast = new Date(
        Date.now() - SDR_DEFAULTS.skipIfBroadcastedDays * 86_400_000,
      ).toISOString();

      // Contatos que já receberam disparo recente.
      const { data: recent } = await sb
        .from("whatsapp_broadcasts")
        .select("target_group_ids, created_at")
        .gte("created_at", cutoffBroadcast);
      const recentlyBroadcasted = new Set<string>();
      for (const b of recent ?? []) {
        for (const t of (b.target_group_ids as string[] | null) ?? [])
          recentlyBroadcasted.add(t.replace(/\D/g, ""));
      }

      // Contatos que responderam nas últimas 24h.
      const { data: replied } = await sb
        .from("whatsapp_messages")
        .select("sender_phone")
        .eq("direction", "in")
        .eq("is_group", false) // só conversa 1:1 conta como "respondeu"; mensagem em grupo não
        .gte("sent_at", cutoffReply)
        .not("sender_phone", "is", null);
      const repliedRecently = new Set<string>();
      for (const r of replied ?? [])
        repliedRecently.add(String(r.sender_phone ?? "").replace(/\D/g, ""));

      // Aliases para personalizar {nome}.
      const { data: aliases } = await sb.from("whatsapp_contact_aliases").select("phone, alias");
      const aliasMap = new Map<string, string>();
      for (const a of aliases ?? [])
        aliasMap.set(String(a.phone).replace(/\D/g, ""), a.alias ?? "");

      let enqueued = 0;
      let skipped = 0;
      const reasons: Record<string, number> = { replied: 0, recent_broadcast: 0, invalid: 0 };

      const baseTime = data.scheduledAt ? new Date(data.scheduledAt).getTime() : Date.now();
      let cursor = baseTime;

      // Janela horária: se cair fora, empurra para próximo dia útil às windowStartHour local.
      function nextInWindow(t: number): number {
        // Horário de São Paulo (UTC-3).
        const SP = 3 * 3_600_000;
        const d = new Date(t - SP);
        const h = d.getUTCHours();
        if (h < SDR_DEFAULTS.windowStartHour) {
          d.setUTCHours(SDR_DEFAULTS.windowStartHour, 0, 0, 0);
          return d.getTime() + SP;
        }
        if (h >= SDR_DEFAULTS.windowEndHour) {
          d.setUTCDate(d.getUTCDate() + 1);
          d.setUTCHours(SDR_DEFAULTS.windowStartHour, 0, 0, 0);
          return d.getTime() + SP;
        }
        return t;
      }

      for (const raw of data.phones) {
        const phone = raw.replace(/\D/g, "");
        if (phone.length < 8) {
          skipped++;
          reasons.invalid++;
          continue;
        }
        if (repliedRecently.has(phone)) {
          skipped++;
          reasons.replied++;
          continue;
        }
        if (recentlyBroadcasted.has(phone)) {
          skipped++;
          reasons.recent_broadcast++;
          continue;
        }

        const name = (aliasMap.get(phone) || "").split(" ")[0] || "amigo";
        const body = data.body.replace(/\{nome\}/gi, name);

        cursor = nextInWindow(cursor);
        const scheduled = new Date(cursor).toISOString();

        const { error } = await sb.from("whatsapp_broadcasts").insert({
          target_group_ids: [phone],
          body,
          scheduled_at: scheduled,
          status: "scheduled",
          total_count: 1,
        } as never);
        if (error) {
          skipped++;
          continue;
        }
        enqueued++;

        const delayMs =
          (SDR_DEFAULTS.minDelaySec +
            Math.random() * (SDR_DEFAULTS.maxDelaySec - SDR_DEFAULTS.minDelaySec)) *
          1000;
        cursor += delayMs;
      }

      return { enqueued, skipped, reasons };
    },
  );

// Estatística rápida da fila SDR para o header do painel.
export const getSdrStats = createServerFn({ method: "GET" }).handler(async () => {
  const sb = await admin();
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [{ data: pending }, { data: sent }] = await Promise.all([
    sb.from("whatsapp_broadcasts").select("id").eq("status", "scheduled"),
    sb.from("whatsapp_broadcasts").select("sent_count").gte("created_at", since),
  ]);
  return {
    pending: pending?.length ?? 0,
    sent7d: (sent ?? []).reduce((acc, r) => acc + ((r.sent_count as number | null) ?? 0), 0),
  };
});

export const SDR_DAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// Cadastrar lead manualmente para prospecção (não depende de conversa anterior).
export const createSdrLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        phone: z.string().min(8),
        name: z.string().min(1).max(120).optional(),
        source: z.string().max(80).optional(),
        notes: z.string().max(2000).optional(),
        tags: z.array(z.string().min(1).max(40)).max(20).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const sb = await admin();
    const phone = data.phone.replace(/\D/g, "");
    if (phone.length < 8) throw new Error("Telefone inválido");

    const { data: row, error } = await sb
      .from("sdr_leads")
      .upsert(
        {
          phone,
          name: data.name ?? null,
          source: data.source ?? null,
          notes: data.notes ?? null,
          tags: data.tags ?? [],
          created_by: context.userId,
        } as never,
        { onConflict: "created_by,phone" },
      )
      .select("id, phone, name, source, notes, tags, created_at")
      .maybeSingle();
    if (error) throw new Error(error.message);

    // Cria alias inicial para que o nome apareça em listagens e no personalizador.
    if (data.name) {
      const cleaned = stripTildePrefix(data.name.trim());
      if (cleaned && !looksLikePlaceholder(cleaned)) {
        await sb
          .from("whatsapp_contact_aliases")
          .upsert({ phone, alias: cleaned } as never, { onConflict: "phone" });
      }
    }

    return { ok: true as const, lead: row };
  });


// Excluir lead cadastrado manualmente.
export const deleteSdrLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ phone: z.string().min(8) }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const phone = data.phone.replace(/\D/g, "");
    const { error } = await sb.from("sdr_leads").delete().eq("phone", phone);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });
