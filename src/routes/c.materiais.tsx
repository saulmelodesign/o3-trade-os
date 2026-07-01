import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, FileText, Video } from "lucide-react";
import { materials } from "@/data/mock";
import { toast } from "sonner";

export const Route = createFileRoute("/c/materiais")({
  head: () => ({ meta: [{ title: "Biblioteca de Materiais — Azify" }] }),
  component: MateriaisPage,
});

function MateriaisPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-8 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Biblioteca de Materiais</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Whitepapers, cases e apresentações para apoiar sua avaliação.
      </p>

      <Card className="mt-6 border-border/60">
        <CardContent className="divide-y divide-border p-0">
          {materials.map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-4 px-5 py-4 transition hover:bg-secondary/50"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                {m.type === "MP4" ? <Video className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium">{m.title}</p>
                <p className="text-xs text-muted-foreground">{m.type} · {m.size}</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toast.success(`Baixando ${m.title}…`)}
              >
                <Download className="mr-2 h-4 w-4" /> Baixar
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </main>
  );
}
