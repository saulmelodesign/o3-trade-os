import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AppHeader } from "@/components/app-header";
import { KpiCard } from "@/components/kpi-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Calculator,
  Download,
  Eye,
  FileText,
  Mail,
  MessageCircle,
  Phone,
  Calendar,
  Sparkles,
  Link2,
  Send,
  Flame,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";
import { activities, deals } from "@/data/mock";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_app/workspace")({
  head: () => ({
    meta: [
      { title: "Workspace — Azify Sales Hub" },
      { name: "description", content: "Consolide informações, sinais e ações do vendedor em um único painel." },
    ],
  }),
  component: WorkspacePage,
});

const activityIcons = {
  view: Eye,
  calc: Calculator,
  download: Download,
  email: Mail,
  call: Phone,
  meeting: Calendar,
  proposal: FileText,
  whatsapp: MessageCircle,
} as const;

function WorkspacePage() {
  const navigate = useNavigate();
  const [selected, setSelected] = useState(deals[0]);
  const [linkOpen, setLinkOpen] = useState(false);
  const [protoOpen, setProtoOpen] = useState(false);
  const [protoTab, setProtoTab] = useState<"calculadora" | "internet-banking">("calculadora");

  useEffect(() => {
    const t = setTimeout(() => {
      toast.success("Marina Costa abriu a proposta", {
        description: "FinTech Brasil · há poucos segundos",
        icon: <Flame className="h-4 w-4 text-warning" />,
      });
    }, 2500);
    return () => clearTimeout(t);
  }, []);

  return (
    <>
      <AppHeader title="Workspace" subtitle="Bom dia, Ana — você tem 3 oportunidades quentes hoje" />
      <main className="flex-1 space-y-6 p-4 md:p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <KpiCard label="Pipeline ativo" value="R$ 2,3M" delta="+12% vs. semana passada" trend="up" icon={TrendingUp} />
          <KpiCard label="Sinais hoje" value="14" delta="6 com prioridade alta" trend="up" icon={Flame} />
          <KpiCard label="Score médio (PQL)" value="71" delta="+8 pontos" trend="up" icon={Target} />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setLinkOpen(true)} className="bg-[image:var(--gradient-primary)] text-primary-foreground hover:opacity-90">
            <Link2 className="mr-2 h-4 w-4" /> Gerar acesso do cliente
          </Button>
          <Button variant="outline" onClick={() => navigate({ to: "/proposta" })}>
            <FileText className="mr-2 h-4 w-4" /> Criar proposta
          </Button>
          <Button variant="outline" onClick={() => setProtoOpen(true)}>
            <Zap className="mr-2 h-4 w-4" /> Abrir protótipos
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Priority queue */}
          <Card className="lg:col-span-3 border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Flame className="h-4 w-4 text-warning" />
                Fila de prioridade
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 p-3">
              {deals.map((d) => {
                const active = d.id === selected.id;
                return (
                  <button
                    key={d.id}
                    onClick={() => setSelected(d)}
                    className={`w-full rounded-lg border p-3 text-left transition ${
                      active
                        ? "border-primary bg-accent shadow-[var(--shadow-sm)]"
                        : "border-border/60 hover:bg-secondary/60"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold leading-tight">{d.clientName}</p>
                      <ScoreBadge score={d.score} />
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{d.company}</p>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">{d.stage}</span>
                      <span className="font-medium">R$ {(d.value / 1000).toFixed(0)}k</span>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* Timeline */}
          <Card className="lg:col-span-6 border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-sm">
                <span>Timeline unificada — {selected.clientName}</span>
                <Badge variant="secondary">{selected.company}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="relative space-y-5">
                <div className="absolute left-[15px] top-2 bottom-2 w-px bg-border" />
                {activities.map((a) => {
                  const Icon = activityIcons[a.type];
                  const isClient = a.source === "client";
                  return (
                    <div key={a.id} className="relative flex gap-3">
                      <div
                        className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 ${
                          isClient
                            ? "border-primary bg-card text-primary"
                            : "border-border bg-card text-muted-foreground"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="flex-1 pt-1">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium">{a.title}</p>
                          {isClient ? (
                            <Badge variant="outline" className="border-primary/40 text-primary text-[10px] py-0">
                              Sinal do cliente
                            </Badge>
                          ) : null}
                        </div>
                        <p className="text-xs text-muted-foreground">{a.description}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{a.timestamp}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Right column */}
          <div className="space-y-6 lg:col-span-3">
            <Card className="border-border/60">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Score de engajamento (PQL)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-end justify-between">
                  <p className="text-4xl font-semibold tracking-tight">{selected.score}</p>
                  <Badge className="bg-success/15 text-success border-success/30">+18 esta semana</Badge>
                </div>
                <Progress value={selected.score} className="h-2" />
                <div className="space-y-1.5 pt-2 text-xs">
                  <div className="flex justify-between"><span className="text-muted-foreground">Visualização da proposta</span><span className="font-medium">+24</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Uso da calculadora</span><span className="font-medium">+18</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Tempo no protótipo</span><span className="font-medium">+14</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Downloads</span><span className="font-medium">+10</span></div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Status da proposta</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Badge className="bg-primary/15 text-primary border-primary/30">{selected.proposalStatus}</Badge>
                <p className="text-xs text-muted-foreground">
                  Última visualização: <span className="font-medium text-foreground">há 12 min</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Tempo total na proposta: <span className="font-medium text-foreground">8 min 42s</span>
                </p>
                <Button size="sm" variant="outline" className="w-full">
                  <Send className="mr-2 h-3.5 w-3.5" /> Reenviar
                </Button>
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Sparkles className="h-4 w-4 text-primary" />
                  Sinais em tempo real
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <RealtimeRow icon={Eye} text="Marina abriu a proposta" time="agora" />
                <RealtimeRow icon={Calculator} text="Rafael simulou R$ 320k" time="há 4 min" />
                <RealtimeRow icon={Download} text="Caio baixou whitepaper" time="há 18 min" />
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Gerar acesso do cliente</DialogTitle>
            <DialogDescription>
              Um link mágico será enviado por e-mail para o cliente acessar o portal sem login.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input defaultValue={`${selected.clientName.toLowerCase().replace(" ", ".")}@empresa.com`} />
            <div className="rounded-lg border border-dashed border-border bg-secondary/50 p-3">
              <p className="text-xs text-muted-foreground">Link gerado</p>
              <p className="mt-1 font-mono text-xs break-all">https://azify.app/c/mg-{selected.id}-7f3a9</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLinkOpen(false)}>Cancelar</Button>
            <Button
              className="bg-[image:var(--gradient-primary)] text-primary-foreground hover:opacity-90"
              onClick={() => {
                setLinkOpen(false);
                toast.success("Link enviado por e-mail");
              }}
            >
              <Send className="mr-2 h-4 w-4" /> Enviar link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={protoOpen} onOpenChange={setProtoOpen}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>Protótipos interativos</DialogTitle>
            <DialogDescription>Apresente os protótipos ao cliente em tela cheia.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 border-b pb-2">
            <Button size="sm" variant={protoTab === "calculadora" ? "default" : "ghost"} onClick={() => setProtoTab("calculadora")}>
              Calculadora
            </Button>
            <Button size="sm" variant={protoTab === "internet-banking" ? "default" : "ghost"} onClick={() => setProtoTab("internet-banking")}>
              Internet Banking
            </Button>
            <a className="ml-auto text-xs text-primary hover:underline self-center" href={`/prototypes/${protoTab}.html`} target="_blank" rel="noreferrer">
              Abrir em nova aba ↗
            </a>
          </div>
          <iframe
            key={protoTab}
            src={`/prototypes/${protoTab}.html`}
            title={protoTab}
            className="h-[70vh] w-full rounded-md border"
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function ScoreBadge({ score }: { score: number }) {
  const tone =
    score >= 80 ? "bg-success/15 text-success border-success/30"
    : score >= 60 ? "bg-warning/15 text-warning-foreground border-warning/30"
    : "bg-muted text-muted-foreground border-border";
  return <Badge variant="outline" className={tone}>{score}</Badge>;
}

function RealtimeRow({ icon: Icon, text, time }: { icon: React.ComponentType<{ className?: string }>; text: string; time: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon className="h-3 w-3" />
      </div>
      <span className="flex-1">{text}</span>
      <span className="text-muted-foreground">{time}</span>
    </div>
  );
}
