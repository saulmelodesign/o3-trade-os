import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Azify Revenue" },
      { name: "description", content: "CRM, oportunidades e relacionamento com assistentes inteligentes." },
      { property: "og:title", content: "Azify Revenue" },
      { property: "og:description", content: "CRM, oportunidades e relacionamento com assistentes inteligentes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Navigate to="/visao-geral" search={{ period: "all" }} replace />,
});
