import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar } from "@/components/ui/calendar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Mic, Plus, Calendar as CalIcon, List, ChevronRight, Loader2, MapPin, Users } from "lucide-react";
import { toast } from "sonner";
import { listEpisodes, upsertEpisode, type PodcastEpisode } from "@/lib/podcast.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/podcast/")({
  head: () => ({ meta: [{ title: "Gestão de Podcast — Marketing Hub" }] }),
  component: PodcastPage,
});

function fmtDT(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function statusClass(s: string) {
  if (s === "published") return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
  if (s === "recorded") return "bg-blue-500/15 text-blue-700 dark:text-blue-400";
  return "bg-amber-500/15 text-amber-700 dark:text-amber-400";
}

function PodcastPage() {
  const listFn = useServerFn(listEpisodes);
  const upsertFn = useServerFn(upsertEpisode);
  const qc = useQueryClient();

  const q = useQuery({
    queryKey: ["podcast", "episodes"],
    queryFn: () => listFn(),
    refetchInterval: 60_000,
  });
  const episodes = q.data ?? [];

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [recordAt, setRecordAt] = useState("");
  const [publishAt, setPublishAt] = useState("");
  const [location, setLocation] = useState("");
  const [busy, setBusy] = useState(false);

  async function createEpisode() {
    if (!title.trim()) return toast.error("Informe o título");
    setBusy(true);
    try {
      await upsertFn({ data: {
        title, description: desc || null,
        record_at: recordAt ? new Date(recordAt).toISOString() : null,
        publish_at: publishAt ? new Date(publishAt).toISOString() : null,
        location: location || null, status: "scheduled",
      }});
      toast.success("Episódio criado");
      setOpen(false);
      setTitle(""); setDesc(""); setRecordAt(""); setPublishAt(""); setLocation("");
      await qc.invalidateQueries({ queryKey: ["podcast"] });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    } finally { setBusy(false); }
  }

  // Calendário: agrupa por dia (gravação)
  const eventsByDay = useMemo(() => {
    const m = new Map<string, PodcastEpisode[]>();
    for (const e of episodes) {
      const dStr = e.record_at ? new Date(e.record_at).toDateString() : null;
      if (!dStr) continue;
      const arr = m.get(dStr) ?? [];
      arr.push(e);
      m.set(dStr, arr);
    }
    return m;
  }, [episodes]);

  const [selectedDay, setSelectedDay] = useState<Date | undefined>(new Date());
  const dayEpisodes = selectedDay ? eventsByDay.get(selectedDay.toDateString()) ?? [] : [];

  return (
    <>
      <AppHeader title="Gestão de Podcast" subtitle="Episódios, convidados, gravações e lembretes automáticos" />
      <div className="space-y-4 p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Mic className="h-4 w-4 text-primary" />
            {q.isLoading ? "Carregando…" : `${episodes.length} episódio(s)`}
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="mr-1 h-3 w-3" /> Novo episódio</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Novo episódio</DialogTitle>
                <DialogDescription>Crie agora — adicione convidados e lembretes na tela do episódio.</DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Título</Label>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Pagamentos B2B com PIX" />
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
                <div className="space-y-1.5">
                  <Label>Local</Label>
                  <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Estúdio Azify / online" />
                </div>
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancelar</Button>
                <Button onClick={createEpisode} disabled={busy}>
                  {busy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Plus className="mr-1 h-3 w-3" />} Criar
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        <Tabs defaultValue="calendar">
          <TabsList>
            <TabsTrigger value="calendar"><CalIcon className="mr-1 h-3 w-3" /> Calendário</TabsTrigger>
            <TabsTrigger value="list"><List className="mr-1 h-3 w-3" /> Lista</TabsTrigger>
          </TabsList>

          <TabsContent value="calendar">
            <div className="grid gap-4 md:grid-cols-[auto_1fr]">
              <Card>
                <CardContent className="p-3">
                  <Calendar
                    mode="single"
                    selected={selectedDay}
                    onSelect={setSelectedDay}
                    modifiers={{ hasEpisode: (day) => eventsByDay.has(day.toDateString()) }}
                    modifiersClassNames={{ hasEpisode: "bg-primary/15 font-semibold text-primary" }}
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {selectedDay ? selectedDay.toLocaleDateString("pt-BR", { dateStyle: "full" }) : "—"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {dayEpisodes.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma gravação neste dia.</p>}
                  {dayEpisodes.map((e) => (
                    <Link key={e.id} to="/podcast/$episodeId" params={{ episodeId: e.id }}
                      className="flex items-center justify-between rounded-md border p-3 transition hover:bg-muted/50">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-sm">{e.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {fmtDT(e.record_at)} {e.location ? `• ${e.location}` : ""}
                        </div>
                      </div>
                      <Badge variant="outline" className={statusClass(e.status)}>{e.status}</Badge>
                    </Link>
                  ))}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="list">
            <Card>
              <CardContent className="p-3">
                {q.isLoading && <Skeleton className="h-40 w-full" />}
                {!q.isLoading && episodes.length === 0 && (
                  <p className="p-6 text-center text-sm text-muted-foreground">Nenhum episódio. Crie o primeiro acima.</p>
                )}
                <div className="space-y-2">
                  {episodes.map((e) => (
                    <Link key={e.id} to="/podcast/$episodeId" params={{ episodeId: e.id }}
                      className="flex items-center justify-between rounded-md border p-3 transition hover:bg-muted/50">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium text-sm">{e.title}</span>
                          <Badge variant="outline" className={cn("text-[10px]", statusClass(e.status))}>{e.status}</Badge>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                          <span>Grav.: {fmtDT(e.record_at)}</span>
                          <span>Pub.: {fmtDT(e.publish_at)}</span>
                          {e.location && <span className="inline-flex items-center gap-0.5"><MapPin className="h-3 w-3" />{e.location}</span>}
                          <span className="inline-flex items-center gap-0.5"><Users className="h-3 w-3" />{e.guests_count}</span>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
