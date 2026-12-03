/** Formatos de fecha, número de pedido, estados y etiquetas en castellano. */

export function orderCode(n: number): string {
  return `RC-${String(n).padStart(5, "0")}`;
}

export function formatDate(d: Date | string, withTime = false): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(date);
}

export function timeAgo(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const s = Math.round((Date.now() - date.getTime()) / 1000);
  if (s < 60) return "recién";
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const days = Math.round(h / 24);
  if (days < 30) return `hace ${days} d`;
  return formatDate(date);
}

export const ORDER_STATUS_LABEL: Record<string, string> = {
  NEW: "Nuevo",
  CONTACTED: "Contactado",
  AWAITING_PAYMENT: "Esperando pago",
  PAID: "Pagado",
  PREPARING: "En preparación",
  SHIPPED: "Enviado",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
};

/** Tono visual de cada estado (se traduce a colores del tema en <StatusBadge>). */
export const ORDER_STATUS_TONE: Record<string, "info" | "warning" | "success" | "danger" | "neutral" | "accent"> = {
  NEW: "info",
  CONTACTED: "accent",
  AWAITING_PAYMENT: "warning",
  PAID: "success",
  PREPARING: "accent",
  SHIPPED: "accent",
  DELIVERED: "success",
  CANCELLED: "danger",
};

export const ORDER_STATUSES = Object.keys(ORDER_STATUS_LABEL) as (keyof typeof ORDER_STATUS_LABEL)[];

/** Estados que cuentan como venta cerrada en las métricas. */
export const CLOSED_WON = ["PAID", "PREPARING", "SHIPPED", "DELIVERED"];

export const LEAD_STATUS_LABEL: Record<string, string> = {
  NEW: "Nuevo",
  CONTACTED: "Contactado",
  QUALIFIED: "Calificado",
  WON: "Ganado",
  LOST: "Perdido",
};

export const LEAD_STATUS_TONE: Record<string, "info" | "warning" | "success" | "danger" | "neutral" | "accent"> = {
  NEW: "info",
  CONTACTED: "accent",
  QUALIFIED: "warning",
  WON: "success",
  LOST: "danger",
};

export const LEAD_SOURCE_LABEL: Record<string, string> = {
  META_LEAD_ADS: "Meta Lead Ads",
  WEB_CONTACT: "Formulario web",
  WHATSAPP: "WhatsApp",
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook / Messenger",
  MANUAL: "Carga manual",
  CSV_IMPORT: "Importación CSV",
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  TRANSFER: "Transferencia bancaria",
  CASH: "Efectivo",
  MERCADOPAGO: "Mercado Pago",
  CARD: "Tarjeta de crédito / débito",
  OTHER: "A convenir",
};

export const SHIPPING_METHOD_LABEL: Record<string, string> = {
  PICKUP: "Retiro / entrega a coordinar",
  DELIVERY: "Envío a domicilio",
};

export const ROLE_LABEL: Record<string, string> = { ADMIN: "Administrador", SELLER: "Vendedor", CUSTOMER: "Cliente" };

/** Link de WhatsApp con mensaje prearmado. Acepta números con o sin formato. */
export function whatsappLink(phone: string, text?: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (!digits.startsWith("54")) digits = `549${digits}`;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const SOCIAL_PLATFORM_LABEL: Record<string, string> = { INSTAGRAM: "Instagram", FACEBOOK: "Facebook" };
