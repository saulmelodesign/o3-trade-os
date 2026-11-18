import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { assignSellerInstance, listSellerConnections, unassignSellerInstance } from "@/lib/my-whatsapp.functions";
import { ROLE_LABELS } from "@/lib/crm-core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// Só o administrador vê: atribui uma instância Z-API própria a cada vendedor. A central da Gabi não aparece aqui.
export function SellerConnectionsSection() {
  const tenant = useActiveTenant();
  const list = useServerFn(listSellerConnections);
  const assign = useServerFn(assignSellerInstance);
  const unassign = useServerFn(unassignSellerInstance);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["seller-conns", tenant.id], queryFn: () => list({ data: { tenantId: tenant.id } }), enabled: tenant.role === "admin" });
  const [form, setForm] = useState<{ membershipId: string; instanceId: string; token: string; clientToken: string } | null>(null);
  if (tenant.role !== "admin") return null;
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
      <h2 className="text-sm font-semibold">WhatsApp dos vendedores</h2>
      <p className="mb-3 text-xs text-muted-foreground">Cada vendedor usa uma instância própria e lê o QR no próprio celular. O número central da Gabi não pode ser atribuído.</p>
      {q.isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : q.error ? <p className="text-sm text-destructive">{(q.error as Error).message}</p> : (
        <ul className="divide-y text-sm">
          {(q.data ?? []).map((m) => (
            <li key={m.membershipId} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{m.email} <span className="text-muted-foreground">· {ROLE_LABELS[m.role] ?? m.role}</span></span>
              {m.connection ? (
                <span className="flex items-center gap-2 text-xs">
                  <span>{m.connection.phone ? `+${m.connection.phone}` : "sem número"} · {m.connection.status} · instância …{m.connection.instanceHint}</span>
                  <Button size="sm" variant="ghost" onClick={async () => { if (!confirm("Remover a conexão deste vendedor?")) return; try { await unassign({ data: { tenantId: tenant.id, integrationId: m.connection!.id } }); qc.invalidateQueries({ queryKey: ["seller-conns"] }); } catch (e) { toast.error((e as Error).message); } }}>Remover</Button>
                </span>
              ) : m.role === "vendedor" ? (
                <Button size="sm" variant="outline" onClick={() => setForm({ membershipId: m.membershipId, instanceId: "", token: "", clientToken: "" })}>Atribuir instância</Button>
              ) : <span className="text-xs text-muted-foreground">—</span>}
            </li>
          ))}
        </ul>
      )}
      {form && (
        <form className="mt-3 grid gap-2 sm:grid-cols-3" onSubmit={async (e) => {
          e.preventDefault();
          try { const r = await assign({ data: { tenantId: tenant.id, ...form } }); toast.success(r.webhookConfigured ? "Instância atribuída" : "Instância atribuída; confira os webhooks no provedor"); setForm(null); qc.invalidateQueries({ queryKey: ["seller-conns"] }); }
          catch (err) { toast.error((err as Error).message); }
        }}>
          <Input placeholder="ID da instância" value={form.instanceId} onChange={(e) => setForm({ ...form, instanceId: e.target.value })} autoComplete="off" />
          <Input placeholder="Token da instância" type="password" value={form.token} onChange={(e) => setForm({ ...form, token: e.target.value })} autoComplete="off" />
          <Input placeholder="Client-Token" type="password" value={form.clientToken} onChange={(e) => setForm({ ...form, clientToken: e.target.value })} autoComplete="off" />
          <div className="flex gap-2 sm:col-span-3"><Button size="sm" type="submit">Salvar</Button><Button size="sm" type="button" variant="ghost" onClick={() => setForm(null)}>Cancelar</Button></div>
        </form>
      )}
    </section>
  );
}
