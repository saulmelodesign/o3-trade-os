import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loader2, Sparkles, Instagram, Linkedin, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { generateStrategicReport, listStrategicReports, type StrategicReport } from "@/lib/strategic.functions";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";

export const Route = createFileRoute("/_app/analise-estrategica")({
  head: () => ({ meta: [{ title: "Análise Estratégica — IG & LinkedIn" }] }),
  component: AnalysisPage,
});

function AnalysisPage() {
  const genFn = useServerFn(generateStrategicReport);
  const listFn = useServerFn(listStrategicReports);
  const qc = useQueryClient();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState<StrategicReport | null>(null);

  const lq = useQuery({ queryKey: ["strategic-reports"], queryFn: () => listFn() });

  async function generate() {
    if (!url.trim()) return toast.error("Cole um link de perfil");
    setBusy(true);
    try {
      const r = await genFn({ data: { url: url.trim() } });
      if (r.ok) {
        setCurrent(r.report);
        toast.success("Análise pronta");
        await qc.invalidateQueries({ queryKey: ["strategic-reports"] });
      } else toast.error("Falha", { description: r.error });
    } catch (e) { toast.error("Erro", { description: e instanceof Error ? e.message : String(e) }); }
    finally { setBusy(false); }
  }

  const report = current ?? lq.data?.[0] ?? null;
  const radarData = report ? [
    { dim: "Volume", v: report.dimensions.volume },
    { dim: "Tendência", v: report.dimensions.trend },
    { dim: "Frequência", v: report.dimensions.frequency },
    { dim: "Big Idea", v: report.dimensions.bigIdea },
  ] : [];

  return (
    <>
      <AppHeader title="Análise Estratégica" subtitle="Inteligência. Em movimento. — Instagram & LinkedIn" />
      <main className="space-y-6 p-6">
        {/* Hero estilo Cami Lab */}
        <div className="rounded-xl border bg-card p-8">
          <h1 className="text-4xl font-bold tracking-tight">Sua marca, <span className="italic text-primary">decifrada</span>.</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Cole o link de um perfil de Instagram ou LinkedIn e receba um diagnóstico nas quatro dimensões: volume, tendência, frequência e big idea — com sugestões prontas de conteúdo.</p>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://instagram.com/seuperfil ou https://linkedin.com/in/seuperfil" className="max-w-xl" />
            <Button onClick={generate} disabled={busy} className="bg-[image:var(--gradient-primary)] text-primary-foreground hover:opacity-90">
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
              Analisar com IA
            </Button>
          </div>
        </div>

        {report && (
          <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
            {/* Score + Radar */}
            <Card>
              <CardHeader className="flex flex-row items-start justify-between space-y-0">
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">Inteligência competitiva</div>
                  <div className="mt-2 flex items-center gap-2 text-base font-semibold">
                    {report.platform === "instagram" ? <Instagram className="h-4 w-4" /> : <Linkedin className="h-4 w-4" />}
                    @{report.handle ?? "perfil"}
                  </div>
                  <a href={report.profile_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline">
                    Abrir <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="text-right">
                  <div className="text-5xl font-bold text-primary">{report.score.toFixed(1)}<span className="text-xl text-muted-foreground">/10</span></div>
                  <Badge variant="outline" className="mt-1">{report.score >= 7 ? "Forte" : report.score >= 5 ? "Médio" : "Crítico"}</Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-xs text-muted-foreground">As 4 dimensões</div>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData}>
                      <PolarGrid />
                      <PolarAngleAxis dataKey="dim" tick={{ fontSize: 11 }} />
                      <PolarRadiusAxis angle={30} domain={[0, 10]} tick={{ fontSize: 10 }} />
                      <Radar dataKey="v" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.4} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Leitura */}
            <Card>
              <CardHeader><CardTitle className="text-base">Leitura analítica</CardTitle></CardHeader>
              <CardContent>
                <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-line text-sm">{report.analysis_md}</div>
              </CardContent>
            </Card>

            {/* Sugestões */}
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="text-base">Sugestões de conteúdo</CardTitle></CardHeader>
              <CardContent>
                <div className="grid gap-3 sm:grid-cols-3">
                  {report.suggestions.map((s, i) => (
                    <div key={i} className="rounded-lg border bg-muted/30 p-3">
                      <div className="text-sm font-semibold">{s.title}</div>
                      <div className="mt-1 text-xs text-muted-foreground">{s.angle}</div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Histórico */}
        {(lq.data?.length ?? 0) > 0 && (
          <Card>
            <CardHeader><CardTitle className="text-sm">Análises recentes</CardTitle></CardHeader>
            <CardContent className="divide-y">
              {(lq.data ?? []).map((r) => (
                <button key={r.id} onClick={() => setCurrent(r)} className="flex w-full items-center justify-between py-2 text-left text-sm hover:bg-muted/40">
                  <div className="flex items-center gap-2">
                    {r.platform === "instagram" ? <Instagram className="h-3 w-3" /> : <Linkedin className="h-3 w-3" />}
                    <span>@{r.handle ?? r.profile_url}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{r.score.toFixed(1)}/10</span>
                    <span>{new Date(r.created_at).toLocaleDateString("pt-BR")}</span>
                  </div>
                </button>
              ))}
            </CardContent>
          </Card>
        )}
      </main>
    </>
  );
}
