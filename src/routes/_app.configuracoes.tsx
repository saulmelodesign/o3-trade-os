import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Save, RotateCcw, FileText } from "lucide-react";
import { toast } from "sonner";
import {
  getPricing,
  savePricing,
  resetPricing,
  defaultPricing,
  type PricingConfig,
  type DeploymentModel,
} from "@/data/pricing";
import { proposalTemplate } from "@/data/proposal-template";

export const Route = createFileRoute("/_app/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações — Azify" },
      { name: "description", content: "Configurações do gestor: proposta comercial completa e tabela de preços editável." },
    ],
  }),
  component: ConfigPage,
});

function ConfigPage() {
  const [cfg, setCfg] = useState<PricingConfig>(() => getPricing());

  const save = () => {
    savePricing(cfg);
    toast.success("Tabela de preços salva — refletida no gerador de proposta");
  };
  const reset = () => {
    resetPricing();
    setCfg(structuredClone(defaultPricing));
    toast.success("Tabela restaurada ao padrão Azify");
  };

  return (
    <>
      <AppHeader title="Configurações" subtitle="Proposta comercial completa e tabela de preços" />
      <main className="flex-1 space-y-6 p-4 md:p-6">
        <Tabs defaultValue="precos">
          <TabsList>
            <TabsTrigger value="precos">Tabela de Preços</TabsTrigger>
            <TabsTrigger value="proposta">Proposta Comercial Completa</TabsTrigger>
          </TabsList>

          <TabsContent value="precos" className="mt-6 space-y-5">
            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" onClick={reset}>
                <RotateCcw className="mr-2 h-4 w-4" /> Restaurar padrão
              </Button>
              <Button
                className="bg-[image:var(--gradient-primary)] text-primary-foreground hover:opacity-90"
                onClick={save}
              >
                <Save className="mr-2 h-4 w-4" /> Salvar
              </Button>
            </div>

            <Card className="border-border/60">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Setup por modelo</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-6 md:grid-cols-2">
                {(["mobile", "api"] as DeploymentModel[]).map((m) => (
                  <div key={m}>
                    <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                      {m === "mobile" ? "App Mobile" : "API"}
                    </p>
                    <div className="space-y-2">
                      {cfg.setupByModel[m].map((it, idx) => (
                        <div key={it.key} className="grid grid-cols-[1fr_140px] items-center gap-3">
                          <span className="text-sm">{it.label}</span>
                          <Input
                            type="number"
                            value={it.price}
                            onChange={(e) => {
                              const next = structuredClone(cfg);
                              next.setupByModel[m][idx].price = Number(e.target.value);
                              setCfg(next);
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Mensalidade & Franquia mínima</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-[1fr_180px] items-center gap-3">
                <span className="text-sm">Mensalidade / franquia mínima (R$)</span>
                <Input
                  type="number"
                  value={cfg.monthlyMinimum}
                  onChange={(e) => setCfg({ ...cfg, monthlyMinimum: Number(e.target.value) })}
                />
              </CardContent>
            </Card>

            <TiersCard
              title="PIX (preço por transação)"
              tiers={cfg.pixTiers}
              field="price"
              suffix="R$"
              onChange={(next) => setCfg({ ...cfg, pixTiers: next })}
            />
            <TiersCard
              title="Cartão Ativo (preço por cartão/mês)"
              tiers={cfg.cardActiveTiers}
              field="price"
              suffix="R$"
              onChange={(next) => setCfg({ ...cfg, cardActiveTiers: next })}
            />
            <TiersCard
              title="Liquidity (fee % sobre USD)"
              tiers={cfg.liquidityTiers}
              field="fee"
              suffix="× 100 = %"
              onChange={(next) => setCfg({ ...cfg, liquidityTiers: next })}
            />
            <TiersCard
              title="Floating (% do CDI)"
              tiers={cfg.floatingTiers}
              field="pctCDI"
              suffix="× 100 = %"
              onChange={(next) => setCfg({ ...cfg, floatingTiers: next })}
            />
          </TabsContent>

          <TabsContent value="proposta" className="mt-6">
            <Card className="border-border/60">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <FileText className="h-4 w-4 text-primary" />
                      {proposalTemplate.title}
                    </CardTitle>
                    <p className="mt-1 text-sm text-muted-foreground">{proposalTemplate.subtitle}</p>
                  </div>
                  <Badge variant="outline">Modelo Master</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {proposalTemplate.sections.map((s) => (
                  <section key={s.title}>
                    <h3 className="mb-1 text-sm font-semibold">{s.title}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                  </section>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </>
  );
}

function TiersCard<T extends { upTo: number; price?: number; fee?: number; pctCDI?: number }>({
  title,
  tiers,
  field,
  suffix,
  onChange,
}: {
  title: string;
  tiers: T[];
  field: "price" | "fee" | "pctCDI";
  suffix: string;
  onChange: (next: T[]) => void;
}) {
  return (
    <Card className="border-border/60">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-hidden rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">Até</th>
                <th className="px-3 py-2 text-left">Valor ({suffix})</th>
              </tr>
            </thead>
            <tbody>
              {tiers.map((t, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="px-3 py-2">
                    <Input
                      type="number"
                      value={Number.isFinite(t.upTo) ? t.upTo : 999_999_999}
                      onChange={(e) => {
                        const next = [...tiers];
                        next[i] = { ...next[i], upTo: Number(e.target.value) };
                        onChange(next);
                      }}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <Input
                      type="number"
                      step="0.0001"
                      value={(t[field] as number) ?? 0}
                      onChange={(e) => {
                        const next = [...tiers];
                        next[i] = { ...next[i], [field]: Number(e.target.value) } as T;
                        onChange(next);
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
