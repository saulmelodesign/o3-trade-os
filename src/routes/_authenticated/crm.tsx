import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/crm")({
  head: () => ({ meta: [{ title: "CRM e oportunidades — O3 Trade OS" }, { name: "description", content: "Leads, empresas e oportunidades." }] }),
  component: () => <Outlet />,
});
