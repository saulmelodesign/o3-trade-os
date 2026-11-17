import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { createShipment, createTrackedLink, linkAbmAccount } from "@/lib/revenue.functions";
import { abmAlerts, planWaves } from "@/lib/revenue-core";
import { EmptyState, PageTitle } from "@/components/revenue/states";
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
  const prog = progs.data?.rows.find((p) => p.id === sel) ?? progs.data?.rows[0];
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <PageTitle title="ABM" subtitle="Contas usam o mesmo lead do CRM; o endereço vem da ficha do lead. Metas do briefing são hipóteses, não benchmarks." actions={
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!name) return; const r = await save("abm_programs", { name, presenter: null }, "Programa criado"); setSel(r.id); setName(""); }}>
          <Input placeholder="Novo programa (cluster)" value={name} onChange={(e) => setName(e.target.value)} className="w-56" /><Button type="submit" size="sm">Criar</Button>
        </form>} />
      {progs.data?.rows.length ? <div className="flex flex-wrap gap-2">{progs.data.rows.map((p) => <Button key={p.id} size="sm" variant={prog?.id === p.id ? "default" : "outline"} onClick={() => setSel(p.id)}>{p.name}</Button>)}</div> : null}
      {prog ? <Program prog={prog} /> : <EmptyState title="Nenhum programa ABM" />}
      <TemplateLibrary scope="abm" title="Modelos ABM por toque" />
    </div>
  );
}

function Program({ prog }: { prog: Record<string, any> }) {
  const tenant = useActiveTenant();
  const { save } = useSave();
  const act = useAction();
  const link = useServerFn(linkAbmAccount);
  const accounts = useRows({ table: "abm_accounts", select: "*,company:companies(name),contact:contacts!abm_accounts_tenant_id_primary_contact_id_fkey(id,name)", eq: { program_id: prog.id }, order: "created_at", asc: true });
  const contacts = useRows({ table: "contacts", select: "id,name", order: "name", asc: true, limit: 500 });
  const ships = useRows({ table: "abm_shipments", order: "created_at", limit: 500 });
  const [pick, setPick] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const plan = planWaves(prog.target_total, Number(prog.kit_cost));
  const accs = accounts.data?.rows ?? [];
  const progShips = (ships.data?.rows ?? []).filter((s) => accs.some((a) => a.id === s.account_id));
  const delivered = progShips.filter((s) => s.status === "entregue").length;
  return (
    <>
      <Card title="Planejador">
        <div className="mb-3 flex flex-wrap gap-3 text-sm">
          <label>Executivos-alvo <Input type="number" className="w-24" defaultValue={prog.target_total} onBlur={(e) => save("abm_programs", { id: prog.id, target_total: Math.max(1, +e.target.value) })} /></label>
          <label>Custo do kit (R$) <Input type="number" className="w-28" defaultValue={prog.kit_cost} onBlur={(e) => save("abm_programs", { id: prog.id, kit_cost: +e.target.value })} /></label>
          <label>Apresentador do vídeo <NativeSelect defaultValue={prog.presenter ?? ""} onChange={(e) => save("abm_programs", { id: prog.id, presenter: e.target.value || null })}><option value="">A definir</option><option>Dani</option><option>Gustavo Siuves</option></NativeSelect></label>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Stat label="Onda 1" value={plan.wave1} /><Stat label="Onda 2 (após revisão)" value={plan.wave2} /><Stat label="Custo onda 1" value={formatBRL(plan.costWave1)} />
          <Stat label="Contas vinculadas" value={`${accs.length}/${prog.target_total}`} /><Stat label="Entregas" value={`${delivered}/${progShips.length}`} hint="meta-hipótese 100%" />
        </div>
      </Card>
      <Card title="Contas" actions={<div className="flex gap-2">
        <NativeSelect value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Lead"><option value="">Vincular lead existente…</option>{(contacts.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect>
        <Button size="sm" disabled={!pick} onClick={() => act(link({ data: { tenantId: tenant.id, programId: prog.id, contactId: pick } }), (r) => (r.created ? "Conta vinculada com 10 toques" : "Lead já estava no programa"))}>Vincular</Button></div>}>
        {!accs.length ? <p className="text-sm text-muted-foreground">Nenhuma conta ainda.</p> : <ul className="divide-y">{accs.map((a) => (
          <li key={a.id} className="py-2">
            <button className="flex w-full items-center justify-between text-left text-sm" onClick={() => setOpen(open === a.id ? null : a.id)}>
              <span><span className="font-medium">{a.company?.name ?? "Sem empresa"}</span> · {a.contact?.name} <Pill>onda {a.wave}</Pill></span><span className="text-xs text-muted-foreground">{a.phase}</span>
            </button>
            {open === a.id && <AccountDetail acc={a} ships={progShips.filter((s) => s.account_id === a.id)} />}
          </li>))}</ul>}
      </Card>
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
