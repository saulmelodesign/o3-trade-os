import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/revenue/states";

export const Route = createFileRoute("/_authenticated/suporte")({
  head: () => ({ meta: [{ title: "Suporte — Azify Revenue" }, { name: "description", content: "Chamados e atendimento a clientes." }] }),
  component: () => <PendingModule title="Suporte" description="Chamados e atendimento a clientes." next="prompt 10 — Suporte e fidelização" />,
});
