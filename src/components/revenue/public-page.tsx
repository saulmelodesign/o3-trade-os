import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { submitPublicForm, trackPublic } from "@/lib/revenue-public.functions";
import type { Block } from "@/lib/revenue-core";

type Data = {
  siteKey?: string | null; version?: number; pageId: string; kind: string; content: { title: string; blocks: unknown[]; seo?: { description?: string } | null }; event: { starts_at: string; timezone: string; location: string | null; spotsLeft: number } | null;
  selectFields?: { id: string; label: string; multiple: boolean; required: boolean; options: { internal_name: string; label: string }[] }[] };

function visitorId() {
  let v = localStorage.getItem("azv");
  if (!v) { v = crypto.randomUUID(); localStorage.setItem("azv", v); }
  return v;
}

export function PublicPage({ data }: { data: Data | null }) {
  const submit = useServerFn(submitPublicForm);
  const track = useServerFn(trackPublic);
  const [done, setDone] = useState<{ message: string; materialUrl: string | null; platform: string | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [key] = useState(() => (typeof crypto !== "undefined" ? crypto.randomUUID() : "k"));
  const ref = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("ref") : null;
  // Aviso de cookies (mesmo script do site, em modo página pública: não capta formulários daqui).
  useEffect(() => {
    if (!data?.siteKey || document.querySelector("script[data-azify-public]")) return;
    const sc = document.createElement("script");
    sc.src = `${window.location.origin}/api/public/revenue/track.js`;
    sc.async = true; sc.setAttribute("data-key", data.siteKey); sc.setAttribute("data-azify-public", "");
    document.body.appendChild(sc);
  }, [data?.siteKey]);
  useEffect(() => { if (data) track({ data: { pageId: data.pageId, kind: "visita", visitor: visitorId(), ref } }).catch(() => {}); }, [data?.pageId]);
  if (!data) return <main className="flex min-h-screen items-center justify-center p-6 text-muted-foreground">Página não encontrada.</main>;
  const blocks = data.content.blocks as Block[];
  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto max-w-xl space-y-6 p-6 py-12">
        {blocks.map((b, i) => {
          if (b.type === "hero") return <header key={i} className="space-y-2 text-center"><h1 className="text-3xl font-semibold tracking-tight">{b.title}</h1>{b.text && <p className="text-muted-foreground">{b.text}</p>}</header>;
          if (b.type === "image") return <img key={i} src={b.url} alt={b.alt} className="w-full rounded-xl" loading="lazy" />;
          if (b.type === "material") return <section key={i} className="rounded-xl border bg-card p-4"><p className="font-semibold">{b.title}</p>{b.text && <p className="text-sm text-muted-foreground">{b.text}</p>}{done?.materialUrl ? <a href={done.materialUrl} target="_blank" rel="noreferrer" className="mt-3 block rounded-lg bg-primary p-3 text-center font-semibold text-primary-foreground">Baixar material</a> : <p className="mt-2 text-xs text-muted-foreground">Preencha o formulário para receber.</p>}</section>;
          if (b.type === "cta") return <a key={i} href={b.url} onClick={() => track({ data: { pageId: data.pageId, kind: "clique_link", visitor: visitorId(), ref } })} className="block rounded-xl border-2 border-primary p-3 text-center font-semibold text-primary">{b.label}</a>;
          if (b.type === "footer") return <footer key={i} className="pt-6 text-center text-xs text-muted-foreground whitespace-pre-line">{b.text}</footer>;
          if (b.type === "text") return <p key={i} className="whitespace-pre-line">{b.text}</p>;
          if (b.type === "links") return <nav key={i} className="space-y-2">{b.items.map((l, j) => <a key={j} href={l.url} onClick={() => track({ data: { pageId: data.pageId, kind: "clique_link", visitor: visitorId(), ref } })} className="block rounded-xl border bg-card p-3 text-center font-medium hover:bg-muted">{l.label}</a>)}</nav>;
          if (b.type === "cta_whatsapp") return <a key={i} href={`https://wa.me/${b.phone}?text=${encodeURIComponent(b.message ?? "")}`} onClick={() => track({ data: { pageId: data.pageId, kind: "clique_whatsapp", visitor: visitorId(), ref } })} className="block rounded-xl bg-primary p-3 text-center font-semibold text-primary-foreground">{b.label}</a>;
          if (b.type === "event" && data.event) return <section key={i} className="rounded-xl border bg-card p-4 text-sm"><p className="font-semibold">{new Intl.DateTimeFormat("pt-BR", { timeZone: data.event.timezone, dateStyle: "full", timeStyle: "short" }).format(new Date(data.event.starts_at))} ({data.event.timezone})</p>{data.event.location && <p>{data.event.location}</p>}<p className="text-muted-foreground">{data.event.spotsLeft > 0 ? `${data.event.spotsLeft} vagas` : "Lotado — inscrições vão para a lista de espera"}</p></section>;
          if (b.type === "form") return done ? (
            <div key={i} id="form" className="rounded-xl border bg-card p-4 text-center" role="status"><p className="font-medium">{done.message}</p>{done.platform && <p className="mt-2 text-sm text-muted-foreground">Acesso: {done.platform}</p>}</div>
          ) : (
            <form key={i} id="form" className="space-y-3 rounded-xl border bg-card p-4" onSubmit={async (e) => {
              e.preventDefault(); setErr(null);
              const formData = new FormData(e.currentTarget);
              const f = Object.fromEntries(formData) as Record<string, string>;
              const custom = Object.fromEntries((data.selectFields ?? []).filter(field => b.fields.includes(`cf_${field.id}`)).map(field => [field.id, formData.getAll(`cf_${field.id}`).map(String).filter(Boolean)]));
              try {
                const utm = Object.fromEntries(new URLSearchParams(window.location.search));
                const r = await submit({ data: { pageId: data.pageId, idempotencyKey: key, ...f, custom, consent: f.consent === "on", ref, visitor: visitorId(), utm, referrer: document.referrer || null } });
                setDone({ message: r.message, materialUrl: r.materialUrl, platform: r.platform });
              } catch (x) { setErr((x as Error).message); }
            }}>
              {b.fields.map((f) => { const custom = f.startsWith("cf_") ? data.selectFields?.find(x => x.id === f.slice(3)) : null; return custom ? <label key={f} className="grid gap-1 text-sm"><span>{custom.label}{custom.required ? " *" : ""}</span><select name={f} required={custom.required} multiple={custom.multiple} className="w-full rounded-lg border bg-background px-3 py-2"><option value="">Escolher…</option>{custom.options.map(o => <option key={o.internal_name} value={o.internal_name}>{o.label}</option>)}</select></label> : !f.startsWith("cf_") ? <input key={f} name={f} required={f === "nome"} type={f === "email" ? "email" : "text"} placeholder={({ nome: "Nome", telefone: "WhatsApp", email: "E-mail", empresa: "Empresa" } as Record<string, string>)[f] ?? f} className="w-full rounded-lg border bg-background px-3 py-2" /> : null; })}
              {b.consent && <label className="flex items-start gap-2 text-left text-xs text-muted-foreground"><input type="checkbox" name="consent" className="mt-0.5" /> {b.consent}</label>}
              {err && <p className="text-sm text-destructive">{err}</p>}
              <button className="w-full rounded-lg bg-primary px-3 py-2 font-semibold text-primary-foreground">{b.button || "Enviar"}</button>
            </form>
          );
          return null;
        })}
      </div>
    </main>
  );
}
