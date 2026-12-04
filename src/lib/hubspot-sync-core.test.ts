import { describe, expect, it } from "vitest";
import {
  ASSOC_COL,
  buildSyncMapping,
  dueForRound,
  EMPTY_STATE,
  formatValue,
  nextPhase,
  readState,
  spDateTime,
  toSyncRow,
  type HsProperty,
} from "./hubspot-sync-core";

const fields = [
  {
    id: "f-sob",
    label: "Sobrenome",
    source_label: "Sobrenome",
    archived: false,
    internal_name: "sobrenome",
  },
  {
    id: "f-comp",
    label: "Empresa (IDs)",
    source_label: "Associated Company IDs (Primary)",
    archived: false,
    internal_name: "hs_associated_company_ids_primary",
  },
  {
    id: "f-orig",
    label: "Origem do lead",
    source_label: "Origem do lead",
    archived: false,
    internal_name: "origem_do_lead",
  },
  {
    id: "f-dc",
    label: "Contatos",
    source_label: "Associated Contact IDs",
    archived: false,
    internal_name: "hs_associated_contact_ids",
  },
  {
    id: "f-dco",
    label: "Empresa",
    source_label: "Associated Company IDs (Primary)",
    archived: false,
    internal_name: "hs_associated_company_id_primary",
  },
  {
    id: "f-oq",
    label: "Oportunidade qualificada?",
    source_label: "Oportunidade qualificada?",
    archived: false,
    internal_name: "oportunidade_qualificada",
  },
];

describe("hubspot-sync-core", () => {
  it("mapeia propriedades padrão pelo nome e as demais pelo rótulo", () => {
    const props: HsProperty[] = [
      { name: "firstname", label: "First Name", type: "string" },
      { name: "lastname", label: "Last Name", type: "string" },
      { name: "email", label: "Email", type: "string" },
      { name: "origem_do_lead", label: "Origem do lead", type: "enumeration" },
      { name: "random", label: "Sem par", type: "string" },
    ];
    const { mapping, request } = buildSyncMapping("contact", props, fields, [], []);
    expect(mapping.firstname).toBe("native:name");
    expect(mapping.lastname).toBe("prop:f-sob");
    expect(mapping.associatedcompanyid).toBe("prop:f-comp");
    expect(mapping.origem_do_lead).toBe("prop:f-orig");
    expect(mapping.random).toBeUndefined();
    expect(request).toContain("email");
  });

  it("liga as datas de entrada às etapas do mesmo pipeline e as associações do negócio", () => {
    const props: HsProperty[] = [
      { name: "dealname", label: "Deal Name", type: "string" },
      { name: "hs_v2_date_entered_closedwon", label: "Date entered", type: "datetime" },
      { name: "oportunidade_qualificada", label: "Oportunidade qualificada?", type: "enumeration" },
    ];
    const stages = [
      { id: "s1", name: "Proposta enviada", pipeline: "Azify - Pipeline de vendas" },
      { id: "s2", name: "Proposta enviada", pipeline: "Outro" },
    ];
    const { mapping, request } = buildSyncMapping("deal", props, fields, stages, [
      { id: "closedwon", label: "Proposta enviada", pipeline: "Azify - Pipeline de vendas" },
    ]);
    expect(mapping.hs_v2_date_entered_closedwon).toBe("stage:s1");
    expect(mapping[ASSOC_COL.dealContacts]).toBe("prop:f-dc");
    expect(mapping[ASSOC_COL.dealCompany]).toBe("prop:f-dco");
    expect(mapping.oportunidade_qualificada).toBe("prop:f-oq");
    expect(request).not.toContain(ASSOC_COL.dealContacts);
  });

  it("usa o nome interno de um campo comercial mesmo quando o rótulo mudou", () => {
    const result = buildSyncMapping("deal", [
      { name: "objecoes", label: "Objeções relatadas", type: "string" },
      { name: "hs_unmapped_metric", label: "Métrica interna", type: "number" },
    ], [...fields, { id: "f-obj", label: "Objeções", source_label: "Objeções", internal_name: "objecoes", archived: false }], [], []);
    expect(result.mapping.objecoes).toBe("prop:f-obj");
    expect(result.mapping.hs_unmapped_metric).toBeUndefined();
  });

  it("converte valores da API para o texto do importador", () => {
    expect(spDateTime("2026-03-04T15:20:00.000Z")).toBe("2026-03-04 12:20:00");
    expect(formatValue({ name: "x", label: "x", type: "datetime" }, "2026-03-04T02:00:00Z")).toBe(
      "2026-03-03 23:00:00",
    );
    expect(formatValue({ name: "x", label: "x", type: "date" }, "2026-03-04")).toBe("2026-03-04");
    expect(formatValue({ name: "x", label: "x", type: "number" }, "1500.5")).toBe("1500,5");
    expect(formatValue({ name: "x", label: "x", type: "number" }, "2.125")).toBe("2,125");
    expect(
      formatValue(
        {
          name: "x",
          label: "x",
          type: "enumeration",
          options: [
            { value: "a", label: "Alfa" },
            { value: "b", label: "Beta" },
          ],
        },
        "a;b",
      ),
    ).toBe("Alfa;Beta");
  });

  it("monta a linha com proprietário, etapa, pipeline e associações", () => {
    const row = toSyncRow(
      "deal",
      {
        id: "99",
        properties: {
          dealname: "X",
          hubspot_owner_id: "7",
          dealstage: "closedwon",
          pipeline: "default",
          amount: "10.5",
          empty: "",
        },
      },
      new Map([["amount", { name: "amount", label: "Amount", type: "number" }]]),
      {
        owners: new Map([["7", "Ana Souza"]]),
        hsStages: [{ id: "closedwon", label: "Proposta enviada", pipeline: "Vendas" }],
        pipelines: new Map([["default", "Vendas"]]),
        assoc: { contacts: ["1", "2"], company: "3" },
      },
    );
    expect(row).toMatchObject({
      hs_object_id: "99",
      hubspot_owner_id: "Ana Souza",
      dealstage: "Proposta enviada",
      pipeline: "Vendas",
      amount: "10,5",
      [ASSOC_COL.dealContacts]: "1;2",
      [ASSOC_COL.dealCompany]: "3",
    });
    expect(row.empty).toBeUndefined();
  });

  it("controla as fases e o intervalo entre voltas", () => {
    expect(nextPhase("idle")).toBe("company");
    expect(nextPhase("company")).toBe("contact");
    expect(nextPhase("deal")).toBe("idle");
    const now = new Date("2026-12-04T12:00:00Z");
    expect(dueForRound({ ...EMPTY_STATE, enabled: true }, now)).toBe(true);
    expect(
      dueForRound({ ...EMPTY_STATE, enabled: true, lastFullAt: "2026-12-04T11:50:00Z" }, now),
    ).toBe(false);
    expect(
      dueForRound({ ...EMPTY_STATE, enabled: true, lastFullAt: "2026-12-04T11:40:00Z" }, now),
    ).toBe(true);
    expect(readState({ hubspotSync: { enabled: true } }).phase).toBe("idle");
  });
});
