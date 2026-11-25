import { describe, expect, it } from "vitest";
import { emailEligibility, filterAudience, normalizeAudience, parseAiEmail } from "../email-core";

const C = [
  { id: "a", lifecycle: "mql", source: "Site", segment: "Varejo" },
  { id: "b", lifecycle: "cliente", source: "Meta", segment: "Fintech" },
  { id: "c", lifecycle: "mql", source: "Meta", segment: null },
];
describe("destinatários por listas", () => {
  it("inclui quem está em alguma lista e exclusão vence", () => {
    expect(filterAudience(C, { mode: "lists", include: ["lifecycle:mql"] }).map((c) => c.id)).toEqual(["a", "c"]);
    expect(filterAudience(C, { mode: "lists", include: ["lifecycle:mql"], exclude: ["source:meta"] }).map((c) => c.id)).toEqual(["a"]);
    expect(filterAudience(C, { mode: "all", exclude: ["segment:Fintech"] }).map((c) => c.id)).toEqual(["a", "c"]);
    expect(filterAudience(C, { mode: "lists" })).toEqual([]);
  });
  it("campanhas antigas continuam valendo", () => {
    expect(normalizeAudience({ lifecycle: "mql" })).toMatchObject({ mode: "lists", include: ["lifecycle:mql"], basis: "consent" });
    expect(normalizeAudience({}).mode).toBe("all");
    expect(filterAudience(C, { contactIds: ["b"] }).map((c) => c.id)).toEqual(["b"]);
  });
});
describe("base legal", () => {
  const base = { kind: "marketing" as const, email: "a@b.co", suppressed: null };
  it("consentimento exige aceite; legítimo interesse cobre sem registro mas respeita recusa", () => {
    expect(emailEligibility({ ...base, prefs: [] }).ok).toBe(false);
    expect(emailEligibility({ ...base, prefs: [], basis: "legitimate_interest" }).ok).toBe(true);
    expect(emailEligibility({ ...base, prefs: [{ channel: "email", purpose: "marketing", status: "opt_out" }], basis: "legitimate_interest" }).ok).toBe(false);
    expect(emailEligibility({ ...base, prefs: [], suppressed: "descadastro", basis: "contract" }).ok).toBe(false);
  });
});
describe("criar com IA", () => {
  it("lê JSON dentro de bloco de código e ignora lixo", () => {
    const r = parseAiEmail('```json\n{"subject":"Oi","text":"Corpo","buttonLabel":"Ver","x":1}\n```');
    expect(r).toEqual({ subject: "Oi", preheader: "", blocks: { label: "", title: "", text: "Corpo", buttonLabel: "Ver" } });
    expect(parseAiEmail("sem json")).toBeNull();
    expect(parseAiEmail('{"subject":""}')).toBeNull();
  });
});
