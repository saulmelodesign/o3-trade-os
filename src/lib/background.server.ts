// Trabalho em segundo plano depois da resposta HTTP (ctx.waitUntil do Worker).
// Sem waitUntil (dev em Node) a promessa segue rodando no processo.
import { AsyncLocalStorage } from "node:async_hooks";

type Ctx = { waitUntil?: (p: Promise<unknown>) => void } | null;
export const requestCtx = new AsyncLocalStorage<Ctx>();

export function runInBackground(label: string, task: () => Promise<unknown>) {
  const p = task().catch((e) => console.error(`[bg] ${label}`, (e as Error).message));
  const ctx = requestCtx.getStore();
  if (ctx?.waitUntil) ctx.waitUntil(p);
  return p;
}
