/**
 * Períodos del tablero de métricas. Todo se calcula en hora de Argentina (UTC-3, sin horario de verano).
 * Funciones puras: se pueden usar en el servidor y en tests.
 */

export const TZ = "America/Argentina/Buenos_Aires";

export const PERIODS = [
  { key: "7d", label: "Últimos 7 días" },
  { key: "30d", label: "Últimos 30 días" },
  { key: "90d", label: "Últimos 90 días" },
  { key: "mes", label: "Este mes" },
  { key: "mes-anterior", label: "Mes anterior" },
] as const;

export type PeriodKey = (typeof PERIODS)[number]["key"];

export type Period = {
  key: PeriodKey;
  label: string;
  /** Inicio inclusivo */
  start: Date;
  /** Fin exclusivo */
  end: Date;
  prevStart: Date;
  prevEnd: Date;
  /** Texto para el período de comparación */
  prevLabel: string;
  /** Días del período en formato YYYY-MM-DD (hora argentina) */
  days: string[];
};

const ymdFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Fecha calendario argentina (YYYY-MM-DD) de un instante. */
export function arDay(d: Date): string {
  return ymdFmt.format(d);
}

/** Medianoche argentina de un día YYYY-MM-DD. */
export function arMidnight(ymd: string): Date {
  return new Date(`${ymd}T00:00:00-03:00`);
}

export function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function firstOfMonth(ymd: string, monthOffset = 0): string {
  const [y, m] = ymd.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + monthOffset, 1)).toISOString().slice(0, 10);
}

function daysBetween(fromYmd: string, toYmdExclusive: string): string[] {
  const out: string[] = [];
  for (let d = fromYmd; d < toYmdExclusive; d = addDays(d, 1)) out.push(d);
  return out;
}

export function isPeriodKey(v: unknown): v is PeriodKey {
  return PERIODS.some((p) => p.key === v);
}

/** Arma el período pedido y el anterior de igual duración para comparar. */
export function resolvePeriod(key: string | undefined, now = new Date()): Period {
  const k: PeriodKey = isPeriodKey(key) ? key : "30d";
  const label = PERIODS.find((p) => p.key === k)!.label;
  const today = arDay(now);
  const tomorrow = addDays(today, 1);
  let startYmd: string;
  let endYmd: string;
  let prevStartYmd: string;
  let prevEndYmd: string;
  let prevLabel: string;

  switch (k) {
    case "7d":
    case "30d":
    case "90d": {
      const n = k === "7d" ? 7 : k === "30d" ? 30 : 90;
      startYmd = addDays(today, -(n - 1));
      endYmd = tomorrow;
      prevStartYmd = addDays(startYmd, -n);
      prevEndYmd = startYmd;
      prevLabel = `vs. ${n} días anteriores`;
      break;
    }
    case "mes": {
      // Mes en curso vs. los mismos días del mes anterior
      startYmd = firstOfMonth(today);
      endYmd = tomorrow;
      const elapsed = daysBetween(startYmd, endYmd).length;
      prevStartYmd = firstOfMonth(today, -1);
      prevEndYmd = addDays(prevStartYmd, elapsed) < startYmd ? addDays(prevStartYmd, elapsed) : startYmd;
      prevLabel = "vs. mismo tramo del mes anterior";
      break;
    }
    case "mes-anterior": {
      startYmd = firstOfMonth(today, -1);
      endYmd = firstOfMonth(today);
      prevStartYmd = firstOfMonth(today, -2);
      prevEndYmd = startYmd;
      prevLabel = "vs. el mes previo";
      break;
    }
  }

  return {
    key: k,
    label,
    start: arMidnight(startYmd),
    end: arMidnight(endYmd),
    prevStart: arMidnight(prevStartYmd),
    prevEnd: arMidnight(prevEndYmd),
    prevLabel,
    days: daysBetween(startYmd, endYmd),
  };
}

/** Variación porcentual (null si no hay base de comparación). */
export function trendPct(current: number, previous: number): number | null {
  if (!Number.isFinite(previous) || previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}
