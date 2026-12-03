/**
 * Cálculos de precios. Funciones puras (sin base de datos) para poder testearlas y usarlas
 * tanto en el servidor como en el navegador.
 */
import type { Settings } from "./settings-schema";

export type Currency = "USD" | "ARS";

const round2 = (n: number) => Math.round(n * 100) / 100;

export function formatMoney(amount: number, currency: Currency): string {
  if (currency === "ARS") {
    return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(amount);
  }
  return `US$ ${new Intl.NumberFormat("es-AR", { maximumFractionDigits: amount % 1 === 0 ? 0 : 2, minimumFractionDigits: amount % 1 === 0 ? 0 : 2 }).format(amount)}`;
}

/** Cotización efectiva (con recargo configurado). */
export function effectiveRate(rate: number, markupPct: number): number {
  return round2(rate * (1 + markupPct / 100));
}

/** Convierte de la moneda base a pesos. Si la base ya es ARS, devuelve el mismo importe. */
export function toARS(amount: number, base: Currency, rate: number): number {
  return base === "ARS" ? amount : Math.round(amount * rate);
}

export type PriceView = {
  amount: number;
  currency: Currency;
  ars: number | null;
  compareAt: number | null;
  /** Precio con descuento por transferencia, si la función está activa */
  transfer: { amount: number; ars: number | null; pct: number } | null;
  /** Cuotas, si la función está activa */
  installments: { count: number; each: number; eachArs: number | null; label: string } | null;
  /** Precio sin impuestos nacionales (Ley 27.743) */
  withoutTaxes: { amount: number; ars: number | null } | null;
};

/** Arma todo lo que se muestra de un precio según la configuración de la tienda. */
export function priceView(amount: number, settings: Settings, rate: number, compareAt?: number | null): PriceView {
  const base = settings.currency.base as Currency;
  const showArs = base === "USD" && settings.currency.showARS;
  const ars = (n: number) => (showArs ? toARS(n, base, rate) : null);
  const f = settings.features;

  const transfer = f.transferDiscount.enabled
    ? (() => {
        const a = round2(amount * (1 - f.transferDiscount.pct / 100));
        return { amount: a, ars: ars(a), pct: f.transferDiscount.pct };
      })()
    : null;

  const installments = f.installments.enabled
    ? (() => {
        const total = amount * (1 + f.installments.surchargePct / 100);
        const each = round2(total / f.installments.count);
        return {
          count: f.installments.count,
          each,
          eachArs: showArs ? Math.round(toARS(total, base, rate) / f.installments.count) : null,
          label: f.installments.surchargePct > 0 ? "" : f.installments.label,
        };
      })()
    : null;

  const withoutTaxes = f.taxTransparency.enabled
    ? (() => {
        const a = round2(amount / (1 + f.taxTransparency.ivaPct / 100));
        return { amount: a, ars: ars(a) };
      })()
    : null;

  return {
    amount,
    currency: base,
    ars: ars(amount),
    compareAt: compareAt && compareAt > amount ? compareAt : null,
    transfer,
    installments,
    withoutTaxes,
  };
}

export type CouponLike = {
  type: "PERCENT" | "FIXED";
  value: number;
  minSubtotal: number | null;
  maxUses: number | null;
  uses: number;
  active: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
};

/** Valida un cupón y devuelve el descuento, o un motivo de rechazo. */
export function couponDiscount(coupon: CouponLike, subtotal: number, now = new Date()): { ok: true; discount: number } | { ok: false; reason: string } {
  if (!coupon.active) return { ok: false, reason: "El cupón no está activo" };
  if (coupon.startsAt && coupon.startsAt > now) return { ok: false, reason: "El cupón todavía no está vigente" };
  if (coupon.endsAt && coupon.endsAt < now) return { ok: false, reason: "El cupón venció" };
  if (coupon.maxUses != null && coupon.uses >= coupon.maxUses) return { ok: false, reason: "El cupón alcanzó su límite de usos" };
  if (coupon.minSubtotal != null && subtotal < coupon.minSubtotal) {
    return { ok: false, reason: `El cupón requiere una compra mínima de ${coupon.minSubtotal}` };
  }
  const raw = coupon.type === "PERCENT" ? subtotal * (coupon.value / 100) : coupon.value;
  return { ok: true, discount: round2(Math.min(raw, subtotal)) };
}

export type ZoneLike = { id: string; name: string; provinces: string[]; price: number; freeFrom: number | null; eta: string | null; active: boolean };

/** Zona de envío que corresponde a una provincia (la específica gana sobre "todo el país"). */
export function zoneForProvince<Z extends ZoneLike>(zones: Z[], province: string): Z | null {
  const active = zones.filter((z) => z.active);
  return active.find((z) => z.provinces.includes(province)) ?? active.find((z) => z.provinces.length === 0) ?? null;
}

export function shippingCost(zone: ZoneLike, subtotal: number): number {
  if (zone.freeFrom != null && subtotal >= zone.freeFrom) return 0;
  return zone.price;
}

export type TotalsInput = {
  lines: { unitPrice: number; quantity: number }[];
  discount?: number;
  shipping?: number;
  /** Descuento % por medio de pago (transferencia / efectivo) */
  paymentDiscountPct?: number;
};

export function orderTotals(input: TotalsInput) {
  const subtotal = round2(input.lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0));
  const couponDisc = input.discount ?? 0;
  const payDisc = input.paymentDiscountPct ? round2((subtotal - couponDisc) * (input.paymentDiscountPct / 100)) : 0;
  const discount = round2(couponDisc + payDisc);
  const shipping = round2(input.shipping ?? 0);
  const total = round2(Math.max(0, subtotal - discount) + shipping);
  return { subtotal, discount, shipping, total };
}

export const PROVINCES = [
  "Buenos Aires",
  "Ciudad Autónoma de Buenos Aires",
  "Catamarca",
  "Chaco",
  "Chubut",
  "Córdoba",
  "Corrientes",
  "Entre Ríos",
  "Formosa",
  "Jujuy",
  "La Pampa",
  "La Rioja",
  "Mendoza",
  "Misiones",
  "Neuquén",
  "Río Negro",
  "Salta",
  "San Juan",
  "San Luis",
  "Santa Cruz",
  "Santa Fe",
  "Santiago del Estero",
  "Tierra del Fuego",
  "Tucumán",
] as const;
