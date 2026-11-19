
import { validPickedIds as _vp, EMAIL_DEFAULT_FROM as _df } from "./email-core";
import { describe as _d, it as _it, expect as _e } from "vitest";
_d("leads escolhidos à mão", () => {
  const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
  _it("lista vazia bloqueia", () => _e(() => _vp([])).toThrow());
  _it("mais de 200 bloqueia", () => _e(() => _vp(Array.from({ length: 201 }, (_, i) => id(i)))).toThrow());
  _it("200 passa e remove repetidos", () => _e(_vp([...Array.from({ length: 200 }, (_, i) => id(i)), id(1)])).toHaveLength(200));
  _it("remetente padrão é noreply@os.azify.com", () => _e(_df).toBe("Azify <noreply@os.azify.com>"));
});
