import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export type PlaybookEntry = {
  id: string;
  title: string;
  content: string;
  category: string;
  active: boolean;
  updated_at: string;
};

export const listPlaybook = createServerFn({ method: "GET" }).handler(
  async (): Promise<PlaybookEntry[]> => {
    const sb = await admin();
    const { data, error } = await sb
      .from("ai_playbook")
      .select("id, title, content, category, active, updated_at")
      .order("category", { ascending: true })
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as PlaybookEntry[];
  },
);

const UpsertSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().min(1).max(120),
  content: z.string().min(1).max(8000),
  category: z.string().min(1).max(40).default("geral"),
  active: z.boolean().default(true),
});

export const upsertPlaybook = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => UpsertSchema.parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    if (data.id) {
      const { error } = await sb
        .from("ai_playbook")
        .update({ title: data.title, content: data.content, category: data.category, active: data.active })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true, id: data.id };
    }
    const { data: row, error } = await sb
      .from("ai_playbook")
      .insert({ title: data.title, content: data.content, category: data.category, active: data.active })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { ok: true, id: row.id };
  });

export const deletePlaybook = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const { error } = await sb.from("ai_playbook").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Server-only helper: read the active playbook entries joined into a single
// prompt block. Imported by sdr-ai.functions inside its handler.
export async function getActivePlaybookText(): Promise<string> {
  const sb = await admin();
  const { data } = await sb
    .from("ai_playbook")
    .select("title, content, category")
    .eq("active", true)
    .order("category");
  const rows = (data ?? []) as { title: string; content: string; category: string }[];
  if (rows.length === 0) return "";
  return rows
    .map((r) => `[${r.category.toUpperCase()}] ${r.title}: ${r.content}`)
    .join("\n");
}
