import { createFileRoute } from "@tanstack/react-router";
import { AppHeader } from "@/components/app-header";
import { ProposalGenerator } from "@/components/proposal-generator";

export const Route = createFileRoute("/_app/proposta")({
  head: () => ({
    meta: [
      { title: "Gerar Proposta — Azify" },
      { name: "description", content: "Gerador de proposta comercial Azify em formato paisagem." },
    ],
  }),
  component: ProposalPage,
});

function ProposalPage() {
  return (
    <>
      <AppHeader title="Gerar Proposta" subtitle="Configure serviços e volumes — exporte em PDF paisagem" />
      <main className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-6">
        <ProposalGenerator orientation="landscape" />
      </main>
    </>
  );
}
