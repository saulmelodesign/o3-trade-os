import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { Copy, Trash2, KeyRound, UserPlus, ShieldCheck } from "lucide-react";
import { listUsers, createUser, deleteUser, resetUserPassword, setUserRole } from "@/lib/users.functions";

export const Route = createFileRoute("/_app/usuarios")({
  head: () => ({
    meta: [
      { title: "Usuários — Gestão de Comunidade" },
      { name: "description", content: "Gerencie usuários, papéis e senhas da plataforma." },
    ],
  }),
  component: UsuariosPage,
});

type Role = "admin_master" | "analista";

function UsuariosPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listUsers);
  const createFn = useServerFn(createUser);
  const deleteFn = useServerFn(deleteUser);
  const resetFn = useServerFn(resetUserPassword);
  const roleFn = useServerFn(setUserRole);

  const { data: users = [], isLoading, error } = useQuery({
    queryKey: ["gcom-users"],
    queryFn: () => listFn({}),
  });

  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<Role>("analista");
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);

  const create = useMutation({
    mutationFn: (input: { email: string; displayName: string; role: Role }) =>
      createFn({ data: input }),
    onSuccess: (res) => {
      setCredentials({ email: res.email, password: res.password });
      setOpen(false);
      setEmail(""); setDisplayName(""); setRole("analista");
      qc.invalidateQueries({ queryKey: ["gcom-users"] });
    },
    onError: (e) => toast.error("Falha ao criar", { description: (e as Error).message }),
  });

  const remove = useMutation({
    mutationFn: (userId: string) => deleteFn({ data: { userId } }),
    onSuccess: () => { toast.success("Usuário removido"); qc.invalidateQueries({ queryKey: ["gcom-users"] }); },
    onError: (e) => toast.error("Falha", { description: (e as Error).message }),
  });

  const reset = useMutation({
    mutationFn: (userId: string) => resetFn({ data: { userId } }),
    onSuccess: (res) => setCredentials({ email: "(nova senha gerada)", password: res.password }),
    onError: (e) => toast.error("Falha", { description: (e as Error).message }),
  });

  const changeRole = useMutation({
    mutationFn: (input: { userId: string; role: Role }) => roleFn({ data: input }),
    onSuccess: () => { toast.success("Papel atualizado"); qc.invalidateQueries({ queryKey: ["gcom-users"] }); },
    onError: (e) => toast.error("Falha", { description: (e as Error).message }),
  });

  function copy(text: string) {
    navigator.clipboard.writeText(text);
    toast.success("Copiado");
  }

  return (
    <>
      <AppHeader title="Usuários" subtitle="Somente Admin Master. Senhas exibidas uma única vez." />
      <main className="flex-1 space-y-6 p-4 md:p-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5" /> Usuários da plataforma</CardTitle>
            <Button onClick={() => setOpen(true)}><UserPlus className="mr-1 h-4 w-4" /> Novo usuário</Button>
          </CardHeader>
          <CardContent>
            {error && <p className="text-sm text-destructive">Acesso negado ou erro: {(error as Error).message}</p>}
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando…</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>E-mail</TableHead>
                    <TableHead>Papel</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => {
                    const currentRole: Role = (u.roles.includes("admin_master") ? "admin_master" : "analista");
                    return (
                      <TableRow key={u.id}>
                        <TableCell>{u.display_name ?? "—"}</TableCell>
                        <TableCell className="text-muted-foreground">{u.email}</TableCell>
                        <TableCell>
                          <Select
                            value={currentRole}
                            onValueChange={(v) => changeRole.mutate({ userId: u.id, role: v as Role })}
                          >
                            <SelectTrigger className="h-8 w-40"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="admin_master">Admin Master</SelectItem>
                              <SelectItem value="analista">Analista</SelectItem>
                            </SelectContent>
                          </Select>
                          {u.roles.filter((r) => r !== "admin_master" && r !== "analista").length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {u.roles.filter((r) => r !== "admin_master" && r !== "analista").map((r) => (
                                <Badge key={r} variant="secondary" className="text-[10px]">{r}</Badge>
                              ))}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          <Button size="sm" variant="outline" onClick={() => reset.mutate(u.id)} disabled={reset.isPending}>
                            <KeyRound className="mr-1 h-3 w-3" /> Nova senha
                          </Button>
                          <Button size="sm" variant="destructive" onClick={() => {
                            if (confirm(`Remover ${u.email}?`)) remove.mutate(u.id);
                          }}>
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {users.length === 0 && (
                    <TableRow><TableCell colSpan={4} className="text-center text-sm text-muted-foreground">Nenhum usuário</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </main>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo usuário</DialogTitle>
            <DialogDescription>A senha será gerada e exibida uma única vez.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Nome</Label>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div>
              <Label>E-mail</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <Label>Papel</Label>
              <Select value={role} onValueChange={(v) => setRole(v as Role)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin_master">Admin Master</SelectItem>
                  <SelectItem value="analista">Analista</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button
              disabled={!email || !displayName || create.isPending}
              onClick={() => create.mutate({ email, displayName, role })}
            >Criar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!credentials} onOpenChange={(o) => !o && setCredentials(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Senha gerada</DialogTitle>
            <DialogDescription>
              Copie e envie manualmente ao usuário. Esta senha <strong>não será exibida novamente</strong>.
            </DialogDescription>
          </DialogHeader>
          {credentials && (
            <div className="space-y-3">
              <div>
                <Label>E-mail</Label>
                <div className="flex items-center gap-2">
                  <Input readOnly value={credentials.email} />
                  <Button size="icon" variant="outline" onClick={() => copy(credentials.email)}><Copy className="h-4 w-4" /></Button>
                </div>
              </div>
              <div>
                <Label>Senha</Label>
                <div className="flex items-center gap-2">
                  <Input readOnly value={credentials.password} className="font-mono" />
                  <Button size="icon" variant="outline" onClick={() => copy(credentials.password)}><Copy className="h-4 w-4" /></Button>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setCredentials(null)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
