/** Formatos numéricos del admin (separadores es-AR). Funciones puras. */

const intFmt = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const dec1Fmt = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1, minimumFractionDigits: 0 });

export const fmtInt = (n: number) => intFmt.format(n);

/** Proporción (0–1) como porcentaje. */
export function fmtPct(ratio: number | null | undefined, digits = 1): string {
  if (ratio == null || !Number.isFinite(ratio)) return "—";
  return `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: digits }).format(ratio * 100)} %`;
}

/** Horas como texto corto: "45 min", "3,5 h", "2,1 días". */
export function fmtHours(h: number | null | undefined): string {
  if (h == null || !Number.isFinite(h)) return "—";
  if (h < 1) return `${Math.round(h * 60)} min`;
  if (h < 48) return `${dec1Fmt.format(h)} h`;
  return `${dec1Fmt.format(h / 24)} días`;
}

/** "2026-12-03" → "03/12" */
export function shortDay(ymd: string): string {
  const [, m, d] = ymd.split("-");
  return `${d}/${m}`;
}

const DOW = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
/** "2026-12-03" → "jue 03/12" */
export function longDay(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return `${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${shortDay(ymd)}`;
}
