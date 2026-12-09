import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "O3 Trade OS" },
      { name: "description", content: "CRM, oportunidades e relacionamento com assistentes inteligentes." },
      { property: "og:title", content: "O3 Trade OS" },
      { property: "og:description", content: "CRM, oportunidades e relacionamento com assistentes inteligentes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Navigate to="/visao-geral" search={{ period: "all" }} replace />,
});
