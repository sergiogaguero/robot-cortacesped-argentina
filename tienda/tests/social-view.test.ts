import { describe, expect, it } from "vitest";
import { enlace, porBusinessSuite, redDe, vistaDe } from "@/lib/panel/social-view";

const leer = (url: string) => {
  const p = new URL(url, "https://crm.test").searchParams;
  return (k: string) => p.get(k) ?? "";
};

describe("vistas de Mensajes de redes", () => {
  it("las direcciones que usan la app y los avisos siguen abriendo lo mismo", () => {
    expect(vistaDe(leer("/panel/redes?atender=1&c=c1"))).toBe("atender");
    expect(vistaDe(leer("/panel/redes?ver=precio"))).toBe("precio");
    expect(vistaDe(leer("/panel/redes?ver=otra"))).toBe("todas");
    expect(vistaDe(leer("/panel/redes?c=c1"))).toBe("todas");
  });
  it("cada vista vuelve a sí misma, con la red, la búsqueda y la charla", () => {
    for (const vista of ["atender", "sinleer", "todas", "esperan", "ia", "precio"] as const) {
      const url = enlace({ vista, red: "INSTAGRAM", q: "ana & co" }, "c1");
      const p = leer(url);
      expect([vistaDe(p), redDe(p("red")), p("q"), p("c")]).toEqual([vista, "INSTAGRAM", "ana & co", "c1"]);
    }
    expect(enlace({ vista: "todas", red: "", q: "" })).toBe("/panel/redes");
  });
  it("copia para Business Suite en Messenger y cuando venció el plazo", () => {
    expect(porBusinessSuite("FACEBOOK", false, true)).toBe(true);
    expect(porBusinessSuite("FACEBOOK", true, true)).toBe(false);
    expect(porBusinessSuite("INSTAGRAM", false, true)).toBe(false);
    expect(porBusinessSuite("INSTAGRAM", false, false)).toBe(true);
  });
});
