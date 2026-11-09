// Aprendizado automático de playbook para grupos de Suporte (server-only).
import { generateCached } from "./ai.server";
import { GABI_PROMPT } from "./gabi-prompt";

export const PLAYBOOK_KINDS = ["faq", "problema", "tom", "termo", "escalar"] as const;
type Kind = (typeof PLAYBOOK_KINDS)[number];

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function learnGroupPlaybookImpl(groupId: string): Promise<{ added: number; analyzed: number; skipped?: string }> {
  const sb = await admin();
  const { data: g } = await sb.from("whatsapp_groups").select("name, category").eq("group_id", groupId).maybeSingle();
  if (!g) return { added: 0, analyzed: 0, skipped: "Grupo não encontrado" };
  if (g.category !== "suporte") return { added: 0, analyzed: 0, skipped: "Apenas grupos de Suporte" };

  const { data: st } = await sb.from("group_playbook_state").select("last_message_at").eq("group_id", groupId).maybeSingle();
  let q = sb
    .from("whatsapp_messages")
    .select("body, sender_name, from_me, sent_at")
    .eq("group_id", groupId)
    .not("body", "is", null)
    .order("sent_at", { ascending: true })
    .limit(300);
  if (st?.last_message_at) q = q.gt("sent_at", st.last_message_at);
  const { data: msgs } = await q;
  const list = (msgs ?? []).filter((m) => m.body && m.body.trim().length > 2);
  if (list.length < 3) {
    await sb.from("group_playbook_state").upsert({ group_id: groupId, last_learned_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    return { added: 0, analyzed: list.length, skipped: "Poucas mensagens novas" };
  }

  const { data: existing } = await sb
    .from("group_playbook_items")
    .select("kind, title")
    .eq("group_id", groupId)
    .neq("status", "descartado");
  const known = (existing ?? []).map((e) => `- [${e.kind}] ${e.title}`).join("\n") || "(nenhum)";

  const transcript = list
    .map((m) => `${m.from_me ? "EMPRESA" : m.sender_name ?? "Membro"}: ${m.body!.slice(0, 400)}`)
    .join("\n");

  const system = `${GABI_PROMPT}

---
TAREFA: você está estudando as conversas do grupo de SUPORTE "${g.name}" para montar o playbook deste grupo.
Extraia aprendizados novos e úteis. Tipos:
- faq: dúvida frequente + resposta correta (baseada no que a EMPRESA respondeu; não invente dados)
- problema: problema recorrente + solução/encaminhamento
- tom: como o grupo se comunica e como a Gabi deve falar aqui
- termo: termos, produtos ou siglas citados e seu significado
- escalar: situações que exigem atendimento humano
Não repita itens já conhecidos:
${known}
Responda APENAS JSON: {"items":[{"kind":"faq","title":"...","content":"..."}]} com no máximo 8 itens, em pt-BR.`;

  const { text } = await generateCached({
    userId: "00000000-0000-0000-0000-000000000000",
    system,
    prompt: transcript,
    generationType: "group_playbook",
    sourceType: "group",
    sourceId: groupId,
  });
  let items: { kind: Kind; title: string; content: string }[] = [];
  try {
    const parsed = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] ?? "{}") as { items?: typeof items };
    items = (parsed.items ?? []).filter(
      (i) => PLAYBOOK_KINDS.includes(i.kind) && i.title?.trim() && i.content?.trim(),
    ).slice(0, 8);
  } catch {
    items = [];
  }
  if (items.length) {
    await sb.from("group_playbook_items").insert(
      items.map((i) => ({ group_id: groupId, kind: i.kind, title: i.title.trim().slice(0, 200), content: i.content.trim().slice(0, 2000) })),
    );
  }
  const now = new Date().toISOString();
  await sb.from("group_playbook_state").upsert({
    group_id: groupId,
    last_learned_at: now,
    last_message_at: list.at(-1)!.sent_at,
    updated_at: now,
  });
  return { added: items.length, analyzed: list.length };
}

export async function approvedPlaybookText(groupId: string): Promise<string> {
  const sb = await admin();
  const { data } = await sb
    .from("group_playbook_items")
    .select("kind, title, content")
    .eq("group_id", groupId)
    .eq("status", "aprovado")
    .limit(60);
  if (!data?.length) return "";
  return data.map((i) => `[${i.kind}] ${i.title}: ${i.content}`).join("\n");
}
