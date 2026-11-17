import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/revenue/states";

export const Route = createFileRoute("/_authenticated/comunidade")({
  head: () => ({ meta: [{ title: "Comunidade — Azify Revenue" }, { name: "description", content: "Grupos de WhatsApp, insights e playbook." }] }),
  component: () => <PendingModule title="Comunidade" description="Grupos de WhatsApp, insights e playbook." next="prompt 09 — Comunidade" />,
});
