import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, ChevronRight, Gift, MapPin, Package, Plus, Target } from "lucide-react";
import { Page, PageHeading, StatGrid, Badge, Initials } from "@/components/revenue/page";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { createShipment, createTrackedLink, linkAbmAccount } from "@/lib/revenue.functions";
import { abmAlerts, planWaves } from "@/lib/revenue-core";
import { EmptyState } from "@/components/revenue/states";
import { Card, NativeSelect, Pill, Stat, fmtDT } from "@/components/revenue/kit";
import { formatBRL } from "@/lib/crm-core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TemplateLibrary } from "@/components/revenue/template-library";

export const Route = createFileRoute("/_authenticated/abm")({
  head: () => ({ meta: [{ title: "ABM — Azify Revenue" }, { name: "description", content: "Programa ABM por cluster: ondas, mapa de poder, 10 toques, brindes e links rastreados." }] }),
  component: Abm,
});

function Abm() {
  const progs = useRows({ table: "abm_programs", order: "created_at", asc: true });
  const { save } = useSave();
  const [sel, setSel] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [planOpen, setPlanOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const prog = progs.data?.rows.find((p) => p.id === sel) ?? progs.data?.rows[0];
  return (
    <Page>
      <PageHeading title="Contas certas. Conversas relevantes." subtitle="ABM 1-few com personalização por executivo e acompanhamento por onda."
        actions={<><Button variant="outline" onClick={() => setPlanOpen(true)}><Package className="h-4 w-4" />Planejar onda</Button><Button onClick={() => setAddOpen(true)} disabled={!prog}><Plus className="h-4 w-4" />Adicionar conta</Button></>} />
      {(progs.data?.rows.length ?? 0) > 1 && <div className="mb-4 flex flex-wrap gap-2">{progs.data!.rows.map((p) => <Button key={p.id} size="sm" variant={prog?.id === p.id ? "default" : "outline"} onClick={() => setSel(p.id)}>{p.name}</Button>)}</div>}
      {prog ? <Program prog={prog} planOpen={planOpen} setPlanOpen={setPlanOpen} addOpen={addOpen} setAddOpen={setAddOpen} /> : <EmptyState title="Nenhum programa ABM">Crie o primeiro programa (cluster) em “Planejar onda”.</EmptyState>}
      {!prog && (
        <Dialog open={planOpen} onOpenChange={setPlanOpen}><DialogContent><DialogHeader><DialogTitle>Novo programa ABM</DialogTitle></DialogHeader>
          <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!name) return; const r = await save("abm_programs", { name, presenter: null }, "Programa criado") as { id?: string }; if (r?.id) setSel(r.id); setName(""); setPlanOpen(false); }}>
            <Input placeholder="Nome do programa (cluster)" value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit">Criar</Button>
          </form></DialogContent></Dialog>
      )}
      <div className="mt-6"><TemplateLibrary scope="abm" title="Modelos ABM por toque" /></div>
    </Page>
  );
}

const PHASE_TONE: Record<string, "purple" | "green" | "orange" | "blue"> = { relacionamento: "purple", reuniao: "green", "reunião": "green", entregue: "orange" };
function Program({ prog, planOpen, setPlanOpen, addOpen, setAddOpen }: { prog: Record<string, any>; planOpen: boolean; setPlanOpen: (v: boolean) => void; addOpen: boolean; setAddOpen: (v: boolean) => void }) {
  const tenant = useActiveTenant();
  const { save } = useSave();
  const act = useAction();
  const link = useServerFn(linkAbmAccount);
  const accounts = useRows({ table: "abm_accounts", select: "*,company:companies(name,segment),contact:contacts!abm_accounts_tenant_id_primary_contact_id_fkey(id,name,role)", eq: { program_id: prog.id }, order: "created_at", asc: true });
  const contacts = useRows({ table: "contacts", select: "id,name", order: "name", asc: true, limit: 500 });
  const ships = useRows({ table: "abm_shipments", order: "created_at", limit: 500 });
  const touches = useRows({ table: "abm_touches", select: "id,account_id,status", order: "position", asc: true, limit: 5000 });
  const appts = useRows({ table: "appointments", select: "id,contact_id,status", order: "starts_at", limit: 1000 });
  const [pick, setPick] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [wave, setWave] = useState<number | null>(null);
  const plan = planWaves(prog.target_total, Number(prog.kit_cost));
  const accs = accounts.data?.rows ?? [];
  const progShips = (ships.data?.rows ?? []).filter((s) => accs.some((a) => a.id === s.account_id));
  const delivered = progShips.filter((s) => s.status === "entregue").length;
  const contactIds = new Set(accs.map((a) => a.primary_contact_id));
  const meetings = (appts.data?.rows ?? []).filter((x) => contactIds.has(x.contact_id) && x.status !== "cancelado").length;
  const waves = [...new Set(accs.map((a) => a.wave))].sort();
  const shown = accs.filter((a) => wave == null || a.wave === wave);
  const t = touches.data?.rows ?? [];
  const current = accs.find((a) => a.id === open);
  return (
    <>
      <StatGrid items={[
        { label: "Contas no programa", value: accs.length, hint: `meta de ${prog.target_total} executivos`, icon: Target },
        { label: "Onda 1", value: accs.filter((a) => a.wave === 1).length, hint: `planejado: ${plan.wave1}`, icon: Package },
        { label: "Reuniões atribuídas", value: meetings, hint: "dos leads principais", icon: CalendarDays },
        { label: "Orçamento das caixas", value: formatBRL(progShips.reduce((a, s) => a + Number(s.cost || 0), 0)), hint: `${delivered}/${progShips.length} entregues`, icon: Gift },
      ]} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[null, ...waves].map((w) => <button key={String(w)} onClick={() => setWave(w)} className={`rounded-full border px-3 py-1.5 text-[11px] ${wave === w ? "border-primary/30 bg-accent font-semibold text-primary" : "bg-card text-muted-foreground"}`}>{w == null ? "Todas as ondas" : `Onda ${w}`}</button>)}
        </div>
        <span className="text-[12px] text-muted-foreground">Execução personalizada · 10 touchpoints</span>
      </div>
      {!shown.length ? <EmptyState title="Nenhuma conta ainda">Use “Adicionar conta” para vincular um lead do CRM.</EmptyState> : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((a, i) => {
            const mine = t.filter((x) => x.account_id === a.id);
            const done = mine.filter((x) => x.status === "feito").length;
            const total = mine.length || 10;
            return (
              <button key={a.id} onClick={() => setOpen(a.id)} className="rounded-[14px] border bg-card p-5 text-left transition hover:border-primary/40 hover:shadow-md">
                <div className="flex items-start justify-between"><Initials name={a.company?.name ?? a.contact?.name ?? "?"} className={`h-9 w-9 rounded-lg ${i === 0 ? "bg-sidebar text-sidebar-foreground" : ""}`} /><Badge tone="blue">Onda {a.wave}</Badge></div>
                <p className="mt-4 text-[13px] font-bold">{a.company?.name ?? "Sem empresa"}</p>
                <p className="text-[10px] text-muted-foreground">{[a.company?.segment, a.cluster].filter(Boolean).join(" · ") || "—"}</p>
                <div className="mt-4 flex items-center gap-2.5"><Initials name={a.contact?.name ?? "?"} className="h-7 w-7 text-[10px]" /><div><p className="text-[11px] font-semibold">{a.contact?.name ?? "—"}</p><p className="text-[11px] text-muted-foreground">{a.contact?.role ?? "Cargo não informado"}</p></div></div>
                <p className="mt-4 flex items-center gap-2 text-[9px] text-muted-foreground"><MapPin className="h-3.5 w-3.5" /><span className="rounded bg-muted px-1.5 py-0.5 font-semibold">Endereço na ficha do lead</span></p>
                <div className="mt-4 flex gap-1">{Array.from({ length: total }, (_, k) => <i key={k} className={`h-1 flex-1 rounded-full ${k < done ? "bg-primary" : "bg-muted"}`} />)}</div>
                <div className="mt-2 flex justify-between text-[11px] text-muted-foreground"><span>Touch {done} de {total}</span><span>{Math.round((done / total) * 100)}%</span></div>
                <div className="mt-4 flex items-center justify-between border-t pt-4"><Badge tone={PHASE_TONE[String(a.phase).toLowerCase()] ?? "orange"}>{a.phase}</Badge><ChevronRight className="h-4 w-4 text-muted-foreground" /></div>
              </button>
            );
          })}
        </div>
      )}
      <p className="mt-6 rounded-[12px] border bg-accent/40 px-4 py-3 text-[11px] text-muted-foreground">Acesso a link ou QR não comprova a identidade do executivo. LinkedIn, logística e vídeo ficam como tarefas manuais.</p>
      <Dialog open={!!current} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent className="max-h-[85vh] max-w-4xl overflow-y-auto"><DialogHeader><DialogTitle>{current?.company?.name ?? "Conta"} · {current?.contact?.name}</DialogTitle></DialogHeader>
          {current && <AccountDetail acc={current} ships={progShips.filter((s) => s.account_id === current.id)} />}</DialogContent>
      </Dialog>
      <Dialog open={addOpen} onOpenChange={setAddOpen}><DialogContent><DialogHeader><DialogTitle>Adicionar conta</DialogTitle></DialogHeader>
        <NativeSelect value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Lead" className="h-10 w-full"><option value="">Vincular lead existente…</option>{(contacts.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect>
        <Button disabled={!pick} onClick={async () => { const r = await act(link({ data: { tenantId: tenant.id, programId: prog.id, contactId: pick } }), (x) => (x.created ? "Conta vinculada com 10 toques" : "Lead já estava no programa")); if (r) { setPick(""); setAddOpen(false); } }}>Vincular</Button>
      </DialogContent></Dialog>
      <Dialog open={planOpen} onOpenChange={setPlanOpen}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>Planejar onda · {prog.name}</DialogTitle></DialogHeader>
        <div className="flex flex-wrap gap-3 text-sm">
          <label>Executivos-alvo <Input type="number" className="w-24" defaultValue={prog.target_total} onBlur={(e) => save("abm_programs", { id: prog.id, target_total: Math.max(1, +e.target.value) })} /></label>
          <label>Custo do kit (R$) <Input type="number" className="w-28" defaultValue={prog.kit_cost} onBlur={(e) => save("abm_programs", { id: prog.id, kit_cost: +e.target.value })} /></label>
          <label>Apresentador do vídeo <NativeSelect defaultValue={prog.presenter ?? ""} onChange={(e) => save("abm_programs", { id: prog.id, presenter: e.target.value || null })}><option value="">A definir</option><option>Dani</option><option>Gustavo Siuves</option></NativeSelect></label>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat label="Onda 1" value={plan.wave1} /><Stat label="Onda 2 (após revisão)" value={plan.wave2} /><Stat label="Custo onda 1" value={formatBRL(plan.costWave1)} />
        </div>
      </DialogContent></Dialog>
    </>
  );
}

function AccountDetail({ acc, ships }: { acc: Record<string, any>; ships: Record<string, any>[] }) {
  const tenant = useActiveTenant();
  const { save } = useSave();
  const act = useAction();
  const ship = useServerFn(createShipment);
  const mkLink = useServerFn(createTrackedLink);
  const touches = useRows({ table: "abm_touches", eq: { account_id: acc.id }, order: "position", asc: true });
  const stake = useRows({ table: "abm_stakeholders", select: "*,contact:contacts(name)", eq: { account_id: acc.id } });
  const links = useRows({ table: "tracked_links", eq: { account_id: acc.id } });
  const events = useRows({ table: "track_events", eq: { account_id: acc.id }, limit: 500 });
  const contacts = useRows({ table: "contacts", select: "id,name", order: "name", asc: true, limit: 500 });
  const [gift, setGift] = useState({ gift: "", cost: "" });
  const [sk, setSk] = useState("");
  const st = stake.data?.rows ?? [];
  const done = (touches.data?.rows ?? []).filter((t) => t.status === "feito").length;
  const scans = (events.data?.rows ?? []).filter((e) => e.kind === "redirect" && !e.is_bot).length;
  const stuck = ships.find((s) => s.status !== "entregue" && s.status !== "cancelado");
  const alerts = abmAlerts({ touchesDone: done, decisors: st.filter((s) => s.power_role === "decisor").length, influencers: st.filter((s) => s.power_role === "influenciador").length, shipmentStuckSince: stuck?.created_at, engagedAt: scans ? events.data?.rows.find((e) => e.kind === "redirect")?.created_at : null });
  return (
    <div className="mt-2 grid gap-3 rounded-xl bg-muted/40 p-3 lg:grid-cols-2">
      <div className="space-y-3">
        {alerts.length > 0 && <div className="space-y-1">{alerts.map((a) => <Pill key={a} tone="danger">{a}</Pill>)}</div>}
        <div><p className="text-xs font-semibold">Lead principal</p><Link to="/crm/leads/$id" params={{ id: acc.primary_contact_id }} className="text-sm text-primary hover:underline">Abrir ficha (endereço e dados)</Link></div>
        <div><p className="text-xs font-semibold">Mapa de poder (decisor + até 2 influenciadores)</p>
          <ul className="text-sm">{st.map((s) => <li key={s.id}>{s.contact?.name} — {s.power_role}</li>)}</ul>
          {st.length < 3 && <div className="mt-1 flex gap-2"><NativeSelect value={sk} onChange={(e) => setSk(e.target.value)}><option value="">Adicionar influenciador…</option>{(contacts.data?.rows ?? []).filter((c) => !st.some((s) => s.contact_id === c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect>
            <Button size="sm" disabled={!sk} onClick={async () => { await save("abm_stakeholders", { account_id: acc.id, contact_id: sk, power_role: "influenciador" }); setSk(""); }}>+</Button></div>}
        </div>
        <div><p className="text-xs font-semibold">Remessas (endereço congelado no envio)</p>
          <ul className="text-sm">{ships.map((s) => <li key={s.id} className="flex items-center justify-between gap-2"><span>{s.gift} · {formatBRL(s.cost)} · {s.address_snapshot.city}/{s.address_snapshot.state}</span>
            <NativeSelect value={s.status} onChange={(e) => save("abm_shipments", { id: s.id, status: e.target.value, ...(e.target.value === "entregue" ? { delivered_at: new Date().toISOString() } : {}), ...(e.target.value === "enviado" ? { shipped_at: new Date().toISOString() } : {}) })}>{["preparando", "enviado", "entregue", "problema", "cancelado"].map((x) => <option key={x}>{x}</option>)}</NativeSelect></li>)}</ul>
          <form className="mt-1 flex gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await act(ship({ data: { tenantId: tenant.id, accountId: acc.id, gift: gift.gift, cost: +gift.cost } }), "Remessa registrada (despacho manual)"); if (r) setGift({ gift: "", cost: "" }); }}>
            <Input placeholder="Brinde aprovado" value={gift.gift} onChange={(e) => setGift({ ...gift, gift: e.target.value })} /><Input placeholder="Custo" type="number" className="w-24" value={gift.cost} onChange={(e) => setGift({ ...gift, cost: e.target.value })} /><Button size="sm" type="submit">Registrar</Button>
          </form>
        </div>
        <div><p className="text-xs font-semibold">QR / link rastreado</p>
          {(links.data?.rows ?? []).map((l) => <p key={l.id} className="text-xs">{typeof window !== "undefined" && window.location.origin}/r/{l.token} {l.revoked ? "(revogado)" : <button className="text-destructive" onClick={() => save("tracked_links" as never, { id: l.id, revoked: true })}>revogar</button>}</p>)}
          <Button size="sm" variant="outline" onClick={() => act(mkLink({ data: { tenantId: tenant.id, destination: "/", accountId: acc.id, utm: { utm_source: "abm", utm_medium: "qr" } } }), "Link criado")}>Gerar link/QR</Button>
          <p className="mt-1 text-xs text-muted-foreground">{scans} acessos (bots filtrados). Acesso não prova quem abriu nem vira reunião.</p>
        </div>
      </div>
      <div><p className="text-xs font-semibold">10 toques</p>
        <ol className="space-y-1 text-sm">{(touches.data?.rows ?? []).map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-2"><span>{t.position}. {t.name} <span className="text-xs text-muted-foreground">({t.channel === "linkedin" || t.channel === "telefone" || t.channel === "fisico" ? "tarefa manual" : t.channel})</span></span>
            <NativeSelect value={t.status} onChange={(e) => save("abm_touches", { id: t.id, status: e.target.value, done_at: e.target.value === "feito" ? new Date().toISOString() : null })}><option value="pendente">pendente</option><option value="feito">feito</option><option value="pulado">pulado (ramo)</option></NativeSelect></li>))}</ol>
        <p className="mt-1 text-xs text-muted-foreground">Último: {fmtDT((touches.data?.rows ?? []).filter((t) => t.done_at).map((t) => t.done_at).sort().pop())}</p>
      </div>
    </div>
  );
}
