import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { addNote } from "@/lib/crm.functions";
import { LeadEmailPanel } from "./lead-email-panel";
import { MeetingScheduler } from "./presale-panel";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

// Ações rápidas do cabeçalho do registro (Observação, E-mail, Reunião), como os botões do HubSpot.

export function NoteComposer({ target, onDone }: { target: { contactId?: string | null; dealId?: string | null; companyId?: string | null }; onDone: () => void }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(addNote);
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mb-4 space-y-2 rounded-lg border bg-card p-4 shadow-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try { await fn({ data: { tenantId: tenant.id, ...target, body } }); setBody(""); toast.success("Observação criada"); await qc.invalidateQueries(); onDone(); }
        catch (err) { toast.error((err as Error).message); }
        finally { setBusy(false); }
      }}
    >
      <p className="text-sm font-semibold">Nova observação</p>
      <Textarea autoFocus rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Comece a digitar para deixar uma observação…" aria-label="Nova observação" />
      <div className="flex gap-2"><Button size="sm" type="submit" disabled={busy || !body.trim()}>{busy ? "Salvando…" : "Salvar observação"}</Button><Button size="sm" type="button" variant="ghost" onClick={onDone}>Cancelar</Button></div>
    </form>
  );
}

export function EmailSheet({ contactId, open, onOpenChange }: { contactId: string; open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader><SheetTitle>E-mail</SheetTitle></SheetHeader>
        <div className="mt-4">{open && <LeadEmailPanel contactId={contactId} />}</div>
      </SheetContent>
    </Sheet>
  );
}

export function MeetingDialog({ contactId, dealId, open, onOpenChange }: { contactId?: string; dealId?: string | null; open: boolean; onOpenChange: (v: boolean) => void }) {
  const qc = useQueryClient();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Agendar reunião</DialogTitle></DialogHeader>
        {open && <MeetingScheduler contactId={contactId} dealId={dealId ?? null} onDone={(label) => { toast.success(label); void qc.invalidateQueries(); onOpenChange(false); }} />}
      </DialogContent>
    </Dialog>
  );
}
