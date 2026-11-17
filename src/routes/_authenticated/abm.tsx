import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/revenue/states";

export const Route = createFileRoute("/_authenticated/abm")({
  head: () => ({ meta: [{ title: "ABM — Azify Revenue" }, { name: "description", content: "Contas estratégicas, ondas e brindes (o endereço vem do cadastro do lead)." }] }),
  component: () => <PendingModule title="ABM" description="Contas estratégicas, ondas e brindes (o endereço vem do cadastro do lead)." next="prompt 07 — ABM e brindes" />,
});
