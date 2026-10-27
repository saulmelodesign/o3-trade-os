import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Users,
  Bell,
  LogOut,
  Settings,
  UsersRound,
  BookOpen,
  Contact,
  Coins,
  Send,
} from "lucide-react";

import { AzifyMark } from "@/components/azify-mark";
import { useRole, type Role } from "@/hooks/use-role";
import { getCreditsSummary } from "@/lib/gcom.functions";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from "@/components/ui/sidebar";

type Item = {
  title: string;
  url: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
  external?: boolean;
  roles: Role[];
};

const ALL: Role[] = ["admin_master", "analista"];
const ADMIN_ONLY: Role[] = ["admin_master"];

const items: Item[] = [
  {
    title: "Gestão de Comunidade",
    url: "/grupos",
    icon: UsersRound,
    group: "Marketing Hub",
    roles: ALL,
  },
  { title: "Membros", url: "/membros", icon: Contact, group: "Marketing Hub", roles: ALL },
  {
    title: "Playbooks IA",
    url: "/gcom-playbooks",
    icon: BookOpen,
    group: "Marketing Hub",
    roles: ALL,
  },

  { title: "SDR / Disparos", url: "/sdr", icon: Send, group: "Vendas", roles: ALL },

  { title: "Usuários", url: "/usuarios", icon: Users, group: "Gestão", roles: ADMIN_ONLY },
  {
    title: "Z-API & Créditos",
    url: "/gcom-admin",
    icon: Settings,
    group: "Gestão",
    roles: ADMIN_ONLY,
  },
];

export function AppSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const [role, , { authenticated }] = useRole();
  const visible = items.filter((i) => i.roles.includes(role));
  const groups = Array.from(new Set(visible.map((i) => i.group)));

  const creditsFn = useServerFn(getCreditsSummary);
  const creditsQ = useQuery({
    queryKey: ["credits-summary"],
    queryFn: () => creditsFn(),
    enabled: authenticated,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const used = creditsQ.data?.usedThisMonth ?? 0;
  const pct = Math.min(100, Math.round((used / 100) * 100));

  async function handleSignOut(e: React.MouseEvent) {
    e.preventDefault();
    toast.info("Modo preview/admin ativo");
    navigate({ to: "/grupos", replace: true });
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <Link to="/grupos" className="flex items-center gap-2 px-2 py-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[image:var(--gradient-primary)] text-primary-foreground shadow-[var(--shadow-md)]">
            <AzifyMark className="h-4 w-4" />
          </div>
          <div className="flex flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span className="text-lg font-semibold tracking-tight">azify</span>
            <span className="text-[10px] text-sidebar-foreground/60">Comunidades</span>
          </div>
        </Link>
        <div className="mx-1 mt-1 rounded-xl bg-sidebar-foreground/5 px-3 py-2.5 group-data-[collapsible=icon]:hidden">
          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-foreground/50">Workspace</div>
          <div className="text-sm font-semibold">Marketing Azify</div>
          <div className="text-xs text-sidebar-foreground/60">Gestão de comunidades</div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((g, idx) => (
          <div key={g}>
            {idx > 0 && <SidebarSeparator />}
            <SidebarGroup>
              <SidebarGroupLabel className="text-sidebar-foreground/45">{g}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {visible
                    .filter((i) => i.group === g)
                    .map((item) => {
                      const active = !item.external && pathname === item.url;
                      return (
                        <SidebarMenuItem key={item.url}>
                          <SidebarMenuButton asChild isActive={active} className="h-9 rounded-lg data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground data-[active=true]:font-semibold hover:bg-sidebar-foreground/10 hover:text-sidebar-foreground">
                            {item.external ? (
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-2"
                              >
                                <item.icon className="h-4 w-4" />
                                <span>{item.title}</span>
                              </a>
                            ) : (
                              <Link to={item.url} className="flex items-center gap-2">
                                <item.icon className="h-4 w-4" />
                                <span>{item.title}</span>
                              </Link>
                            )}
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </div>
        ))}

        <SidebarGroup>
          <SidebarGroupLabel>Notificações</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton>
                  <Bell className="h-4 w-4" />
                  <span>Alertas (3)</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        {authenticated && (
          <Link
            to="/gcom-admin"
            className="mx-2 mb-1 rounded-lg border border-sidebar-border bg-sidebar-foreground/5 px-2 py-1.5 hover:bg-sidebar-foreground/10 transition-colors group-data-[collapsible=icon]:hidden"
            title="Ver detalhes de consumo"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-sidebar-foreground/60">
                <Coins className="h-3 w-3" /> IA este mês
              </span>
              <span className="font-semibold tabular-nums">{used}</span>
            </div>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-sidebar-foreground/10">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="mt-0.5 text-[10px] text-sidebar-foreground/60">
              {creditsQ.data?.last7Days ?? 0} nos últimos 7 dias
            </div>
          </Link>
        )}
        {authenticated && (
          <div className="mx-2 mb-1 hidden items-center justify-center rounded-md border bg-muted/40 py-1.5 group-data-[collapsible=icon]:flex">
            <Coins className="h-3 w-3 text-sidebar-foreground/60" />
          </div>
        )}
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={handleSignOut} className="cursor-pointer">
              <LogOut className="h-4 w-4" />
              <span>Sair</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
