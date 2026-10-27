import type { ReactNode } from "react";

// Faixa azul de destaque no topo das páginas (estilo painel Azify).
export function PageHero({ eyebrow, title, children, aside }: {
  eyebrow?: string; title: ReactNode; children?: ReactNode; aside?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden bg-[image:var(--gradient-hero)] px-6 pb-20 pt-8 text-hero-foreground">
      <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-hero-foreground/5" />
      <div className="pointer-events-none absolute right-40 top-10 h-40 w-40 rounded-full bg-hero-foreground/5" />
      <div className="relative flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl space-y-3">
          {eyebrow && <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-hero-foreground/70">{eyebrow}</div>}
          <h2 className="text-2xl font-semibold leading-tight tracking-tight md:text-3xl">{title}</h2>
          {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
        </div>
        {aside}
      </div>
    </section>
  );
}
