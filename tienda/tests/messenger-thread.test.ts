import { describe, expect, it } from "vitest";
import { datosDeCharla, enlaceBandeja, rechazoGeneral } from "@/lib/messenger-thread";

describe("nombre y enlace de Messenger", () => {
  it("toma el nombre de la persona, no el de la página", () => {
    const t = { participants: { data: [{ id: "pagina", name: "Robots" }, { id: "p1", name: " Ana Gómez " }] }, link: "/robots/inbox/9/" };
    expect(datosDeCharla([t], "p1")).toEqual({ name: "Ana Gómez", link: "https://www.facebook.com/robots/inbox/9/" });
    expect(datosDeCharla([t], "otra")).toEqual({ name: null, link: null });
  });
  it("si Meta no da nada, queda vacío", () => {
    expect(datosDeCharla(undefined, "p1")).toEqual({ name: null, link: null });
    expect(datosDeCharla([{ participants: { data: [{ id: "p1" }] } }], "p1")).toEqual({ name: null, link: null });
  });
  it("solo acepta enlaces de Facebook", () => {
    expect(enlaceBandeja("https://business.facebook.com/x?a=1")).toBe("https://business.facebook.com/x?a=1");
    for (const malo of ["https://facebook.com.otro.com/x", "//otro.com/x", "javascript:alert(1)", "http://facebook.com/x", "https://nofacebook.com", ""]) expect(enlaceBandeja(malo)).toBeNull();
  });
  it("distingue el rechazo general del de una sola charla", () => {
    for (const c of [10, 190, 200, 230, 613]) expect(rechazoGeneral(c)).toBe(true);
    for (const c of [undefined, 100, 1, 300]) expect(rechazoGeneral(c)).toBe(false);
  });
});
