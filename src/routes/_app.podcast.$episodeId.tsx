import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft, Save, Trash2, Plus, Loader2, Wand2, BellRing, Check, X, Send, Megaphone,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import {
  getEpisodeDetail, upsertEpisode, deleteEpisode,
  addGuest, removeGuest, toggleGuestConfirmed,
  generateReminders, updateReminderMessage, updateReminderSendAt, deleteReminder,
  suggestPodcastMessage, broadcastToGuests,
} from "@/lib/podcast.functions";

export const Route = createFileRoute("/_app/podcast/$episodeId")({
  head: () => ({ meta: [{ title: "Episódio — Gestão de Podcast" }] }),
  component: EpisodeDetail,
});

function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60_000).toISOString().slice(0, 16);
}

function EpisodeDetail() {
  const { episodeId } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const detailFn = useServerFn(getEpisodeDetail);
  const upsertFn = useServerFn(upsertEpisode);
  const deleteFn = useServerFn(deleteEpisode);
  const addGuestFn = useServerFn(addGuest);
  const removeGuestFn = useServerFn(removeGuest);
  const toggleConfirmedFn = useServerFn(toggleGuestConfirmed);
  const generateFn = useServerFn(generateReminders);
  const updateReminderFn = useServerFn(updateReminderMessage);
  const updateSendAtFn = useServerFn(updateReminderSendAt);
  const deleteReminderFn = useServerFn(deleteReminder);
  const suggestFn = useServerFn(suggestPodcastMessage);
  const broadcastFn = useServerFn(broadcastToGuests);

  const q = useQuery({
    queryKey: ["podcast", "episode", episodeId],
    queryFn: () => detailFn({ data: { id: episodeId } }),
    refetchInterval: 60_000,
  });
  const d = q.data;

  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [recordAt, setRecordAt] = useState("");
  const [publishAt, setPublishAt] = useState("");
  const [location, setLocation] = useState("");
  const [status, setStatus] = useState<"scheduled" | "recorded" | "published">("scheduled");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (d && !hydrated) {
      setHydrated(true);
      setTitle(d.episode.title);
      setDesc(d.episode.description ?? "");
      setRecordAt(toLocalInput(d.episode.record_at));
      setPublishAt(toLocalInput(d.episode.publish_at));
      setLocation(d.episode.location ?? "");
      setStatus(d.episode.status as "scheduled" | "recorded" | "published");
    }
  }, [d, hydrated]);

  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    try {
      await upsertFn({ data: {
        id: episodeId, title, description: desc || null,
        record_at: recordAt ? new Date(recordAt).toISOString() : null,
        publish_at: publishAt ? new Date(publishAt).toISOString() : null,
        location: location || null, status,
      }});
      toast.success("Episódio salvo");
      await qc.invalidateQueries({ queryKey: ["podcast"] });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    } finally { setSaving(false); }
  }

  async function remove() {
    if (!confirm("Excluir este episódio? Convidados e lembretes serão removidos.")) return;
    try {
      await deleteFn({ data: { id: episodeId } });
      toast.success("Episódio excluído");
      navigate({ to: "/podcast" });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    }
  }

  // Guests
  const [gName, setGName] = useState("");
  const [gPhone, setGPhone] = useState("");
  const [gRole, setGRole] = useState<"host" | "convidado">("convidado");
  async function add() {
    if (!gName.trim()) return toast.error("Informe o nome");
    try {
      await addGuestFn({ data: { episode_id: episodeId, name: gName, phone: gPhone || null, role: gRole } });
      setGName(""); setGPhone(""); setGRole("convidado");
      toast.success("Convidado adicionado");
      await qc.invalidateQueries({ queryKey: ["podcast", "episode", episodeId] });
    } catch (e) { toast.error("Falha", { description: e instanceof Error ? e.message : String(e) }); }
  }

  const [genBusy, setGenBusy] = useState(false);
  async function genReminders() {
    setGenBusy(true);
    try {
      const r = await generateFn({ data: { episode_id: episodeId } });
      toast.success(`${r.created} lembretes criados`);
      await qc.invalidateQueries({ queryKey: ["podcast", "episode", episodeId] });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    } finally { setGenBusy(false); }
  }

  const [aiBusy, setAiBusy] = useState<string | null>(null);
  async function aiSuggest(kind: "invite" | "D-3" | "D-1" | "H-1" | "thanks", reminderId?: string, guestName?: string) {
    setAiBusy(reminderId ?? kind);
    try {
      const r = await suggestFn({ data: { episode_id: episodeId, kind, guest_name: guestName } });
      if (!r.ok) return toast.error("IA indisponível", { description: r.error });
      if (reminderId) {
        await updateReminderFn({ data: { id: reminderId, message: r.message } });
        await qc.invalidateQueries({ queryKey: ["podcast", "episode", episodeId] });
        toast.success("Mensagem atualizada");
      } else {
        navigator.clipboard?.writeText(r.message).catch(() => {});
        toast.success("Mensagem copiada", { description: r.message.slice(0, 80) + "…" });
      }
    } finally { setAiBusy(null); }
  }

  // Novo disparo (broadcast a convidados selecionados)
  const [bcSelected, setBcSelected] = useState<Set<string>>(new Set());
  const [bcMessage, setBcMessage] = useState("");
  const [bcBusy, setBcBusy] = useState(false);
  const [bcAiBusy, setBcAiBusy] = useState(false);
  function toggleBc(id: string) {
    setBcSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }
  async function bcAi() {
    setBcAiBusy(true);
    try {
      const r = await suggestFn({ data: { episode_id: episodeId, kind: "invite" } });
      if (r.ok) setBcMessage(r.message);
      else toast.error("IA indisponível", { description: r.error });
    } finally { setBcAiBusy(false); }
  }
  async function bcSend() {
    if (bcSelected.size === 0) return toast.error("Selecione ao menos um contato");
    if (!bcMessage.trim()) return toast.error("Escreva a mensagem");
    setBcBusy(true);
    try {
      const r = await broadcastFn({ data: { guest_ids: Array.from(bcSelected), message: bcMessage } });
      toast.success(`Enviado: ${r.sent} • Falhas: ${r.failed}`);
      setBcSelected(new Set()); setBcMessage("");
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    } finally { setBcBusy(false); }
  }

  return (
    <>
      <AppHeader title={d?.episode.title ?? "Episódio"} subtitle="Cadastro, convidados e lembretes automáticos" />
      <div className="space-y-4 p-6">
        <Link to="/podcast" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Voltar
        </Link>

        {q.isLoading && <Skeleton className="h-64 w-full" />}
        {d && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-4">

            {/* Cadastro */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Episódio</CardTitle>
                <Button variant="ghost" size="icon" onClick={remove} title="Excluir"><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Título</Label>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Descrição</Label>
                  <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} className="min-h-[80px]" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Gravação</Label>
                    <Input type="datetime-local" value={recordAt} onChange={(e) => setRecordAt(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Publicação</Label>
                    <Input type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Local</Label>
                    <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Estúdio / online" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Status</Label>
                    <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="scheduled">Agendado</SelectItem>
                        <SelectItem value="recorded">Gravado</SelectItem>
                        <SelectItem value="published">Publicado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button onClick={save} disabled={saving}>
                  {saving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Save className="mr-1 h-3 w-3" />} Salvar
                </Button>
              </CardContent>
            </Card>

            {/* Convidados */}
            <Card>
              <CardHeader><CardTitle className="text-base">Convidados ({d.guests.length})</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-[1fr_140px_120px_auto] gap-2">
                  <Input placeholder="Nome" value={gName} onChange={(e) => setGName(e.target.value)} className="h-8 text-xs" />
                  <Input placeholder="WhatsApp (DDI)" value={gPhone} onChange={(e) => setGPhone(e.target.value)} className="h-8 text-xs" />
                  <Select value={gRole} onValueChange={(v) => setGRole(v as "host" | "convidado")}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="convidado">Convidado</SelectItem>
                      <SelectItem value="host">Host</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button size="sm" onClick={add}><Plus className="h-3 w-3" /></Button>
                </div>
                <div className="space-y-1">
                  {d.guests.map((g) => (
                    <div key={g.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{g.name} <Badge variant="outline" className="ml-1 h-4 px-1 text-[9px]">{g.role}</Badge></div>
                        <div className="text-[11px] text-muted-foreground">{g.phone ? `+${g.phone}` : "(sem telefone)"}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 text-xs">
                          <Switch checked={g.confirmed} onCheckedChange={async (v) => {
                            await toggleConfirmedFn({ data: { id: g.id, confirmed: v } });
                            qc.invalidateQueries({ queryKey: ["podcast", "episode", episodeId] });
                          }} />
                          {g.confirmed ? <Check className="h-3 w-3 text-emerald-500" /> : <X className="h-3 w-3 text-muted-foreground" />}
                        </div>
                        <Button size="icon" variant="ghost" className="h-7 w-7"
                          onClick={() => aiSuggest("invite", undefined, g.name)} disabled={aiBusy === "invite"} title="Sugerir convite com IA (copia)">
                          {aiBusy === "invite" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                        </Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7"
                          onClick={async () => { await removeGuestFn({ data: { id: g.id } }); qc.invalidateQueries({ queryKey: ["podcast", "episode", episodeId] }); }}>
                          <Trash2 className="h-3 w-3 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  {d.guests.length === 0 && <p className="text-sm text-muted-foreground">Nenhum convidado ainda.</p>}
                </div>
              </CardContent>
            </Card>
            </div>

            {/* Lembretes (coluna direita) */}
            <Card>

              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Lembretes automáticos (D-3, D-1, H-1)</CardTitle>
                <Button size="sm" onClick={genReminders} disabled={genBusy}>
                  {genBusy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <BellRing className="mr-1 h-3 w-3" />}
                  Gerar lembretes
                </Button>
              </CardHeader>
              <CardContent className="space-y-2">
                {d.reminders.length === 0 && (
                  <p className="text-sm text-muted-foreground">Nenhum lembrete. Defina a data de gravação, adicione convidados com telefone e clique em "Gerar lembretes".</p>
                )}
                {d.reminders.map((r) => {
                  const guest = d.guests.find((g) => g.id === r.guest_id);
                  return (
                    <div key={r.id} className="rounded-md border p-3 text-sm space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{r.kind}</Badge>
                          <span className="font-medium">{guest?.name ?? "—"}</span>
                        </div>
                        <Badge variant="outline" className={r.status === "sent" ? "bg-emerald-500/15 text-emerald-700" : r.status === "failed" ? "bg-rose-500/15 text-rose-700" : "bg-amber-500/15 text-amber-700"}>{r.status}</Badge>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <Label className="text-[11px] text-muted-foreground">Envio:</Label>
                        <Input
                          type="datetime-local"
                          defaultValue={toLocalInput(r.send_at)}
                          className="h-7 w-auto text-xs"
                          onBlur={async (e) => {
                            if (!e.target.value) return;
                            const newIso = new Date(e.target.value).toISOString();
                            if (newIso === r.send_at) return;
                            await updateSendAtFn({ data: { id: r.id, send_at: newIso } });
                            qc.invalidateQueries({ queryKey: ["podcast", "episode", episodeId] });
                            toast.success("Data de envio atualizada");
                          }}
                        />
                      </div>
                      <Textarea defaultValue={r.message} onBlur={(e) => { if (e.target.value !== r.message) updateReminderFn({ data: { id: r.id, message: e.target.value } }).then(() => qc.invalidateQueries({ queryKey: ["podcast", "episode", episodeId] })); }} className="min-h-[60px] text-xs" />
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" disabled={aiBusy === r.id}
                          onClick={() => aiSuggest(r.kind as "D-3" | "D-1" | "H-1", r.id, guest?.name)}>
                          {aiBusy === r.id ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Wand2 className="mr-1 h-3 w-3" />} IA
                        </Button>
                        <Button size="sm" variant="ghost"
                          onClick={async () => { await deleteReminderFn({ data: { id: r.id } }); qc.invalidateQueries({ queryKey: ["podcast", "episode", episodeId] }); }}>
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Novo disparo */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2"><Megaphone className="h-4 w-4" />Novo disparo</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {d.guests.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Cadastre convidados acima para disparar mensagens.</p>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Contatos cadastrados</Label>
                      <div className="grid grid-cols-2 gap-1.5 md:grid-cols-3">
                        {d.guests.map((g) => (
                          <label key={g.id} className={`flex cursor-pointer items-center gap-2 rounded-md border p-2 text-xs ${bcSelected.has(g.id) ? "border-primary bg-primary/5" : ""} ${!g.phone ? "opacity-50" : ""}`}>
                            <Checkbox checked={bcSelected.has(g.id)} disabled={!g.phone} onCheckedChange={() => g.phone && toggleBc(g.id)} />
                            <div className="min-w-0">
                              <div className="truncate font-medium">{g.name}</div>
                              <div className="truncate text-[10px] text-muted-foreground">{g.phone ? `+${g.phone}` : "(sem telefone)"}</div>
                            </div>
                          </label>
                        ))}
                      </div>
                      <div className="flex gap-3 text-[11px]">
                        <button type="button" className="text-primary hover:underline" onClick={() => setBcSelected(new Set(d.guests.filter((g) => g.phone).map((g) => g.id)))}>Selecionar todos</button>
                        <button type="button" className="text-muted-foreground hover:underline" onClick={() => setBcSelected(new Set())}>Limpar</button>
                      </div>
                    </div>
                    <Textarea value={bcMessage} onChange={(e) => setBcMessage(e.target.value)} placeholder="Mensagem…" className="min-h-[100px]" />
                    <div className="flex justify-between gap-2">
                      <Button size="sm" variant="outline" onClick={bcAi} disabled={bcAiBusy}>
                        {bcAiBusy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Wand2 className="mr-1 h-3 w-3" />} Sugerir com IA
                      </Button>
                      <Button size="sm" onClick={bcSend} disabled={bcBusy || bcSelected.size === 0}>
                        {bcBusy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Send className="mr-1 h-3 w-3" />} Enviar para {bcSelected.size}
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
