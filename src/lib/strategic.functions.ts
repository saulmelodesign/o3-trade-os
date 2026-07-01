// Análise estratégica de perfis Instagram / LinkedIn via IA (Lovable AI Gateway).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";


export type ReportDimensions = {
  volume: number;
  trend: number;
  frequency: number;
  bigIdea: number;
};

export type StrategicReport = {
  id: string;
  profile_url: string;
  platform: "instagram" | "linkedin";
  handle: string | null;
  score: number;
  dimensions: ReportDimensions;
  analysis_md: string;
  suggestions: { title: string; angle: string }[];
  created_at: string;
};

function extractHandle(url: string): { platform: "instagram" | "linkedin"; handle: string | null } | null {
  try {
    const u = new URL(url.startsWith("http") ? url : `https://${url}`);
    if (u.hostname.includes("instagram.com")) {
      const handle = u.pathname.split("/").filter(Boolean)[0] ?? null;
      return { platform: "instagram", handle };
    }
    if (u.hostname.includes("linkedin.com")) {
      const parts = u.pathname.split("/").filter(Boolean);
      const idx = parts.findIndex((p) => p === "in" || p === "company");
      const handle = idx >= 0 ? parts[idx + 1] ?? null : parts[0] ?? null;
      return { platform: "linkedin", handle };
    }
    return null;
  } catch {
    return null;
  }
}

export const generateStrategicReport = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ url: z.string().min(5) }).parse(d))
  .handler(async ({ data }): Promise<{ ok: true; report: StrategicReport } | { ok: false; error: string }> => {
    const parsed = extractHandle(data.url);
    if (!parsed) return { ok: false, error: "Use uma URL de instagram.com/usuario ou linkedin.com/in/usuario" };

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) return { ok: false, error: "LOVABLE_API_KEY ausente" };

    const sys = `Você é um analista estratégico de conteúdo. Avalie o perfil ${parsed.platform === "instagram" ? "Instagram" : "LinkedIn"} @${parsed.handle ?? data.url} em 4 dimensões: VOLUME (consistência de posts), TENDÊNCIA (alinhamento com pautas em alta), FREQUÊNCIA (regularidade), BIG IDEA (clareza do posicionamento). Atribua nota 0-10 para cada e nota geral 0-10. Gere 3 sugestões de conteúdo. Retorne JSON com chaves: score, dimensions{volume,trend,frequency,bigIdea}, analysis (markdown 4-6 parágrafos), suggestions[{title,angle}].`;

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "system", content: sys }, { role: "user", content: `Perfil: ${data.url}` }],
        response_format: { type: "json_object" },
      }),
    });

    if (!res.ok) return { ok: false, error: `IA gateway ${res.status}` };
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = j.choices?.[0]?.message?.content ?? "{}";
    let out: { score?: number; dimensions?: ReportDimensions; analysis?: string; suggestions?: { title: string; angle: string }[] };
    try { out = JSON.parse(raw); } catch { return { ok: false, error: "Resposta IA inválida" }; }

    const dims: ReportDimensions = {
      volume: Number(out.dimensions?.volume ?? 5),
      trend: Number(out.dimensions?.trend ?? 5),
      frequency: Number(out.dimensions?.frequency ?? 5),
      bigIdea: Number(out.dimensions?.bigIdea ?? 5),
    };
    const score = Number(out.score ?? (dims.volume + dims.trend + dims.frequency + dims.bigIdea) / 4);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: inserted, error } = await supabaseAdmin.from("strategic_reports").insert({
      profile_url: data.url,
      platform: parsed.platform,
      handle: parsed.handle,
      score,
      dimensions: dims as never,
      analysis_md: out.analysis ?? "",
      suggestions: (out.suggestions ?? []) as never,
    } as never).select("id, created_at").single();
    if (error) return { ok: false, error: error.message };

    return {
      ok: true,
      report: {
        id: (inserted as { id: string }).id,
        profile_url: data.url,
        platform: parsed.platform,
        handle: parsed.handle,
        score,
        dimensions: dims,
        analysis_md: out.analysis ?? "",
        suggestions: out.suggestions ?? [],
        created_at: (inserted as { created_at: string }).created_at,
      },
    };
  });

export const listStrategicReports = createServerFn({ method: "GET" })
  .handler(async (): Promise<StrategicReport[]> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("strategic_reports")
      .select("id, profile_url, platform, handle, score, dimensions, analysis_md, suggestions, created_at")
      .order("created_at", { ascending: false }).limit(20);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as StrategicReport[];
  });

