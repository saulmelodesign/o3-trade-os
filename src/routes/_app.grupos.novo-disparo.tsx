import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { YoutubePreview } from "@/components/youtube-preview";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, CalendarClock, Repeat, Search, Send } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { PageHero } from "@/components/page-hero";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MessageComposer, type ComposerPayload } from "@/components/message-composer";
import { listGroups } from "@/lib/whatsapp-groups.functions";
import { runDueBroadcasts, scheduleBroadcast } from "@/lib/broadcasts.functions";
import { suggestGroupContent } from "@/lib/group-ai.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/grupos/novo-disparo")({
  head: () => ({
    meta: [
      { title: "Novo disparo para grupos — Azify Comunidades" },
      { name: "description", content: "Crie, agende e repita mensagens para vários grupos de WhatsApp." },
      { property: "og:title", content: "Novo disparo para grupos — Azify Comunidades" },
      { property: "og:description", content: "Crie, agende e repita mensagens para vários grupos de WhatsApp." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewBroadcastPage,
});

type When = "now" | "later";
type Recurrence = "none" | "daily" | "weekly";

function NewBroadcastPage() {
  const listFn = useServerFn(listGroups);
  const scheduleFn = useServerFn(scheduleBroadcast);
  const runDueFn = useServerFn(runDueBroadcasts);
  const suggestFn = useServerFn(suggestGroupContent);
  const qc = useQueryClient();
  const navigate = useNavigate();

  const q = useQuery({ queryKey: ["wa", "groups"], queryFn: () => listFn() });
  const groups = q.data ?? [];

  const [targets, setTargets] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [body, setBody] = useState("");
  const [when, setWhen] = useState<When>("now");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("08:00");
  const [recurrence, setRecurrence] = useState<Recurrence>("none");
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(
    () => groups.filter((g) => g.name.toLowerCase().includes(search.toLowerCase())),
    [groups, search],
  );
  const blockedIds = new Set(groups.filter((g) => g.post_blocked).map((g) => g.group_id));
  const selected = Object.entries(targets).filter(([k, v]) => v && !blockedIds.has(k)).map(([k]) => k);
  const reach = groups.filter((g) => targets[g.group_id]).reduce((n, g) => n + (g.members ?? 0), 0);

  // Horário digitado é sempre de São Paulo (UTC-3).
  const scheduledIso = date && time ? new Date(`${date}T${time}:00-03:00`).toISOString() : null;
  const inPast = when === "later" && scheduledIso !== null && Date.parse(scheduledIso) < Date.now();

  async function handleSuggestions() {
    const gid = selected[0] ?? groups[0]?.group_id;
    if (!gid) throw new Error("Nenhum grupo disponível");
    const r = await suggestFn({ data: { groupId: gid } });
    if (!r.ok) throw new Error(r.error);
    const first = r.suggestions[0];
    if (!first) throw new Error("Nenhuma sugestão retornada");
    setBody(`${first.title}\n\n${first.body}`);
  }

  async function submit(payload: ComposerPayload) {
    if (selected.length === 0) return void toast.error("Selecione ao menos um grupo");
    if (when === "later" && !scheduledIso) return void toast.error("Defina data e hora");
    if (inPast) return void toast.error("Esse horário já passou");
    setBusy(true);
    try {
      const mediaType = payload.kind === "image" ? "image" : payload.kind === "document" ? "document" : null;
      await scheduleFn({
        data: {
          targetGroupIds: selected,
          body: payload.text || payload.poll?.question || payload.link?.linkUrl || "",
          mediaUrl: payload.mediaUrl ?? null,
          mediaType,
          mediaFilename: payload.mediaFilename ?? null,
          scheduledAt: when === "later" ? scheduledIso! : new Date().toISOString(),
          recurrence,
          kind: payload.kind,
          payload: {
            ...(payload.buttons ? { buttons: payload.buttons } : {}),
            ...(payload.poll ? { poll: payload.poll } : {}),
            ...(payload.link ? { link: payload.link } : {}),
          },
        },
      });
      if (when === "now") void runDueFn();
      toast.success(when === "now" ? "Disparo enviado para a fila" : "Disparo agendado");
      await qc.invalidateQueries({ queryKey: ["wa", "broadcasts"] });
      navigate({ to: "/grupos" });
    } catch (e) {
      toast.error("Falha ao salvar", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <AppHeader title="Novo disparo" subtitle="Mensagem para vários grupos de uma vez" />
      <PageHero
        eyebrow="Novo disparo para grupos"
        title={<>{selected.length} grupo(s) selecionado(s)<br />alcance estimado de {reach} pessoas.</>}
      >
        <Button asChild variant="ghost" className="text-hero-foreground hover:bg-hero-foreground/10 hover:text-hero-foreground">
          <Link to="/grupos"><ArrowLeft className="mr-2 h-4 w-4" /> Voltar para grupos</Link>
        </Button>
      </PageHero>

      <div className="relative -mt-12 grid gap-6 px-6 pb-8 lg:grid-cols-[1fr_380px]">
        <Card className="rounded-2xl shadow-[var(--shadow-lg)]">
          <CardContent className="space-y-6 p-6">
            <div>
              <div className="eyebrow mb-3">Quando enviar</div>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["now", "later"] as When[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setWhen(w)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border p-4 text-left transition-colors",
                      when === w ? "border-primary bg-accent" : "hover:bg-muted",
                    )}
                  >
                    {w === "now" ? <Send className="h-5 w-5 text-primary" /> : <CalendarClock className="h-5 w-5 text-primary" />}
                    <div>
                      <div className="text-sm font-semibold">{w === "now" ? "Enviar agora" : "Agendar"}</div>
                      <div className="text-xs text-muted-foreground">{w === "now" ? "Sai em alguns segundos" : "Escolha data e hora"}</div>
                    </div>
                  </button>
                ))}
              </div>
              {when === "later" && (
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="d">Data</Label>
                    <Input id="d" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="t">Hora (São Paulo)</Label>
                    <Input id="t" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1"><Repeat className="h-3 w-3" /> Repetir</Label>
                    <Select value={recurrence} onValueChange={(v) => setRecurrence(v as Recurrence)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Não repetir</SelectItem>
                        <SelectItem value="daily">Todo dia</SelectItem>
                        <SelectItem value="weekly">Toda semana</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {inPast && <p className="text-xs text-destructive sm:col-span-3">Esse horário já passou — escolha um horário futuro.</p>}
                </div>
              )}
            </div>

            <div>
              <div className="eyebrow mb-3">Mensagem</div>
              <MessageComposer
                value={body}
                onValueChange={setBody}
                placeholder="Escreva a mensagem do disparo…"
                onSubmit={submit}
                onRequestSuggestions={handleSuggestions}
                busy={busy}
                allowPoll
                allowButtons
                allowLink
                allowDocument
                sendLabel={when === "now" ? "Enviar agora" : "Agendar disparo"}
                helper={`${selected.length} grupo(s) selecionado(s)`}
              />
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="rounded-2xl shadow-[var(--shadow-lg)]">
            <CardContent className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <div className="eyebrow">Grupos</div>
                <div className="flex gap-3 text-xs">
                  <button className="text-primary hover:underline" onClick={() => setTargets(Object.fromEntries(filtered.filter((g) => !g.post_blocked).map((g) => [g.group_id, true])))}>Selecionar todos</button>
                  <button className="text-muted-foreground hover:underline" onClick={() => setTargets({})}>Limpar</button>
                </div>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Buscar grupo…" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <ScrollArea className="h-80">
                <div className="space-y-1 pr-2">
                  {q.isLoading && <p className="p-2 text-sm text-muted-foreground">Carregando…</p>}
                  {filtered.map((g) => (
                    <label key={g.group_id} title={g.post_blocked ? "Grupo de avisos: só administradores podem postar. Torne o número conectado administrador." : undefined} className={`flex items-center gap-2 rounded-lg p-2 text-sm ${g.post_blocked ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-muted"}`}>
                      <Checkbox
                        disabled={g.post_blocked}
                        checked={Boolean(targets[g.group_id]) && !g.post_blocked}
                        onCheckedChange={(v) => setTargets((p) => ({ ...p, [g.group_id]: v === true }))}
                      />
                      <span className="truncate">{g.name}</span>
                      {g.post_blocked && <span className="shrink-0 rounded bg-destructive/10 px-1.5 text-[10px] text-destructive">só admins</span>}
                      <span className="ml-auto text-xs text-muted-foreground">{g.members}</span>
                    </label>
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>

          <Card className="rounded-2xl shadow-[var(--shadow-lg)]">
            <CardContent className="space-y-3 p-5">
              <div className="eyebrow">Prévia</div>
              <div className="rounded-xl bg-muted p-4">
                <div className="ml-auto max-w-[90%] space-y-2 whitespace-pre-wrap rounded-lg rounded-tr-none bg-card p-3 text-sm shadow-[var(--shadow-sm)]">
                  {body && <YoutubePreview text={body} />}
                  {body || <span className="text-muted-foreground">Sua mensagem aparece aqui…</span>}
                </div>
              </div>
              {when === "later" && scheduledIso && (
                <p className="text-xs text-muted-foreground">
                  Envio em {new Date(scheduledIso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}
                  {recurrence === "daily" ? " · repete todo dia" : recurrence === "weekly" ? " · repete toda semana" : ""}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
