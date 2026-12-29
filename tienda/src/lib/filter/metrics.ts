import type { Estado } from "./decide";

/** Qué hizo el equipo con cada propuesta. OTRA: contestó por su cuenta. */
export type ResultadoPropuesta = "SIN_CAMBIOS" | "EDITADA" | "DESCARTADA" | "OTRA";

/** Solo cuentan las propuestas con respuesta del equipo. Las de PASA no se miden: no hay nada para enviar. */
export function resumen(runs: { estado: Estado | null; resultado: ResultadoPropuesta | null }[]) {
  const n = (r: ResultadoPropuesta) => runs.filter((x) => x.estado !== "PASA" && x.resultado === r).length;
  const [sinCambios, editadas, descartadas, otras] = [n("SIN_CAMBIOS"), n("EDITADA"), n("DESCARTADA"), n("OTRA")];
  const medidas = sinCambios + editadas + descartadas + otras;
  return { medidas, sinCambios, editadas, descartadas, otras, pctSinCambios: medidas ? Math.round((sinCambios / medidas) * 100) : 0 };
}

const plano = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
export const mismoTexto = (a: string[], b: string[]) => plano(a.join("\n")) === plano(b.join("\n"));
