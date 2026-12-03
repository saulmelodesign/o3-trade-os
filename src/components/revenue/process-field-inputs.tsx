import type { Json } from "@/integrations/supabase/types";
import { Input } from "@/components/ui/input";
import { fieldApplies, type ProcessField } from "@/lib/process-core";

type Values = Record<string, Json>;
const selectClass = "h-9 w-full rounded-lg border bg-background px-2 text-sm";

/** Inputs dos campos de um processo (Operações): criação de caso, edição e modal de mudança de etapa. */
export function FieldInputs({
  fields,
  values,
  onChange,
  stage,
  creating = false,
  disabled = false,
}: {
  fields: ProcessField[];
  values: Values;
  onChange: (v: Values) => void;
  stage: string;
  creating?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {fields
        .filter((f) => !f.archived && f.type !== "document" && fieldApplies(f, values))
        .map((f) => {
          const required = creating ? f.required_create : f.required_stages.includes(stage);
          const value = values[f.key];
          const set = (v: Json) =>
            onChange({ ...values, [f.key]: v });
          return (
            <label
              key={f.id}
              className={
                f.type === "textarea" ? "grid gap-1 text-sm md:col-span-2" : "grid gap-1 text-sm"
              }
            >
              <span className="font-medium">
                {f.label}
                {required && <span className="ml-1 text-destructive">*</span>}
              </span>
              {f.type === "boolean" ? (
                <select
                  disabled={disabled}
                  required={creating && required}
                  className={selectClass}
                  value={typeof value === "boolean" ? String(value) : ""}
                  onChange={(e) => set(e.target.value === "" ? null : e.target.value === "true")}
                >
                  <option value="">Escolher…</option>
                  <option value="true">Sim</option>
                  <option value="false">Não</option>
                </select>
              ) : f.type === "select" || f.type === "multiselect" ? (
                <select
                  disabled={disabled}
                  required={creating && required}
                  multiple={f.type === "multiselect"}
                  className={
                    f.type === "multiselect"
                      ? "min-h-24 rounded-lg border bg-background p-2 text-sm"
                      : selectClass
                  }
                  value={
                    f.type === "multiselect"
                      ? Array.isArray(value)
                        ? (value as string[])
                        : []
                      : String(value ?? "")
                  }
                  onChange={(e) =>
                    set(
                      f.type === "multiselect"
                        ? Array.from(e.target.selectedOptions, (o) => o.value)
                        : e.target.value,
                    )
                  }
                >
                  {f.type === "select" && <option value="">Escolher…</option>}
                  {f.options.map((o) => (
                    <option key={o} value={o} disabled={!(f.form_options ?? f.options).includes(o) && !(Array.isArray(value) ? value.includes(o) : value === o)}>{f.option_labels?.[o] ?? o}</option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea
                  disabled={disabled}
                  required={creating && required}
                  maxLength={f.validation.maxLength ?? 10000}
                  className="min-h-24 rounded-lg border bg-background p-2"
                  value={String(value ?? "")}
                  onChange={(e) => set(e.target.value)}
                />
              ) : (
                <Input
                  disabled={disabled}
                  required={creating && required}
                  type={
                    f.type === "number" || f.type === "money"
                      ? "number"
                      : f.type === "date"
                        ? "date"
                        : f.type === "email"
                          ? "email"
                          : "text"
                  }
                  step={f.type === "money" ? "0.01" : f.type === "number" ? "any" : undefined}
                  min={f.type === "money" ? Math.max(0, f.validation.min ?? 0) : f.validation.min}
                  max={f.validation.max}
                  maxLength={f.validation.maxLength ?? 2000}
                  value={String(value ?? "")}
                  onChange={(e) =>
                    set(
                      f.type === "number" || f.type === "money"
                        ? e.target.value === ""
                          ? null
                          : Number(e.target.value)
                        : e.target.value,
                    )
                  }
                />
              )}
              <span className="text-[11px] text-muted-foreground">
                {required
                  ? creating
                    ? "Obrigatório para criar"
                    : "Obrigatório ao entrar nesta etapa"
                  : "Opcional"}
              </span>
            </label>
          );
        })}
    </div>
  );
}
