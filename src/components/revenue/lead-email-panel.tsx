import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction } from "@/hooks/use-rows";
import { createEmailDraft, leadEmailPanel, requestEmailOptin, sendEmailDraft, setContactPreference } from "@/lib/email.functions";
import { Pill, fmtDT } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const COOKIE_LABEL: Record<string, string> = { accepted: "aceitou", rejected: "recusou", pending: "sem resposta", disabled: "aviso desligado" };
const PREF = [["email", "marketing", "E-mail · marketing"], ["whatsapp", "marketing", "WhatsApp · marketing"]] as const;

/** Preferências, sugestões (com motivo e origem) e histórico de e-mail do lead. Sugestão só gera rascunho. */
export function LeadEmailPanel({ contactId }: { contactId: string }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(leadEmailPanel);
  const draft = useServerFn(createEmailDraft);
  const send = useServerFn(sendEmailDraft);
  const pref = useServerFn(setContactPreference);
  const optin = useServerFn(requestEmailOptin);
  const run = useAction();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["lead-email", tenant.id, contactId], queryFn: () => fn({ data: { tenantId: tenant.id, contactId } }) });
  const [d, setD] = useState<{ id: string; subject: string; text: string } | null>(null);
  const reload = () => qc.invalidateQueries({ queryKey: ["lead-email", tenant.id, contactId] });
  if (!q.data) return null;
  const p = q.data;
  return (
    <section className="rounded-[14px] border bg-card p-5">
      <h2 className="mb-1 text-sm font-semibold">E-mail e permissões</h2>
      <p className="mb-3 text-xs text-muted-foreground">{p.email ?? "Sem e-mail cadastrado"}</p>
      <ul className="mb-4 space-y-1.5 text-sm">
        {PREF.map(([channel, purpose, label]) => {
          const cur = p.prefs.find((x) => x.channel === channel && x.purpose === purpose);
          return (
            <li key={label} className="flex flex-wrap items-center justify-between gap-2">
              <span>{label} {cur ? <Pill tone={cur.status === "opt_in" ? "ok" : "danger"}>{cur.status !== "opt_in" ? "não autorizado" : cur.legal_basis === "legitimate_interest" ? "legítimo interesse" : "autorizado"}</Pill> : <Pill>sem registro</Pill>}{cur && <span className="ml-1 text-xs text-muted-foreground">{cur.source} · {fmtDT(cur.evidence_at)}</span>}</span>
              <span className="flex gap-1">
                {channel === "email" && purpose === "marketing" && cur?.status !== "opt_in" && <Button size="sm" variant="outline" onClick={async () => { await run(optin({ data: { tenantId: tenant.id, contactIds: [contactId] } }), (r) => r.sent ? "Pedido de aceite enviado por e-mail" : `Não enviado: ${Object.keys(r.skipped)[0] ?? "sem motivo"}`); reload(); }}>Pedir aceite por e-mail</Button>}
                <Button size="sm" variant="ghost" onClick={async () => { const ev = window.prompt("Como a pessoa autorizou? (ex.: formulário, reunião, WhatsApp, evento) e quando:", `pediu em ${new Date().toLocaleDateString("pt-BR")} via `); if (!ev) return; await run(pref({ data: { tenantId: tenant.id, contactId, channel, purpose, status: "opt_in", source: ev } }), "Aceite registrado"); reload(); }}>Registrar aceite</Button>
                <Button size="sm" variant="ghost" onClick={async () => { await run(pref({ data: { tenantId: tenant.id, contactId, channel, purpose, status: "opt_out", source: "manual" } }), "Recusa registrada"); reload(); }}>Recusa</Button>
              </span>
            </li>
          );
        })}
      </ul>
      {p.privacy.length > 0 && (
        <details className="mb-4 rounded-lg border p-3 text-xs">
          <summary className="cursor-pointer font-medium">Evidências de privacidade ({p.privacy.length})</summary>
          <ul className="mt-2 space-y-2">
            {p.privacy.map((e, i) => (
              <li key={i} className="border-t pt-2 first:border-t-0 first:pt-0">
                <p><span className="font-medium">{fmtDT(e.occurred_at)}</span> · {e.legal_basis === "legitimate_interest" ? "legítimo interesse" : e.legal_basis === "consent" ? (e.marketing_opt_in ? "marcou o aceite de e-mail" : "não marcou o aceite de e-mail") : "sem campo de proteção"} · cookies: {COOKIE_LABEL[e.cookie_consent] ?? e.cookie_consent}</p>
                {e.page_url && <p className="truncate text-muted-foreground">{e.page_url}</p>}
                {e.displayed_text && <p className="text-muted-foreground">Texto exibido: “{e.displayed_text}”</p>}
              </li>
            ))}
          </ul>
        </details>
      )}
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sugestões</h3>
      {!p.suggestions.length ? <p className="mb-4 text-sm text-muted-foreground">Nenhuma sugestão agora.</p> : (
        <ul className="mb-4 space-y-2">{p.suggestions.map((s, i) => (
          <li key={i} className="flex items-center justify-between gap-2 rounded-lg border p-2 text-sm">
            <span><span className="font-medium">{s.reason}</span><span className="block text-xs text-muted-foreground">Origem: {s.source} · {s.kind === "marketing" ? "marketing (exige aceite)" : "operação"}</span></span>
            <Button size="sm" variant="outline" onClick={async () => { const r = await run(draft({ data: { tenantId: tenant.id, contactId, purpose: s.purpose, kind: s.kind, reason: s.reason, source: s.source, ref: s.ref } })); if (r) setD({ id: r.id, subject: r.subject ?? "", text: r.text_body ?? "" }); }}>Criar rascunho</Button>
          </li>))}</ul>
      )}
      {d && (
        <div className="mb-4 grid gap-2 rounded-lg border-2 border-primary/30 p-3">
          <p className="text-xs font-semibold text-primary">Rascunho — revise antes de enviar</p>
          <Input value={d.subject} onChange={(e) => setD({ ...d, subject: e.target.value })} aria-label="Assunto" />
          <Textarea rows={6} value={d.text} onChange={(e) => setD({ ...d, text: e.target.value })} aria-label="Texto" />
          <div className="flex gap-2">
            <Button size="sm" onClick={async () => { const r = await run(send({ data: { tenantId: tenant.id, id: d.id, subject: d.subject, text: d.text } }), (x) => x.reason ? `Não enviado: ${x.reason}` : `Status: ${x.status}`); if (r) { setD(null); reload(); } }}>Enviar</Button>
            <Button size="sm" variant="ghost" onClick={() => setD(null)}>Descartar</Button>
          </div>
        </div>
      )}
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Histórico</h3>
      {!p.history.length ? <p className="text-sm text-muted-foreground">Nenhum e-mail.</p> : (
        <ul className="space-y-1 text-sm">{p.history.map((h) => <li key={h.id} className="flex justify-between gap-2"><span className="truncate">{h.subject ?? h.purpose}</span><span className="shrink-0 text-xs text-muted-foreground">{fmtDT(h.created_at)} · {h.status}{h.reason ? ` (${h.reason})` : ""}</span></li>)}</ul>
      )}
    </section>
  );
}
