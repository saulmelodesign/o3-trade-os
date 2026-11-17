import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/revenue/states";

export const Route = createFileRoute("/_authenticated/mensagens")({
  head: () => ({ meta: [{ title: "Mensagens — Azify Revenue" }, { name: "description", content: "Modelos de mensagens reutilizáveis." }] }),
  component: () => <PendingModule title="Mensagens" description="Modelos de mensagens reutilizáveis." next="prompt 02 — WhatsApp e conversas" />,
});
