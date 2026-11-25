import { describe, expect, it } from "vitest";
import { renderAccountEmail } from "./account-email-template";

describe("e-mail de acesso", () => {
  it("mostra ação e escapa conteúdo sem perder o link", () => {
    const html = renderAccountEmail("Defina sua senha", "Olá <Saul>\n\nAcesse: https://azify.com/auth?token=abc&next=1");
    expect(html).toContain("Defina sua senha");
    expect(html).toContain("Olá &lt;Saul&gt;");
    expect(html).toContain('href="https://azify.com/auth?token=abc&amp;next=1"');
    expect(html).toContain("Acessar Azify OS");
  });
});
