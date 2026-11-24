// Análise de humor/suporte de um grupo via IA (server-only).
import { generateCached } from "./ai.server";
import { supportThreadStats, type PendingQuestion } from "./mvp-insights";

export type SupportInsights = {
  analyzed: number;
  sentiment: { positive: number; neutral: number; negative: number };
  mood: "Positivo" | "Neutro" | "Negativo";
  criticalUsers: { name: string; phone: string | null; reason: string; severity: "alta" | "media" | "baixa" }[];
  frictionTopics: { topic: string; severity: "alta" | "media" | "baixa"; score: number }[];
  summary: string[];
  actions: string[];
  unanswered: number;
  questions: number;
  answered: number;
  resolved: number;
  pending: PendingQuestion[];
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
  questions: 0,
  answered: 0,
  resolved: 0,
  pending: [],
};

const CACHE_MS = 6 * 3_600_000;
type NativeScope = {messages:{body:string|null;sender_name:string|null;sender_phone:string|null;sent_at:string;from_me:boolean}[];userId:string;sourceId:string;playbook?:string};

export async function getSupportInsightsImpl(groupId: string, days: number, force = false, native?:NativeScope): Promise<SupportInsights> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data: rows } = native ? {data: [...native.messages].reverse()} : await supabaseAdmin
    .from("whatsapp_messages")
    .select("body, sender_name, sender_phone, sent_at, from_me")
    .eq("group_id", groupId)
    .gte("sent_at", since)
    .order("sent_at", { ascending: false })
    .limit(300);

  const msgs = (rows ?? []).filter((r) => r.body && r.body.trim().length > 1).reverse();
  if (msgs.length === 0) return EMPTY;

  const st = supportThreadStats(msgs);
  const unanswered = st.pending.length;
  const stats = { unanswered, questions: st.questions, answered: st.answered, resolved: st.resolved, pending: st.pending.slice(-5) };

  const transcript = msgs
    .map((m) => `[${m.sent_at.slice(0, 16)}] ${m.from_me ? "EMPRESA" : `${m.sender_name ?? "?"} (${m.sender_phone ?? "-"})`}: ${m.body!.slice(0, 300)}`)
    .join("\n");

  const system =
    "Você é analista de suporte ao cliente. Analise mensagens de um grupo de WhatsApp e responda APENAS com JSON válido, sem markdown, no formato: " +
    '{"sentiment":{"positive":int,"neutral":int,"negative":int},"criticalUsers":[{"name":str,"phone":str|null,"reason":str,"severity":"alta"|"media"|"baixa"}],"frictionTopics":[{"topic":str,"severity":"alta"|"media"|"baixa","score":int 0-100}],"summary":[str],"actions":[str]}. ' +
    "sentiment em porcentagens somando 100. criticalUsers = membros com humor negativo/irritados/insatisfeitos (máx 8). frictionTopics = problemas recorrentes (máx 5). summary = 3 tópicos curtos do que aconteceu. actions = 3 ações recomendadas. Ignore mensagens da EMPRESA no humor. Tudo em português.";

  // Reaproveita a última análise (até 6h) para economizar IA, salvo "Atualizar".
  let cachedText: string | null = null;
  if (!force) {
    const { data: hit } = await supabaseAdmin
      .from("ai_generations")
      .select("generated_content, prompt")
      .eq("generation_type", "support_insights")
      .eq("source_id", `${native?.sourceId??groupId}:${days}`)
      .gte("created_at", new Date(Date.now() - CACHE_MS).toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    cachedText = hit?.generated_content ?? null;
  }

  try {
    const { text } = cachedText ? { text: cachedText } : await generateCached({
      userId: native?.userId??"00000000-0000-0000-0000-000000000000",
      system,
      prompt: transcript,
      generationType: "support_insights",
      sourceType: "group",
      sourceId: `${native?.sourceId??groupId}:${days}`,
      skipCache: force,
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
      ...stats,
    };
  } catch (e) {
    console.error("support insights", e);
    return { ...EMPTY, analyzed: msgs.length, ...stats, error: "Não foi possível analisar o humor agora." };
  }
}

export type CommunitySupport = Omit<SupportInsights, "criticalUsers"> & {
  criticalUsers: (SupportInsights["criticalUsers"][number] & { group_id: string; group_name: string })[];
  criticalGroups: { group_id: string; name: string; mood: string; negative: number; unanswered: number; critical: number; score: number }[];
  groupsAnalyzed: number;
};

const SEV_W = { alta: 3, media: 2, baixa: 1 } as const;

// Humor juntando os grupos mais ativos do período.
export async function getCommunitySupportImpl(days: number, force = false): Promise<CommunitySupport> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const [{ data: msgs }, { data: groups }] = await Promise.all([
    supabaseAdmin.from("whatsapp_messages").select("group_id").eq("is_group", true).eq("from_me", false).gte("sent_at", since).limit(10000),
    supabaseAdmin.from("whatsapp_groups").select("group_id, name"),
  ]);
  const names = new Map((groups ?? []).map((g) => [g.group_id as string, (g.name as string) ?? "Grupo"]));
  const counts = new Map<string, number>();
  for (const m of msgs ?? []) if (m.group_id) counts.set(m.group_id, (counts.get(m.group_id) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([g]) => g);

  const results: { gid: string; r: SupportInsights }[] = [];
  for (let i = 0; i < top.length; i += 4) {
    const batch = await Promise.all(top.slice(i, i + 4).map(async (gid) => ({ gid, r: await getSupportInsightsImpl(gid, days, force) })));
    results.push(...batch);
  }
  const ok = results.filter((x) => x.r.analyzed > 0 && !x.r.error);
  const total = ok.reduce((a, x) => a + x.r.analyzed, 0);
  const w = (k: "positive" | "neutral" | "negative") =>
    total ? Math.round(ok.reduce((a, x) => a + x.r.sentiment[k] * x.r.analyzed, 0) / total) : 0;
  const sentiment = { positive: w("positive"), neutral: w("neutral"), negative: w("negative") };
  const mood = sentiment.negative >= 30 ? "Negativo" : sentiment.positive >= sentiment.neutral ? "Positivo" : "Neutro";

  const criticalUsers = ok
    .flatMap((x) => x.r.criticalUsers.map((u) => ({ ...u, group_id: x.gid, group_name: names.get(x.gid) ?? "Grupo" })))
    .sort((a, b) => (SEV_W[b.severity] ?? 0) - (SEV_W[a.severity] ?? 0))
    .slice(0, 15);
  const friction = ok.flatMap((x) => x.r.frictionTopics).sort((a, b) => b.score - a.score).slice(0, 6);
  const criticalGroups = ok
    .map((x) => {
      const sev = x.r.criticalUsers.reduce((a, u) => a + (SEV_W[u.severity] ?? 1), 0);
      return {
        group_id: x.gid,
        name: names.get(x.gid) ?? "Grupo",
        mood: x.r.mood,
        negative: x.r.sentiment.negative,
        unanswered: x.r.unanswered,
        critical: x.r.criticalUsers.length,
        score: x.r.sentiment.negative + sev * 5 + x.r.unanswered * 3,
      };
    })
    .filter((g) => g.score > 0)
    .sort((a, b) => b.score - a.score);

  return {
    analyzed: total,
    sentiment,
    mood,
    criticalUsers,
    frictionTopics: friction,
    summary: ok.slice(0, 3).flatMap((x) => x.r.summary.slice(0, 1).map((t) => `${names.get(x.gid)}: ${t}`)),
    actions: [...new Set(ok.flatMap((x) => x.r.actions))].slice(0, 5),
    unanswered: ok.reduce((a, x) => a + x.r.unanswered, 0),
    questions: ok.reduce((a, x) => a + x.r.questions, 0),
    answered: ok.reduce((a, x) => a + x.r.answered, 0),
    resolved: ok.reduce((a, x) => a + x.r.resolved, 0),
    pending: ok.flatMap((x) => x.r.pending).slice(0, 10),
    criticalGroups,
    groupsAnalyzed: ok.length,
    error: top.length > 0 && ok.length === 0 && results.some((x) => x.r.error) ? "Não foi possível analisar o humor agora." : undefined,
  };
}

// Sugestão de resposta para a última pergunta/reclamação pendente do grupo.
export async function suggestSupportReplyImpl(groupId: string, native?:NativeScope): Promise<{ reply: string; target: string | null }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = native ? {data:[...native.messages].reverse()} : await supabaseAdmin
    .from("whatsapp_messages")
    .select("body, sender_name, from_me, sent_at")
    .eq("group_id", groupId)
    .order("sent_at", { ascending: false })
    .limit(40);
  const msgs = (data ?? []).filter((m) => m.body && m.body.trim().length > 1).reverse();
  if (msgs.length === 0) return { reply: "", target: null };
  const lastCompany = msgs.map((m) => m.from_me).lastIndexOf(true);
  const pending = msgs.slice(lastCompany + 1).filter((m) => !m.from_me);
  const target = pending.at(-1)?.sender_name ?? null;
  const transcript = msgs
    .map((m) => `${m.from_me ? "EMPRESA" : m.sender_name ?? "Membro"}: ${m.body!.slice(0, 300)}`)
    .join("\n");
  const { approvedPlaybookText } = await import("./group-playbook.server");
  const playbook = native ? native.playbook??'' : await approvedPlaybookText(groupId);
  const { text } = await generateCached({
    userId: native?.userId??"00000000-0000-0000-0000-000000000000",
    system:
      "Você é atendente de suporte ao cliente da Azify num grupo de WhatsApp. Escreva UMA resposta curta (até 4 linhas), cordial e objetiva, em português, para a última pergunta ou reclamação de membro ainda sem resposta. Se houver nome, cumprimente pelo primeiro nome. Não invente prazos nem dados. Responda apenas com o texto da mensagem." +
      (playbook ? `\n\nPlaybook aprovado deste grupo (use como fonte prioritária):\n${playbook}` : ""),
    prompt: transcript,
    generationType: "support_reply",
    sourceType: "group",
    sourceId: native?.sourceId??groupId,
  });
  return { reply: text.trim(), target };
}
