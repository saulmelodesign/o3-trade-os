import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { publishPage } from "@/lib/revenue.functions";
import type { Block } from "@/lib/revenue-core";
import { EmptyState, PageTitle } from "@/components/revenue/states";
import { Card, NativeSelect, Pill, Stat, fmtDT } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getCrmSelectFields } from "@/lib/select-fields.functions";

export const Route = createFileRoute("/_authenticated/paginas")({
  head: () => ({ meta: [{ title: "Landing pages — O3 Trade OS" }, { name: "description", content: "Landing pages, link na bio e eventos com formulário nativo e rastreamento próprio." }] }),
  component: Pages,
});

const TEMPLATES: Record<string, Block[]> = {
  landing: [{ type: "hero", title: "Título da oferta", text: "Subtítulo com o benefício principal" }, { type: "text", text: "Explique o problema e como resolvemos." }, { type: "form", fields: ["nome", "telefone", "email", "empresa"], button: "Quero falar com um especialista" }, { type: "cta_whatsapp", label: "Falar no WhatsApp", phone: "5511999999999", message: "Olá! Vim pela página." }],
  evento: [{ type: "hero", title: "Nome do evento", text: "Descrição curta" }, { type: "event" }, { type: "form", fields: ["nome", "telefone", "email"], button: "Inscrever-me" }],
  material: [{ type: "hero", title: "Nome do material", text: "O que a pessoa aprende ao baixar" }, { type: "material", title: "E-book", text: "PDF, 20 páginas", url: "" }, { type: "form", fields: ["nome", "email", "telefone", "empresa"], button: "Quero o material", consent: "Aceito receber conteúdos da O3 Trade por e-mail e WhatsApp. Posso cancelar quando quiser." }, { type: "footer", text: "O3 Trade · Seus dados são usados conforme nossa política de privacidade." }],
  webinar: [{ type: "hero", title: "Nome do webinar", text: "Tema e convidados" }, { type: "event" }, { type: "text", text: "O que será apresentado." }, { type: "form", fields: ["nome", "email", "telefone"], button: "Garantir minha vaga", consent: "Aceito receber lembretes e conteúdos sobre este webinar." }, { type: "footer", text: "O link de acesso aparece após a inscrição confirmada." }],
  bio: [{ type: "hero", title: "O3 Trade", text: "Links úteis" }, { type: "links", items: [{ label: "Site", url: "https://o3trade.com" }] }, { type: "cta", label: "Baixar material", url: "/p/material" }, { type: "cta", label: "Agendar conversa", url: "https://o3trade.com" }, { type: "cta_whatsapp", label: "WhatsApp", phone: "5511999999999" }],
};

function Pages() {
  const pages = useRows({ table: "pages", order: "created_at" });
  const { save } = useSave();
  const [sel, setSel] = useState<string | null>(null);
  const [f, setF] = useState({ title: "", slug: "", kind: "landing" });
  const page = pages.data?.rows.find((p) => p.id === sel);
  return (
    <div className="space-y-4 p-6 lg:px-8">
      <PageTitle title="Landing pages" subtitle="Material, evento, webinar e link na bio com o mesmo motor de blocos. Rascunho → publicação com versão e rollback." />
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Card title="Páginas">
          <form className="mb-3 space-y-2" onSubmit={async (e) => { e.preventDefault(); const slug = f.slug.toLowerCase().replace(/[^a-z0-9-]/g, "-"); if (!f.title || slug.length < 2) return; const r = await save("pages", { title: f.title, slug, kind: f.kind, draft: { blocks: TEMPLATES[f.kind] } }, "Página criada"); if (f.kind === "evento" || f.kind === "webinar") await save("page_events", { page_id: r.id, starts_at: new Date(Date.now() + 14 * 86400000).toISOString(), capacity: 50 }, "Evento configurado"); setSel(r.id); setF({ title: "", slug: "", kind: "landing" }); }}>
            <Input placeholder="Título" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            <Input placeholder="endereco-da-pagina" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} />
            <NativeSelect className="w-full" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="landing">Captação comercial</option><option value="material">Material (e-book, guia)</option><option value="evento">Evento presencial</option><option value="webinar">Webinar</option><option value="bio">Link na bio</option></NativeSelect>
            <Button size="sm" type="submit" className="w-full">Criar</Button>
          </form>
          {(pages.data?.rows ?? []).map((p) => <button key={p.id} onClick={() => setSel(p.id)} className={`mb-1 w-full rounded-lg p-2 text-left text-sm hover:bg-muted ${sel === p.id ? "bg-muted" : ""}`}>{p.title} <Pill>{p.kind}</Pill> {p.published_version ? <Pill tone="ok">v{p.published_version}</Pill> : <Pill>rascunho</Pill>}</button>)}
        </Card>
        {page ? <Editor page={page} /> : <EmptyState title="Selecione ou crie uma página" />}
      </div>
    </div>
  );
}

function Editor({ page }: { page: Record<string, any> }) {
  const tenant = useActiveTenant();
  const { save } = useSave();
  const act = useAction();
  const publish = useServerFn(publishPage);
  const loadSelectFields = useServerFn(getCrmSelectFields);
  const customFields = useQuery({ queryKey: ["crm-select-fields", tenant.id, "contact"], queryFn: () => loadSelectFields({ data: { tenantId: tenant.id, entity: "contact" } }) });
  const versions = useRows({ table: "page_versions", select: "id,version,created_at", eq: { page_id: page.id }, order: "version" });
  const subs = useRows({ table: "form_submissions", select: "id,created_at,data,contact:contacts(name)", eq: { page_id: page.id }, order: "created_at", limit: 200 });
  const evs = useRows({ table: "track_events", select: "kind", eq: { page_id: page.id }, limit: 500 });
  const regs = useRows({ table: "event_registrations", select: "*,contact:contacts(name)", eq: { page_id: page.id } }, page.kind === "evento" || page.kind === "webinar");
  const ev = useRows({ table: "page_events", eq: { page_id: page.id } }, page.kind === "evento" || page.kind === "webinar");
  const [blocks, setBlocks] = useState<Block[]>(page.draft?.blocks ?? []);
  const path = page.kind === "bio" ? `/bio/${page.slug}` : `/p/${page.slug}`;
  const cnt = (k: string) => (evs.data?.rows ?? []).filter((e) => e.kind === k).length;
  const upd = (i: number, patch: Partial<Block>) => setBlocks(blocks.map((b, j) => (j === i ? ({ ...b, ...patch } as Block) : b)));
  const move = (i: number, d: number) => { const n = [...blocks]; const [x] = n.splice(i, 1); n.splice(Math.max(0, i + d), 0, x); setBlocks(n); };
  return (
    <div className="space-y-4">
      <Card title={page.title} actions={<div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => save("pages", { id: page.id, draft: { ...page.draft, blocks } }, "Rascunho salvo")}>Salvar rascunho</Button>
        <Button size="sm" onClick={async () => { await save("pages", { id: page.id, draft: { ...page.draft, blocks } }, "Rascunho salvo"); await act(publish({ data: { tenantId: tenant.id, pageId: page.id } }), (r) => `Publicada versão ${r.version}`); }}>Publicar</Button>
        {page.published_version && <a href={path} target="_blank" rel="noreferrer" className="text-sm text-primary underline">Abrir {path}</a>}
      </div>}>
        <div className="space-y-3">{blocks.map((b, i) => (
          <div key={i} className="rounded-xl border p-3">
            <div className="mb-2 flex items-center justify-between"><Pill>{b.type}</Pill><span className="space-x-1"><Button size="sm" variant="ghost" onClick={() => move(i, -1)}>↑</Button><Button size="sm" variant="ghost" onClick={() => move(i, 1)}>↓</Button><Button size="sm" variant="ghost" onClick={() => setBlocks(blocks.filter((_, j) => j !== i))}>Remover</Button></span></div>
            {b.type === "hero" && <><Input value={b.title} onChange={(e) => upd(i, { title: e.target.value })} /><Input className="mt-1" value={b.text ?? ""} onChange={(e) => upd(i, { text: e.target.value })} /></>}
            {b.type === "text" && <Textarea value={b.text} onChange={(e) => upd(i, { text: e.target.value })} />}
            {b.type === "form" && <><Input value={b.button ?? ""} onChange={(e) => upd(i, { button: e.target.value })} placeholder="Texto do botão" /><Textarea className="mt-1" value={b.consent ?? ""} onChange={(e) => upd(i, { consent: e.target.value })} placeholder="Texto de consentimento (opcional; vazio = sem caixa de aceite)" /><div className="mt-3 rounded-lg border p-3"><p className="mb-2 text-xs font-medium">Campos de seleção do lead</p><div className="grid gap-2 sm:grid-cols-2">{(customFields.data?.fields ?? []).filter(f => !f.archived && (customFields.data?.options ?? []).some(o => o.crm_field_id === f.id && o.in_forms && !o.archived)).map(f => <label key={f.id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={b.fields.includes(`cf_${f.id}`)} onChange={e => upd(i, { fields: e.target.checked ? [...b.fields, `cf_${f.id}`] : b.fields.filter(x => x !== `cf_${f.id}`) })} />{f.label}</label>)}</div>{!customFields.data?.fields.length && <p className="text-xs text-muted-foreground">Crie campos em Configurações → Campos.</p>}</div></>}
            {b.type === "material" && <><Input value={b.title} onChange={(e) => upd(i, { title: e.target.value })} placeholder="Nome do material" /><Input className="mt-1" value={b.text ?? ""} onChange={(e) => upd(i, { text: e.target.value })} placeholder="Descrição" /><Input className="mt-1" value={b.url ?? ""} onChange={(e) => upd(i, { url: e.target.value })} placeholder="https://… link do arquivo (vazio = entrega pela equipe)" /><p className="mt-1 text-xs text-muted-foreground">O link só aparece depois do formulário. Sem link, a página avisa que a equipe fará a entrega.</p></>}
            {b.type === "cta" && <div className="flex gap-2"><Input value={b.label} onChange={(e) => upd(i, { label: e.target.value })} placeholder="Texto" /><Input value={b.url} onChange={(e) => upd(i, { url: e.target.value })} placeholder="https://… ou /p/slug ou #form" /></div>}
            {b.type === "image" && <div className="flex gap-2"><Input value={b.url} onChange={(e) => upd(i, { url: e.target.value })} placeholder="https://… imagem" /><Input value={b.alt} onChange={(e) => upd(i, { alt: e.target.value })} placeholder="Descrição da imagem" /></div>}
            {b.type === "footer" && <Textarea value={b.text} onChange={(e) => upd(i, { text: e.target.value })} />}
            {b.type === "cta_whatsapp" && <div className="flex gap-2"><Input value={b.label} onChange={(e) => upd(i, { label: e.target.value })} /><Input value={b.phone} onChange={(e) => upd(i, { phone: e.target.value })} placeholder="5511…" /></div>}
            {b.type === "links" && <Textarea value={b.items.map((l) => `${l.label} | ${l.url}`).join("\n")} onChange={(e) => upd(i, { items: e.target.value.split("\n").map((l) => { const [label, url] = l.split("|").map((x) => x.trim()); return { label: label ?? "", url: url ?? "" }; }) })} placeholder="Rótulo | https://…" />}
            {b.type === "event" && <p className="text-xs text-muted-foreground">Mostra data, local e vagas do evento.</p>}
          </div>))}
          <NativeSelect value="" onChange={(e) => { const t = e.target.value; if (!t) return; const nb: Record<string, Block> = { hero: { type: "hero", title: "Título" }, text: { type: "text", text: "Texto" }, form: { type: "form", fields: ["nome", "telefone"] }, cta_whatsapp: { type: "cta_whatsapp", label: "WhatsApp", phone: "" }, links: { type: "links", items: [] }, event: { type: "event" }, material: { type: "material", title: "Material", url: "" }, cta: { type: "cta", label: "Saiba mais", url: "#form" }, image: { type: "image", url: "", alt: "" }, footer: { type: "footer", text: "" } }; setBlocks([...blocks, nb[t]]); }}>
            <option value="">+ Adicionar bloco…</option><option value="hero">Título</option><option value="text">Texto</option><option value="form">Formulário</option><option value="cta_whatsapp">Botão WhatsApp</option><option value="links">Links</option><option value="event">Evento</option><option value="material">Material</option><option value="cta">Botão (CTA)</option><option value="image">Imagem</option><option value="footer">Rodapé</option>
          </NativeSelect>
        </div>
      </Card>
      {(page.kind === "evento" || page.kind === "webinar") && ev.data?.rows[0] && (
        <Card title="Evento">
          <div className="flex flex-wrap gap-2 text-sm">
            <label>Data/hora <Input type="datetime-local" defaultValue={ev.data.rows[0].starts_at.slice(0, 16)} onBlur={(e) => save("page_events", { id: ev.data!.rows[0].id, starts_at: new Date(e.target.value).toISOString() })} /></label>
            {page.kind === "webinar" && <label>Plataforma <Input defaultValue={ev.data.rows[0].platform ?? ""} placeholder="Zoom, Meet…" onBlur={(e) => save("page_events", { id: ev.data!.rows[0].id, platform: e.target.value })} /></label>}
            <label>{page.kind === "webinar" ? "Link da sala (só para confirmados)" : "Local/link"} <Input defaultValue={ev.data.rows[0].location ?? ""} onBlur={(e) => save("page_events", { id: ev.data!.rows[0].id, location: e.target.value })} /></label>
            <label>Vagas <Input type="number" className="w-24" defaultValue={ev.data.rows[0].capacity} onBlur={(e) => save("page_events", { id: ev.data!.rows[0].id, capacity: +e.target.value })} /></label>
            <label className="flex items-center gap-2"><input type="checkbox" defaultChecked={ev.data.rows[0].requires_approval} onChange={(e) => save("page_events", { id: ev.data!.rows[0].id, requires_approval: e.target.checked })} />Exige aprovação</label>
          </div>
          <ul className="mt-3 divide-y text-sm">{(regs.data?.rows ?? []).map((r) => <li key={r.id} className="flex justify-between py-1"><span>{r.contact?.name}</span><NativeSelect value={r.status} onChange={(e) => save("event_registrations", { id: r.id, status: e.target.value, ...(e.target.value === "compareceu" ? { checked_in_at: new Date().toISOString() } : {}) })}>{["submetida", "pendente", "confirmada", "espera", "cancelada", "compareceu"].map((s) => <option key={s}>{s}</option>)}</NativeSelect></li>)}</ul>
        </Card>
      )}
      <Card title="Resultados (contagens distintas)">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5"><Stat label="Visitas" value={cnt("visita")} /><Stat label="Cliques WhatsApp" value={cnt("clique_whatsapp")} hint="clique ≠ mensagem recebida" /><Stat label="Cliques em links" value={cnt("clique_link")} /><Stat label="Formulários" value={subs.data?.total ?? 0} /><Stat label="Inscrições" value={regs.data?.total ?? 0} /></div>
        <ul className="mt-3 text-sm">{(subs.data?.rows ?? []).slice(0, 10).map((s) => <li key={s.id}>{fmtDT(s.created_at)} · {s.contact?.name}</li>)}</ul>
      </Card>
      <Card title="Versões publicadas">
        <ul className="text-sm">{(versions.data?.rows ?? []).map((v) => <li key={v.id} className="flex items-center justify-between py-1"><span>v{v.version} · {fmtDT(v.created_at)} {page.published_version === v.version && <Pill tone="ok">no ar</Pill>}</span>{page.published_version !== v.version && <Button size="sm" variant="ghost" onClick={() => act(publish({ data: { tenantId: tenant.id, pageId: page.id, rollbackTo: v.version } }), `Voltou para v${v.version}`)}>Restaurar</Button>}</li>)}</ul>
      </Card>
    </div>
  );
}
