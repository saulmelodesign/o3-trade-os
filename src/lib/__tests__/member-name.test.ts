import { describe, it, expect } from "vitest";
import { resolveMemberName } from "../member-name";

describe("resolveMemberName", () => {
  it("same phone resolves to the same name regardless of group order", () => {
    const a = resolveMemberName({ phone: "5511999227272", legacy: ["Saul", "Zeca"] });
    const b = resolveMemberName({ phone: "5511999227272", legacy: ["Zeca", "Saul"] });
    expect(a.name).toBe(b.name);
  });
  it("ignores a group name used as a person name", () => {
    const r = resolveMemberName({
      phone: "5511999227272",
      identity: { name: "Fintech Community Brazil", name_source: "sender_name" },
      legacy: ["Saul"],
      groupNames: new Set(["fintech community brazil"]),
    });
    expect(r.name).toBe("Saul");
  });
  it("falls back to last 4 digits", () => {
    expect(resolveMemberName({ phone: "5511998616880" }).name).toBe("Participante • 6880");
  });
});
