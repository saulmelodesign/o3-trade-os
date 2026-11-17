import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/revenue/states";

export const Route = createFileRoute("/_authenticated/assistente")({
  head: () => ({ meta: [{ title: "Assistente inteligente — Azify Revenue" }, { name: "description", content: "Configuração do assistente de qualificação e agendamento." }] }),
  component: () => <PendingModule title="Assistente inteligente" description="Configuração do assistente de qualificação e agendamento." next="prompt 03 — Assistente e qualificação" />,
});
