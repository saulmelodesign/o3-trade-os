import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Azify Sales Hub" },
      { name: "description", content: "Plataforma de gestão de comunidades no WhatsApp com IA." },
    ],
  }),
  component: IndexRedirect,
});

function IndexRedirect() {
  return <Navigate to="/grupos" replace />;
}
