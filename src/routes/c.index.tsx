import { createFileRoute, Link } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Calculator,
  
  FileText,
  MessageCircle,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/c/")({
  head: () => ({
    meta: [
      { title: "Portal do Cliente — Azify" },
      { name: "description", content: "Tudo o que sua equipe precisa para avaliar a Azify em um só lugar." },
    ],
  }),
  component: ClientHome,
});

const tools = [
  { to: "/c/calculadora", title: "Calculadora de Receita BaaS", desc: "Simule sua receita projetada.", icon: Calculator },
  { to: "/c/materiais", title: "Biblioteca de Materiais", desc: "Whitepapers, decks e demos.", icon: FileText },
] as const;

function ClientHome() {
  return (
    <main className="mx-auto w-full max-w-6xl px-8 py-10">
      <div className="mb-10 flex items-start justify-between gap-6">
        <div>
          <Badge variant="secondary" className="mb-3">Deal #FB-2025-0142</Badge>
          <h1 className="text-3xl font-semibold tracking-tight">
            Olá, Marina <span className="text-muted-foreground">👋</span>
          </h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Tudo o que sua equipe da <span className="font-medium text-foreground">FinTech Brasil</span> precisa
            para avaliar a Azify, em um só lugar. Sem login, sem agendamento — explore no seu ritmo.
          </p>
        </div>
        <Button
          className="bg-[#25D366] text-white hover:bg-[#1EBE5D] no-print"
          onClick={() => toast.success("Abrindo WhatsApp com Ana Ribeiro…")}
        >
          <MessageCircle className="mr-2 h-4 w-4" />
          Falar com vendedor
        </Button>
      </div>

      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Comece por aqui
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tools.map((t) => (
          <Link key={t.to} to={t.to}>
            <Card className="group h-full cursor-pointer border-border/60 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lg)]">
              <CardContent className="flex items-start gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[image:var(--gradient-primary)] text-primary-foreground shadow-[var(--shadow-md)]">
                  <t.icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold leading-tight">{t.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{t.desc}</p>
                  <p className="mt-3 text-xs font-medium text-primary opacity-0 transition group-hover:opacity-100">
                    Abrir →
                  </p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <section className="mt-10 rounded-2xl border border-border/60 bg-card p-6 shadow-[var(--shadow-sm)]">
        <div className="flex items-start gap-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[image:var(--gradient-primary)] text-primary-foreground">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold">Tem alguma dúvida?</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Sua vendedora Ana Ribeiro está disponível agora. Resposta média: 4 minutos.
            </p>
          </div>
          <Button
            className="bg-[#25D366] text-white hover:bg-[#1EBE5D]"
            onClick={() => toast.success("Abrindo WhatsApp…")}
          >
            <MessageCircle className="mr-2 h-4 w-4" /> Conversar
          </Button>
        </div>
      </section>
    </main>
  );
}
