import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { checkDealStage, getRecordProperties, saveRecordProperty, type PropertyField, type PropertyOption } from "@/lib/crm-properties.functions";
import { updateDeal } from "@/lib/crm.functions";
import { OPT, cleanPropertyValue } from "@/lib/crm-properties-core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// Regra de movimentação do negócio (estilo HubSpot): ao mudar de etapa, se a etapa exige propriedades
// ainda vazias (ou o motivo de perda, em Lost), abre um modal com esses campos e só então move.

type Stage = { id: string; name: string; is_lost?: boolean | null };
type Gate = { dealId: string; title: string; stage: Stage; fields: PropertyField[]; options: PropertyOption[]; needLoss: boolean; onMoved?: () => void };

export function useDealStageGate() {
  const tenant = useActiveTenant();
  const check = useServerFn(checkDealStage);
  const load = useServerFn(getRecordProperties);
  const move = useServerFn(updateDeal);
  const qc = useQueryClient();
  const [gate, setGate] = useState<Gate | null>(null);

  /** Tenta mover; se faltar algo, abre o modal. Devolve true quando moveu direto. */
  async function request(deal: { id: string; title: string; loss_reason?: string | null }, stage: Stage, onMoved?: () => void) {
    const { missing } = await check({ data: { tenantId: tenant.id, dealId: deal.id, stageId: stage.id } });
    const needLoss = !!stage.is_lost && !deal.loss_reason;
    if (!missing.length && !needLoss) {
      await move({ data: { tenantId: tenant.id, id: deal.id, stageId: stage.id } });
      onMoved?.();
      return true;
    }
    const props = await load({ data: { tenantId: tenant.id, entity: "deal", recordId: deal.id } });
    setGate({ dealId: deal.id, title: deal.title, stage, fields: props.fields.filter((f) => missing.includes(f.id)), options: props.options, needLoss, onMoved });
    return false;
  }

  const dialog = (
    <GateDialog
      gate={gate}
      onClose={() => setGate(null)}
      onConfirm={async (values, lossReason) => {
        if (!gate) return;
        for (const f of gate.fields) await saveProp({ data: { tenantId: tenant.id, recordId: gate.dealId, fieldId: f.id, value: values[f.id] ?? [] } });
        await move({ data: { tenantId: tenant.id, id: gate.dealId, stageId: gate.stage.id, ...(gate.needLoss ? { lossReason } : {}) } });
        toast.success(`Movido para ${gate.stage.name}`);
        gate.onMoved?.();
        setGate(null);
        await qc.invalidateQueries();
      }}
    />
  );
  const saveProp = useServerFn(saveRecordProperty);
  return { request, dialog };
}

function GateDialog({ gate, onClose, onConfirm }: { gate: Gate | null; onClose: () => void; onConfirm: (v: Record<string, string[]>, lossReason: string) => Promise<void> }) {
  const [values, setValues] = useState<Record<string, string[]>>({});
  const [loss, setLoss] = useState("");
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState("");
  if (gate && key !== gate.dealId + gate.stage.id) { setKey(gate.dealId + gate.stage.id); setValues({}); setLoss(""); }
  const empty = (gate?.fields ?? []).filter((f) => !(values[f.id]?.length)).length + (gate?.needLoss && !loss ? 1 : 0);
  return (
    <Dialog open={!!gate} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Mover para “{gate?.stage.name}”</DialogTitle>
          <DialogDescription>{gate?.title}: preencha as propriedades obrigatórias desta etapa.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {gate?.needLoss && (
            <label className="grid gap-1 text-sm"><span className="font-medium">Motivo de Perdido <span className="text-destructive">*</span></span>
              <select className="h-9 rounded-md border bg-background px-2" value={loss} onChange={(e) => setLoss(e.target.value)}><option value="">Escolher…</option>{OPT.motivoPerdido.map((o) => <option key={o}>{o}</option>)}</select>
            </label>
          )}
          {gate?.fields.map((f) => {
            const opts = gate.options.filter((o) => o.crm_field_id === f.id && !o.archived);
            const v = values[f.id] ?? [];
            const set = (raw: unknown) => {
              try { setValues({ ...values, [f.id]: cleanPropertyValue({ label: f.label, type: f.field_type, options: opts }, raw, { lenient: true }) }); }
              catch { setValues({ ...values, [f.id]: raw ? [String(raw)] : [] }); }
            };
            return (
              <label key={f.id} className="grid gap-1 text-sm"><span className="font-medium">{f.label} <span className="text-destructive">*</span></span>
                {f.field_type === "multiselect" ? (
                  <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border p-2">{opts.map((o) => <label key={o.id} className="flex items-start gap-2"><input type="checkbox" className="mt-0.5" checked={v.includes(o.internal_name)} onChange={(e) => setValues({ ...values, [f.id]: e.target.checked ? [...v, o.internal_name] : v.filter((x) => x !== o.internal_name) })} />{o.label}</label>)}</div>
                ) : f.field_type === "select" ? (
                  <select className="h-9 rounded-md border bg-background px-2" value={v[0] ?? ""} onChange={(e) => setValues({ ...values, [f.id]: e.target.value ? [e.target.value] : [] })}><option value="">Escolher…</option>{opts.map((o) => <option key={o.id} value={o.internal_name}>{o.label}</option>)}</select>
                ) : f.field_type === "boolean" ? (
                  <select className="h-9 rounded-md border bg-background px-2" value={v[0] ?? ""} onChange={(e) => setValues({ ...values, [f.id]: e.target.value ? [e.target.value] : [] })}><option value="">Escolher…</option><option value="true">Sim</option><option value="false">Não</option></select>
                ) : f.field_type === "textarea" ? (
                  <Textarea rows={3} value={v[0] ?? ""} onChange={(e) => setValues({ ...values, [f.id]: e.target.value.trim() ? [e.target.value] : [] })} />
                ) : (
                  <Input type={f.field_type === "date" ? "date" : "text"} value={v[0] ?? ""} onChange={(e) => setValues({ ...values, [f.id]: e.target.value.trim() ? [e.target.value] : [] })} onBlur={(e) => set(e.target.value)} />
                )}
              </label>
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={busy || empty > 0} onClick={async () => { setBusy(true); try { await onConfirm(values, loss); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } }}>
            {busy ? "Salvando…" : empty ? `Faltam ${empty}` : "Salvar e mover"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
