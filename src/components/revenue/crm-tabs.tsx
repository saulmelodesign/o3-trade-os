import { Link } from "@tanstack/react-router";

const tab = "-mb-px border-b-2 border-transparent px-0.5 pb-3 text-[13px] text-muted-foreground hover:text-foreground";
const active = { className: "-mb-px border-b-2 border-primary px-0.5 pb-3 text-[13px] font-semibold text-primary" };

/** Abas sublinhadas do CRM, como no MVP. */
export function CrmTabs({ deals, leads }: { deals?: number; leads?: number }) {
  return (
    <nav className="mb-6 flex gap-6 border-b" aria-label="CRM">
      <Link to="/crm/oportunidades" search={{ period: "all", status: "all", view: "kanban" }} className={tab} activeProps={active}>Oportunidades {deals != null && <span className="opacity-70">{deals}</span>}</Link>
      <Link to="/crm/leads" search={{ period: "all", q: "", page: 0 }} className={tab} activeProps={active}>Leads {leads != null && <span className="opacity-70">{leads}</span>}</Link>
      <Link to="/crm/empresas" className={tab} activeProps={active}>Empresas</Link>
    </nav>
  );
}
