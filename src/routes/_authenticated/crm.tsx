import { createFileRoute, Link, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/crm")({
  head: () => ({ meta: [{ title: "CRM e oportunidades — Azify Revenue" }, { name: "description", content: "Leads, empresas e oportunidades." }] }),
  component: CrmLayout,
});

const tab = "rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground";
const active = { className: "rounded-lg px-3 py-1.5 text-sm bg-card font-medium text-foreground shadow-sm" };

function CrmLayout() {
  return (
    <div>
      <div className="border-b bg-background px-6 pt-4">
        <nav className="inline-flex gap-1 rounded-xl bg-muted p-1" aria-label="CRM">
          <Link to="/crm/oportunidades" search={{ period: "all", status: "all", view: "kanban" }} className={tab} activeProps={active}>Oportunidades</Link>
          <Link to="/crm/leads" search={{ period: "all", q: "", page: 0 }} className={tab} activeProps={active}>Leads</Link>
          <Link to="/crm/empresas" className={tab} activeProps={active}>Empresas</Link>
        </nav>
        <div className="h-4" />
      </div>
      <Outlet />
    </div>
  );
}
