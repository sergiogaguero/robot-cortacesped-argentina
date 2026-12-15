/**
 * Propuestas de acción del asistente (sin acceso a la base: se puede probar solo).
 * El asistente nunca ejecuta un cambio: deja una propuesta, y la persona que la pidió la confirma o la cancela.
 */
import { LEAD_SOURCE_LABEL, LEAD_STATUS_LABEL, ORDER_STATUS_LABEL, PAYMENT_METHOD_LABEL, SHIPPING_METHOD_LABEL } from "@/lib/format";
import { productFormEntries, type ProductChanges } from "./product-core";

const CONTACT_LABEL: Record<string, string> = { NOTE: "nota", CALL: "llamada", EMAIL: "email", WHATSAPP: "WhatsApp" };

export type ActionType = "agendar_seguimiento" | "cambiar_estado_lead" | "asignar_lead" | "agregar_nota" | "marcar_comentario_atendido" | "borrar_lead" | "crear_lead" | "crear_cliente" | "crear_pedido" | "crear_producto" | "editar_producto" | "cambiar_estado_pedido" | "asignar_pedido" | "agregar_nota_pedido" | "responder_comentarios" | "responder_mensaje";

export const ACTION_TYPES: ActionType[] = ["agendar_seguimiento", "cambiar_estado_lead", "asignar_lead", "agregar_nota", "marcar_comentario_atendido", "borrar_lead", "crear_lead", "crear_cliente", "crear_pedido", "crear_producto", "editar_producto", "cambiar_estado_pedido", "asignar_pedido", "agregar_nota_pedido", "responder_comentarios", "responder_mensaje"];

export const isActionType = (v: string): v is ActionType => (ACTION_TYPES as string[]).includes(v);

/** Una propuesta sin confirmar deja de valer pasado este tiempo. */
const PROPOSAL_TTL_MS = 24 * 60 * 60 * 1000;

const str = (v: unknown): string => (typeof v === "string" ? v : "");
/** "2026-12-10" → "10/12/2026" */
const dmy = (ymd: string) => ymd.split("-").reverse().join("/");

/** Lo que la persona lee en la tarjeta antes de confirmar. Los textos que se van a guardar van enteros. */
export function actionSummary(
  type: ActionType,
  params: Record<string, unknown>,
  names: { target: string; seller?: string | null; /** Renglones ya armados con datos del catálogo (productos y precios de un pedido) */ detail?: string },
): string {
  switch (type) {
    case "agendar_seguimiento": {
      const note = str(params.nota).trim();
      return `Agendar seguimiento de ${names.target} para el ${dmy(str(params.fecha))}${note ? ` — ${note}` : ""}`;
    }
    case "cambiar_estado_lead":
      return `Pasar a ${names.target} a “${LEAD_STATUS_LABEL[str(params.estado)] ?? str(params.estado)}”`;
    case "asignar_lead":
      return names.seller ? `Asignar a ${names.target} a ${names.seller}` : `Dejar a ${names.target} sin asignar`;
    case "agregar_nota":
      return `Agregar nota a ${names.target}: “${str(params.texto).trim()}”`;
    case "marcar_comentario_atendido":
      return `Marcar como atendido el ${names.target}`;
    case "crear_lead": {
      const name = str(params.nombre).trim();
      const email = str(params.email).trim();
      const phone = str(params.telefono).trim();
      const origin = str(params.origen);
      const parts = [
        name || email || phone,
        name && email ? email : "",
        (name || email) && phone ? `tel. ${phone}` : "",
        str(params.interes).trim() ? `interés: ${str(params.interes).trim()}` : "",
        str(params.mensaje).trim() ? `mensaje: “${str(params.mensaje).trim()}”` : "",
        origin && origin !== "MANUAL" ? `origen: ${LEAD_SOURCE_LABEL[origin] ?? origin}` : "",
        params.asignarme === true ? "asignado a vos" : "",
      ];
      return `Cargar un lead nuevo: ${parts.filter(Boolean).join(" · ")}`;
    }
    case "crear_cliente": {
      const place = [str(params.ciudad).trim(), str(params.provincia).trim()].filter(Boolean).join(", ");
      const parts = [
        str(params.nombre).trim(),
        str(params.email).trim(),
        str(params.telefono).trim() ? `tel. ${str(params.telefono).trim()}` : "",
        str(params.direccion).trim(),
        place,
        str(params.codigoPostal).trim() ? `CP ${str(params.codigoPostal).trim()}` : "",
        str(params.documento).trim() ? `doc. ${str(params.documento).trim()}` : "",
        str(params.notas).trim() ? `nota: “${str(params.notas).trim()}”` : "",
      ];
      return `Dar de alta al cliente ${parts.filter(Boolean).join(" · ")}`;
    }
    case "crear_pedido": {
      const where = [str(params.direccion).trim(), str(params.ciudad).trim(), str(params.provincia).trim()].filter(Boolean).join(", ");
      const zip = str(params.codigoPostal).trim();
      const delivery = params.entrega === "DELIVERY";
      const lines = [
        `Crear un pedido para ${str(params.nombre).trim()} · tel. ${str(params.telefono).trim()}${str(params.email).trim() ? ` · ${str(params.email).trim()}` : ""}`,
        names.detail ?? "",
        `Entrega: ${SHIPPING_METHOD_LABEL[delivery ? "DELIVERY" : "PICKUP"]}${delivery && where ? ` — ${where}${zip ? ` (CP ${zip})` : ""}` : ""}`,
        `Pago: ${PAYMENT_METHOD_LABEL[str(params.medioDePago)] ?? str(params.medioDePago)}`,
        str(params.cupon).trim() ? `Cupón: ${str(params.cupon).trim().toUpperCase()}` : "",
        str(params.notas).trim() ? `Notas: ${str(params.notas).trim()}` : "",
      ];
      return lines.filter(Boolean).join("\n");
    }
    case "responder_comentarios": {
      const n = Array.isArray(params.respuestas) ? params.respuestas.length : 0;
      return `Responder ${n} comentario${n === 1 ? "" : "s"}${names.detail ? `\n${names.detail}` : ""}`;
    }
    case "responder_mensaje":
      return `Enviar a ${names.target} por mensaje directo: “${str(params.texto).trim()}”`;
    case "crear_producto":
      return `Dar de alta el producto ${names.target}${names.detail ? `\n${names.detail}` : ""}`;
    case "editar_producto":
      return `Editar el producto ${names.target}${names.detail ? `\n${names.detail}` : ""}`;
    case "cambiar_estado_pedido": {
      const note = str(params.nota).trim();
      return `Pasar ${names.target} a “${ORDER_STATUS_LABEL[str(params.estado)] ?? str(params.estado)}”${note ? ` — ${note}` : ""}`;
    }
    case "asignar_pedido":
      return names.seller ? `Asignar ${names.target} a ${names.seller}` : `Dejar ${names.target} sin asignar`;
    case "agregar_nota_pedido":
      return `Registrar ${CONTACT_LABEL[str(params.tipo) || "NOTE"] ?? "nota"} en ${names.target}: “${str(params.texto).trim()}”`;
    case "borrar_lead":
      return `Borrar el lead de ${names.target} con todo su historial. No se puede deshacer.`;
  }
}

/** Solo la resuelve quien la pidió, una sola vez y dentro de las 24 horas. */
export function canResolve(a: { userId: string; status: string; createdAt: Date }, userId: string, now: Date): { ok: true } | { ok: false; error: string } {
  if (a.userId !== userId) return { ok: false, error: "Esa propuesta no es tuya." };
  if (a.status !== "PENDING") return { ok: false, error: "Esa propuesta ya fue resuelta." };
  if (now.getTime() - a.createdAt.getTime() > PROPOSAL_TTL_MS) return { ok: false, error: "Esa propuesta venció. Pedila de nuevo." };
  return { ok: true };
}

/** Traduce la propuesta a los campos del formulario que ya usa el panel para esa misma acción. */
export function toFormEntries(type: ActionType, params: Record<string, unknown>): Record<string, string> {
  switch (type) {
    case "agendar_seguimiento":
      return { entity: params.entidad === "pedido" ? "order" : "lead", id: str(params.id), date: str(params.fecha), note: str(params.nota) };
    case "cambiar_estado_lead":
      return { leadId: str(params.leadId), status: str(params.estado) };
    case "asignar_lead":
      return { leadId: str(params.leadId), assignedToId: str(params.vendedorId) };
    case "agregar_nota":
      return { leadId: str(params.leadId), type: "NOTE", message: str(params.texto) };
    case "marcar_comentario_atendido":
      return { commentId: str(params.comentarioId), handled: "1" };
    case "crear_lead":
      return {
        source: str(params.origen) || "MANUAL",
        name: str(params.nombre),
        email: str(params.email),
        phone: str(params.telefono),
        productInterest: str(params.interes),
        message: str(params.mensaje),
        assignToMe: params.asignarme === true ? "on" : "",
      };
    case "crear_cliente":
      return {
        name: str(params.nombre),
        email: str(params.email),
        phone: str(params.telefono),
        province: str(params.provincia),
        city: str(params.ciudad),
        address: str(params.direccion),
        zip: str(params.codigoPostal),
        docNumber: str(params.documento),
        notes: str(params.notas),
        source: "asistente",
      };
    case "crear_pedido": {
      const out: Record<string, string> = {
        leadId: str(params.leadId),
        name: str(params.nombre),
        email: str(params.email),
        phone: str(params.telefono),
        shippingMethod: str(params.entrega),
        province: str(params.provincia),
        city: str(params.ciudad),
        address: str(params.direccion),
        zip: str(params.codigoPostal),
        paymentMethod: str(params.medioDePago),
        couponCode: str(params.cupon),
        notes: str(params.notas),
      };
      // Mismos campos que el formulario "Nuevo pedido": item0…item4 con "producto:variante" y su cantidad.
      const items = Array.isArray(params.productos) ? (params.productos as Record<string, unknown>[]) : [];
      items.slice(0, 5).forEach((it, i) => {
        out[`item${i}`] = str(it.varianteId) ? `${str(it.productoId)}:${str(it.varianteId)}` : str(it.productoId);
        out[`qty${i}`] = String(it.cantidad ?? 1);
      });
      return out;
    }
    case "responder_mensaje":
      return { conversationId: str(params.conversacionId), text: str(params.texto) };
    case "responder_comentarios":
      // Son varias respuestas: las envía una por una execute.ts.
      return {};
    case "crear_producto":
      // Un alta parte de un producto vacío. Un cambio necesita el producto como está: lo arma execute.ts.
      return productFormEntries(null, null, params as ProductChanges);
    case "editar_producto":
      return { productId: str(params.productoId) };
    case "cambiar_estado_pedido":
      return { orderId: str(params.pedidoId), status: str(params.estado), note: str(params.nota) };
    case "asignar_pedido":
      return { orderId: str(params.pedidoId), assignedToId: str(params.vendedorId) };
    case "agregar_nota_pedido":
      return { orderId: str(params.pedidoId), type: str(params.tipo) || "NOTE", message: str(params.texto) };
    case "borrar_lead":
      // El borrado del listado de leads: exige ser administrador y la casilla de confirmación, y no redirige.
      return { ids: str(params.leadId), op: "delete", confirmDelete: "on" };
  }
}

/**
 * Las altas del panel terminan llevando a la ficha recién creada. Cuando eso pasa al ejecutar una propuesta,
 * no es un error: es la señal de que se creó. Devuelve la ruta de esa ficha, o null si no es ese caso.
 */
export function redirectTarget(err: unknown): string | null {
  const digest = typeof err === "object" && err !== null && "digest" in err ? (err as { digest?: unknown }).digest : null;
  if (typeof digest !== "string" || !digest.startsWith("NEXT_REDIRECT;")) return null;
  const href = digest.split(";")[2] ?? "";
  return /^\/panel\/[A-Za-z0-9\-_/]+(\?[A-Za-z0-9=&\-_]*)?$/.test(href) ? href : null;
}

/** Renglón de la tarjeta para una respuesta a un comentario: a quién, qué comentó y el texto exacto. */
export function commentReplyLine(r: { autor: string; red: string; comentario: string; modo: string; texto: string }): string {
  const said = r.comentario.trim();
  const short = said.length > 60 ? `${said.slice(0, 60)}…` : said;
  return `- ${r.autor} (${r.red}) — “${short}” → ${r.modo === "PRIVADO" ? "por privado" : "en público"}: “${r.texto.trim()}”`;
}

/** Resultado de enviar varias respuestas: cuántas salieron y cuáles no. */
export function bulkReplyResult(results: { autor: string; ok: boolean; error?: string }[]): { ok: true; message: string } | { error: string } {
  const sent = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).map((r) => `${r.autor} (${r.error ?? "error"})`);
  if (!sent) return { error: `No salió ninguna. ${failed.join(", ")}.` };
  return { ok: true, message: `Enviadas ${sent} de ${results.length}.${failed.length ? ` No salió: ${failed.join(", ")}.` : ""}` };
}
