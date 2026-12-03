/** Tipos compartidos entre las acciones de la tienda y los componentes cliente. */
import type { Currency } from "@/lib/pricing";

export type CartItemInput = { productId: string; variantId: string | null; quantity: number };

export type QuoteLineStatus = "ok" | "removed" | "variant_unavailable" | "variant_required" | "no_price" | "out_of_stock" | "low_stock";

export type QuoteLine = {
  productId: string;
  variantId: string | null;
  quantity: number;
  status: QuoteLineStatus;
  message: string | null;
  name: string | null;
  variantName: string | null;
  slug: string | null;
  image: string | null;
  unitPrice: number | null;
  lineTotal: number | null;
  maxQuantity: number;
};

export type QuoteInput = {
  items: CartItemInput[];
  couponCode?: string | null;
  shippingMethod?: "PICKUP" | "DELIVERY" | null;
  province?: string | null;
  paymentMethod?: string | null;
};

export type Quote = {
  currency: Currency;
  lines: QuoteLine[];
  /** true si todas las líneas se pueden comprar */
  valid: boolean;
  subtotal: number;
  coupon: { code: string; ok: boolean; message: string | null; discount: number } | null;
  paymentDiscountPct: number;
  /** Descuento total (cupón + medio de pago) */
  discount: number;
  /** null = a coordinar / falta la provincia */
  shipping: number | null;
  shippingZone: { name: string; eta: string | null } | null;
  shippingError: string | null;
  total: number;
  ars: { rate: number; subtotal: number; total: number } | null;
};

export type FormState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string>; code?: string } | undefined;

export type CheckoutConfig = {
  invoicing: { enabled: boolean; askTaxCondition: boolean };
  shipping: boolean;
  pickup: { enabled: boolean; address: string };
  coupons: boolean;
  paymentMethods: { value: "TRANSFER" | "CASH" | "MERCADOPAGO" | "CARD" | "OTHER"; label: string; discountPct: number | null }[];
  termsUrl: string;
  whatsapp: string;
  defaults: { name: string; email: string; phone: string };
};
