import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Users, Trash2, Link2 } from "lucide-react";
import { toast } from "sonner";
import {
  listCommunities, upsertCommunity, deleteCommunity,
  listAllMembers, upsertMember,
  listCommunityMembers, linkMemberToCommunity,
} from "@/lib/gcom.functions";

export const Route = createFileRoute("/_app/gcom-comunidades")({
  head: () => ({ meta: [{ title: "Comunidades — Gestão" }] }),
  component: Page,
});

function Page() {
  const qc = useQueryClient();
  const listC = useServerFn(listCommunities);
  const saveC = useServerFn(upsertCommunity);
  const delC = useServerFn(deleteCommunity);
  const listM = useServerFn(listAllMembers);
  const saveM = useServerFn(upsertMember);

  const commsQ = useQuery({ queryKey: ["gcom-communities"], queryFn: () => listC() });
  const membersQ = useQuery({ queryKey: ["gcom-members"], queryFn: () => listM() });

  const [openC, setOpenC] = useState(false);
  const [newC, setNewC] = useState({ name: "", description: "" });
  const createComm = useMutation({
    mutationFn: () => saveC({ data: { name: newC.name, description: newC.description, status: "active" } }),
    onSuccess: () => {
      toast.success("Comunidade criada");
      setOpenC(false); setNewC({ name: "", description: "" });
      qc.invalidateQueries({ queryKey: ["gcom-communities"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro"),
  });

  const [openM, setOpenM] = useState(false);
  const [newM, setNewM] = useState({ name: "", phone: "" });
  const createMem = useMutation({
    mutationFn: () => saveM({ data: { name: newM.name, phone: newM.phone, status: "active" } }),
    onSuccess: () => {
      toast.success("Membro criado");
      setOpenM(false); setNewM({ name: "", phone: "" });
      qc.invalidateQueries({ queryKey: ["gcom-members"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro"),
  });

  const [selectedComm, setSelectedComm] = useState<string | null>(null);

  return (
    <>
      <AppHeader title="Comunidades" subtitle="Gestão de comunidades e membros (N:N)" />
      <main className="flex-1 space-y-6 p-4 md:p-6">
        <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-sm">Comunidades</CardTitle>
              <Dialog open={openC} onOpenChange={setOpenC}>
                <DialogTrigger asChild>
                  <Button size="sm"><Plus className="mr-1 h-4 w-4" />Nova</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Nova comunidade</DialogTitle></DialogHeader>
                  <div className="space-y-3">
                    <div><Label>Nome</Label><Input value={newC.name} onChange={(e) => setNewC({ ...newC, name: e.target.value })} /></div>
                    <div><Label>Descrição</Label><Textarea value={newC.description} onChange={(e) => setNewC({ ...newC, description: e.target.value })} /></div>
                    <Button onClick={() => createComm.mutate()} disabled={createComm.isPending || !newC.name}>Criar</Button>
                  </div>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent className="space-y-2">
              {(commsQ.data ?? []).map((c) => (
                <button key={c.id} onClick={() => setSelectedComm(c.id)}
                  className={`w-full rounded-md border p-3 text-left transition hover:bg-accent/40 ${selectedComm === c.id ? "border-primary bg-accent/40" : "border-border/60"}`}>
                  <div className="flex items-center justify-between">
                    <div className="font-medium text-sm">{c.name}</div>
                    <Badge variant="secondary"><Users className="mr-1 h-3 w-3" />{c.member_count}</Badge>
                  </div>
                  {c.description && <div className="mt-0.5 text-xs text-muted-foreground line-clamp-1">{c.description}</div>}
                </button>
              ))}
              {(commsQ.data?.length ?? 0) === 0 && <p className="text-sm text-muted-foreground">Nenhuma comunidade ainda.</p>}
            </CardContent>
          </Card>

          <CommunityDetail
            communityId={selectedComm}
            allMembers={(membersQ.data ?? []).map((m: any) => ({ id: m.id, name: m.name ?? "(sem nome)", phone: m.phone ?? "" }))}
            onDeleted={() => { setSelectedComm(null); qc.invalidateQueries({ queryKey: ["gcom-communities"] }); }}
          />
        </div>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-sm">Membros ({membersQ.data?.length ?? 0})</CardTitle>
            <Dialog open={openM} onOpenChange={setOpenM}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline"><Plus className="mr-1 h-4 w-4" />Novo membro</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Novo membro</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>Nome</Label><Input value={newM.name} onChange={(e) => setNewM({ ...newM, name: e.target.value })} /></div>
                  <div><Label>WhatsApp</Label><Input value={newM.phone} onChange={(e) => setNewM({ ...newM, phone: e.target.value })} placeholder="5511..." /></div>
                  <Button onClick={() => createMem.mutate()} disabled={createMem.isPending || !newM.name || !newM.phone}>Criar</Button>
                </div>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent>
            <div className="max-h-[360px] overflow-auto">
              <table className="w-full text-sm">
                <thead className="text-xs uppercase text-muted-foreground">
                  <tr><th className="p-2 text-left">Nome</th><th className="p-2 text-left">Telefone</th><th className="p-2 text-left">Status</th></tr>
                </thead>
                <tbody>
                  {(membersQ.data ?? []).map((m) => (
                    <tr key={m.id} className="border-t border-border/40">
                      <td className="p-2">{m.name}</td>
                      <td className="p-2 font-mono text-xs">{m.phone}</td>
                      <td className="p-2"><Badge variant="secondary">{m.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </main>
    </>
  );
}

function CommunityDetail({ communityId, allMembers, onDeleted }: {
  communityId: string | null;
  allMembers: Array<{ id: string; name: string; phone: string }>;
  onDeleted: () => void;
}) {
  const qc = useQueryClient();
  const listCM = useServerFn(listCommunityMembers);
  const linkFn = useServerFn(linkMemberToCommunity);
  const delFn = useServerFn(deleteCommunity);

  const q = useQuery({
    queryKey: ["community-members", communityId],
    queryFn: () => listCM({ data: { communityId: communityId! } }),
    enabled: !!communityId,
  });

  const linkMut = useMutation({
    mutationFn: (args: { memberId: string; link: boolean }) =>
      linkFn({ data: { communityId: communityId!, ...args } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["community-members", communityId] });
      qc.invalidateQueries({ queryKey: ["gcom-communities"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro"),
  });

  if (!communityId) {
    return <Card><CardContent className="flex h-full min-h-[240px] items-center justify-center text-sm text-muted-foreground">Selecione uma comunidade</CardContent></Card>;
  }

  const linkedIds = new Set((q.data ?? []).map((m: any) => m.id));

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="text-sm flex items-center gap-2"><Link2 className="h-4 w-4" />Membros da comunidade</CardTitle>
        <Button size="sm" variant="destructive" onClick={async () => {
          if (!confirm("Excluir esta comunidade?")) return;
          try { await delFn({ data: { id: communityId } }); toast.success("Excluída"); onDeleted(); }
          catch (e: any) { toast.error(e?.message ?? "Erro"); }
        }}><Trash2 className="mr-1 h-4 w-4" />Excluir</Button>
      </CardHeader>
      <CardContent>
        <div className="max-h-[420px] space-y-1 overflow-auto">
          {allMembers.map((m) => {
            const linked = linkedIds.has(m.id);
            return (
              <label key={m.id} className="flex items-center gap-2 rounded p-2 hover:bg-accent/40">
                <Checkbox checked={linked} onCheckedChange={(v) => linkMut.mutate({ memberId: m.id, link: Boolean(v) })} />
                <div className="flex-1"><div className="text-sm">{m.name}</div><div className="text-xs text-muted-foreground font-mono">{m.phone}</div></div>
                {linked && <Badge variant="default">vinculado</Badge>}
              </label>
            );
          })}
          {allMembers.length === 0 && <p className="text-sm text-muted-foreground">Cadastre membros para vincular.</p>}
        </div>
      </CardContent>
    </Card>
  );
}
