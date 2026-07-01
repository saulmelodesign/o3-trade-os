import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  LayoutDashboard,
  Users,
  Bell,
  Sparkles,
  LogOut,
  FileSignature,
  Calculator,
  Smartphone,
  Globe,
  Settings,
  Headset,
  MessageCircle,
  BarChart3,
  UsersRound,
  BookOpen,
  Mic,

} from "lucide-react";
import { AzifyMark } from "@/components/azify-mark";
import { useRole, ROLE_LABEL, type Role } from "@/hooks/use-role";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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

const ALL: Role[] = ["sdr", "vendedor", "gestor"];

const items: Item[] = [
  { title: "SDR Hub", url: "/sdr", icon: Headset, group: "SDR", roles: ["sdr", "gestor"] },
  { title: "Conversas WhatsApp", url: "/sdr-conversas", icon: MessageCircle, group: "SDR", roles: ["sdr", "gestor"] },
  { title: "Insights WhatsApp", url: "/whatsapp-insights", icon: BarChart3, group: "SDR", roles: ["sdr", "gestor"] },
  { title: "Gestão de Comunidade", url: "/grupos", icon: UsersRound, group: "Marketing Hub", roles: ["sdr", "vendedor", "gestor"] },
  { title: "Comunidades (novo)", url: "/gcom-comunidades", icon: UsersRound, group: "Marketing Hub", roles: ["sdr", "vendedor", "gestor"] },
  { title: "Playbooks IA", url: "/gcom-playbooks", icon: BookOpen, group: "Marketing Hub", roles: ["sdr", "vendedor", "gestor"] },
  { title: "Gestão de Podcast", url: "/podcast", icon: Mic, group: "Marketing Hub", roles: ["sdr", "vendedor", "gestor"] },
  { title: "Análise Estratégica", url: "/analise-estrategica", icon: BarChart3, group: "Marketing Hub", roles: ["sdr", "vendedor", "gestor"] },
  { title: "Playbook da IA", url: "/playbook", icon: BookOpen, group: "SDR", roles: ["sdr", "gestor"] },

  { title: "Workspace", url: "/workspace", icon: LayoutDashboard, group: "Vendedor", roles: ["vendedor", "gestor"] },
  { title: "Follow-up & IA", url: "/follow-up", icon: Sparkles, group: "Vendedor", roles: ["vendedor", "gestor"] },
  { title: "Gerar Proposta", url: "/proposta", icon: FileSignature, group: "Vendedor", roles: ["vendedor", "gestor"] },

  { title: "Calculadora BaaS", url: "/c/calculadora", icon: Calculator, group: "Demos & Protótipos", roles: ["vendedor", "gestor"] },
  { title: "Internet Banking", url: "/prototypes/internet-banking.html", icon: Smartphone, group: "Demos & Protótipos", external: true, roles: ["vendedor", "gestor"] },
  { title: "Pagamentos Internacionais", url: "/prototypes/internet-banking.html#pagamentos", icon: Globe, group: "Demos & Protótipos", external: true, roles: ["vendedor", "gestor"] },

  { title: "Painel do Gestor", url: "/manager", icon: Users, group: "Gestão", roles: ["gestor"] },
  { title: "Usuários", url: "/usuarios", icon: Users, group: "Gestão", roles: ["gestor"] },
  { title: "Z-API & Créditos", url: "/gcom-admin", icon: Settings, group: "Gestão", roles: ["gestor"] },
  { title: "Configurações", url: "/configuracoes", icon: Settings, group: "Gestão", roles: ALL },
];

export function AppSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const [role, setRole, { loading }] = useRole();
  const effectiveRole: Role = role === "cliente" ? "vendedor" : role;
  const visible = items.filter((i) => i.roles.includes(effectiveRole));
  const groups = Array.from(new Set(visible.map((i) => i.group)));

  async function handleSignOut(e: React.MouseEvent) {
    e.preventDefault();
    try {
      await supabase.auth.signOut();
      toast.success("Sessão encerrada");
      navigate({ to: "/auth", replace: true });
    } catch (err) {
      toast.error("Falha ao sair", { description: err instanceof Error ? err.message : String(err) });
    }
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <Link to="/workspace" className="flex items-center gap-2 px-2 py-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[image:var(--gradient-primary)] text-primary-foreground shadow-[var(--shadow-md)]">
            <AzifyMark className="h-4 w-4" />
          </div>
          <div className="flex flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span className="text-sm font-semibold">Azify</span>
            <span className="text-xs text-muted-foreground">Sales Hub</span>
          </div>
        </Link>
        <div className="px-2 pb-1 group-data-[collapsible=icon]:hidden">
          <Select value={role === "cliente" ? "vendedor" : role} onValueChange={(v) => setRole(v as Role)} disabled={loading}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Perfil" />
            </SelectTrigger>
            <SelectContent>
              {(["sdr", "vendedor", "gestor"] as Role[]).map((r) => (
                <SelectItem key={r} value={r} className="text-xs">
                  Perfil: {ROLE_LABEL[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((g, idx) => (
          <div key={g}>
            {idx > 0 && <SidebarSeparator />}
            <SidebarGroup>
              <SidebarGroupLabel>{g}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {visible
                    .filter((i) => i.group === g)
                    .map((item) => {
                      const active = !item.external && pathname === item.url;
                      return (
                        <SidebarMenuItem key={item.url}>
                          <SidebarMenuButton asChild isActive={active}>
                            {item.external ? (
                              <a href={item.url} target="_blank" rel="noreferrer" className="flex items-center gap-2">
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
