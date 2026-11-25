// Playbook global ativo (tabela legada ai_playbook) em um bloco de prompt. Só servidor.
export async function getActivePlaybookText(): Promise<string> {
  const { supabaseAdmin: sb } = await import("@/integrations/supabase/client.server");
  const { data } = await sb.from("ai_playbook").select("title, content, category").eq("active", true).order("category");
  const rows = (data ?? []) as { title: string; content: string; category: string }[];
  if (rows.length === 0) return "";
  return rows.map((r) => `[${r.category.toUpperCase()}] ${r.title}: ${r.content}`).join("\n");
}
