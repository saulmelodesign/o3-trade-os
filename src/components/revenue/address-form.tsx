import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, CircleDashed } from "lucide-react";
import { saveAddress } from "@/lib/crm.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import { missingAddressFields, type AddressFields } from "@/lib/crm-core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const FIELDS: { key: keyof AddressFields; label: string; span?: string; required?: boolean }[] = [
  { key: "recipient", label: "Destinatário", span: "col-span-2", required: true },
  { key: "postal_code", label: "CEP", required: true },
  { key: "number", label: "Número", required: true },
  { key: "street", label: "Rua", span: "col-span-2", required: true },
  { key: "complement", label: "Complemento" },
  { key: "district", label: "Bairro", required: true },
  { key: "city", label: "Cidade", required: true },
  { key: "state", label: "UF", required: true },
  { key: "country", label: "País", span: "col-span-2", required: true },
  { key: "instructions", label: "Instruções de entrega", span: "col-span-2" },
];

type Addr = AddressFields & { confirmation_status?: string; confirmed_at?: string | null };

export function AddressForm({ contactId, address }: { contactId: string; address: Addr | null }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(saveAddress);
  const qc = useQueryClient();
  const [v, setV] = useState<AddressFields>(() => ({ country: "Brasil", ...(address ?? {}) }));
  const [missing, setMissing] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const confirmed = address?.confirmation_status === "confirmed";

  async function save(confirm: boolean) {
    if (confirm) {
      const m = missingAddressFields(v);
      setMissing(m);
      if (m.length) { toast.error("Complete os campos obrigatórios para confirmar"); return; }
    }
    setBusy(true);
    try {
      const r = await fn({ data: { tenantId: tenant.id, contactId, confirm, address: v } });
      if (!r.ok) { setMissing(r.missing); toast.error("Endereço incompleto"); return; }
      setMissing([]);
      toast.success(confirm ? "Endereço confirmado" : "Rascunho salvo");
      qc.invalidateQueries();
    } catch (err) { toast.error((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <p className="mb-3 flex items-center gap-1.5 text-xs">
        {confirmed ? <><CheckCircle2 className="h-4 w-4 text-primary" /> Confirmado em {new Date(address!.confirmed_at!).toLocaleDateString("pt-BR")}</> : <><CircleDashed className="h-4 w-4 text-muted-foreground" /> {address ? "Rascunho" : "Não informado"}</>}
      </p>
      <div className="grid grid-cols-2 gap-3">
        {FIELDS.map((f) => (
          <div key={f.key} className={`grid gap-1 ${f.span ?? ""}`}>
            <Label htmlFor={`addr-${f.key}`} className="text-xs">{f.label}{f.required && " *"}</Label>
            <Input id={`addr-${f.key}`} value={(v[f.key] as string) ?? ""} aria-invalid={missing.includes(f.key)} className={missing.includes(f.key) ? "border-destructive" : ""} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
          </div>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <Button variant="outline" size="sm" disabled={busy} onClick={() => save(false)}>Salvar rascunho</Button>
        <Button size="sm" disabled={busy} onClick={() => save(true)}>Confirmar endereço</Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Este é o único endereço do lead; ABM e oportunidades usam este mesmo cadastro.</p>
    </div>
  );
}
