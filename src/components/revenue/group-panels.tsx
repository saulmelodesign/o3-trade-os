import { Link } from "@tanstack/react-router";
import { BarChart3, CalendarDays, Plus, Ticket, UsersRound } from "lucide-react";
import { Badge } from "@/components/revenue/page";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useSave } from "@/hooks/use-rows";
import { groupInsights, scheduleGroupPost, summarizeGroup } from "@/lib/revenue.functions";
import { sendHubRich } from "@/lib/community-hub.functions";
import { LoadingState } from "@/components/revenue/states";
import { fmtDT } from "@/components/revenue/kit";
import { MessageComposer, type ComposerPayload } from "@/components/message-composer";
import { GroupMoodStrip } from "@/components/group-mood-strip";
import { SupportMoodPanel } from "@/components/insights-panels";
import { GroupReplyCard } from "./group-reply-card";
import { Button } from "@/components/ui/button";

// Conversa e insights de um grupo — compartilhados por Comunidade e Suporte.
export function GroupConversation({ g, tenantId, support=false }: { g: Record<string, any>; tenantId: string; support?:boolean }) {
  const fn = useServerFn(groupInsights);
  const sched = useServerFn(scheduleGroupPost);
  const rich = useServerFn(sendHubRich);
  const { save } = useSave();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["ginsights", g.id, 7], queryFn: () => fn({ data: { tenantId, groupId: g.id, days: 7 } }), refetchInterval: 45000 });
  const msgs = q.data?.messages ?? [];

  async function submit(p: ComposerPayload) {
    setBusy(true);
    try {
      if (p.kind === "text") {
        const row: any = await save("community_posts", { group_id: g.id, body: p.text.trim() });
        const id = row?.id ?? row?.row?.id;
        if (!id) throw new Error("Não foi possível criar a mensagem");
        await sched({ data: { tenantId, postId: id, action: "aprovar" } });
        await sched({ data: { tenantId, postId: id, action: "agendar" } });
        toast.success("Na fila de envio — chega ao grupo em até 1 minuto");
      } else {
        const payload = p.kind === "poll" ? { kind: "poll" as const, question: p.poll!.question, options: p.poll!.options }
          : p.kind === "buttons" ? { kind: "buttons" as const, text: p.text, buttons: p.buttons! }
          : p.kind === "link" ? { kind: "link" as const, text: p.text, linkUrl: p.link!.linkUrl, title: p.link?.title, description: p.link?.description, image: p.link?.image }
          : p.kind === "image" ? { kind: "image" as const, text: p.text, mediaUrl: p.mediaUrl! }
          : { kind: "document" as const, mediaUrl: p.mediaUrl!, fileName: p.mediaFilename ?? "arquivo.pdf" };
        await rich({ data: { tenantId, chatKey: g.chat_key, payload } });
        toast.success("Enviado ao grupo");
      }
      setText("");
      setTimeout(() => qc.invalidateQueries({ queryKey: ["ginsights", g.id] }), 4000);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <>
      {!support && <div className="px-3 pt-2"><GroupMoodStrip groupId={g.chat_key} onUseReply={setText} /></div>}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto p-3">
        <div className="space-y-2">
          {q.isLoading ? <LoadingState /> : !msgs.length ? <p className="text-sm text-muted-foreground">Sem mensagens nos últimos 7 dias (histórico anterior à conexão não é garantido).</p> : msgs.map((m) => (
            <div key={m.id} id={`m-${m.id}`} className={`max-w-[75%] rounded-xl px-3 py-2 text-sm ${m.from_me ? "ml-auto bg-primary text-primary-foreground" : "bg-muted"}`}>
              {!m.from_me && <p className="text-xs font-semibold">{m.sender_name ?? m.sender_phone ?? m.sender_lid}</p>}<p className="whitespace-pre-wrap break-words">{m.body}</p><p className="text-[10px] opacity-70">{fmtDT(m.sent_at)}</p>
            </div>))}
        </div>
      </div>
      <div className="max-h-[55%] shrink-0 overflow-y-auto border-t p-3">
        <MessageComposer placeholder="Escrever para o grupo…" value={text} onValueChange={setText} onSubmit={submit} busy={busy} allowPoll allowButtons allowLink allowDocument />
      </div>
    </>
  );
}

export function InsightsRail({ g, onSchedule, support }: { g: Record<string, any>; onSchedule?: () => void; support?: boolean }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(groupInsights);
  const sum = useServerFn(summarizeGroup);
  const act = useAction();
  const q = useQuery({ queryKey: ["ginsights", g.id, 30], queryFn: () => fn({ data: { tenantId: tenant.id, groupId: g.id, days: 30 } }) });
  const d = q.data;
  const themes = ((d?.insights as { themes?: { theme: string; sentiment: string }[] })?.themes ?? []);
  const neg = themes.filter((t) => t.sentiment === "negativo").length, pos = themes.filter((t) => t.sentiment === "positivo").length;
  const mood = !themes.length ? "Sem leitura" : neg > pos ? "Atenção" : pos > neg ? "Positivo" : "Neutro";
  const open = d?.openQuestions ?? [];
  return (
    <aside className="min-h-0 overflow-y-auto">
      <div className="flex items-start gap-3 border-b p-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-primary"><BarChart3 className="h-4 w-4" /></span>
        <div><h2 className="font-display text-[14px] font-extrabold">Insights do grupo</h2>
          {!support && <Button variant="outline" size="sm" className="mt-2" asChild><Link to="/suporte"><Ticket className="h-4 w-4" />Criar ticket</Link></Button>}
          <p className="mt-2 text-[10px] text-muted-foreground">Contexto para agir melhor</p></div>
      </div>
      {support && <div className="border-b p-4"><SupportMoodPanel groupId={g.id} tenantId={tenant.id}/></div>}
      {support && <GroupReplyCard key={g.id} groupId={g.id} chatKey={g.chat_key} tenantId={tenant.id}/>}
      <div className="grid grid-cols-2 gap-2.5 border-b p-5">
        <div className="rounded-[10px] border bg-muted/30 p-3"><p className="font-display text-[22px] font-extrabold">{d?.total ?? "—"}</p><p className="text-[9px] text-muted-foreground">Mensagens · 30d</p></div>
        <div className="rounded-[10px] border bg-muted/30 p-3"><p className="font-display text-[22px] font-extrabold text-warning">{open.length}</p><p className="text-[9px] text-muted-foreground">Para revisar</p></div>
      </div>
      <div className="border-b p-5">
        <div className="mb-2 flex items-center justify-between"><p className="text-[12px] font-semibold">Resumo</p><Badge tone={mood === "Atenção" ? "red" : mood === "Positivo" ? "green" : "muted"}>{mood}</Badge></div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">{d?.summary ?? "Ainda sem resumo. Atualize para a IA ler as mensagens recentes."}</p>
        <div className="mt-2 flex items-center justify-between text-[9px] text-muted-foreground"><span>Atualizado: {fmtDT(d?.summaryAt)}</span>
          <button className="font-semibold text-primary" onClick={() => act(sum({ data: { tenantId: tenant.id, groupId: g.id } }), (r) => (r.unchanged ? "Sem mensagens novas" : "Resumo atualizado"))}>Atualizar</button></div>
      </div>
      <div className="border-b p-5">
        <p className="mb-2 text-[12px] font-semibold">Tópicos em destaque</p>
        {!themes.length ? <p className="text-[11px] text-muted-foreground">Sem tópicos ainda.</p> : <ul className="divide-y">{themes.slice(0, 5).map((t) => <li key={t.theme} className="flex items-center gap-2 py-2.5 text-[11px] text-muted-foreground"><i className={`h-1.5 w-1.5 rounded-full ${t.sentiment === "negativo" ? "bg-destructive" : t.sentiment === "positivo" ? "bg-success" : "bg-primary"}`} />{t.theme}</li>)}</ul>}
      </div>
      <div className="border-b p-5">
        <div className="mb-2 flex items-center justify-between"><p className="text-[12px] font-semibold">Pendências</p><Badge tone="orange">{open.length}</Badge></div>
        {!open.length ? <p className="text-[11px] text-muted-foreground">Nenhuma pergunta sem resposta.</p> : (
          <ul className="space-y-2">{open.slice(0, 5).map((o) => <li key={o.id}><button className="text-left text-[11px] text-muted-foreground hover:text-foreground" onClick={() => document.getElementById(`m-${o.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" })}><span className="font-semibold text-foreground">{o.who}:</span> {o.body}</button></li>)}</ul>
        )}
        <p className="mt-3 text-[10px] text-muted-foreground">Revise os relatos, atribua uma resposta e confirme a resolução.</p>
      </div>
      {!support && <div className="p-5">
        <p className="mb-3 text-[12px] font-semibold">Próximos passos</p>
        <ul className="space-y-2.5 text-[11px] text-muted-foreground">
          <li className="flex gap-2"><UsersRound className="h-4 w-4 shrink-0" />{g.owner_name ? `Responsável: ${g.owner_name}.` : "Defina um responsável pelo acompanhamento."}</li>
          <li className="flex gap-2"><CalendarDays className="h-4 w-4 shrink-0" />Preparar conteúdo relevante para a próxima conversa.</li>
        </ul>
        {onSchedule && <Button variant="outline" className="mt-4 w-full" onClick={onSchedule}><Plus className="h-4 w-4" />Agendar um post</Button>}
        <p className="mt-4 text-[9px] text-muted-foreground">Sentimento é um sinal incerto. Insights não substituem a revisão da equipe.</p>
      </div>}
    </aside>
  );
}
