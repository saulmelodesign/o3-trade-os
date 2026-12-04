import { describe, expect, it } from "vitest";
import { autoMap, ownerName, splitIds, stageFromHeader, stageHistory } from "../hubspot-import-core";

describe("autoMap", () => {
  const fields = [
    { id: "f1", label: "Produtos de Interesse", source_label: "Produto de interesse", archived: false },
    { id: "f2", label: "Objeções", source_label: "Objeções", archived: false },
  ];
  const stages = [{ id: "s1", name: "Compliance", pipeline: "Azify - Pipeline de vendas" }, { id: "s2", name: "Contrato", pipeline: "Azify - Pipeline de vendas" }, { id: "p1", name: "Reunião agendada", pipeline: "Parceiros Azify" }, { id: "c1", name: "Reunião agendada", pipeline: "Comercial" }];
  it("casa colunas do HubSpot com campos nativos, propriedades, pipeline e datas de etapa", () => {
    const m = autoMap("deal", ["ID do registro", "Nome do negócio", "Produto de interesse", "objecoes", "Pipeline", 'Date entered "Compliance (Azify - Pipeline de vendas)"', 'Date entered "Contrato  (Azify - Pipeline de vendas)"', "CAC Money 2020"], fields, stages);
    expect(m["ID do registro"]).toBe("native:hubspot_id");
    expect(m["Nome do negócio"]).toBe("native:title");
    expect(m["Produto de interesse"]).toBe("prop:f1");
    expect(m["objecoes"]).toBe("prop:f2");
    expect(m["Pipeline"]).toBe("pipeline");
    expect(m['Date entered "Compliance (Azify - Pipeline de vendas)"']).toBe("stage:s1");
    expect(m['Date entered "Contrato  (Azify - Pipeline de vendas)"']).toBe("stage:s2");
    expect(m["CAC Money 2020"]).toBeUndefined();
    expect(autoMap("deal", ['Date entered "Reunião agendada (Parceiros Azify)"'], [], stages)['Date entered "Reunião agendada (Parceiros Azify)"']).toBe("stage:p1");
  });
  it("não usa o mesmo destino duas vezes", () => {
    const m = autoMap("contact", ["Número de telefone", "Número de telefone"], [], []);
    expect(Object.values(m)).toEqual(["native:phone"]);
  });
});

describe("apoio", () => {
  it("lê etapa do cabeçalho, IDs e proprietário", () => {
    expect(stageFromHeader('Date entered "Lost (Azify - Pipeline de vendas)"')).toBe("Lost");
    expect(stageFromHeader("Nome")).toBeNull();
    expect(splitIds("255523985304;255523737404 ")).toEqual(["255523985304", "255523737404"]);
    expect(ownerName("Vanessa Gelhorn (Deactivated User)")).toBe("Vanessa Gelhorn");
  });
  it("monta histórico em ordem e termina na etapa atual", () => {
    const h = stageHistory([{ stageId: "a", at: "2026-01-01" }, { stageId: "c", at: "2026-03-01" }, { stageId: "b", at: "2026-02-01" }], "c", "2026-01-01");
    expect(h).toEqual([{ to: "a", from: null, at: "2026-01-01" }, { to: "b", from: "a", at: "2026-02-01" }, { to: "c", from: "b", at: "2026-03-01" }]);
    expect(stageHistory([], "x", "2026-05-05")).toEqual([{ to: "x", from: null, at: "2026-05-05" }]);
    expect(stageHistory([{ stageId: "lost", at: "2026-02-01" }, { stageId: "a", at: "2026-03-01" }], "lost", "2026-01-01").at(-1)?.to).toBe("lost");
  });
});
