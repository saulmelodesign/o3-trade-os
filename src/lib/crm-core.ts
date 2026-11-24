// Regras puras do CRM — compartilhadas entre servidor, telas e testes.

export type Period = "all" | "7d" | "30d" | "90d";
export const PERIODS: { value: Period; label: string }[] = [
  { value: "all", label: "Todo o período" },
  { value: "7d", label: "Últimos 7 dias" },
  { value: "30d", label: "Últimos 30 dias" },
  { value: "90d", label: "Últimos 90 dias" },
];

export function periodSince(period: Period, now = new Date()): string | null {
  const days = { all: 0, "7d": 7, "30d": 30, "90d": 90 }[period];
  if (!days) return null;
  return new Date(now.getTime() - days * 86400000).toISOString();
}

export function normalizePhone(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  if (digits.length <= 11) return "55" + digits;
  return digits;
}

export function normalizeEmail(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null;
}

export type AddressFields = {
  recipient?: string | null;
  postal_code?: string | null;
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  district?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  instructions?: string | null;
};

export const REQUIRED_ADDRESS_FIELDS: (keyof AddressFields)[] = [
  "recipient", "postal_code", "street", "number", "district", "city", "state", "country",
];

export function missingAddressFields(a: AddressFields): (keyof AddressFields)[] {
  return REQUIRED_ADDRESS_FIELDS.filter((k) => !(a[k] ?? "").toString().trim());
}

export function isAddressComplete(a: AddressFields): boolean {
  return missingAddressFields(a).length === 0;
}

/** Status de reunião que conta como "agendada" no painel e na lista. */
export const ACTIVE_MEETING_STATUSES = ["agendada", "confirmada"] as const;

export function formatBRL(v: number | string | null | undefined): string {
  if (v === null || v === undefined || v === "" || !Number.isFinite(Number(v))) return "—";
  return Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

export const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  gestor: "Gestor",
  vendedor: "Vendedor",
  atendente: "Atendente",
};
