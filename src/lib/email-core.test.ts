
import { validPickedIds as _vp, EMAIL_DEFAULT_FROM as _df } from "./email-core";
import { describe as _d, it as _it, expect as _e } from "vitest";
_d("leads escolhidos à mão", () => {
  const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
  _it("lista vazia bloqueia", () => _e(() => _vp([])).toThrow());
  _it("mais de 200 bloqueia", () => _e(() => _vp(Array.from({ length: 201 }, (_, i) => id(i)))).toThrow());
  _it("200 passa e remove repetidos", () => _e(_vp([...Array.from({ length: 200 }, (_, i) => id(i)), id(1)])).toHaveLength(200));
  _it("remetente padrão é noreply@o3trade.com", () => _e(_df).toBe("O3 Trade <noreply@o3trade.com>"));
});

import { optinRequestBlock as _ob, renderSimpleEmail as _rs, SOCIAL_LINKS as _sl } from "./email-core";
_d("pedido de aceite", () => {
  const base = { email: "a@b.com", prefStatus: null, suppressed: null, lastRequestAt: null };
  _it("sem aceite pode pedir", () => _e(_ob(base)).toBeNull());
  _it("descadastrado nunca recebe", () => _e(_ob({ ...base, suppressed: "descadastro" })).not.toBeNull());
  _it("quem recusou não recebe", () => _e(_ob({ ...base, prefStatus: "opt_out" })).not.toBeNull());
  _it("pedido há 10 dias bloqueia", () => _e(_ob({ ...base, lastRequestAt: new Date(Date.now() - 10 * 86400000).toISOString() })).toBe("pedido enviado há menos de 30 dias"));
  _it("pedido há 31 dias libera", () => _e(_ob({ ...base, lastRequestAt: new Date(Date.now() - 31 * 86400000).toISOString() })).toBeNull());
});
_d("visual O3 Trade", () => {
  _it("rodapé traz as redes da O3 Trade", () => { const h = _rs({ title: "Oi", text: "x" }); for (const l of _sl) _e(h).toContain(l.url); });
  _it("logo usa endereço absoluto", () => _e(_rs({})).toContain('src="https://project--18b1bee8-d067-41ee-9b67-753090183103.lovable.app/email/o3-logo.png"'));
});
