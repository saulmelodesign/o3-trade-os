import { createFileRoute } from "@tanstack/react-router";
import { PrototypeFrame } from "@/components/prototype-frame";

export const Route = createFileRoute("/c/calculadora")({
  head: () => ({ meta: [{ title: "Calculadora BaaS — Azify" }] }),
  component: () => (
    <PrototypeFrame
      src="/prototypes/calculadora.html"
      title="Calculadora de Receita BaaS"
      description="Simule sua receita projetada com base nos volumes do seu deal."
    />
  ),
});
