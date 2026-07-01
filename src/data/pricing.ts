// Tabela de preços oficial da Azify (extraída da Proposta Comercial V2)
// Usada pelo Gerador de Proposta para calcular estimativas.

export type DeploymentModel = "mobile" | "api";

export interface SetupItem {
  key: string;
  label: string;
  price: number;
}

export interface Tier { upTo: number; price?: number; fee?: number; pctCDI?: number }

const defaultSetupByModel: Record<DeploymentModel, SetupItem[]> = {
  mobile: [
    { key: "baas", label: "Banking as a Service (Setup)", price: 100_000 },
    { key: "liquidity", label: "Liquidity as a Service (Setup)", price: 15_000 },
    { key: "card", label: "Cartão pré-pago (Setup)", price: 20_000 },
  ],
  api: [
    { key: "baas", label: "Banking as a Service (Setup)", price: 60_000 },
    { key: "liquidity", label: "Liquidity as a Service (Setup)", price: 15_000 },
    { key: "card", label: "Cartão pré-pago (Setup)", price: 20_000 },
  ],
};

const defaultMonthlyMinimum = 25_000;

const defaultOptionalSetup = {
  tokenGoogle: { label: "Tokenização Google Pay", setup: 10_000, min: 1_500, perToken: 0.39 },
  tokenApple: { label: "Tokenização Apple Pay", setup: 10_000, min: 1_500, perToken: 0.39, perActiveQ: 0.7 },
  ds3: { label: "3DS", setup: 5_000, min: 1_000 },
  binExclusive: { label: "BIN Exclusivo (Cartão)", setup: 60_000, monthly: 7_000 },
  binShared: { label: "BIN Compartilhado (Cartão)", setup: 25_000, monthly: 3_000 },
};

const defaultPixTiers = [
  { upTo: 25_000, price: 0.25 },
  { upTo: 50_000, price: 0.24 },
  { upTo: 100_000, price: 0.23 },
  { upTo: 250_000, price: 0.22 },
  { upTo: 500_000, price: 0.21 },
  { upTo: Infinity, price: 0.2 },
];

const defaultCardActiveTiers = [
  { upTo: 25_000, price: 0.91 },
  { upTo: 50_000, price: 0.88 },
  { upTo: 100_000, price: 0.84 },
  { upTo: 250_000, price: 0.8 },
  { upTo: 500_000, price: 0.76 },
  { upTo: Infinity, price: 0.7 },
];

const defaultLiquidityTiers = [
  { upTo: 500_000, fee: 0.003 },
  { upTo: 1_000_000, fee: 0.0028 },
  { upTo: 3_000_000, fee: 0.0026 },
  { upTo: 5_000_000, fee: 0.0024 },
  { upTo: 10_000_000, fee: 0.0022 },
  { upTo: 15_000_000, fee: 0.002 },
  { upTo: Infinity, fee: 0.0018 },
];

const defaultFloatingTiers = [
  { upTo: 5_000_000, pctCDI: 0.5 },
  { upTo: 10_000_000, pctCDI: 0.55 },
  { upTo: 20_000_000, pctCDI: 0.6 },
  { upTo: 50_000_000, pctCDI: 0.65 },
  { upTo: Infinity, pctCDI: 0.7 },
];

export interface PricingConfig {
  setupByModel: Record<DeploymentModel, SetupItem[]>;
  monthlyMinimum: number;
  optionalSetup: typeof defaultOptionalSetup;
  pixTiers: typeof defaultPixTiers;
  cardActiveTiers: typeof defaultCardActiveTiers;
  liquidityTiers: typeof defaultLiquidityTiers;
  floatingTiers: typeof defaultFloatingTiers;
}

export const defaultPricing: PricingConfig = {
  setupByModel: defaultSetupByModel,
  monthlyMinimum: defaultMonthlyMinimum,
  optionalSetup: defaultOptionalSetup,
  pixTiers: defaultPixTiers,
  cardActiveTiers: defaultCardActiveTiers,
  liquidityTiers: defaultLiquidityTiers,
  floatingTiers: defaultFloatingTiers,
};

const STORAGE_KEY = "azify.pricing.overrides";

export function getPricing(): PricingConfig {
  if (typeof window === "undefined") return defaultPricing;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultPricing;
    const parsed = JSON.parse(raw) as Partial<PricingConfig>;
    return { ...defaultPricing, ...parsed };
  } catch {
    return defaultPricing;
  }
}

export function savePricing(cfg: PricingConfig) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
}

export function resetPricing() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

// Backwards-compatible named exports (used by ProposalGenerator)
export const setupByModel = defaultPricing.setupByModel;
export const monthlyMinimum = defaultPricing.monthlyMinimum;
export const optionalSetup = defaultPricing.optionalSetup;
export const pixTiers = defaultPricing.pixTiers;
export const cardActiveTiers = defaultPricing.cardActiveTiers;
export const liquidityTiers = defaultPricing.liquidityTiers;
export const floatingTiers = defaultPricing.floatingTiers;

export const CDI_MONTHLY = 0.009;
export const IR = 0.225;
export const USD_BRL = 5.2;

export function tierFor<T extends { upTo: number }>(value: number, tiers: T[]): T {
  return tiers.find((t) => value <= t.upTo) ?? tiers[tiers.length - 1];
}

export const KYC = { pf: 4.5, pj: 15 };
export const BOLETO = { liquidacao: 1.4, baixa: 0.42, devolucao: 1.96 };
