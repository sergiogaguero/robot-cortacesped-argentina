/**
 * Forma de los datos que ve la IA (sin acceso a la base: se puede probar sola).
 * Cada función arma el resultado campo por campo: nunca se pasa un registro entero, así un dato interno
 * no se filtra por descuido. Los textos escritos por clientes van recortados.
 */
import { LEAD_SOURCE_LABEL, LEAD_STATUS_LABEL, ORDER_STATUS_LABEL, PAYMENT_METHOD_LABEL, SHIPPING_METHOD_LABEL, SOCIAL_PLATFORM_LABEL, formatDate, orderCode } from "@/lib/format";
import { ACTIVITY_LABEL } from "@/lib/panel/common";
import { awaitingReply } from "@/lib/panel/social-search";
import { canPrivateReply, tiempoRestante } from "@/lib/social-parse";

const PAYMENT_STATUS_LABEL: Record<string, string> = { PENDING: "Pendiente", PAID: "Pagado", REFUNDED: "Devuelto" };

type Num = number | string | { toString(): string };

export const clip = (s: string | null | undefined, max = 300): string => {
  const t = (s ?? "").trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
};
const when = (d: Date | null | undefined): string | null => (d ? formatDate(d, true) : null);
const day = (d: Date | null | undefined): string | null => (d ? formatDate(d) : null);
const money = (currency: string, n: Num | null | undefined): string | null => (n == null ? null : `${currency} ${Number(n.toString()).toLocaleString("es-AR")}`);
const assignee = (a: { name: string } | null | undefined): string => a?.name ?? "Sin asignar";

export function leadRow(l: {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  source: string;
  status: string;
  productInterest: string | null;
  message: string | null;
  createdAt: Date;
  contactedAt: Date | null;
  nextFollowUpAt: Date | null;
  nextFollowUpNote: string | null;
  assignedTo: { name: string } | null;
}) {
  return {
    id: l.id,
    enlace: `/panel/leads/${l.id}`,
    nombre: l.name ?? "(sin nombre)",
    email: l.email,
    telefono: l.phone,
    origen: LEAD_SOURCE_LABEL[l.source] ?? l.source,
    estado: LEAD_STATUS_LABEL[l.status] ?? l.status,
    interes: l.productInterest,
    mensaje: l.message ? clip(l.message) : null,
    creado: when(l.createdAt),
    contactado: Boolean(l.contactedAt),
    proximoContacto: day(l.nextFollowUpAt),
    notaSeguimiento: l.nextFollowUpNote,
    asignado: assignee(l.assignedTo),
  };
}

export function activityRow(a: { type: string; message: string; createdAt: Date; user: { name: string } | null }) {
  return { fecha: when(a.createdAt), tipo: ACTIVITY_LABEL[a.type] ?? a.type, texto: clip(a.message), por: a.user?.name ?? null };
}

export function messageRow(m: { direction: string; text: string | null; createdAt: Date; sentByName: string | null }) {
  return { de: m.direction === "INBOUND" ? "cliente" : (m.sentByName ?? "la tienda"), texto: clip(m.text, 500) || "(adjunto)", fecha: when(m.createdAt) };
}

export function conversationRow(c: {
  id: string;
  platform: string;
  participantName: string | null;
  participantUsername: string | null;
  lastInboundAt: Date | null;
  lastMessageAt: Date;
  adWindowUntil: Date | null;
  resolvedAt?: Date | null;
  lastMessagePreview: string | null;
  lead: { id: string } | null;
}) {
  return {
    id: c.id,
    enlace: `/panel/redes?c=${c.id}`,
    red: SOCIAL_PLATFORM_LABEL[c.platform] ?? c.platform,
    persona: c.participantName ?? c.participantUsername ?? "(sin nombre)",
    cuenta: c.participantUsername,
    ultimoMensaje: clip(c.lastMessagePreview),
    ultimoRecibido: when(c.lastInboundAt),
    /** El último mensaje de la conversación es de la persona */
    sinResponder: awaitingReply(c),
    /** Plazo de Meta para contestar desde el panel; null = vencido */
    tiempoParaResponder: tiempoRestante(c),
    leadId: c.lead?.id ?? null,
  };
}

export function commentRow(
  c: { id: string; platform: string; authorName: string | null; text: string | null; createdAt: Date; privateRepliedAt: Date | null; repliedAt?: Date | null; isOwn?: boolean },
  now: Date = new Date(),
) {
  return {
    id: c.id,
    enlace: "/panel/comentarios",
    red: SOCIAL_PLATFORM_LABEL[c.platform] ?? c.platform,
    autor: c.authorName ?? "(sin nombre)",
    texto: clip(c.text),
    fecha: when(c.createdAt),
    respondidoPorPrivado: Boolean(c.privateRepliedAt),
    respondidoEnPublico: Boolean(c.repliedAt),
    /** Meta permite una respuesta privada por comentario, dentro de los 7 días */
    sePuedeResponderPorPrivado: canPrivateReply({ createdAt: c.createdAt, isOwn: c.isOwn ?? false, privateRepliedAt: c.privateRepliedAt }, now.getTime()),
  };
}

export function orderRow(o: {
  id: string;
  number: number;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  total: Num;
  currency: string;
  createdAt: Date;
  nextFollowUpAt: Date | null;
  assignedTo: { name: string } | null;
}) {
  return {
    id: o.id,
    enlace: `/panel/pedidos/${o.id}`,
    codigo: orderCode(o.number),
    cliente: o.name,
    email: o.email,
    telefono: o.phone,
    estado: ORDER_STATUS_LABEL[o.status] ?? o.status,
    total: money(o.currency, o.total),
    creado: when(o.createdAt),
    proximoContacto: day(o.nextFollowUpAt),
    asignado: assignee(o.assignedTo),
  };
}

export function orderDetail(
  o: Parameters<typeof orderRow>[0] & {
    paymentStatus: string;
    paymentMethod: string;
    shippingMethod: string;
    province: string | null;
    city: string | null;
    subtotal: Num;
    discount: Num;
    shippingCost: Num;
    notes: string | null;
    nextFollowUpNote: string | null;
    items: { name: string; variantName: string | null; quantity: number; unitPrice: Num; total: Num }[];
  },
  activities: Parameters<typeof activityRow>[0][],
) {
  return {
    ...orderRow(o),
    estadoPago: PAYMENT_STATUS_LABEL[o.paymentStatus] ?? o.paymentStatus,
    medioDePago: PAYMENT_METHOD_LABEL[o.paymentMethod] ?? o.paymentMethod,
    entrega: SHIPPING_METHOD_LABEL[o.shippingMethod] ?? o.shippingMethod,
    localidad: [o.city, o.province].filter(Boolean).join(", ") || null,
    productos: o.items.map((i) => ({ producto: i.name, variante: i.variantName, cantidad: i.quantity, precioUnitario: money(o.currency, i.unitPrice), total: money(o.currency, i.total) })),
    subtotal: money(o.currency, o.subtotal),
    descuento: money(o.currency, o.discount),
    envio: money(o.currency, o.shippingCost),
    comentarioDelComprador: o.notes ? clip(o.notes) : null,
    notaSeguimiento: o.nextFollowUpNote,
    actividad: activities.map(activityRow),
  };
}

export function customerRow(c: { id: string; name: string; email: string | null; phone: string | null; city: string | null; province: string | null; tags: string[]; _count: { orders: number; leads: number } }) {
  return {
    id: c.id,
    enlace: `/panel/clientes/${c.id}`,
    nombre: c.name,
    email: c.email,
    telefono: c.phone,
    localidad: [c.city, c.province].filter(Boolean).join(", ") || null,
    etiquetas: c.tags,
    pedidos: c._count.orders,
    leads: c._count.leads,
  };
}
