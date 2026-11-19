import { createFileRoute, redirect } from "@tanstack/react-router";

// Modelos de mensagem e histórico de envios agora ficam em SDR / disparos (como no MVP).
export const Route = createFileRoute("/_authenticated/mensagens")({
  beforeLoad: () => { throw redirect({ to: "/sdr", replace: true }); },
});
