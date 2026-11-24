import { describe, it, expect } from "vitest";
import { readReportPages } from "../report-pagination";
describe("paginação dos relatórios", () => {
  it("lê mais de mil negócios sem perder nem duplicar registros", async () => {
    const source = Array.from({ length: 1253 }, (_, id) => ({ id }));
    const calls: number[] = [];
    const rows = await readReportPages(async (offset, size) => {
      calls.push(offset);
      return { rows: source.slice(offset, offset + size) };
    });
    expect(rows).toEqual(source);
    expect(calls).toEqual([0, 500, 1000]);
  });
  it("não mostra soma parcial como completa quando uma página falha", async () => {
    await expect(
      readReportPages(async (offset) =>
        offset ? { rows: [], error: "Falha ao consultar" } : { rows: Array(500).fill(0) },
      ),
    ).rejects.toThrow("Falha ao consultar");
  });
  it("base vazia não inventa linhas", async () =>
    expect(await readReportPages(async () => ({ rows: [] }))).toEqual([]));
  it("limite explícito falha em vez de truncar totais silenciosamente", async () => {
    await expect(
      readReportPages(async () => ({ rows: Array(500).fill(0) }), 500, 1000),
    ).rejects.toThrow("agregação");
  });
});
