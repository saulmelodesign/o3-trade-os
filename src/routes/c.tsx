import { createFileRoute, Outlet } from "@tanstack/react-router";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { ClientSidebar } from "@/components/client-sidebar";

export const Route = createFileRoute("/c")({
  component: ClientLayout,
});

function ClientLayout() {
  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-[image:var(--gradient-subtle)]">
        <ClientSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/80 px-4 backdrop-blur-md md:hidden">
            <SidebarTrigger />
            <span className="text-sm font-semibold">Azify · Portal</span>
          </header>
          <div className="hidden h-12 items-center px-4 md:flex">
            <SidebarTrigger />
          </div>
          <Outlet />
        </div>
      </div>
    </SidebarProvider>
  );
}
