import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/revenue/states";

export const Route = createFileRoute("/_authenticated/sdr")({
  head: () => ({ meta: [{ title: "SDR / disparos — Azify Revenue" }, { name: "description", content: "Disparos de WhatsApp com público, supressões e anti-spam." }] }),
  component: () => <PendingModule title="SDR / disparos" description="Disparos de WhatsApp com público, supressões e anti-spam." next="prompt 06 — SDR e disparos WhatsApp" />,
});
