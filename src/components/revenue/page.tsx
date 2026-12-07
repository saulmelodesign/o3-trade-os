import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Topo padrão do MVP: título grande, subtítulo e ações à direita. */
/** O subtítulo não é exibido (telas mais enxutas); a prop fica por compatibilidade. */
export function PageHeading({ title, actions, meta }: { title: string; subtitle?: ReactNode; actions?: ReactNode; meta?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-[26px] font-extrabold leading-tight tracking-tight md:text-[27px]">{title}</h1>
        {meta}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("px-4 py-6 md:px-8 md:py-8", className)}>{children}<AppFooter /></div>;
}

export function AppFooter() {
  return (
    <footer className="mt-10 flex flex-wrap justify-between gap-2 text-[11px] text-muted-foreground/80">
      <span>Azify Revenue · Assistentes inteligentes, relações humanas.</span>
    </footer>
  );
}

export type StatItem = { label: string; value: ReactNode; hint?: string; icon: LucideIcon; to?: string; search?: Record<string, unknown>; tone?: "default" | "warn" };
export function StatGrid({ items, variant = "default" }: { items: StatItem[]; variant?: "default" | "soft" }) {
  const soft = ["border-blue-100 bg-blue-50/80", "border-cyan-100 bg-cyan-50/80", "border-violet-100 bg-violet-50/80", "border-emerald-100 bg-emerald-50/80"];
  return (
    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((s, index) => {
        const body = variant === "soft" ? (
          <>
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-card text-primary shadow-sm"><s.icon className="h-[18px] w-[18px]" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-muted-foreground">{s.label}</p>
                <p className={cn("mt-1 break-words font-display text-[23px] font-extrabold leading-tight tracking-tight tabular-nums", s.tone === "warn" ? "text-warning" : "text-foreground")}>{s.value}</p>
              </div>
              {s.to && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary/60 transition group-hover:translate-x-0.5" />}
            </div>
            <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-muted-foreground">{s.hint ?? "\u00a0"}</p>
          </>
        ) : (
          <>
            <div className="flex items-start justify-between text-[13px] text-muted-foreground">
              <span>{s.label}</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-primary"><s.icon className="h-4 w-4" /></span>
            </div>
            <p className={cn("mt-3 font-display text-[30px] font-extrabold leading-none tracking-tight", s.tone === "warn" ? "text-warning" : "text-foreground")}>{s.value}</p>
            <div className="mt-4 flex items-center justify-between text-[11px] text-muted-foreground">
              <span>{s.hint ?? "\u00a0"}</span>
              {s.to && <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5 group-hover:text-primary" />}
            </div>
          </>
        );
        const cls = cn("group block rounded-[14px] border bg-card p-5 transition", variant === "soft" && soft[index % soft.length]);
        return s.to ? (
          <Link key={s.label} to={s.to as never} search={s.search as never} className={cn(cls, "hover:border-primary/50 hover:shadow-md")}>{body}</Link>
        ) : (
          <div key={s.label} className={cls}>{body}</div>
        );
      })}
    </div>
  );
}

export function Section({ title, subtitle, actions, children, className, bodyClassName }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cn("overflow-hidden rounded-[14px] border bg-card", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
          <div>
            {title && <h2 className="font-display text-[15px] font-extrabold tracking-tight">{title}</h2>}
            {subtitle && <p className="mt-1 text-[11px] text-muted-foreground">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Banner({ icon: Icon, title, text, action }: { icon: LucideIcon; title: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-primary/15 bg-accent/60 p-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-sm"><Icon className="h-4 w-4" /></span>
        <div className="min-w-0"><p className="text-[13px] font-semibold text-primary">{title}</p>{text && <p className="text-[11px] text-muted-foreground">{text}</p>}</div>
      </div>
      {action}
    </div>
  );
}

export function Badge({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "blue" | "green" | "orange" | "red" | "purple" }) {
  const t = { muted: "bg-muted text-muted-foreground", blue: "bg-accent text-primary", green: "bg-success/10 text-success", orange: "bg-warning/15 text-warning", red: "bg-destructive/10 text-destructive", purple: "bg-secondary text-secondary-foreground" }[tone];
  return <span className={cn("inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[10px] font-semibold", t)}>{children}</span>;
}

export function Initials({ name, className }: { name: string; className?: string }) {
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
  return <span className={cn("inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-primary", className)}>{ini}</span>;
}

export function relDays(iso?: string | null) {
  if (!iso) return "—";
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return d <= 0 ? "Hoje" : d === 1 ? "Há 1 dia" : `Há ${d} dias`;
}
