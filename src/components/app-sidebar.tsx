import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Users,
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

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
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
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard, group: "Marketing Hub", roles: ALL },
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
    title: "Z-API",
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
      </SidebarHeader>

      <SidebarContent className="overflow-hidden">
        {[0].map(() => (
          <div key="menu">
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  {visible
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

      </SidebarContent>

      <SidebarFooter>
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
