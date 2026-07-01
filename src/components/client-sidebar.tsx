import { Link, useRouterState } from "@tanstack/react-router";
import {
  Home,
  Calculator,
  FileText,
  Bell,
  MessageCircle,
  LogOut,
} from "lucide-react";
import { AzifyMark } from "@/components/azify-mark";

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
} from "@/components/ui/sidebar";
import { toast } from "sonner";

const items = [
  { title: "Início", url: "/c", icon: Home, group: "Portal" },
  { title: "Calculadora BaaS", url: "/c/calculadora", icon: Calculator, group: "Ferramentas" },
  { title: "Materiais", url: "/c/materiais", icon: FileText, group: "Recursos" },
] as const;

export function ClientSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const groups = Array.from(new Set(items.map((i) => i.group)));

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <Link to="/c" className="flex items-center gap-2 px-2 py-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[image:var(--gradient-primary)] text-primary-foreground shadow-[var(--shadow-md)]">
            <AzifyMark className="h-4 w-4" />
          </div>
          <div className="flex flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span className="text-sm font-semibold">Azify</span>
            <span className="text-xs text-muted-foreground">Portal do Cliente</span>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((g) => (
          <SidebarGroup key={g}>
            <SidebarGroupLabel>{g}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {items
                  .filter((i) => i.group === g)
                  .map((item) => {
                    const active = pathname === item.url;
                    return (
                      <SidebarMenuItem key={item.url}>
                        <SidebarMenuButton asChild isActive={active}>
                          <Link to={item.url} className="flex items-center gap-2">
                            <item.icon className="h-4 w-4" />
                            <span>{item.title}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}

        <SidebarGroup>
          <SidebarGroupLabel>Suporte</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton onClick={() => toast.success("Abrindo WhatsApp com Ana Ribeiro…")}>
                  <MessageCircle className="h-4 w-4 text-[#25D366]" />
                  <span>Falar com vendedor</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton>
                  <Bell className="h-4 w-4" />
                  <span>Notificações (2)</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <Link to="/" className="flex items-center gap-2">
                <LogOut className="h-4 w-4" />
                <span>Sair</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
