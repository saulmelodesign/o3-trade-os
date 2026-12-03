import { describe, expect, it } from "vitest";
import { dueFromForm, dueToForm, sortTasks, taskBucket } from "../tasks-core";

const now = new Date("2026-12-03T14:00:00Z"); // 11h em São Paulo

describe("taskBucket", () => {
  it("separa concluída, sem prazo, atrasada, hoje e próxima", () => {
    expect(taskBucket({ done: true, due_at: "2026-11-01T03:00:00Z" }, now)).toBe("concluidas");
    expect(taskBucket({ done: false, due_at: null }, now)).toBe("sem_prazo");
    expect(taskBucket({ done: false, due_at: "2026-12-02T03:00:00Z" }, now)).toBe("atrasadas");
    expect(taskBucket({ done: false, due_at: "2026-12-04T03:00:00Z" }, now)).toBe("proximas");
  });
  it("dia inteiro de hoje fica em Hoje; hora que já passou vira atrasada", () => {
    expect(taskBucket({ done: false, due_at: "2026-12-03T03:00:00Z" }, now)).toBe("hoje");
    expect(taskBucket({ done: false, due_at: "2026-12-03T12:00:00Z" }, now)).toBe("atrasadas");
    expect(taskBucket({ done: false, due_at: "2026-12-03T20:00:00Z" }, now)).toBe("hoje");
  });
  it("usa o fuso: 23h de ontem em SP ainda é ontem", () => {
    expect(taskBucket({ done: false, due_at: "2026-12-03T02:00:00Z" }, now)).toBe("atrasadas");
  });
});

describe("prazo no formulário", () => {
  it("converte ida e volta com e sem hora", () => {
    expect(dueFromForm("2026-12-10", "")).toBe("2026-12-10T03:00:00.000Z");
    expect(dueFromForm("2026-12-10", "15:30")).toBe("2026-12-10T18:30:00.000Z");
    expect(dueToForm("2026-12-10T03:00:00.000Z")).toEqual({ date: "2026-12-10", time: "" });
    expect(dueToForm("2026-12-10T18:30:00.000Z")).toEqual({ date: "2026-12-10", time: "15:30" });
    expect(dueFromForm("", "10:00")).toBeNull();
  });
  it("recusa data ou hora inválida", () => {
    expect(() => dueFromForm("10/12/2026", "")).toThrow();
    expect(() => dueFromForm("2026-12-10", "9h")).toThrow();
  });
});

describe("sortTasks", () => {
  it("abertas com prazo primeiro, depois sem prazo, concluídas no fim", () => {
    const r = sortTasks([
      { id: "c", due_at: null, created_at: "2026-12-01", done: false },
      { id: "d", due_at: "2026-12-01", created_at: "2026-12-01", done: true },
      { id: "b", due_at: "2026-12-05", created_at: "2026-12-01", done: false },
      { id: "a", due_at: "2026-12-04", created_at: "2026-12-01", done: false },
    ]);
    expect(r.map((x) => x.id)).toEqual(["a", "b", "c", "d"]);
  });
});
