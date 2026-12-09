import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import {
  ClipboardCheck,
  LayoutDashboard,
  BarChart3,
  Mail,
  MessagesSquare,
  Briefcase,
  CalendarDays,
  Repeat,
  Send,
  Bot,
  UsersRound,
  Target,
  HeartHandshake,
  LifeBuoy,
  Globe,
  Settings,
  Bell,
  Search,
  LogOut,
  User,
  ListChecks,
} from "lucide-react";
import { O3Mark } from "@/components/o3-mark";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/hooks/use-tenant";
import { ROLE_LABELS } from "@/lib/crm-core";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ensureIntegration } from "@/lib/revenue.functions";
import { cn } from "@/lib/utils";
import { isSellerRole, sellerCanOpen } from "@/lib/seller-access";
import { useLiveSync, useNavCounts } from "./live-sync";
import { profileName, useMyProfile } from "@/hooks/use-my-profile";

const NAV = [
  { to: "/visao-geral", label: "Visão geral", icon: LayoutDashboard },
  { to: "/crm", label: "CRM e oportunidades", icon: Briefcase },
  { to: "/operacoes", label: "Operações", icon: ClipboardCheck },
  { to: "/tarefas", label: "Tarefas", icon: ListChecks },
  { to: "/sdr", label: "SDR / disparos", icon: Send },
  { to: "/conversas", label: "Conversas", icon: MessagesSquare },
  { to: "/email", label: "E-mail", icon: Mail },
  { to: "/automacoes", label: "Automações", icon: Repeat },
  { to: "/agenda", label: "Agenda", icon: CalendarDays },
  { to: "/comunidade", label: "Comunidade", icon: UsersRound },
  { to: "/suporte", label: "Suporte", icon: LifeBuoy },
  { to: "/relatorios", label: "Relatórios", icon: BarChart3 },
] as const;

/** Altura do item acompanha a altura da tela: o menu inteiro cabe sem rolagem (36–40px; mínimo 26px em telas baixas). */
const NAV_ITEM =
  "relative flex h-[clamp(26px,calc((100dvh-96px)/13),40px)] w-10 shrink-0 items-center justify-center rounded-xl transition-colors";

export function RevenueShell({ children, email }: { children: ReactNode; email: string | null }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { tenant, tenants, setTenantId } = useTenant();
  useLiveSync(tenant?.id);
  const counts = useNavCounts(tenant?.id).data;
  const me = useMyProfile();
  const myName = me.data ? profileName(me.data) : (email?.split("@")[0] ?? "—");
  const badge: Record<string, number> = { "/conversas": counts?.conversas ?? 0, "/suporte": counts?.suporte ?? 0 };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        (document.getElementById("global-search") as HTMLInputElement | null)?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex min-h-screen w-full bg-background">
        <aside className="sticky top-0 flex h-dvh w-16 shrink-0 flex-col items-center gap-1 overflow-hidden bg-sidebar py-2.5 text-sidebar-foreground">
          <Link
            to="/visao-geral"
            search={{ period: "all" }}
            aria-label="O3 Trade OS — início"
            className="mb-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground"
          >
            <O3Mark className="h-[15px] w-[18px]" title="O3 Trade OS" />
          </Link>
          <nav className="flex min-h-0 flex-1 flex-col items-center gap-0.5" aria-label="Navegação principal">
            {NAV.filter((n) => !isSellerRole(tenant?.role) || sellerCanOpen(n.to)).map((n) => {
              const linkProps = (
                n.to === "/visao-geral" ? { to: n.to, search: { period: "all" as const } } : { to: n.to }
              ) as { to: "/visao-geral"; search: { period: "all" } };
              const active = pathname === n.to || pathname.startsWith(n.to + "/");
              return (
                <Tooltip key={n.to}>
                  <TooltipTrigger asChild>
                    <Link
                      {...linkProps}
                      aria-label={badge[n.to] ? `${n.label}: ${badge[n.to]} esperando resposta` : n.label}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        NAV_ITEM,
                        active
                          ? "bg-sidebar-primary text-sidebar-primary-foreground"
                          : "text-sidebar-foreground/70 hover:bg-sidebar-border hover:text-sidebar-foreground",
                      )}
                    >
                      <n.icon className="h-[18px] w-[18px]" />
                      {badge[n.to] > 0 && <span aria-hidden className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-destructive px-1 text-center text-[10px] font-bold leading-[18px] text-white">{badge[n.to] > 99 ? "99+" : badge[n.to]}</span>}
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right">{n.label}{badge[n.to] ? ` · ${badge[n.to]} esperando resposta` : ""}</TooltipContent>
                </Tooltip>
              );
            })}
          </nav>
          {!isSellerRole(tenant?.role) && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  to="/configuracoes"
                  aria-label="Configurações"
                  className={cn(
                    NAV_ITEM, "mt-1 shrink-0",
                    pathname.startsWith("/configuracoes")
                      ? "bg-sidebar-primary text-sidebar-primary-foreground"
                      : "text-sidebar-foreground/70 hover:bg-sidebar-border",
                  )}
                >
                  <Settings className="h-[18px] w-[18px]" />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right">Configurações</TooltipContent>
            </Tooltip>
          )}
        </aside>
        <div className="flex min-w-0 flex-1 flex-col bg-sidebar">
          <header className="sticky top-0 z-20 flex h-14 items-center gap-3 bg-sidebar px-4 text-sidebar-foreground">
            <div className="relative max-w-md flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-60" />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = String(new FormData(e.currentTarget).get("q") ?? "");
                  navigate({ to: "/crm/leads", search: { q, period: "all", page: 0 } });
                }}
              >
                <input
                  id="global-search"
                  name="q"
                  aria-label="Buscar leads (Ctrl+K)"
                  placeholder="Buscar"
                  className="h-9 w-full rounded-lg border border-sidebar-border bg-sidebar-border/40 pl-9 pr-14 text-sm placeholder:text-sidebar-foreground/50 focus:outline-none focus:ring-2 focus:ring-sidebar-ring"
                />
              </form>
              <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-sidebar-border px-1.5 text-[9px] opacity-70">
                ⌘ K
              </kbd>
            </div>
            {tenant && <WhatsAppPill tenantId={tenant.id} seller={tenant.role === "vendedor"} />}
            {tenant?.is_demo && (
              <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
                Dados fictícios
              </span>
            )}
            <div className="ml-auto flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    aria-label="Notificações (em breve)"
                    className="flex h-9 w-9 cursor-not-allowed items-center justify-center rounded-lg opacity-50"
                  >
                    <Bell className="h-4 w-4" />
                  </span>
                </TooltipTrigger>
                <TooltipContent>Notificações — implementação pendente</TooltipContent>
              </Tooltip>
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label="Conta"
                  className="flex h-9 items-center gap-2 rounded-lg px-2 hover:bg-sidebar-border"
                >
                  {me.data?.avatarUrl
                    ? <img src={me.data.avatarUrl} alt="" className="h-7 w-7 rounded-full object-cover" />
                    : <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sidebar-primary text-[11px] font-semibold text-sidebar-primary-foreground">{myName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || <User className="h-4 w-4" />}</span>}
                  <span className="hidden text-left text-xs leading-tight md:block">
                    <span className="block max-w-[160px] truncate font-medium">{myName}</span>
                    <span className="block max-w-[160px] truncate opacity-70">{tenant ? `${ROLE_LABELS[tenant.role]} · ${tenant.name}` : ""}</span>
                  </span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuLabel className="text-xs font-normal">
                    <span className="block truncate font-medium text-foreground">{myName}</span>
                    <span className="block truncate text-muted-foreground">{email}</span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-xs">Empresa</DropdownMenuLabel>
                  {tenants.map((t) => (
                    <DropdownMenuItem
                      key={t.id}
                      onClick={() => {
                        setTenantId(t.id);
                        qc.invalidateQueries();
                        navigate({ to: "/visao-geral", search: { period: "all" } });
                      }}
                    >
                      <span className={cn("flex-1", t.id === tenant?.id && "font-semibold")}>{t.name}</span>
                      <span className="text-xs text-muted-foreground">{ROLE_LABELS[t.role]}</span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate({ to: "/configuracoes", search: { tab: "conta" } })}>Minha conta · perfil e senha</DropdownMenuItem>
                  <DropdownMenuItem onClick={signOut}>
                    <LogOut className="mr-2 h-4 w-4" /> Sair
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          <main className="min-w-0 flex-1 rounded-tl-2xl bg-[#F2F2F2] dark:bg-background">{children}</main>
        </div>
      </div>
    </TooltipProvider>
  );
}

/** Status real da conexão de WhatsApp (central para admin/gestor; a própria para vendedor). */
function WhatsAppPill({ tenantId, seller }: { tenantId: string; seller: boolean }) {
  const fn = useServerFn(ensureIntegration);
  const q = useQuery({
    queryKey: ["integration", tenantId],
    queryFn: () => fn({ data: { tenantId } }),
    staleTime: 60_000,
    retry: false,
  });
  const i = q.data as { mode?: string; status?: string } | null | undefined;
  if (!i) return null;
  const on = i.mode !== "demo" && i.status === "conectado";
  return (
    // Vendedor conecta o próprio número em Conversas; admin e gestor vão direto à seção WhatsApp das configurações.
    <Link
      to={seller ? "/conversas" : "/configuracoes"}
      search={seller ? undefined : { tab: "whatsapp" }}
      className="hidden items-center gap-2 rounded-lg border border-sidebar-border px-3 py-1.5 text-xs md:flex"
      aria-label="Status do WhatsApp — abrir configuração"
    >
      <MessagesSquare className="h-3.5 w-3.5" />
      <span className={cn("h-1.5 w-1.5 rounded-full", on ? "bg-success" : "bg-sidebar-foreground/50")} />
      WhatsApp <span className="opacity-70">{i.mode === "demo" ? "Demo" : on ? "Conectado" : "Desconectado"}</span>
    </Link>
  );
}
