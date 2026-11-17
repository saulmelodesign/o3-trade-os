import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/revenue/states";

export const Route = createFileRoute("/_authenticated/relacionamento")({
  head: () => ({ meta: [{ title: "Relacionamento — Azify Revenue" }, { name: "description", content: "Saúde de clientes, renovações e fidelização." }] }),
  component: () => <PendingModule title="Relacionamento" description="Saúde de clientes, renovações e fidelização." next="prompt 10 — Suporte e fidelização" />,
});
