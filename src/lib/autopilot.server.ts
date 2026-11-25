// Auto-reply pipeline triggered by the Z-API webhook when autopilot is on.
// Server-only.

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import * as zapi from "@/lib/zapi.server";

export async function maybeAutoReply(chatId: string, phone: string) {
  const { data: ap } = await supabaseAdmin
    .from("whatsapp_autopilot")
    .select("enabled")
    .eq("chat_id", chatId)
    .maybeSingle();
  if (!ap?.enabled) return { skipped: true as const, reason: "off" };

  // Groups: chat id keeps its dash (12345-67890). DMs: only digits.
  const isGroup = chatId.includes("-");
  const sendTo = isGroup ? chatId : phone.replace(/\D/g, "");


  const key = process.env.LOVABLE_API_KEY;
  if (!key) return { skipped: true as const, reason: "no-ai-key" };

  // Pull last 8 messages for context
  const { data: rows } = await supabaseAdmin
    .from("whatsapp_messages")
    .select("body, direction, sender_name")
    .eq("chat_id", chatId)
    .order("sent_at", { ascending: false })
    .limit(8);
  const history = ((rows ?? []) as { body: string | null; direction: string; sender_name: string | null }[])
    .reverse()
    .filter((r) => r.body)
    .map((r) => `${r.direction === "out" ? "SDR (Azify)" : (r.sender_name ?? "Lead")}: ${r.body}`)
    .join("\n");
  if (!history) return { skipped: true as const, reason: "no-history" };

  const { data: aliasRow } = await supabaseAdmin
    .from("whatsapp_contact_aliases")
    .select("alias")
    .eq("phone", phone.replace(/\D/g, ""))
    .maybeSingle();
  const contactName = aliasRow?.alias ?? `+${phone}`;

  const { createLovableAiGatewayProvider } = await import("./ai-gateway.server");
  const { generateText } = await import("ai");
  const { getActivePlaybookText } = await import("./playbook-text.server");
  const playbook = await getActivePlaybookText();

  const gateway = createLovableAiGatewayProvider(key);
  const model = gateway("google/gemini-3-flash-preview");

  const prompt = `Você é um SDR sênior da Azify (BaaS / pagamentos B2B no Brasil) respondendo em PILOTO AUTOMÁTICO.
${playbook ? `PLAYBOOK (siga estritamente):\n${playbook}\n` : ""}
Contato: ${contactName}

Histórico recente:
${history}

Responda em português, MÁX 3 linhas, tom consultivo, com 1 pergunta aberta no final. Sem emojis em excesso. Sem assinaturas. Se a última mensagem não exigir resposta (ex.: "ok", "obrigado"), responda apenas com a string NO_REPLY.`;

  try {
    const { text } = await generateText({ model, prompt, temperature: 0.4 });
    const reply = text.trim();
    if (!reply || /NO_REPLY/i.test(reply)) return { skipped: true as const, reason: "no-reply" };
    const res = await zapi.sendText(sendTo, reply, 3);
    return { skipped: false as const, ok: res.ok, reply };
  } catch (err) {
    return { skipped: true as const, reason: "ai-error", error: String(err) };
  }
}

