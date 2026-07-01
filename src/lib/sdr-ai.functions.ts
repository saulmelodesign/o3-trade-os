import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const SuggestInput = z.object({
  contactName: z.string().min(1),
  company: z.string().min(1),
  lastMessages: z.array(z.object({ from: z.enum(["lead", "sdr"]), text: z.string() })).min(1),
  sentiment: z.string().optional(),
  context: z.string().optional(),
});

export const suggestReply = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => SuggestInput.parse(d))
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY ausente");

    const { createLovableAiGatewayProvider } = await import("./ai-gateway.server");
    const { generateText } = await import("ai");
    const { getActivePlaybookText } = await import("./playbook.functions");

    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-3-flash-preview");

    const transcript = data.lastMessages
      .map((m) => `${m.from === "lead" ? data.contactName : "SDR (Azify)"}: ${m.text}`)
      .join("\n");

    const playbook = await getActivePlaybookText();

    const prompt = `Você é um SDR sênior da Azify (BaaS / pagamentos B2B no Brasil).

${playbook ? `PLAYBOOK INTERNO (siga estritamente):\n${playbook}\n` : ""}
Cliente: ${data.contactName} — ${data.company}
Sentimento atual: ${data.sentiment ?? "Neutro"}
${data.context ? `Contexto extra: ${data.context}` : ""}

Histórico recente:
${transcript}

Escreva UMA resposta curta (máx 4 linhas) em português, tom consultivo e amistoso, com 1 pergunta aberta no final para avançar o deal. Sem emojis em excesso. Sem assinaturas.`;

    try {
      const { text } = await generateText({
        model,
        prompt,
        temperature: 0.5,
      });
      return { ok: true as const, text: text.trim() };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false as const, error: msg };
    }
  });
