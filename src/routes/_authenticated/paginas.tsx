import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/revenue/states";

export const Route = createFileRoute("/_authenticated/paginas")({
  head: () => ({ meta: [{ title: "Páginas e eventos — Azify Revenue" }, { name: "description", content: "Landing pages, link na bio, eventos e inscrições." }] }),
  component: () => <PendingModule title="Páginas e eventos" description="Landing pages, link na bio, eventos e inscrições." next="prompt 08 — Captação nativa" />,
});
