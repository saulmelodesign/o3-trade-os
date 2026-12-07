import { describe, expect, it } from "vitest";
import {
  AI_KEYS, DEFAULT_LISTS, MANUAL_KEYS, cellDate, cleanForumSettings, cleanReport, criticalityBand, criticalityScore, forumDue, forumStats,
  matchPartner, mergeOccurrenceType, nextCodes, occurrenceFromSheet, partnerFromGroupName, partnerPrefix, sanitizeAiOccurrence,
} from "../forum-core";

describe("forum-core", () => {
  it("mescla tipo e paralisação; incidente sem paralisação vai para revisão", () => {
    expect(mergeOccurrenceType("Incidente", "Parcial")).toEqual({ type: "Incidente Parcial", needsReview: false });
    expect(mergeOccurrenceType("Incidente", "Total")).toEqual({ type: "Incidente Total", needsReview: false });
    expect(mergeOccurrenceType("Incidente", null)).toEqual({ type: null, needsReview: true });
    expect(mergeOccurrenceType("Dúvida / Orientação", "N/A")).toEqual({ type: "Dúvida / Orientação", needsReview: false });
    expect(DEFAULT_LISTS.occurrenceTypes).toContain("Incidente Total");
    expect(DEFAULT_LISTS.occurrenceTypes).not.toContain("Incidente");
  });

  it("campos verdes são só manuais e a Gabi não os recebe", () => {
    expect(MANUAL_KEYS).toEqual(expect.arrayContaining(["environment", "area", "theme_status", "human_validation", "relevant_theme", "validation_note"]));
    expect(AI_KEYS).not.toContain("environment");
    expect(AI_KEYS).toContain("occurrence_type");
    const s = sanitizeAiOccurrence({ environment: "Produção", theme_status: "Concluído", occurrence_type: "incidente total", category: "Inventada", criticality: 9, description: "Pix fora" }, DEFAULT_LISTS);
    expect(s.environment).toBeUndefined();
    expect(s.theme_status).toBeUndefined();
    expect(s.occurrence_type).toBe("Incidente Total");
    expect(s.category).toBeNull();
    expect(s.criticality).toBeNull();
    expect(s.channel).toBe("WhatsApp");
  });

  it("matriz de criticidade", () => {
    expect(criticalityScore(5, 4)).toBe(20);
    expect(criticalityScore(0, 4)).toBeNull();
    expect(criticalityBand(20)?.level).toBe("Crítico");
    expect(criticalityBand(12)?.level).toBe("Alto");
    expect(criticalityBand(5)?.level).toBe("Moderado");
    expect(criticalityBand(4)?.level).toBe("Baixo");
  });

  it("códigos e prefixos", () => {
    expect(partnerPrefix("Atlas")).toBe("ATL");
    expect(partnerPrefix("Atlântica", ["ATL"])).not.toBe("ATL");
    expect(nextCodes("ATL", ["ATL-0001", "ATL-0009", "EVR-0100"], 2)).toEqual(["ATL-0010", "ATL-0011"]);
  });

  it("grupo → parceiro", () => {
    expect(partnerFromGroupName("Azify <> goBravo")).toBe("goBravo");
    expect(partnerFromGroupName("Implantação Evaro <> Azify")).toBe("Evaro");
    expect(partnerFromGroupName("TifPay| Azify")).toBe("TifPay");
    const ps = [{ name: "Evaro" }, { name: "Bank4All (Pago para você)" }, { name: "MX Pay" }];
    expect(matchPartner(ps, "x", "Implantação Evaro <> Azify")?.name).toBe("Evaro");
    expect(matchPartner(ps, "x", "Azify <> MxPay")?.name).toBe("MX Pay");
    expect(matchPartner([{ name: "Gen", chat_keys: ["k1"] }], "k1", "outro")?.name).toBe("Gen");
  });

  it("lê linha da planilha", () => {
    const r = occurrenceFromSheet({ code: "ATL-0001", partner_name: "Atlas", modelo: "BaaS", status_parceiro: "Distrato", occurrence_type: "Incidente", paralisacao: "", criticality: "3", first_report_at: "2025-12-23 11:19:00", environment: "Produção" });
    expect(r?.record.occurrence_type).toBeNull();
    expect(r?.record.needs_review).toBe(true);
    expect(r?.record.criticality).toBe(3);
    expect(r?.record.first_report_at).toBe("2025-12-23T14:19:00.000Z");
    expect(r?.partner).toEqual({ name: "Atlas", model: "BaaS", status: "Distrato" });
    expect(occurrenceFromSheet({ code: "" })).toBeNull();
    expect(cellDate("2026-11-16")).toBe("2026-11-16T15:00:00.000Z");
  });

  it("configuração", () => {
    const c = cleanForumSettings({ forum: { hour: 30, weekdays: [9], lists: { subcategories: Array.from({ length: 80 }, (_, i) => `s${i}`), categories: [] } } });
    expect(c.hour).toBe(19);
    expect(c.weekdays).toEqual([1, 2, 3, 4, 5]);
    expect(c.lists.subcategories).toHaveLength(60);
    expect(c.lists.categories).toEqual(DEFAULT_LISTS.categories);
    expect(forumDue(5, 19, c)).toBe(true);
    expect(forumDue(6, 20, c)).toBe(false);
    expect(forumDue(1, 18, c)).toBe(false);
  });

  it("estatísticas e report", () => {
    const base = { category: null, product: null, first_report_at: null, relevant_theme: null, recurrence: null, criticality: null, human_validation: null };
    const st = forumStats([
      { ...base, partner_name: "A", recurring_theme: "Pix", occurrence_type: "Incidente Total", theme_status: "Aberto", criticality: 5 },
      { ...base, partner_name: "B", recurring_theme: "Pix", occurrence_type: "Melhoria", theme_status: "Concluído" },
    ]);
    expect(st.total).toBe(2);
    expect(st.open).toBe(1);
    expect(st.incidentsTotal).toBe(1);
    expect(st.themes[0]).toEqual({ name: "Pix", n: 2, partners: 2 });
    const rep = cleanReport({ headline: "x", opportunities: [{ front: "Outro", opportunity: "y" }], actions: [{ action: "z", priority: "Urgente" }] });
    expect(rep.opportunities[0].front).toBe("Processo");
    expect(rep.actions[0].priority).toBe("Média");
  });
});
