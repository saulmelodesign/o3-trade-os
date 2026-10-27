import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AppHeader } from "@/components/app-header";
import { PageHero } from "@/components/page-hero";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Search,
  Tag,
  X,
  Plus,
  MessageSquare,
  Contact,
  Cake,
  RefreshCw,
  Loader2,
  Image as ImageIcon,
} from "lucide-react";

import { toast } from "sonner";
import {
  listMembers,
  listAllTags,
  updateMemberTags,
  updateMemberBirthday,
  updateMemberDisplayName,
} from "@/lib/gcom.functions";
import { runContactNameAutofill, runProfilePhotoSync } from "@/lib/contact-names.functions";
import { WhatsappHealthCard } from "@/components/whatsapp-health-card";

import { useRole } from "@/hooks/use-role";

function formatNameSources(stats?: Record<string, number>) {
  const labels: Record<string, string> = {
    contact_metadata: "metadados do contato",
    sender_name: "histórico/webhook",
    chat_list: "lista de chats",
    chat_metadata: "metadados do chat",
    group_metadata: "metadata do grupo",
    self_intro: "autoapresentação",
  };
  return Object.entries(stats ?? {})
    .filter(([, count]) => count > 0)
    .map(([key, count]) => `${count} ${labels[key] ?? key}`)
    .join(" · ");
}

export const Route = createFileRoute("/_app/membros")({
  head: () => ({
    meta: [
      { title: "Membros — Comunidade" },
      {
        name: "description",
        content:
          "Todos os contatos: comunidade + participantes de grupos, com tags, aniversários e status.",
      },
    ],
  }),
  component: MembrosPage,
});

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function fmtRelative(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const days = Math.floor(diff / (24 * 60 * 60 * 1000));
  if (days === 0) return "hoje";
  if (days === 1) return "ontem";
  if (days < 30) return `${days}d atrás`;
  return d.toLocaleDateString("pt-BR");
}

type SortKey = "status" | "name" | "recent" | "groups" | "birthday";
type SortableMember = {
  name: string;
  active: boolean;
  groups: string[];
  birthday: string | null;
  last_interaction_at: string | null;
};
function sortMembers<T extends SortableMember>(list: T[], key: SortKey): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, "pt-BR");
  const ts = (m: T) => (m.last_interaction_at ? new Date(m.last_interaction_at).getTime() : 0);
  const md = (m: T) => (m.birthday ? m.birthday.slice(5, 10) : "99-99");
  return [...list].sort((a, b) => {
    switch (key) {
      case "status":
        return Number(b.active) - Number(a.active) || ts(b) - ts(a) || byName(a, b);
      case "recent":
        return ts(b) - ts(a) || byName(a, b);
      case "groups":
        return b.groups.length - a.groups.length || byName(a, b);
      case "birthday":
        return md(a).localeCompare(md(b)) || byName(a, b);
      default:
        return byName(a, b);
    }
  });
}

function MembrosPage() {
  const qc = useQueryClient();
  const [role] = useRole();
  const canEditTags = role === "admin_master";

  const listFn = useServerFn(listMembers);
  const tagsFn = useServerFn(listAllTags);
  const updateFn = useServerFn(updateMemberTags);
  const updateBdayFn = useServerFn(updateMemberBirthday);
  const updateNameFn = useServerFn(updateMemberDisplayName);
  const syncAllFn = useServerFn(runContactNameAutofill);

  const [search, setSearch] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [activeOnly, setActiveOnly] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>("status");
  const [photosBusy, setPhotosBusy] = useState(false);
  const photosFn = useServerFn(runProfilePhotoSync);

  async function syncPhotos() {
    setPhotosBusy(true);
    try {
      const r = await photosFn({ data: { limit: 200, refresh: false } });
      toast.success(`${r.photos_filled} fotos sincronizadas`, {
        description: `${r.scanned} verificados · ${r.no_photo} sem foto pública · ${r.remaining} pendentes`,
      });
      await qc.invalidateQueries({ queryKey: ["members"] });
    } catch (e) {
      toast.error("Falha ao sincronizar fotos", {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setPhotosBusy(false);
    }
  }

  const membersQ = useQuery({
    queryKey: ["members", search, selectedTags, activeOnly],
    queryFn: () => listFn({ data: { search, tags: selectedTags, activeOnly } }),
    staleTime: 30_000,
  });
  const tagsQ = useQuery({ queryKey: ["all-tags"], queryFn: () => tagsFn(), staleTime: 60_000 });

  const updateMut = useMutation({
    mutationFn: (input: { memberId: string; tags: string[] }) => updateFn({ data: input }),
    onSuccess: () => {
      toast.success("Tags atualizadas");
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["all-tags"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro ao salvar"),
  });

  const bdayMut = useMutation({
    mutationFn: (input: { phone: string; birthday: string | null }) =>
      updateBdayFn({ data: input }),
    onSuccess: () => {
      toast.success("Aniversário salvo");
      qc.invalidateQueries({ queryKey: ["members"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro ao salvar aniversário"),
  });

  const nameMut = useMutation({
    mutationFn: (input: { phone: string; display_name: string | null }) =>
      updateNameFn({ data: input }),
    onSuccess: () => {
      toast.success("Nome alternativo salvo");
      qc.invalidateQueries({ queryKey: ["members"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro ao salvar nome"),
  });

  async function syncAll() {
    setSyncBusy(true);
    try {
      const r = await syncAllFn({ data: { limit: 600, refreshAvatars: false } });
      toast.success(
        `${r.names_filled} nomes originais atualizados de ${r.scanned} contatos`,
        {
          description:
            formatNameSources(r.by_source) ||
            `${r.awaiting_first_message} aguardando nome original · ${r.api_errors} erros da API`,
        },
      );
      qc.invalidateQueries({ queryKey: ["members"] });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSyncBusy(false);
    }
  }

  const members = sortMembers(membersQ.data ?? [], sortBy);
  const total = members.length;
  const activeCount = members.filter((m) => m.active).length;
  const withBday = members.filter((m) => m.birthday).length;

  function toggleTagFilter(t: string) {
    setSelectedTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  }

  return (
    <>
      <AppHeader
        title="Membros"
        subtitle="Todos os contatos — comunidade + participantes de grupos"
      />
      <PageHero eyebrow="Membros" title={<>Todos os participantes<br />da sua comunidade em um só lugar.</>} />
      <main className="relative -mt-12 flex-1 space-y-4 px-4 pb-6 md:px-6">
        <WhatsappHealthCard />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Total exibido</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">{total}</CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Ativos (30d)</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold text-emerald-600">
              {activeCount}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Com aniversário</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">{withBday}</CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Tags disponíveis</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">{tagsQ.data?.length ?? 0}</CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-2">
              <Contact className="h-4 w-4" />
              <CardTitle className="text-base">Membros</CardTitle>
            </div>
            <div className="flex flex-1 flex-col gap-2 md:flex-row md:justify-end">
              <div className="relative md:w-72">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nome ou telefone"
                  className="pl-7"
                />
              </div>
              <select
                aria-label="Ordenar por"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="h-9 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="status">Ordenar: Status (ativos primeiro)</option>
                <option value="name">Ordenar: Nome (A–Z)</option>
                <option value="recent">Ordenar: Última interação</option>
                <option value="groups">Ordenar: Nº de grupos</option>
                <option value="birthday">Ordenar: Aniversário</option>
              </select>
              <div className="flex items-center gap-2">
                <Switch id="active-only" checked={activeOnly} onCheckedChange={setActiveOnly} />
                <Label htmlFor="active-only" className="text-xs">
                  Somente ativos
                </Label>
              </div>
              <Button size="sm" variant="outline" onClick={syncAll} disabled={syncBusy}>
                {syncBusy ? (
                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1 h-3 w-3" />
                )}
                Sincronizar nomes
              </Button>
              <Button size="sm" variant="outline" onClick={syncPhotos} disabled={photosBusy}>
                {photosBusy ? (
                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                ) : (
                  <ImageIcon className="mr-1 h-3 w-3" />
                )}
                Sincronizar fotos
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {tagsQ.data && tagsQ.data.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {tagsQ.data.map((t) => (
                  <Badge
                    key={t}
                    variant={selectedTags.includes(t) ? "default" : "outline"}
                    className="cursor-pointer"
                    onClick={() => toggleTagFilter(t)}
                  >
                    <Tag className="mr-1 h-3 w-3" /> {t}
                  </Badge>
                ))}
                {selectedTags.length > 0 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 text-xs"
                    onClick={() => setSelectedTags([])}
                  >
                    Limpar
                  </Button>
                )}
              </div>
            )}

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Membro</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>Grupos</TableHead>
                    <TableHead>Aniversário</TableHead>
                    <TableHead>Tags</TableHead>
                    <TableHead>Última interação</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {membersQ.isLoading ? (
                    Array.from({ length: 6 }).map((_, i) => (
                      <TableRow key={i}>
                        <TableCell colSpan={8}>
                          <Skeleton className="h-8 w-full" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : members.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-sm text-muted-foreground">
                        Nenhum membro encontrado.
                      </TableCell>
                    </TableRow>
                  ) : (
                    members.map((m) => (
                      <TableRow key={m.phone}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Avatar className="h-7 w-7">
                              {m.profile_picture_url && (
                                <AvatarImage src={m.profile_picture_url} alt={m.name ?? ""} />
                              )}
                              <AvatarFallback className="text-[10px]">
                                {initials(m.name || "?")}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="truncate font-medium">{m.name}</div>
                              <Input
                                defaultValue={m.name.startsWith("+") ? "" : m.name}
                                placeholder="Nome alternativo"
                                onBlur={(e) => {
                                  const v = e.target.value.trim() || null;
                                  if (v && v !== m.name) nameMut.mutate({ phone: m.phone, display_name: v });
                                }}
                                className="mt-1 h-7 max-w-[220px] text-xs"
                              />
                              {m.source === "participant" && (
                                <div className="text-[10px] text-muted-foreground">
                                  participante de grupo
                                </div>
                              )}
                              {!m.has_original_name && (
                                <Badge variant="outline" className="mt-1 text-[10px]">
                                  {m.name_source === "missing"
                                    ? "aguardando 1ª mensagem"
                                    : "nome não original"}
                                </Badge>
                              )}

                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="tabular-nums text-sm text-muted-foreground">
                          +{m.phone}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1 max-w-[220px]">
                            {m.groups.length === 0 && (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                            {m.groups.slice(0, 3).map((g) => (
                              <Badge key={g} variant="outline" className="text-[10px]">
                                {g}
                              </Badge>
                            ))}
                            {m.groups.length > 3 && (
                              <Badge variant="outline" className="text-[10px]">
                                +{m.groups.length - 3}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Cake className="h-3 w-3 text-muted-foreground" />
                            <Input
                              type="date"
                              defaultValue={m.birthday ?? ""}
                              onBlur={(e) => {
                                const v = e.target.value || null;
                                if (v !== (m.birthday ?? null))
                                  bdayMut.mutate({ phone: m.phone, birthday: v });
                              }}
                              className="h-7 w-[140px] text-xs"
                            />
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {m.tags.length === 0 && (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                            {m.tags.map((t) => (
                              <Badge key={t} variant="secondary" className="text-[10px]">
                                {t}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {fmtRelative(m.last_interaction_at)}
                        </TableCell>
                        <TableCell>
                          {m.active ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                              Ativo
                            </Badge>
                          ) : (
                            <Badge variant="outline">Inativo</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            {canEditTags && m.source === "gcom" && (
                              <TagsEditor
                                memberId={m.id}
                                currentTags={m.tags}
                                allTags={tagsQ.data ?? []}
                                onSave={(tags) => updateMut.mutate({ memberId: m.id, tags })}
                              />
                            )}
                            <Button asChild size="sm" variant="ghost">
                              <Link to="/grupos" title="Ver conversas">
                                <MessageSquare className="h-3.5 w-3.5" />
                              </Link>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </main>
    </>
  );
}

function TagsEditor({
  memberId,
  currentTags,
  allTags,
  onSave,
}: {
  memberId: string;
  currentTags: string[];
  allTags: string[];
  onSave: (tags: string[]) => void;
}) {
  const [tags, setTags] = useState<string[]>(currentTags);
  const [draft, setDraft] = useState("");
  const suggestions = allTags.filter((t) => !tags.includes(t)).slice(0, 8);

  function add(t: string) {
    const clean = t.trim();
    if (!clean || tags.includes(clean)) return;
    setTags([...tags, clean]);
    setDraft("");
  }
  function remove(t: string) {
    setTags(tags.filter((x) => x !== t));
  }

  return (
    <Popover
      onOpenChange={(o) => {
        if (o) setTags(currentTags);
      }}
    >
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost" title="Editar tags">
          <Tag className="h-3.5 w-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-3" align="end">
        <div>
          <Label className="text-xs">Tags do membro</Label>
          <div className="mt-1 flex flex-wrap gap-1">
            {tags.length === 0 && <span className="text-xs text-muted-foreground">Nenhuma</span>}
            {tags.map((t) => (
              <Badge key={t} variant="secondary" className="text-[10px]">
                {t}
                <button
                  className="ml-1 text-muted-foreground hover:text-foreground"
                  onClick={() => remove(t)}
                  aria-label={`remover ${t}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        </div>
        <div className="flex gap-1">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add(draft);
              }
            }}
            placeholder="nova tag"
            className="h-8 text-xs"
          />
          <Button size="sm" variant="outline" onClick={() => add(draft)} disabled={!draft.trim()}>
            <Plus className="h-3 w-3" />
          </Button>
        </div>
        {suggestions.length > 0 && (
          <div>
            <Label className="text-xs text-muted-foreground">Sugestões</Label>
            <div className="mt-1 flex flex-wrap gap-1">
              {suggestions.map((t) => (
                <Badge
                  key={t}
                  variant="outline"
                  className="cursor-pointer text-[10px]"
                  onClick={() => add(t)}
                >
                  + {t}
                </Badge>
              ))}
            </div>
          </div>
        )}
        <div className="flex justify-end gap-1">
          <Button size="sm" onClick={() => onSave(tags)}>
            Salvar
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
