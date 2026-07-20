import { describe, it, expect } from "vitest";
import {
  looksLikePlaceholder,
  resolveOriginalName,
  resolveDisplayName,
  formatPhoneFallback,
  stripTildePrefix,
} from "../community-name";

describe("stripTildePrefix", () => {
  it("removes '~ ' prefix", () => {
    expect(stripTildePrefix("~ Enzo")).toBe("Enzo");
  });
  it("removes '~' without space", () => {
    expect(stripTildePrefix("~Enzo")).toBe("Enzo");
  });
  it("removes '~' followed by NBSP", () => {
    expect(stripTildePrefix("~\u00a0Ana Paula")).toBe("Ana Paula");
  });
  it("trims surrounding whitespace with tilde", () => {
    expect(stripTildePrefix(" ~ João ")).toBe("João");
  });
  it("leaves names without tilde untouched", () => {
    expect(stripTildePrefix("Sem til")).toBe("Sem til");
  });
  it("handles empty string", () => {
    expect(stripTildePrefix("")).toBe("");
  });
  it("does not strip tildes inside the name", () => {
    expect(stripTildePrefix("Foo~Bar")).toBe("Foo~Bar");
  });
});

describe("resolveOriginalName — tilde cleanup", () => {
  it("strips '~' from pushname", () => {
    expect(resolveOriginalName({ pushname: "~ Enzo" })).toBe("Enzo");
  });
  it("strips '~' from vname", () => {
    expect(resolveOriginalName({ vname: "~ Empresa" })).toBe("Empresa");
  });
  it("strips '~' from groupMetaName fallback", () => {
    expect(resolveOriginalName({}, "~ Grupo X")).toBe("Grupo X");
  });
});

describe("resolveDisplayName — tilde cleanup", () => {
  it("strips '~' when name comes from participant row", () => {
    const r = resolveDisplayName({
      participantName: "~ Enzo",
      phone: "5511998616880",
    });
    expect(r).toEqual({ name: "Enzo", source: "participant" });
  });
  it("strips '~' when name comes from alias", () => {
    const r = resolveDisplayName({
      aliasName: "~ Enzo",
      phone: "5511998616880",
    });
    expect(r).toEqual({ name: "Enzo", source: "pushname" });
  });
});


describe("looksLikePlaceholder", () => {
  it("treats empty, null and undefined as placeholder", () => {
    expect(looksLikePlaceholder(null)).toBe(true);
    expect(looksLikePlaceholder(undefined)).toBe(true);
    expect(looksLikePlaceholder("")).toBe(true);
    expect(looksLikePlaceholder("   ")).toBe(true);
  });
  it("treats +5511... as placeholder", () => {
    expect(looksLikePlaceholder("+5511999998888")).toBe(true);
  });
  it("treats bare digit runs as placeholder", () => {
    expect(looksLikePlaceholder("5511999998888")).toBe(true);
  });
  it("does NOT treat real names as placeholder", () => {
    expect(looksLikePlaceholder("João")).toBe(false);
    expect(looksLikePlaceholder("Ana Paula")).toBe(false);
    expect(looksLikePlaceholder("R2D2")).toBe(false);
  });
});

describe("resolveOriginalName — priority", () => {
  it("prefers vname over everything else, including device name", () => {
    const got = resolveOriginalName({
      vname: "Empresa Oficial",
      pushname: "Zé",
      notify: "Zé",
      short: "Ze",
      name: "João Casa", // saved on the device — must NOT win
    });
    expect(got).toBe("Empresa Oficial");
  });

  it("falls back to pushname when vname is missing", () => {
    const got = resolveOriginalName({
      vname: null,
      pushname: "Jo",
      short: "Ze",
      name: "João Casa",
    });
    expect(got).toBe("Jo");
  });

  it("falls back to notify when pushname is missing", () => {
    const got = resolveOriginalName({
      pushname: null,
      notify: "JoNotify",
      short: "Ze",
      name: "João Casa",
    });
    expect(got).toBe("JoNotify");
  });

  it("falls back to short when nothing else is available", () => {
    const got = resolveOriginalName({
      short: "Ze",
      name: "João Casa",
    });
    expect(got).toBe("Ze");
  });

  it("NEVER returns the device address-book name", () => {
    const got = resolveOriginalName({ name: "João Casa" });
    expect(got).toBeNull();
  });

  it("uses contact-list pushname/notify but still ignores address-book name", () => {
    expect(resolveOriginalName({ notify: "~ Enzo", name: "Contato Salvo" })).toBe("Enzo");
    expect(resolveOriginalName({ pushname: "Ana Cliente", name: "Ana Agenda" })).toBe("Ana Cliente");
  });

  it("does not turn phone-only contact metadata into a saved name", () => {
    expect(resolveOriginalName({ name: "+5511998616880" })).toBeNull();
    expect(looksLikePlaceholder("+5511998616880")).toBe(true);
  });

  it("falls through to group metadata as last resort", () => {
    const got = resolveOriginalName({ name: "João Casa" }, "Grupo João");
    expect(got).toBe("Grupo João");
  });

  it("ignores empty / whitespace values", () => {
    const got = resolveOriginalName({ vname: "  ", pushname: "  ", short: "Ze" });
    expect(got).toBe("Ze");
  });
});

describe("resolveDisplayName — fallback chain", () => {
  const phone = "5511987654321";

  it("prefers admin-edited profile display name", () => {
    const r = resolveDisplayName({
      profileDisplayName: "Cliente VIP",
      aliasName: "Zé",
      participantName: "Zé do grupo",
      phone,
    });
    expect(r).toEqual({ name: "Cliente VIP", source: "profile" });
  });

  it("uses alias (synced pushname) when profile is empty", () => {
    const r = resolveDisplayName({
      aliasName: "Zé",
      participantName: "+5511987654321",
      phone,
    });
    expect(r).toEqual({ name: "Zé", source: "pushname" });
  });

  it("ignores alias when it is a phone placeholder", () => {
    const r = resolveDisplayName({
      aliasName: "+5511987654321",
      participantName: "Zé do grupo",
      phone,
    });
    expect(r).toEqual({ name: "Zé do grupo", source: "participant" });
  });

  it("falls back to formatted phone when no name is usable", () => {
    const r = resolveDisplayName({
      aliasName: "+5511987654321",
      participantName: "5511987654321",
      phone,
    });
    expect(r.source).toBe("phone");
    expect(r.name).toMatch(/^\+55/);
  });

  it("returns generic Membro for unknown short phone", () => {
    const r = resolveDisplayName({ phone: "" });
    expect(r).toEqual({ name: "Membro", source: "generic" });
  });
});

describe("formatPhoneFallback", () => {
  it("formats BR 13-digit mobile", () => {
    expect(formatPhoneFallback("5511987654321")).toBe("+55 11 9 8765-4321");
  });
  it("formats BR 12-digit landline", () => {
    expect(formatPhoneFallback("551133224455")).toBe("+55 11 3322-4455");
  });
  it("falls back to plain international for other lengths", () => {
    expect(formatPhoneFallback("14155551234")).toBe("+14155551234");
  });
  it("returns Membro with tail for very short phones", () => {
    expect(formatPhoneFallback("1234")).toBe("Membro 1234");
  });
});
