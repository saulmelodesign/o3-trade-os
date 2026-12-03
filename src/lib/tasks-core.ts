// Regras puras das tarefas do CRM (página Tarefas e seções de tarefas em lead/oportunidade).
export type TaskBucket = "atrasadas" | "hoje" | "proximas" | "sem_prazo" | "concluidas";

export const TASK_BUCKETS: { key: TaskBucket; label: string }[] = [
  { key: "atrasadas", label: "Atrasadas" },
  { key: "hoje", label: "Hoje" },
  { key: "proximas", label: "Próximas" },
  { key: "sem_prazo", label: "Sem prazo" },
  { key: "concluidas", label: "Concluídas" },
];

/** Dia (AAAA-MM-DD) de um instante no fuso informado. */
export function dayIn(iso: string | Date, timeZone: string) {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/**
 * Em que grupo a tarefa aparece. Tarefa com hora marcada que já passou hoje conta como atrasada;
 * sem hora (meia-noite local) vale o dia inteiro.
 */
export function taskBucket(
  t: { done: boolean; due_at: string | null },
  now: Date,
  timeZone = "America/Sao_Paulo",
): TaskBucket {
  if (t.done) return "concluidas";
  if (!t.due_at) return "sem_prazo";
  const due = new Date(t.due_at);
  const today = dayIn(now, timeZone);
  const day = dayIn(due, timeZone);
  if (day < today) return "atrasadas";
  if (day > today) return "proximas";
  return hasTime(t.due_at, timeZone) && due.getTime() < now.getTime() ? "atrasadas" : "hoje";
}

/** true quando o prazo tem horário (não é meia-noite no fuso). */
export function hasTime(iso: string, timeZone = "America/Sao_Paulo") {
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  return hm !== "00:00";
}

/** Data e hora locais do formulário → ISO. Sem hora = meia-noite local (dia inteiro). */
export function dueFromForm(date: string, time: string, offset = "-03:00"): string | null {
  if (!date) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Data inválida");
  if (time && !/^\d{2}:\d{2}$/.test(time)) throw new Error("Hora inválida");
  const d = new Date(`${date}T${time || "00:00"}:00${offset}`);
  if (Number.isNaN(d.getTime())) throw new Error("Data inválida");
  return d.toISOString();
}

/** Valores do formulário a partir de um prazo salvo (inverso de dueFromForm). */
export function dueToForm(iso: string | null, timeZone = "America/Sao_Paulo") {
  if (!iso) return { date: "", time: "" };
  const time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  return { date: dayIn(iso, timeZone), time: time === "00:00" ? "" : time };
}

/** Ordem dentro de cada grupo: prazo mais próximo primeiro; concluídas e sem prazo pelas mais novas. */
export function sortTasks<T extends { due_at: string | null; created_at: string; done: boolean }>(rows: T[]) {
  return [...rows].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (!a.done && a.due_at && b.due_at) return a.due_at.localeCompare(b.due_at);
    if (!a.done && (a.due_at || b.due_at)) return a.due_at ? -1 : 1;
    return b.created_at.localeCompare(a.created_at);
  });
}

export function formatDue(iso: string, timeZone = "America/Sao_Paulo") {
  const d = new Date(iso);
  const date = d.toLocaleDateString("pt-BR", { timeZone, day: "2-digit", month: "2-digit", year: "numeric" });
  return hasTime(iso, timeZone) ? `${date} ${d.toLocaleTimeString("pt-BR", { timeZone, hour: "2-digit", minute: "2-digit" })}` : date;
}
