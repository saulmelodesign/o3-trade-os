import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/crm")({
  head: () => ({ meta: [{ title: "CRM e oportunidades — Azify Revenue" }, { name: "description", content: "Leads, empresas e oportunidades." }] }),
  component: () => <Outlet />,
});
