import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/revenue/states";

export const Route = createFileRoute("/_authenticated/conversas")({
  head: () => ({ meta: [{ title: "Conversas — Azify Revenue" }, { name: "description", content: "Caixa de conversas de WhatsApp com leads e clientes." }] }),
  component: () => <PendingModule title="Conversas" description="Caixa de conversas de WhatsApp com leads e clientes." next="prompt 02 — WhatsApp e conversas" />,
});
