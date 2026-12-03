import type { ThemeName } from "@/lib/settings-schema";

export const THEME_LABELS: Record<ThemeName, { label: string; description: string; swatch: [string, string, string] }> = {
  pasto: { label: "Pasto", description: "Verde, claro. Igual al sitio principal.", swatch: ["#2f8f2f", "#10240d", "#f6f8f4"] },
  noche: { label: "Noche", description: "Oscuro con verde neón.", swatch: ["#4cc95a", "#070b09", "#161f1a"] },
  tierra: { label: "Tierra", description: "Naranja y marrón, esquinas rectas.", swatch: ["#d2601a", "#2a1d12", "#faf6f0"] },
  minimal: { label: "Minimal", description: "Blanco y negro, sobrio.", swatch: ["#111113", "#ffffff", "#f4f4f5"] },
};

/** Estilo inline para pisar el color principal del tema (configuración de marca). */
export function themeOverrides(primaryColor: string): React.CSSProperties | undefined {
  if (!/^#[0-9a-fA-F]{6}$/.test(primaryColor)) return undefined;
  return { ["--color-primary" as string]: primaryColor } as React.CSSProperties;
}
