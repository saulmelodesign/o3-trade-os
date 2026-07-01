import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Printer,
  Copy,
  Send,
  FileSignature,
} from "lucide-react";
import { toast } from "sonner";
import {
  setupByModel,
  monthlyMinimum,
  pixTiers,
  cardActiveTiers,
  liquidityTiers,
  floatingTiers,
  CDI_MONTHLY,
  IR,
  USD_BRL,
  tierFor,
  optionalSetup,
  type DeploymentModel,
} from "@/data/pricing";

interface FormState {
  company: string;
  responsible: string;
  date: string;
  validityDays: number;
  model: DeploymentModel;
  services: {
    baas: boolean;
    liquidity: boolean;
    card: boolean;
    binExclusive: boolean;
    tokenApple: boolean;
    tokenGoogle: boolean;
    ds3: boolean;
  };
  volumes: {
    accountsActive: number;
    pixMonthly: number;
    cardsActive: number;
    liquidityUSD: number;
    floatingBRL: number;
  };
}

const initialForm = (): FormState => ({
  company: "FinTech Brasil",
  responsible: "Eduardo Bastos",
  date: new Date().toISOString().slice(0, 10),
  validityDays: 10,
  model: "mobile",
  services: {
    baas: true,
    liquidity: true,
    card: true,
    binExclusive: false,
    tokenApple: false,
    tokenGoogle: false,
    ds3: true,
  },
  volumes: {
    accountsActive: 5_000,
    pixMonthly: 60_000,
    cardsActive: 4_000,
    liquidityUSD: 800_000,
    floatingBRL: 4_000_000,
  },
});

const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const brlPrecise = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function ProposalGenerator({ orientation = "portrait" }: { orientation?: "portrait" | "landscape" } = {}) {
  const [form, setForm] = useState<FormState>(initialForm);

  const totals = useMemo(() => computeTotals(form), [form]);
  const isLandscape = orientation === "landscape";

  return (
    <div className={isLandscape ? "grid gap-6 lg:grid-cols-12" : "grid gap-6 lg:grid-cols-12"}>

      {/* FORM */}
      <Card className="border-border/60 lg:col-span-4 no-print">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <FileSignature className="h-4 w-4 text-primary" />
            Configurar proposta
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>Empresa cliente</Label>
            <Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Responsável</Label>
              <Input value={form.responsible} onChange={(e) => setForm({ ...form, responsible: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Data</Label>
              <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Validade (dias)</Label>
            <Input
              type="number"
              value={form.validityDays}
              onChange={(e) => setForm({ ...form, validityDays: Number(e.target.value) })}
            />
          </div>

          <div className="space-y-2">
            <Label>Modelo de implantação</Label>
            <Tabs
              value={form.model}
              onValueChange={(v) => setForm({ ...form, model: v as DeploymentModel })}
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="mobile">App Mobile</TabsTrigger>
                <TabsTrigger value="api">API</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="space-y-2">
            <Label>Serviços inclusos</Label>
            <div className="space-y-2 rounded-lg border border-border/60 p-3">
              {[
                ["baas", "Banking as a Service"],
                ["liquidity", "Liquidity as a Service"],
                ["card", "Cartão pré-pago"],
                ["binExclusive", "BIN exclusivo"],
                ["tokenApple", "Tokenização Apple Pay"],
                ["tokenGoogle", "Tokenização Google Pay"],
                ["ds3", "3DS"],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={form.services[key as keyof FormState["services"]]}
                    onCheckedChange={(c) =>
                      setForm({
                        ...form,
                        services: { ...form.services, [key]: !!c },
                      })
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">Volumes estimados</Label>
            <NumField
              label="Contas ativas/mês"
              value={form.volumes.accountsActive}
              onChange={(v) => setForm({ ...form, volumes: { ...form.volumes, accountsActive: v } })}
            />
            <NumField
              label="Transações PIX/mês"
              value={form.volumes.pixMonthly}
              onChange={(v) => setForm({ ...form, volumes: { ...form.volumes, pixMonthly: v } })}
            />
            <NumField
              label="Cartões ativos/mês"
              value={form.volumes.cardsActive}
              onChange={(v) => setForm({ ...form, volumes: { ...form.volumes, cardsActive: v } })}
            />
            <NumField
              label="Liquidity (USD/mês)"
              value={form.volumes.liquidityUSD}
              onChange={(v) => setForm({ ...form, volumes: { ...form.volumes, liquidityUSD: v } })}
            />
            <NumField
              label="Saldo médio Floating (BRL)"
              value={form.volumes.floatingBRL}
              onChange={(v) => setForm({ ...form, volumes: { ...form.volumes, floatingBRL: v } })}
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <Button
              className="flex-1 bg-[image:var(--gradient-primary)] text-primary-foreground hover:opacity-90"
              onClick={() => window.print()}
            >
              <Printer className="mr-2 h-4 w-4" /> Exportar PDF
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                toast.success("Link da proposta copiado");
              }}
            >
              <Copy className="mr-2 h-4 w-4" /> Copiar link
            </Button>
            <Button
              variant="outline"
              onClick={() => toast.success("Proposta enviada ao cliente (mock)")}
            >
              <Send className="mr-2 h-4 w-4" /> Enviar
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* PREVIEW */}
      <div className="lg:col-span-8">
        <ProposalDocument form={form} totals={totals} landscape={isLandscape} />
      </div>
    </div>
  );
}


function NumField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="grid grid-cols-2 items-center gap-2">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Input
        type="number"
        value={value}
        min={0}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

interface Totals {
  setupItems: { label: string; price: number }[];
  setupTotal: number;
  monthlyMin: number;
  variableMonthly: number;
  variableBreakdown: { label: string; value: number; detail?: string }[];
  floatingRevenue: number;
  estimatedMonthly: number;
  contractValue36m: number;
}

function computeTotals(form: FormState): Totals {
  const setupItems: { label: string; price: number }[] = [];
  const baseSetup = setupByModel[form.model];
  baseSetup.forEach((it) => {
    if (form.services[it.key as "baas" | "liquidity" | "card"]) {
      setupItems.push({ label: it.label, price: it.price });
    }
  });
  if (form.services.binExclusive)
    setupItems.push({ label: optionalSetup.binExclusive.label + " (Setup)", price: optionalSetup.binExclusive.setup });
  if (form.services.tokenApple)
    setupItems.push({ label: optionalSetup.tokenApple.label + " (Setup)", price: optionalSetup.tokenApple.setup });
  if (form.services.tokenGoogle)
    setupItems.push({ label: optionalSetup.tokenGoogle.label + " (Setup)", price: optionalSetup.tokenGoogle.setup });
  if (form.services.ds3) setupItems.push({ label: optionalSetup.ds3.label + " (Setup)", price: optionalSetup.ds3.setup });

  const setupTotal = setupItems.reduce((s, i) => s + i.price, 0);

  // Variable monthly
  const breakdown: Totals["variableBreakdown"] = [];

  if (form.services.baas) {
    const accCost = form.volumes.accountsActive * 0.8;
    breakdown.push({
      label: "Contas ativas",
      value: accCost,
      detail: `${form.volumes.accountsActive.toLocaleString("pt-BR")} × R$ 0,80`,
    });
    const pixTier = tierFor(form.volumes.pixMonthly, pixTiers);
    const pixCost = form.volumes.pixMonthly * pixTier.price;
    breakdown.push({
      label: "PIX (cash-in + cash-out)",
      value: pixCost,
      detail: `${form.volumes.pixMonthly.toLocaleString("pt-BR")} × ${brlPrecise(pixTier.price)}`,
    });
  }

  if (form.services.card) {
    const cTier = tierFor(form.volumes.cardsActive, cardActiveTiers);
    const cCost = form.volumes.cardsActive * cTier.price;
    breakdown.push({
      label: "Cartões ativos",
      value: cCost,
      detail: `${form.volumes.cardsActive.toLocaleString("pt-BR")} × ${brlPrecise(cTier.price)}`,
    });
  }

  if (form.services.liquidity) {
    const lTier = tierFor(form.volumes.liquidityUSD, liquidityTiers);
    const lCostUSD = form.volumes.liquidityUSD * lTier.fee;
    breakdown.push({
      label: "Liquidity (Fiat→Crypto)",
      value: lCostUSD * USD_BRL,
      detail: `USD ${form.volumes.liquidityUSD.toLocaleString("pt-BR")} × ${(lTier.fee * 100).toFixed(2)}%`,
    });
  }

  if (form.services.binExclusive) {
    breakdown.push({ label: "Mensalidade BIN exclusivo", value: optionalSetup.binExclusive.monthly });
  }

  const variableMonthly = breakdown.reduce((s, b) => s + b.value, 0);

  // Floating revenue (cliente recebe — não soma no custo)
  const fTier = tierFor(form.volumes.floatingBRL, floatingTiers);
  const floatingRevenue = form.volumes.floatingBRL * CDI_MONTHLY * fTier.pctCDI * (1 - IR);

  const estimatedMonthly = Math.max(monthlyMinimum, variableMonthly);
  const contractValue36m = setupTotal + estimatedMonthly * 36;

  return {
    setupItems,
    setupTotal,
    monthlyMin: monthlyMinimum,
    variableMonthly,
    variableBreakdown: breakdown,
    floatingRevenue,
    estimatedMonthly,
    contractValue36m,
  };
}

function ProposalDocument({ form, totals, landscape }: { form: FormState; totals: Totals; landscape?: boolean }) {
  return (
    <article className={`print-area mx-auto ${landscape ? "max-w-[1180px] print-landscape" : "max-w-[820px]"} rounded-2xl border border-border/60 bg-card p-10 shadow-[var(--shadow-md)]`}>

      {/* Cover */}
      <header className="flex items-start justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">azify · powered by azimut</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">Proposta Técnica & Comercial</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Soluções de software em modelo SaaS para <span className="font-semibold text-foreground">{form.company}</span>.
          </p>
        </div>
        <Badge className="bg-primary text-primary-foreground">v1.0</Badge>
      </header>

      <section className="mt-6 grid grid-cols-2 gap-4 text-sm">
        <Meta k="Responsável" v={form.responsible} />
        <Meta k="Data" v={new Date(form.date).toLocaleDateString("pt-BR")} />
        <Meta k="Validade" v={`${form.validityDays} dias`} />
        <Meta k="Modelo" v={form.model === "mobile" ? "App Mobile White Label" : "Integração via API"} />
      </section>

      <Section title="1. Escopo">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Esta proposta apresenta as condições para implantação e sustentação das soluções Azify
          contratadas pela {form.company}: {Object.entries(form.services).filter(([, v]) => v).map(([k]) => SERVICE_LABEL[k]).join(", ")}.
          Período de contrato: 3 anos.
        </p>
      </Section>

      <Section title="2. Setup (Pagamento único)">
        <PriceTable
          rows={totals.setupItems.map((s) => ({ label: s.label, value: brl(s.price) }))}
          total={brl(totals.setupTotal)}
          totalLabel="Total de Setup"
        />
        <p className="mt-2 text-xs text-muted-foreground">
          Prazo de entrega: 90–120 dias. Faturado em até 10 dias após assinatura.
        </p>
      </Section>

      <Section title="3. Mensalidade & Franquia mínima">
        <PriceTable
          rows={[
            { label: "Sustentação, manutenção e evolução", value: brl(monthlyMinimum) + "/mês" },
            { label: "Franquia mínima (convertida no consumo)", value: brl(monthlyMinimum) + "/mês" },
          ]}
        />
      </Section>

      <Section title="4. Estimativa de consumo variável">
        <PriceTable
          rows={totals.variableBreakdown.map((b) => ({
            label: b.label + (b.detail ? ` — ${b.detail}` : ""),
            value: brl(b.value) + "/mês",
          }))}
          total={brl(totals.variableMonthly) + "/mês"}
          totalLabel="Consumo variável estimado"
        />
        <p className="mt-2 text-xs text-muted-foreground">
          Valores referenciais baseados nas tabelas oficiais Azify (BaaS, Cartão, Liquidity).
          A cobrança efetiva considera a franquia mínima quando o consumo for inferior.
        </p>
      </Section>

      <Section title="5. Floating (remuneração do cliente)">
        <div className="rounded-lg border border-border/60 bg-secondary/30 p-4 text-sm">
          <div className="flex items-baseline justify-between">
            <span>Saldo médio mensal informado</span>
            <strong>{brl(form.volumes.floatingBRL)}</strong>
          </div>
          <div className="mt-1 flex items-baseline justify-between text-success">
            <span>Remuneração líquida estimada (após IR)</span>
            <strong>{brl(totals.floatingRevenue)}/mês</strong>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Faixa atual: {((tierFor(form.volumes.floatingBRL, floatingTiers).pctCDI) * 100).toFixed(0)}% do CDI.
            CDI estimado: {(CDI_MONTHLY * 100).toFixed(2)}% a.m. IR: {(IR * 100).toFixed(2)}%.
          </p>
        </div>
      </Section>

      <Section title="6. Resumo financeiro">
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Setup total" value={brl(totals.setupTotal)} />
          <Stat label="Mensalidade estimada" value={brl(totals.estimatedMonthly)} accent />
          <Stat label="Valor do contrato (36m)" value={brl(totals.contractValue36m)} />
        </div>
      </Section>

      <footer className="mt-10 border-t border-border pt-6 text-xs text-muted-foreground">
        <p>
          Documento confidencial. As informações são destinadas exclusivamente à avaliação técnica e comercial
          da solução pela {form.company}.
        </p>
        <p className="mt-1">
          azify — powered by azimut · Instituição de Pagamento BACEN 562.
        </p>
      </footer>
    </article>
  );
}

const SERVICE_LABEL: Record<string, string> = {
  baas: "Banking as a Service",
  liquidity: "Liquidity",
  card: "Cartão pré-pago",
  binExclusive: "BIN exclusivo",
  tokenApple: "Tokenização Apple Pay",
  tokenGoogle: "Tokenização Google Pay",
  ds3: "3DS",
};

function Meta({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg border border-border/60 p-3">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{k}</p>
      <p className="text-sm font-medium">{v}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-base font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function PriceTable({
  rows,
  total,
  totalLabel,
}: {
  rows: { label: string; value: string }[];
  total?: string;
  totalLabel?: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table className="w-full text-sm">
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-border last:border-0">
              <td className="px-4 py-2.5 text-foreground/80">{r.label}</td>
              <td className="px-4 py-2.5 text-right font-medium">{r.value}</td>
            </tr>
          ))}
          {total ? (
            <tr className="bg-secondary/50">
              <td className="px-4 py-2.5 font-semibold">{totalLabel ?? "Total"}</td>
              <td className="px-4 py-2.5 text-right font-bold text-primary">{total}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div
      className={
        "rounded-xl border p-4 " +
        (accent ? "border-primary/30 bg-[image:var(--gradient-primary)] text-primary-foreground" : "border-border/60 bg-secondary/30")
      }
    >
      <p className={"text-[11px] uppercase tracking-wide " + (accent ? "text-primary-foreground/80" : "text-muted-foreground")}>
        {label}
      </p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
    </div>
  );
}
