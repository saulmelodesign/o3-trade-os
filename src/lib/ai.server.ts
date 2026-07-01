// Cached AI helper: hashes the prompt to reuse previous generations
// (saves Run Credits) and records every real call in credit_usage.
// Server-only — do NOT import from route/component modules directly.

import { generateText } from "ai";
import { createLovableAiGatewayProvider } from "./ai-gateway.server";

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export type GenerateArgs = {
  userId: string;
  prompt: string;
  system?: string;
  model?: string;
  /** Domain of the generation, e.g. "welcome", "birthday", "podcast_message", "post_idea". */
  generationType: string;
  /** Optional grouping key, e.g. group id / episode id, for auditing. */
  sourceType?: string;
  sourceId?: string;
  /** Bypass cache when true (still records credit usage). */
  skipCache?: boolean;
};

export type GenerateResult = {
  text: string;
  cached: boolean;
  promptHash: string;
};

/**
 * Generate text with a prompt-hash cache backed by public.ai_generations.
 * Cache hits cost 0 credits; misses log 1 credit to public.credit_usage.
 */
export async function generateCached(args: GenerateArgs): Promise<GenerateResult> {
  const model = args.model ?? "google/gemini-3-flash-preview";
  const fullPrompt = `${args.system ?? ""}\n---\n${args.prompt}\n[model=${model}]`;
  const promptHash = await sha256Hex(fullPrompt);

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  if (!args.skipCache) {
    const { data: hit } = await supabaseAdmin
      .from("ai_generations")
      .select("generated_content")
      .eq("prompt_hash", promptHash)
      .eq("generation_type", args.generationType)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (hit?.generated_content) {
      return { text: hit.generated_content, cached: true, promptHash };
    }
  }

  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("LOVABLE_API_KEY não configurada");

  const gateway = createLovableAiGatewayProvider(apiKey);
  const { text } = await generateText({
    model: gateway(model),
    system: args.system,
    prompt: args.prompt,
  });

  await supabaseAdmin.from("ai_generations").insert({
    user_id: args.userId,
    prompt_hash: promptHash,
    prompt: args.prompt.slice(0, 8000),
    generated_content: text,
    generation_type: args.generationType,
    source_type: args.sourceType ?? null,
    source_id: args.sourceId ?? null,
    credits_used: 1,
  });

  await supabaseAdmin.from("credit_usage").insert({
    user_id: args.userId,
    action_type: `ai:${args.generationType}`,
    credits_used: 1,
    reference_type: args.sourceType ?? null,
    reference_id: args.sourceId ?? null,
  });

  return { text, cached: false, promptHash };
}
