import type { Json } from "@/integrations/supabase/types";
export type ProcessKind = "compliance" | "juridico" | "onboarding";
export type ProcessStage = {
  key: string;
  label: string;
  result?: "approved" | "rejected" | "completed" | "cancelled";
};
export type FieldType =
  | "text"
  | "textarea"
  | "number"
  | "money"
  | "date"
  | "email"
  | "select"
  | "multiselect"
  | "boolean"
  | "document";
export type ProcessField = {
  id: string;
  key: string;
  label: string;
  type: FieldType;
  options: string[];
  option_labels?: Record<string, string>;
  form_options?: string[];
  required_create: boolean;
  required_stages: string[];
  validation: {
    min?: number;
    max?: number;
    maxLength?: number;
    when?: { key: string; equals: string };
  };
  archived: boolean;
  position: number;
};
export type CaseRow = {
  id: string;
  definition_id: string;
  title: string;
  stage_key: string;
  status: string;
  company_id: string | null;
  contact_id: string | null;
  deal_id: string | null;
  owner_id: string | null;
  due_at: string | null;
  priority: string;
  values: Record<string, Json>;
  version: number;
  updated_at: string;
  created_at: string;
};
export const PROCESS_LABELS: Record<ProcessKind, string> = {
  compliance: "Compliance",
  juridico: "Jurídico",
  onboarding: "Onboarding",
};
export const FIELD_LABELS: Record<FieldType, string> = {
  text: "Texto curto",
  textarea: "Texto longo",
  number: "Número",
  money: "Moeda",
  date: "Data",
  email: "E-mail",
  select: "Seleção",
  multiselect: "Múltipla escolha",
  boolean: "Sim / Não",
  document: "Documento",
};
export const PROCESS_STAGES: Record<ProcessKind, ProcessStage[]> = {
  compliance: [
    { key: "analise_comercial", label: "Análise Comercial" },
    { key: "novo", label: "Novo" },
    { key: "analise", label: "Análise compliance" },
    { key: "pendencia", label: "Pendência comercial" },
    { key: "analise_final", label: "Análise final" },
    { key: "aprovado", label: "Aprovado", result: "approved" },
    { key: "negado", label: "Negado", result: "rejected" },
  ],
  juridico: [
    { key: "elaboracao", label: "Novo — Elaboração de contrato" },
    { key: "revisao", label: "Revisão de contrato" },
    { key: "apontamentos", label: "Apontamentos" },
    { key: "ajustes", label: "Ajustes finais — contrato" },
    { key: "assinatura", label: "Assinatura" },
    { key: "assinado", label: "Assinado", result: "completed" },
    { key: "desistencia", label: "Desistência", result: "cancelled" },
  ],
  onboarding: [
    { key: "kickoff", label: "Kickoff" },
    { key: "implantacao", label: "Acompanhamento de implantação" },
    { key: "homologacao", label: "Homologação" },
    { key: "setup", label: "Setup de produto" },
    { key: "viabilidade", label: "Viabilidade Técnica" },
    { key: "concluido", label: "Concluído", result: "completed" },
    { key: "stand_by", label: "Stand By" },
    { key: "churn", label: "Churn", result: "cancelled" },
  ],
};
export function fieldApplies(field: ProcessField, values: Record<string, unknown>) {
  const w = field.validation?.when;
  return !w || String(values[w.key] ?? "") === w.equals;
}
export function isEmpty(value: unknown) {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && !value.trim()) ||
    (Array.isArray(value) && value.length === 0)
  );
}
export function fieldError(field: ProcessField, value: unknown): string | null {
  if (isEmpty(value)) return null;
  const bad = (message: string) => `${field.label}: ${message}`;
  if (field.type === "number" || field.type === "money") {
    if (typeof value !== "number" || !Number.isFinite(value))
      return bad("informe um número válido");
    if (field.type === "money" && value < 0) return bad("valor não pode ser negativo");
    if (field.validation.min !== undefined && value < field.validation.min)
      return bad(`mínimo ${field.validation.min}`);
    if (field.validation.max !== undefined && value > field.validation.max)
      return bad(`máximo ${field.validation.max}`);
  } else if (field.type === "boolean") {
    if (typeof value !== "boolean") return bad("escolha Sim ou Não");
  } else if (field.type === "multiselect") {
    if (
      !Array.isArray(value) ||
      value.some((v) => typeof v !== "string" || !field.options.includes(v))
    )
      return bad("opção inválida");
  } else if (field.type === "document") return bad("anexe o documento pelo campo de upload");
  else {
    if (typeof value !== "string") return bad("valor inválido");
    if (value.length > (field.validation.maxLength ?? (field.type === "textarea" ? 10000 : 2000)))
      return bad("texto muito longo");
    if (field.type === "select" && !field.options.includes(value)) return bad("opção inválida");
    if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
      return bad("e-mail inválido");
    if (
      field.type === "date" &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        Number.isNaN(Date.parse(value + "T12:00:00Z")) ||
        new Date(value + "T12:00:00Z").toISOString().slice(0, 10) !== value)
    )
      return bad("data inválida");
  }
  return null;
}
export function missingRequirements(
  fields: ProcessField[],
  values: Record<string, unknown>,
  stage: string,
  documents: { field_id: string | null }[],
  tasks: { title: string; done: boolean; required_stages: string[] }[],
  creating = false,
) {
  const out: string[] = [];
  for (const f of fields.filter((f) => !f.archived && fieldApplies(f, values))) {
    if (
      (creating ? f.required_create : f.required_stages.includes(stage)) &&
      (f.type === "document" ? !documents.some((d) => d.field_id === f.id) : isEmpty(values[f.key]))
    )
      out.push(f.label);
    const err = fieldError(f, values[f.key]);
    if (err) out.push(err);
  }
  if (!creating)
    for (const t of tasks)
      if (!t.done && t.required_stages.includes(stage)) out.push(`Tarefa: ${t.title}`);
  return out;
}
export function numberOrNull(v: unknown): number | null {
  if (v === null || v === undefined || (typeof v === "string" && !v.trim())) return null;
  if (typeof v !== "number" && typeof v !== "string") throw new Error("Informe um número válido");
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0)
    throw new Error("Informe um valor válido, maior ou igual a zero");
  return n;
}
