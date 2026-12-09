import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Plus, type LucideIcon } from "lucide-react";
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
  return <div className={cn("min-h-full rounded-tl-2xl bg-[#F2F2F2] px-4 py-6 md:px-8 md:py-8 dark:bg-background", className)}>{children}<AppFooter /></div>;
}

export function AppFooter() {
  return (
    <footer className="mt-10 flex flex-wrap justify-between gap-2 text-[11px] text-muted-foreground/80">
      <span>O3 Trade OS · Assistentes inteligentes, relações humanas.</span>
    </footer>
  );
}

export type StatItem = {
  label: string; value: ReactNode; hint?: string; icon: LucideIcon; to?: string; search?: Record<string, unknown>; tone?: "default" | "warn";
  /** variante soft: selo no canto, barra de progresso (0–1) com legenda e ação no rodapé */
  badge?: string; progress?: { value: number; caption?: string }; action?: { label: string; icon?: "plus" | "arrow"; to: string; search?: Record<string, unknown> };
};
// cartões de destaque: degradês em tons de cinza e rodapé com ação (estilo do painel principal)
export const SOFT_BG = [
  "bg-gradient-to-br from-[#e4e5e7] via-[#ececed] to-[#f4f4f5]",
  "bg-gradient-to-r from-[#e7e7e8] via-[#eeeeef] to-[#f5f5f6]",
  "bg-gradient-to-br from-[#e2e3e5] via-[#eaebec] to-[#f3f3f4]",
  "bg-gradient-to-r from-[#e5e6e8] via-[#edeeef] to-[#f5f5f6]",
];
const COLS: Record<number, string> = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 xl:grid-cols-4", 5: "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5", 6: "sm:grid-cols-2 lg:grid-cols-3" };
/** Cartões de indicador: "soft" = layout do painel principal; padrão = layout simples, com o mesmo fundo em degradê cinza. */
export function StatGrid({ items, variant = "default" }: { items: StatItem[]; variant?: "soft" | "default" }) {
  if (variant === "soft") return (
    <div className={cn("mb-6 grid grid-cols-1 gap-4", COLS[items.length] ?? "sm:grid-cols-2 xl:grid-cols-4")}>
      {items.map((s, index) => {
        const action = s.action ?? (s.to ? { label: s.hint ?? "Ver detalhes", icon: "arrow" as const, to: s.to, search: s.search } : undefined);
        const ActionIcon = action?.icon === "arrow" ? ArrowRight : Plus;
        const pct = s.progress ? Math.max(0, Math.min(1, s.progress.value)) : null;
        const hintAbove = s.action && s.hint && pct == null;
        return (
          <div key={s.label} className={cn("flex min-h-[172px] flex-col rounded-[22px] border border-white/70 px-5 pb-4 pt-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]", SOFT_BG[index % SOFT_BG.length])}>
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-white text-primary shadow-sm"><s.icon className="h-4 w-4" aria-hidden /></span>
              <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground/80">{s.label}</p>
              {s.badge && <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-primary shadow-sm">{s.badge}</span>}
            </div>
            <p className={cn("mt-4 break-words font-display text-[32px] font-semibold leading-none tracking-tight tabular-nums", s.tone === "warn" ? "text-warning" : "text-foreground")}>{s.value}</p>
            {pct != null ? (
              <div className="mt-4">
                <div className="h-1.5 overflow-hidden rounded-full bg-primary/25"><div className="h-full rounded-full bg-primary" style={{ width: `${pct * 100}%` }} /></div>
                {s.progress?.caption && <p className="mt-2 truncate text-[11px] text-foreground/60">{s.progress.caption}</p>}
              </div>
            ) : hintAbove ? <p className="mt-3 line-clamp-2 text-[11px] text-foreground/60">{s.hint}</p> : null}
            <div className="mt-auto flex min-h-9 items-center justify-between gap-3 border-t border-foreground/10 pt-3.5">
              {action ? (
                <>
                  <Link to={action.to as never} search={action.search as never} className="min-w-0 truncate text-[13px] font-medium text-foreground hover:underline">{action.label}</Link>
                  <Link to={action.to as never} search={action.search as never} aria-label={action.label} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition hover:scale-105"><ActionIcon className="h-4 w-4" /></Link>
                </>
              ) : <span className="min-w-0 truncate text-[12px] text-foreground/60">{s.hint ?? "\u00a0"}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
  return (
    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((s, index) => {
        const body = (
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
        const cls = cn("group block rounded-[14px] border border-white/70 p-5 transition", SOFT_BG[index % SOFT_BG.length]);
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
