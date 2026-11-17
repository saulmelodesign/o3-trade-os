import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/revenue/states";

export const Route = createFileRoute("/_authenticated/cadencias")({
  head: () => ({ meta: [{ title: "Cadências — Azify Revenue" }, { name: "description", content: "Sequências de follow-up para leads e clientes." }] }),
  component: () => <PendingModule title="Cadências" description="Sequências de follow-up para leads e clientes." next="prompt 04 — Agenda e follow-up" />,
});
