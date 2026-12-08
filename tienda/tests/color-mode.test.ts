import { describe, expect, it } from "vitest";
import { panelTheme, parseColorMode } from "@/lib/panel/color-mode";

describe("modo claro u oscuro del panel", () => {
  it("el modo por defecto es claro", () => {
    expect(parseColorMode(undefined)).toBe("light");
    expect(parseColorMode(null)).toBe("light");
    expect(parseColorMode("cualquiera")).toBe("light");
  });
  it("acepta claro y oscuro", () => {
    expect(parseColorMode("dark")).toBe("dark");
    expect(parseColorMode("light")).toBe("light");
  });
  it("en claro el panel usa el tema de la marca", () => {
    expect(panelTheme("light", "tierra")).toBe("tierra");
    expect(panelTheme("light", "pasto")).toBe("pasto");
  });
  it("en oscuro usa la paleta oscura, sea cual sea el tema de la marca", () => {
    expect(panelTheme("dark", "tierra")).toBe("noche");
    expect(panelTheme("dark", "minimal")).toBe("noche");
  });
  it("si la marca usa el tema oscuro, el modo claro igual es claro", () => {
    expect(panelTheme("light", "noche")).toBe("pasto");
  });
});
