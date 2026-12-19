/**
 * Caja de los socios: cálculos y validaciones (sin acceso a la base: se puede probar solo).
 *
 * Convenciones:
 * - Cada movimiento se guarda en su moneda y con su equivalente en dólares (`usd`), calculado con la cotización
 *   del día en que se cargó. Los totales se hacen en dólares.
 * - `partnerId` es el socio que pagó (gasto), cobró (ingreso), aportó o retiró; null = la caja del negocio.
 */
import { z } from "zod";
import { CLOSED_WON } from "@/lib/format";

export const CASH_TYPES = ["GASTO", "INGRESO", "APORTE", "RETIRO"] as const;
export type CashType = (typeof CASH_TYPES)[number];

export const CASH_TYPE_LABEL: Record<CashType, string> = { GASTO: "Gasto", INGRESO: "Ingreso", APORTE: "Aporte", RETIRO: "Retiro" };

export const CASH_CATEGORIES = ["Publicidad", "Mercadería / stock", "Envíos", "Comisiones y cargos", "Servicios y herramientas", "Impuestos", "Otros"] as const;

/** Valor del campo "quién" cuando la plata sale de (o entra a) la caja del negocio. */
export const CASH_BOX = "CAJA";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Equivalente en dólares. En pesos hace falta una cotización mayor a cero. */
export function toUsd(amount: number, currency: "ARS" | "USD", rate: number | null): number | null {
  if (currency === "USD") return round2(amount);
  if (!rate || rate <= 0) return null;
  return round2(amount / rate);
}

export type SaleMode = "FULL" | "PCT" | "FIXED";

/** Cuánto entró por una venta: el total, un porcentaje del total o un monto fijo. */
export function commissionAmount(total: number, mode: SaleMode, value?: number | null): number | null {
  if (mode === "FULL") return round2(total);
  if (value == null || !Number.isFinite(value)) return null;
  if (mode === "PCT") return value > 0 && value <= 100 ? round2((total * value) / 100) : null;
  return value > 0 ? round2(value) : null;
}

export type SaleState = "PENDIENTE" | "ASENTADA" | "DESCARTADA" | "REVISAR" | "NO_APLICA";

/** En qué situación está un pedido respecto de la caja. */
export function saleState(order: { status: string; cashDismissedAt: Date | null }, hasEntry: boolean): SaleState {
  const closed = CLOSED_WON.includes(order.status);
  if (hasEntry) return closed ? "ASENTADA" : "REVISAR";
  if (order.cashDismissedAt) return "DESCARTADA";
  return closed ? "PENDIENTE" : "NO_APLICA";
}

export type SummaryEntry = { type: CashType; usd: number; partnerId: string | null };
export type Partner = { id: string; name: string; share: number };
export type PartnerSummary = Partner & { put: number; took: number; part: number; position: number };

/**
 * Totales y posición de cada socio. Posición = lo que puso − lo que se llevó + su parte del resultado:
 * positiva es lo que el negocio le debe; negativa, lo que debe. La suma de las posiciones es el saldo de la caja.
 */
export function cashSummary(entries: SummaryEntry[], partners: Partner[]) {
  let invested = 0;
  let income = 0;
  let cashBox = 0;
  const put = new Map<string, number>();
  const took = new Map<string, number>();
  const add = (m: Map<string, number>, id: string, v: number) => m.set(id, (m.get(id) ?? 0) + v);
  for (const e of entries) {
    if (e.type === "GASTO") {
      invested += e.usd;
      if (e.partnerId) add(put, e.partnerId, e.usd);
      else cashBox -= e.usd;
    } else if (e.type === "INGRESO") {
      income += e.usd;
      if (e.partnerId) add(took, e.partnerId, e.usd);
      else cashBox += e.usd;
    } else if (e.type === "APORTE") {
      cashBox += e.usd;
      if (e.partnerId) add(put, e.partnerId, e.usd);
    } else {
      cashBox -= e.usd;
      if (e.partnerId) add(took, e.partnerId, e.usd);
    }
  }
  const result = income - invested;
  return {
    invested: round2(invested),
    income: round2(income),
    result: round2(result),
    cashBox: round2(cashBox),
    partners: partners.map((p): PartnerSummary => {
      const pPut = put.get(p.id) ?? 0;
      const pTook = took.get(p.id) ?? 0;
      const part = (result * p.share) / 100;
      return { ...p, put: round2(pPut), took: round2(pTook), part: round2(part), position: round2(pPut - pTook + part) };
    }),
  };
}

export const sharesTotal = (partners: { share: number }[]) => round2(partners.reduce((n, p) => n + p.share, 0));

/** Solo los socios activos del equipo ven y usan la caja. */
export function canSeeCash(u: { role: string; active: boolean; isPartner: boolean }): boolean {
  return u.active && u.isPartner && (u.role === "ADMIN" || u.role === "SELLER");
}

const YMD = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida");
const numberField = z.preprocess((v) => (typeof v === "string" ? (v.trim() === "" ? null : Number(v.replace(",", "."))) : v), z.number().nullable());
const partnerField = z.string().min(1).max(40);

const entrySchema = z.object({
  fecha: YMD,
  tipo: z.enum(CASH_TYPES),
  concepto: z.string().trim().min(1, "Escribí un concepto").max(200),
  categoria: z.string().trim().max(60).optional().default(""),
  monto: numberField,
  moneda: z.enum(["ARS", "USD"]),
  cotizacion: numberField.optional(),
  quien: partnerField,
  nota: z.string().trim().max(2000).optional().default(""),
});

type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };

export type EntryData = {
  date: string;
  type: CashType;
  concept: string;
  category: string | null;
  amount: number;
  currency: "ARS" | "USD";
  rate: number | null;
  usd: number;
  partnerId: string | null;
  note: string | null;
};

/** Valida el formulario de un movimiento y calcula su equivalente en dólares. */
export function parseEntryForm(obj: Record<string, unknown>): Parsed<EntryData> {
  const p = entrySchema.safeParse(obj);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Revisá los datos" };
  const d = p.data;
  if (d.monto == null || !(d.monto > 0)) return { ok: false, error: "El monto tiene que ser mayor a cero" };
  if (d.tipo === "GASTO" && !(CASH_CATEGORIES as readonly string[]).includes(d.categoria)) return { ok: false, error: "Elegí una categoría" };
  const partnerId = d.quien === CASH_BOX ? null : d.quien;
  if ((d.tipo === "APORTE" || d.tipo === "RETIRO") && !partnerId) return { ok: false, error: "Un aporte o un retiro tiene que ser de un socio" };
  const rate = d.moneda === "ARS" ? (d.cotizacion ?? null) : null;
  const usd = toUsd(d.monto, d.moneda, rate);
  if (usd == null) return { ok: false, error: "Para un monto en pesos hace falta la cotización del dólar" };
  return {
    ok: true,
    data: {
      date: d.fecha,
      type: d.tipo,
      concept: d.concepto,
      category: d.tipo === "GASTO" ? d.categoria : d.categoria || null,
      amount: d.monto,
      currency: d.moneda,
      rate,
      usd,
      partnerId,
      note: d.nota || null,
    },
  };
}

const settleSchema = z.object({ orderId: z.string().min(1).max(40), modo: z.enum(["FULL", "PCT", "FIXED"]), valor: numberField.optional(), quien: partnerField, fecha: YMD });

export type SettleData = { orderId: string; mode: SaleMode; value: number | null; partnerId: string | null; date: string };

/** Valida el formulario para asentar una venta. */
export function parseSettleForm(obj: Record<string, unknown>): Parsed<SettleData> {
  const p = settleSchema.safeParse(obj);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Revisá los datos" };
  const value = p.data.valor ?? null;
  if (p.data.modo !== "FULL" && (value == null || !(value > 0))) return { ok: false, error: p.data.modo === "PCT" ? "Indicá el porcentaje" : "Indicá el monto" };
  if (p.data.modo === "PCT" && value != null && value > 100) return { ok: false, error: "El porcentaje no puede pasar de 100" };
  return { ok: true, data: { orderId: p.data.orderId, mode: p.data.modo, value: p.data.modo === "FULL" ? null : value, partnerId: p.data.quien === CASH_BOX ? null : p.data.quien, date: p.data.fecha } };
}
