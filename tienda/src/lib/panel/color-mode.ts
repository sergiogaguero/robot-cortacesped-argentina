/**
 * Modo claro u oscuro del panel, elegido por cada usuario (sin acceso a la base: se puede probar solo).
 * Solo afecta al panel de ventas y de administración; la tienda pública usa siempre el tema de la marca.
 */
import type { ThemeName } from "@/lib/settings-schema";

export type ColorMode = "light" | "dark";

export const COLOR_MODE_LABEL: Record<ColorMode, string> = { light: "Claro", dark: "Oscuro" };

/** Valor guardado → modo válido. Cualquier cosa que no sea "dark" es claro, que es el modo por defecto. */
export function parseColorMode(v: unknown): ColorMode {
  return v === "dark" ? "dark" : "light";
}

/**
 * Tema que usa el panel para este usuario. En oscuro, siempre la paleta "noche". En claro, el tema de la
 * marca; si la marca usa justamente "noche", se usa "pasto" para que claro sea de verdad claro.
 */
export function panelTheme(mode: ColorMode, brandTheme: ThemeName): ThemeName {
  if (mode === "dark") return "noche";
  return brandTheme === "noche" ? "pasto" : brandTheme;
}
