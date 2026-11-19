import type { ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[14px] border bg-card p-5", className)}>
      {(title || actions) && <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-[15px] font-extrabold tracking-tight">{title}</h2>{actions}</div>}
      {children}
    </section>
  );
}
export function Pill({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "primary" | "danger" | "ok" | "warn" }) {
  const t = { muted: "bg-muted text-muted-foreground", primary: "bg-primary/10 text-primary", danger: "bg-destructive/10 text-destructive", ok: "bg-primary/15 text-primary", warn: "bg-accent text-accent-foreground" }[tone];
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", t)}>{children}</span>;
}
export function NativeSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn("h-9 rounded-md border bg-background px-2 text-sm", props.className)} />;
}
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-[14px] border bg-card p-4">
      <p className="text-[12px] text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-2xl font-extrabold tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
export const fmtDT = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");
export const uid = () => crypto.randomUUID().replace(/-/g, "").slice(0, 24);
