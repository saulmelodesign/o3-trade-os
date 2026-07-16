// AI content suggestions for WhatsApp groups + direct posting.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export type ContentSuggestion = { title: string; body: string };

export const suggestGroupContent = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ groupId: z.string().min(1) }).parse(d),
  )
  .handler(async ({ data }): Promise<{ ok: true; suggestions: ContentSuggestion[] } | { ok: false; error: string }> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) return { ok: false, error: "LOVABLE_API_KEY ausente" };

    const sb = await admin();
    const { data: gRow } = await sb.from("whatsapp_groups").select("name, description").eq("group_id", data.groupId).maybeSingle();
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { data: msgs } = await sb.from("whatsapp_messages")
      .select("body, sentiment, sent_at")
      .eq("group_id", data.groupId).gte("sent_at", since)
      .neq("message_type", "group-seed")
      .order("sent_at", { ascending: false }).limit(60);

    const recentText = (msgs ?? [])
      .map((m) => (m as { body: string | null }).body)
      .filter(Boolean).slice(0, 30).join("\n- ");

    const { createLovableAiGatewayProvider } = await import("./ai-gateway.server");
    const { generateText } = await import("ai");
    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-3-flash-preview");

    const prompt = `Você é um estrategista de conteúdo para comunidades no WhatsApp.

Grupo: "${gRow?.name ?? "—"}"
Descrição: ${gRow?.description ?? "—"}

Últimas mensagens (amostra):
- ${recentText || "(sem mensagens recentes)"}

Gere 3 sugestões de post para engajar o grupo. Cada post deve ter título curto + corpo (1-2 parágrafos, tom conversacional, em pt-BR, com emoji moderado).
Responda APENAS um JSON: {"suggestions":[{"title":"...","body":"..."}, ...]}`;

    try {
      const { text } = await generateText({ model, prompt, temperature: 0.7 });
      const jsonStr = text.match(/\{[\s\S]*\}/)?.[0] ?? "{}";
      const parsed = JSON.parse(jsonStr) as { suggestions?: ContentSuggestion[] };
      return { ok: true, suggestions: (parsed.suggestions ?? []).slice(0, 3) };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  });

export const postToGroup = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ groupId: z.string().min(1), message: z.string().min(1) }).parse(d),
  )
  .handler(async ({ data }) => {
    const z = await import("./zapi.server");
    const res = await z.sendText(data.groupId, data.message, 1);
    return { ok: res.ok, status: res.status, raw: res.raw.slice(0, 200) };
  });

// Send a native WhatsApp poll to a group via Z-API.
export const postPollToGroup = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({
      groupId: z.string().min(1),
      question: z.string().min(2).max(255),
      options: z.array(z.string().min(1).max(100)).min(2).max(12),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const z = await import("./zapi.server");
    // Group ids on Z-API vem em formatos variados (xxxxx-yyyy, xxxxx@g.us).
    // O endpoint /send-poll aceita o id sem sufixo "@g.us"; strip para segurança.
    const gid = data.groupId.replace(/@g\.us$/i, "").trim();
    const res = await z.sendPoll(gid, data.question, data.options);
    let errorMessage: string | null = null;
    try {
      const j = JSON.parse(res.raw) as { error?: string; message?: string };
      errorMessage = j?.error ?? j?.message ?? null;
    } catch { /* keep null */ }
    return { ok: res.ok, status: res.status, raw: res.raw, errorMessage };
  });

// AI-generated poll suggestion for a group.
export const suggestGroupPoll = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ groupId: z.string().min(1) }).parse(d))
  .handler(async ({ data }): Promise<{ ok: true; question: string; options: string[] } | { ok: false; error: string }> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) return { ok: false, error: "LOVABLE_API_KEY ausente" };

    const sb = await admin();
    const { data: gRow } = await sb.from("whatsapp_groups").select("name, description").eq("group_id", data.groupId).maybeSingle();

    const { createLovableAiGatewayProvider } = await import("./ai-gateway.server");
    const { generateText } = await import("ai");
    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-3-flash-preview");

    const prompt = `Crie uma enquete envolvente para o grupo de WhatsApp.
Grupo: "${gRow?.name ?? "—"}" — ${gRow?.description ?? ""}.
Tom pt-BR informal, pergunta curta (até 80 chars), 3 a 4 opções curtas e distintas.
Responda APENAS JSON: {"question":"...","options":["...","..."]}`;
    try {
      const { text } = await generateText({ model, prompt, temperature: 0.7 });
      const jsonStr = text.match(/\{[\s\S]*\}/)?.[0] ?? "{}";
      const parsed = JSON.parse(jsonStr) as { question?: string; options?: string[] };
      if (!parsed.question || !parsed.options?.length) return { ok: false, error: "IA não retornou enquete válida" };
      return { ok: true, question: parsed.question, options: parsed.options.slice(0, 4) };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  });

// Transform a news topic or URL into a catchy WhatsApp post.
// Uses Google Search grounding via Gemini to find a real article.
export const suggestFromNews = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({
      groupId: z.string().min(1),
      topic: z.string().min(2).max(200),
    }).parse(d),
  )
  .handler(async ({ data }): Promise<{ ok: true; title: string; description: string; url: string } | { ok: false; error: string }> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) return { ok: false, error: "LOVABLE_API_KEY ausente" };

    const sb = await admin();
    const { data: gRow } = await sb.from("whatsapp_groups").select("name, description").eq("group_id", data.groupId).maybeSingle();

    const { createLovableAiGatewayProvider } = await import("./ai-gateway.server");
    const { generateText } = await import("ai");
    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-2.5-flash");

    const isUrl = /^https?:\/\//i.test(data.topic.trim());
    const prompt = isUrl
      ? `Acesse seu conhecimento sobre o link ${data.topic} e crie um post curto para WhatsApp.
Grupo: "${gRow?.name ?? "—"}" — ${gRow?.description ?? ""}.
Use tom pt-BR informal, com 1 emoji. Responda APENAS JSON:
{"title":"título chamativo até 80 chars","description":"resumo em 2 linhas","url":"${data.topic}"}`
      : `Crie um post de notícia para o grupo de WhatsApp sobre o tema: "${data.topic}".
Grupo: "${gRow?.name ?? "—"}" — ${gRow?.description ?? ""}.
Inclua um link real e relevante (notícia recente quando possível). Tom pt-BR informal com 1 emoji.
Responda APENAS JSON:
{"title":"título chamativo até 80 chars","description":"resumo em 2 linhas","url":"https://..."}`;
    try {
      const { text } = await generateText({ model, prompt, temperature: 0.7 });
      const jsonStr = text.match(/\{[\s\S]*\}/)?.[0] ?? "{}";
      const parsed = JSON.parse(jsonStr) as { title?: string; description?: string; url?: string };
      if (!parsed.title || !parsed.description) return { ok: false, error: "IA não retornou conteúdo válido" };
      return { ok: true, title: parsed.title, description: parsed.description, url: parsed.url ?? data.topic };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  });

// Generate a post from a free-form idea (textarea input).
export const suggestFromIdea = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({
      groupId: z.string().min(1),
      idea: z.string().min(2).max(2000),
    }).parse(d),
  )
  .handler(async ({ data }): Promise<{ ok: true; title: string; body: string } | { ok: false; error: string }> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) return { ok: false, error: "LOVABLE_API_KEY ausente" };

    const sb = await admin();
    const { data: gRow } = await sb.from("whatsapp_groups").select("name, description").eq("group_id", data.groupId).maybeSingle();

    const { createLovableAiGatewayProvider } = await import("./ai-gateway.server");
    const { generateText } = await import("ai");
    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-3-flash-preview");

    const prompt = `Você é um gestor de comunidade no WhatsApp.
Grupo: "${gRow?.name ?? "—"}" — ${gRow?.description ?? ""}.
Transforme a ideia abaixo em um post envolvente em pt-BR, tom conversacional, com 1-2 emojis.

Ideia: """${data.idea}"""

Responda APENAS JSON: {"title":"título curto","body":"corpo do post (1-3 parágrafos)"}`;
    try {
      const { text } = await generateText({ model, prompt, temperature: 0.75 });
      const jsonStr = text.match(/\{[\s\S]*\}/)?.[0] ?? "{}";
      const parsed = JSON.parse(jsonStr) as { title?: string; body?: string };
      if (!parsed.title || !parsed.body) return { ok: false, error: "IA não retornou conteúdo" };
      return { ok: true, title: parsed.title, body: parsed.body };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  });

// Generate birthday greeting for a member.
export const suggestBirthdayMessage = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ name: z.string().min(1), groupName: z.string().optional() }).parse(d),
  )
  .handler(async ({ data }): Promise<{ ok: true; message: string } | { ok: false; error: string }> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) return { ok: false, error: "LOVABLE_API_KEY ausente" };
    const { createLovableAiGatewayProvider } = await import("./ai-gateway.server");
    const { generateText } = await import("ai");
    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-3-flash-preview");
    const prompt = `Crie uma mensagem curta de feliz aniversário em pt-BR para "${data.name}"${data.groupName ? ` no grupo "${data.groupName}"` : ""}. Tom caloroso e profissional, 2-3 linhas, com 2-3 emojis. Responda APENAS o texto.`;
    try {
      const { text } = await generateText({ model, prompt, temperature: 0.8 });
      return { ok: true, message: text.trim() };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  });

// Generate welcome message template.
export const suggestWelcomeMessage = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ groupId: z.string().min(1) }).parse(d))
  .handler(async ({ data }): Promise<{ ok: true; template: string } | { ok: false; error: string }> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) return { ok: false, error: "LOVABLE_API_KEY ausente" };
    const sb = await admin();
    const { data: gRow } = await sb.from("whatsapp_groups").select("name, description").eq("group_id", data.groupId).maybeSingle();
    const { createLovableAiGatewayProvider } = await import("./ai-gateway.server");
    const { generateText } = await import("ai");
    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-3-flash-preview");
    const prompt = `Crie um template de mensagem de boas-vindas em pt-BR para novos membros do grupo "${gRow?.name ?? ""}" — ${gRow?.description ?? ""}. Use {nome} como placeholder. Tom acolhedor, 3-4 linhas, com 2 emojis. Responda APENAS o texto do template.`;
    try {
      const { text } = await generateText({ model, prompt, temperature: 0.7 });
      return { ok: true, template: text.trim() };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  });

