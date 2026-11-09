// Análise de humor/suporte de um grupo via IA (server-only).
import { generateCached } from "./ai.server";

export type SupportInsights = {
  analyzed: number;
  sentiment: { positive: number; neutral: number; negative: number };
  mood: "Positivo" | "Neutro" | "Negativo";
  criticalUsers: { name: string; phone: string | null; reason: string; severity: "alta" | "media" | "baixa" }[];
  frictionTopics: { topic: string; severity: "alta" | "media" | "baixa"; score: number }[];
  summary: string[];
  actions: string[];
  unanswered: number;
  error?: string;
};

const EMPTY: SupportInsights = {
  analyzed: 0,
  sentiment: { positive: 0, neutral: 0, negative: 0 },
  mood: "Neutro",
  criticalUsers: [],
  frictionTopics: [],
  summary: [],
  actions: [],
  unanswered: 0,
};

export async function getSupportInsightsImpl(groupId: string, days: number): Promise<SupportInsights> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data: rows } = await supabaseAdmin
    .from("whatsapp_messages")
    .select("body, sender_name, sender_phone, sent_at, from_me")
    .eq("group_id", groupId)
    .gte("sent_at", since)
    .order("sent_at", { ascending: false })
    .limit(300);

  const msgs = (rows ?? []).filter((r) => r.body && r.body.trim().length > 1).reverse();
  if (msgs.length === 0) return EMPTY;

  // Perguntas de membros sem resposta do número da empresa depois delas.
  let unanswered = 0;
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i]!;
    if (m.from_me || !m.body!.includes("?")) continue;
    if (!msgs.slice(i + 1).some((n) => n.from_me)) unanswered++;
  }

  const transcript = msgs
    .map((m) => `[${m.sent_at.slice(0, 16)}] ${m.from_me ? "EMPRESA" : `${m.sender_name ?? "?"} (${m.sender_phone ?? "-"})`}: ${m.body!.slice(0, 300)}`)
    .join("\n");

  const system =
    "Você é analista de suporte ao cliente. Analise mensagens de um grupo de WhatsApp e responda APENAS com JSON válido, sem markdown, no formato: " +
    '{"sentiment":{"positive":int,"neutral":int,"negative":int},"criticalUsers":[{"name":str,"phone":str|null,"reason":str,"severity":"alta"|"media"|"baixa"}],"frictionTopics":[{"topic":str,"severity":"alta"|"media"|"baixa","score":int 0-100}],"summary":[str],"actions":[str]}. ' +
    "sentiment em porcentagens somando 100. criticalUsers = membros com humor negativo/irritados/insatisfeitos (máx 8). frictionTopics = problemas recorrentes (máx 5). summary = 3 tópicos curtos do que aconteceu. actions = 3 ações recomendadas. Ignore mensagens da EMPRESA no humor. Tudo em português.";

  try {
    const { text } = await generateCached({
      userId: "00000000-0000-0000-0000-000000000000",
      system,
      prompt: transcript,
      generationType: "support_insights",
      sourceType: "group",
      sourceId: groupId,
    });
    const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    const s = json.sentiment ?? {};
    const sentiment = { positive: Number(s.positive) || 0, neutral: Number(s.neutral) || 0, negative: Number(s.negative) || 0 };
    const mood = sentiment.negative >= 30 ? "Negativo" : sentiment.positive >= sentiment.neutral ? "Positivo" : "Neutro";
    return {
      analyzed: msgs.length,
      sentiment,
      mood,
      criticalUsers: Array.isArray(json.criticalUsers) ? json.criticalUsers.slice(0, 8) : [],
      frictionTopics: Array.isArray(json.frictionTopics) ? json.frictionTopics.slice(0, 5) : [],
      summary: Array.isArray(json.summary) ? json.summary.slice(0, 5) : [],
      actions: Array.isArray(json.actions) ? json.actions.slice(0, 5) : [],
      unanswered,
    };
  } catch (e) {
    console.error("support insights", e);
    return { ...EMPTY, analyzed: msgs.length, unanswered, error: "Não foi possível analisar o humor agora." };
  }
}
