import { createFileRoute, Navigate } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/crm/")({
  component: () => <Navigate to="/crm/oportunidades" search={{ period: "all", status: "all", view: "kanban" }} replace />,
});
