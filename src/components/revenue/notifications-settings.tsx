import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BellRing, Mail, X } from "lucide-react";
import { getNotificationSettings, saveNotificationSettings, sendWeeklyNow } from "@/lib/alerts.functions";
import { DEFAULT_NOTIFICATIONS, WEEKDAYS, isRealEmail, type NotificationSettings } from "@/lib/alerts-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction } from "@/hooks/use-rows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "./kit";

const PARTS: [keyof NotificationSettings["include"], string, string][] = [
  ["week", "Números da semana", "Leads novos e negócios ganhos nos últimos 7 dias."],
  ["goals", "Metas do trimestre", "Setup e MRR ganhos contra a meta."],
  ["waiting", "Sem resposta", "Conversas e grupos de suporte esperando a equipe além do prazo."],
  ["mood", "Humor dos grupos", "Grupos de suporte com humor negativo."],
  ["meetings", "Agenda", "Reuniões marcadas para os próximos 7 dias."],
];

/** Configurações → Notificações: um resumo semanal consolidado por e-mail. */
export function NotificationsSettingsSection() {
  const tenant = useActiveTenant();
  const get = useServerFn(getNotificationSettings), save = useServerFn(saveNotificationSettings), now = useServerFn(sendWeeklyNow);
  const run = useAction();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["notification-settings", tenant.id], queryFn: () => get({ data: { tenantId: tenant.id } }) });
  const [v, setV] = useState<NotificationSettings>(DEFAULT_NOTIFICATIONS);
  const [extra, setExtra] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { if (q.data) setV(q.data.settings); }, [q.data]);
  const set = (p: Partial<NotificationSettings>) => setV({ ...v, ...p });
  const staff = q.data?.staff ?? [];
  const picked = (email: string) => v.recipients === null || v.recipients.includes(email);
  const toggle = (email: string, on: boolean) => {
    const cur = v.recipients ?? staff.map((s) => s.email);
    const next = on ? [...new Set([...cur, email])] : cur.filter((e) => e !== email);
    set({ recipients: next.length === staff.length && staff.every((s) => next.includes(s.email)) ? null : next });
  };
  const addExtra = () => {
    const e = extra.trim().toLowerCase();
    if (!isRealEmail(e)) return setErr("E-mail inválido");
    if (v.extraEmails.length >= 20) return setErr("No máximo 20 e-mails extras");
    set({ extraEmails: [...new Set([...v.extraEmails, e])] }); setExtra(""); setErr("");
  };
  const total = staff.filter((s) => picked(s.email)).length + v.extraEmails.length;
  if (q.error) return <section className="rounded-2xl border bg-card p-5 lg:col-span-2"><p role="alert" className="text-sm text-destructive">{(q.error as Error).message}</p></section>;
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold"><BellRing className="h-4 w-4 text-primary" />Resumo semanal por e-mail</h2>
        <Switch checked={v.weeklyEnabled} onCheckedChange={(c) => set({ weeklyEnabled: c })} aria-label="Ativar resumo semanal" />
      </div>
      <p className="text-sm text-muted-foreground">Um único e-mail por semana, consolidado. Não há avisos a cada mensagem nem resumo diário.</p>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-xl border p-4">
          <p className="text-sm font-semibold">Quando</p>
          <div className="flex flex-wrap items-center gap-2 text-sm">Toda
            <NativeSelect value={v.weekday} onChange={(e) => set({ weekday: Number(e.target.value) })} className="w-auto" aria-label="Dia da semana" disabled={!v.weeklyEnabled}>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</NativeSelect>
            às <Input type="number" min={0} max={23} className="h-9 w-16" value={v.hour} onChange={(e) => set({ hour: Number(e.target.value) })} aria-label="Hora" disabled={!v.weeklyEnabled} />h
          </div>
          <p className="text-xs text-muted-foreground">No fuso da empresa ({q.data?.timezone ?? "America/Sao_Paulo"}).</p>
          <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-sm">Considerar "sem resposta" após
            <Input type="number" min={5} max={1440} className="h-9 w-20" value={v.slaMinutes} onChange={(e) => set({ slaMinutes: Number(e.target.value) })} aria-label="Minutos sem resposta" />min
          </div>
        </div>

        <div className="space-y-2 rounded-xl border p-4">
          <p className="text-sm font-semibold">O que entra no e-mail</p>
          {PARTS.map(([k, label, help]) => (
            <label key={k} className="flex items-start justify-between gap-3 text-sm">
              <span><span className="font-medium">{label}</span><span className="block text-xs text-muted-foreground">{help}</span></span>
              <Switch checked={v.include[k]} onCheckedChange={(c) => set({ include: { ...v.include, [k]: c } })} aria-label={label} />
            </label>))}
        </div>

        <div className="space-y-3 rounded-xl border p-4 md:col-span-2">
          <p className="text-sm font-semibold">Quem recebe <span className="font-normal text-muted-foreground">· {total} pessoa(s)</span></p>
          {!staff.length && <p className="text-xs text-muted-foreground">Nenhum admin ou gestor com e-mail válido.</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {staff.map((s) => (
              <label key={s.email} className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={picked(s.email)} onChange={(e) => toggle(s.email, e.target.checked)} />
                <span className="min-w-0"><span className="block truncate font-medium">{s.name}</span><span className="block truncate text-xs text-muted-foreground">{s.email} · {s.role === "admin" ? "Administrador" : "Gestor"}</span></span>
              </label>))}
          </div>
          <div>
            <div className="flex gap-2">
              <Input value={extra} onChange={(e) => { setExtra(e.target.value); setErr(""); }} onKeyDown={(e) => e.key === "Enter" && addExtra()} placeholder="Outro e-mail, como diretoria@o3trade.com" aria-label="Adicionar e-mail" className="max-w-sm" />
              <Button variant="outline" onClick={addExtra}>Adicionar</Button>
            </div>
            {err && <p role="alert" className="mt-1 text-xs text-destructive">{err}</p>}
            {v.extraEmails.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{v.extraEmails.map((e) => <span key={e} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs">{e}<button type="button" aria-label={`Remover ${e}`} onClick={() => set({ extraEmails: v.extraEmails.filter((x) => x !== e) })}><X className="h-3 w-3" /></button></span>)}</div>}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button disabled={q.isLoading} onClick={async () => { const r = await run(save({ data: { tenantId: tenant.id, notifications: v } }), "Notificações salvas"); if (r) qc.invalidateQueries({ queryKey: ["notification-settings", tenant.id] }); }}>Salvar notificações</Button>
        <Button variant="outline" onClick={() => run(now({ data: { tenantId: tenant.id } }), (r) => r.queued ? `Prévia enviada para ${r.queued} pessoa(s)` : "Ninguém para receber")}><Mail className="mr-1 h-4 w-4" />Enviar prévia agora</Button>
      </div>
      <p className="text-xs text-muted-foreground">A prévia usa a configuração salva.</p>
    </section>
  );
}
