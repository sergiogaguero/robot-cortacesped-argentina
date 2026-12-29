import "server-only";
import type { LeadStatus, OrderStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { CLOSED_WON, orderCode, slugify, SOCIAL_PLATFORM_LABEL } from "@/lib/format";
import { dayBoundAR, monthStartAR, todayYmdAR } from "@/lib/panel/common";
import { listSellers, phoneDigitIds } from "@/lib/panel/queries";
import { getTodayData } from "@/lib/panel/today";
import { actionSummary, commentReplyLine, isActionType, type ActionType } from "./actions-core";
import { canPrivateReply, canReply, tiempoRestante } from "@/lib/social-parse";
import { asData, asDataList } from "./format-core";
import { checkProductEdit, PRODUCT_STATUS_LABEL, productChangeLines, productCreateLines, type ProductChanges } from "./product-core";
import { loadProductSnapshot } from "./product-snapshot";
import { searchHelp } from "./help";
import { activityRow, clip, commentRow, conversationRow, customerRow, leadRow, messageRow, orderDetail, orderRow } from "./shape-core";
import { parseToolCall, type StaffRole } from "./tools-core";

/**
 * Ejecuta las herramientas del asistente del vendedor. Reglas que se cumplen acá y no en las instrucciones:
 * - Antes de tocar la base se valida la llamada con el rol de quien pregunta (parseToolCall).
 * - Cada consulta elige sus campos con `select`: nunca sale un registro entero.
 * - No se lee ni se escribe configuración, integraciones, credenciales, auditoría ni cuentas del equipo
 *   (de las personas del equipo solo se usa el nombre).
 */

export type ToolUser = { id: string; name: string; role: StaffRole };
export type ToolConfig = { allowActions: boolean; maxResults: number; /** Moneda de los precios del catálogo */ currency: string };
export type ToolOutput = { content: string; isError?: boolean };

const LEAD_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  source: true,
  status: true,
  productInterest: true,
  message: true,
  createdAt: true,
  contactedAt: true,
  nextFollowUpAt: true,
  nextFollowUpNote: true,
  assignedTo: { select: { name: true } },
} satisfies Prisma.LeadSelect;

const ORDER_SELECT = {
  id: true,
  number: true,
  name: true,
  email: true,
  phone: true,
  status: true,
  total: true,
  currency: true,
  createdAt: true,
  nextFollowUpAt: true,
  assignedTo: { select: { name: true } },
} satisfies Prisma.OrderSelect;

const CONVERSATION_SELECT = {
  id: true,
  platform: true,
  participantName: true,
  participantUsername: true,
  lastInboundAt: true,
  adWindowUntil: true,
  resolvedAt: true,
  lastMessageAt: true,
  lastMessagePreview: true,
  lead: { select: { id: true } },
} satisfies Prisma.SocialConversationSelect;

const MESSAGE_SELECT = { direction: true, text: true, createdAt: true, sentByName: true } satisfies Prisma.SocialMessageSelect;
const ACTIVITY_SELECT = { type: true, message: true, createdAt: true, user: { select: { name: true } } } satisfies Prisma.ActivitySelect;

const contains = (q: string) => ({ contains: q, mode: "insensitive" as const });
const notFound = (what: string): ToolOutput => ({ content: `No se encontró ${what}.`, isError: true });

function dateRange(desde?: string, hasta?: string): Prisma.DateTimeFilter | undefined {
  const gte = dayBoundAR(desde);
  const lte = dayBoundAR(hasta, true);
  if (!gte && !lte) return undefined;
  return { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) };
}

async function phoneIds(table: "Order" | "Customer" | "Lead", q: string): Promise<string[]> {
  return q.replace(/\D/g, "").length >= 4 ? phoneDigitIds(table, q).catch(() => []) : [];
}

/** Máximo de propuestas sin resolver por persona: evita que una conversación acumule tarjetas pendientes. */
const MAX_PENDING = 10;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Las herramientas de acción no cambian nada: verifican que el destino exista y dejan una propuesta pendiente.
 * El cambio lo hace confirmAssistantAction, cuando la persona toca Confirmar.
 */
async function proposeAction(type: ActionType, input: Record<string, unknown>, user: ToolUser, cfg: ToolConfig): Promise<ToolOutput> {
  const fail = (content: string): ToolOutput => ({ content, isError: true });
  const leadName = async (id: unknown) => {
    const lead = await db.lead.findUnique({ where: { id: String(id) }, select: { name: true, email: true, phone: true, status: true, assignedToId: true } });
    return lead ? { ...lead, label: lead.name ?? lead.email ?? lead.phone ?? "el lead sin nombre" } : null;
  };

  let target = "";
  let seller: string | null = null;
  let detail: string | undefined;
  switch (type) {
    case "agendar_seguimiento": {
      if (String(input.fecha) < todayYmdAR()) return fail("Esa fecha ya pasó. Pedí una fecha de hoy en adelante.");
      if (input.entidad === "pedido") {
        const order = await db.order.findUnique({ where: { id: String(input.id) }, select: { number: true, name: true } });
        if (!order) return notFound("ese pedido");
        target = `el pedido ${orderCode(order.number)} de ${order.name}`;
      } else {
        const lead = await leadName(input.id);
        if (!lead) return notFound("ese lead");
        target = lead.label;
      }
      break;
    }
    case "cambiar_estado_lead": {
      const lead = await leadName(input.leadId);
      if (!lead) return notFound("ese lead");
      if (lead.status === input.estado) return fail("El lead ya está en ese estado.");
      target = lead.label;
      break;
    }
    case "asignar_lead": {
      const lead = await leadName(input.leadId);
      if (!lead) return notFound("ese lead");
      if (input.vendedorId) {
        const person = await db.user.findFirst({ where: { id: String(input.vendedorId), active: true, role: { in: ["ADMIN", "SELLER"] } }, select: { name: true } });
        if (!person) return notFound("esa persona del equipo (usá listar_vendedores)");
        seller = person.name;
      }
      if ((lead.assignedToId ?? null) === (input.vendedorId ?? null)) return fail("El lead ya está asignado así.");
      target = lead.label;
      break;
    }
    case "agregar_nota": {
      const lead = await leadName(input.leadId);
      if (!lead) return notFound("ese lead");
      target = lead.label;
      break;
    }
    case "crear_lead": {
      if (!input.nombre && !input.email && !input.telefono) return fail("Para cargar un lead hace falta al menos nombre, email o teléfono. Pedile ese dato a la persona.");
      if (input.email && !EMAIL.test(String(input.email))) return fail("Ese email no es válido. Pedile a la persona que lo revise.");
      target = String(input.nombre ?? input.email ?? input.telefono);
      break;
    }
    case "crear_cliente": {
      if (input.email) {
        if (!EMAIL.test(String(input.email))) return fail("Ese email no es válido. Pedile a la persona que lo revise.");
        const dup = await db.customer.findFirst({ where: { email: String(input.email).trim().toLowerCase() }, select: { id: true, name: true } });
        if (dup) return { content: asData(type, { error: "Ya existe un cliente con ese email.", cliente: { nombre: dup.name, enlace: `/panel/clientes/${dup.id}` } }), isError: true };
      }
      target = String(input.nombre);
      break;
    }
    case "crear_pedido": {
      if (input.email && !EMAIL.test(String(input.email))) return fail("Ese email no es válido. Pedile a la persona que lo revise.");
      if (input.entrega === "DELIVERY" && (!input.direccion || !input.ciudad || !input.provincia)) return fail("Para un envío a domicilio hacen falta dirección, ciudad y provincia. Pedile esos datos a la persona.");
      if (input.leadId && !(await db.lead.findUnique({ where: { id: String(input.leadId) }, select: { id: true } }))) return notFound("ese lead");
      const wanted = input.productos as { productoId: string; varianteId?: string; cantidad: number }[];
      const products = await db.product.findMany({
        where: { id: { in: wanted.map((w) => w.productoId) }, status: "ACTIVE" },
        select: { id: true, name: true, price: true, inStock: true, variants: { where: { active: true }, select: { id: true, name: true, price: true } } },
      });
      const money = (n: number) => `${cfg.currency} ${n.toLocaleString("es-AR")}`;
      const lines: string[] = [];
      let total = 0;
      for (const w of wanted) {
        const p = products.find((x) => x.id === w.productoId);
        if (!p) return fail("Uno de los productos no existe o no está a la venta. Buscalo de nuevo con buscar_productos.");
        if (!p.inStock) return fail(`${p.name} figura sin stock: no se puede cargar en un pedido.`);
        const v = w.varianteId ? p.variants.find((x) => x.id === w.varianteId) : null;
        if (w.varianteId && !v) return fail(`Esa variante de ${p.name} no existe. Buscala de nuevo con buscar_productos.`);
        if (!w.varianteId && p.variants.length) return fail(`${p.name} tiene variantes: preguntale a la persona cuál quiere (${p.variants.map((x) => x.name).join(", ")}).`);
        const unit = v?.price ?? p.price;
        if (unit == null) return fail(`${p.name} no tiene precio cargado: el pedido hay que hacerlo desde Panel → Pedidos.`);
        total += Number(unit) * w.cantidad;
        lines.push(`- ${w.cantidad} × ${p.name}${v ? ` (${v.name})` : ""} — ${money(Number(unit))} c/u`);
      }
      detail = `${lines.join("\n")}\nTotal de productos: ${money(total)} (el envío y los cupones se calculan al crear el pedido)`;
      target = String(input.nombre);
      break;
    }
    case "responder_comentarios": {
      const wanted = input.respuestas as { comentarioId: string; texto: string; modo: "PUBLICO" | "PRIVADO" }[];
      const ids = [...new Set(wanted.map((w) => w.comentarioId))];
      if (ids.length !== wanted.length) return fail("Hay un comentario repetido en la lista: una respuesta por comentario.");
      const rows = await db.socialComment.findMany({
        where: { id: { in: ids } },
        select: { id: true, platform: true, authorName: true, text: true, createdAt: true, isOwn: true, privateRepliedAt: true },
      });
      const byId = new Map(rows.map((r) => [r.id, r]));
      const keep: typeof wanted = [];
      const skipped: string[] = [];
      for (const w of wanted) {
        const c = byId.get(w.comentarioId);
        if (!c || c.isOwn) {
          skipped.push("un comentario que no existe");
          continue;
        }
        if (w.modo === "PRIVADO" && !canPrivateReply(c)) {
          skipped.push(`${c.authorName ?? "sin nombre"} (${c.privateRepliedAt ? "ya se le respondió por privado" : "pasaron más de 7 días"})`);
          continue;
        }
        keep.push(w);
      }
      if (!keep.length) return fail(`No queda ningún comentario para responder: ${skipped.join(", ")}.`);
      // Lo que se guarda (y se envía al confirmar) es solo lo que se puede responder.
      input.respuestas = keep;
      detail = [
        ...keep.map((w) => {
          const c = byId.get(w.comentarioId)!;
          return commentReplyLine({ autor: c.authorName ?? "sin nombre", red: SOCIAL_PLATFORM_LABEL[c.platform] ?? c.platform, comentario: c.text ?? "", modo: w.modo, texto: w.texto });
        }),
        ...(skipped.length ? [`Se dejan afuera: ${skipped.join(", ")}.`] : []),
      ].join("\n");
      target = "";
      break;
    }
    case "responder_mensaje": {
      const conv = await db.socialConversation.findUnique({ where: { id: String(input.conversacionId) }, select: { platform: true, participantName: true, participantUsername: true, lastInboundAt: true, adWindowUntil: true } });
      if (!conv) return notFound("esa conversación");
      if (!canReply(conv)) return fail("Venció el plazo de Meta para contestarle a esa persona: ya no deja responder desde el panel. Hay que contestar desde la app de Instagram o de Facebook.");
      target = `${conv.participantName ?? conv.participantUsername ?? "sin nombre"} (${SOCIAL_PLATFORM_LABEL[conv.platform] ?? conv.platform})`;
      break;
    }
    case "crear_producto": {
      const slug = slugify(String(input.nombre));
      const clash = slug ? await db.product.findFirst({ where: { slug }, select: { id: true, name: true } }) : null;
      if (clash) return { content: asData(type, { error: "Ya hay un producto con ese nombre.", producto: { productoId: clash.id, nombre: clash.name } }), isError: true };
      detail = productCreateLines(input as ProductChanges, cfg.currency).join("\n");
      target = String(input.nombre);
      break;
    }
    case "editar_producto": {
      const before = await loadProductSnapshot(String(input.productoId));
      if (!before) return notFound("ese producto");
      const { productoId: _id, ...changes } = input;
      const problem = checkProductEdit(before, changes as ProductChanges);
      if (problem) return fail(problem);
      // Si cambia el nombre, la dirección del producto en la tienda (slug) se mantiene.
      detail = productChangeLines(before, changes as ProductChanges, cfg.currency).join("\n");
      target = before.name;
      break;
    }
    case "cambiar_estado_pedido":
    case "asignar_pedido":
    case "agregar_nota_pedido": {
      const order = await db.order.findUnique({ where: { id: String(input.pedidoId) }, select: { number: true, name: true, status: true, assignedToId: true } });
      if (!order) return notFound("ese pedido");
      if (type === "cambiar_estado_pedido" && order.status === input.estado) return fail("El pedido ya está en ese estado.");
      if (type === "asignar_pedido") {
        if (input.vendedorId) {
          const person = await db.user.findFirst({ where: { id: String(input.vendedorId), active: true, role: { in: ["ADMIN", "SELLER"] } }, select: { name: true } });
          if (!person) return notFound("esa persona del equipo (usá listar_vendedores)");
          seller = person.name;
        }
        if ((order.assignedToId ?? null) === (input.vendedorId ?? null)) return fail("El pedido ya está asignado así.");
      }
      target = `el pedido ${orderCode(order.number)} de ${order.name}`;
      break;
    }
    case "borrar_lead": {
      // Tercer control, además de parseToolCall y del que hace el panel al ejecutar.
      if (user.role !== "ADMIN") return fail("No tenés permiso para eso.");
      const lead = await leadName(input.leadId);
      if (!lead) return notFound("ese lead");
      target = lead.label;
      break;
    }
    case "marcar_comentario_atendido": {
      const comment = await db.socialComment.findUnique({ where: { id: String(input.comentarioId) }, select: { authorName: true, handled: true } });
      if (!comment) return notFound("ese comentario");
      if (comment.handled) return fail("Ese comentario ya está atendido.");
      target = `comentario de ${comment.authorName ?? "alguien sin nombre"}`;
      break;
    }
  }

  const pending = await db.assistantAction.count({ where: { userId: user.id, status: "PENDING" } });
  if (pending >= MAX_PENDING) return fail("Hay muchas propuestas sin resolver. Pedile a la persona que confirme o cancele las que tiene pendientes.");

  const summary = actionSummary(type, input, { target, seller, detail });
  const action = await db.assistantAction.create({ data: { userId: user.id, type, params: input as Prisma.InputJsonObject, summary }, select: { id: true } });
  return { content: asData(type, { propuesta: action.id, resumen: summary, estado: "Pendiente: todavía no se hizo. La persona tiene que tocar Confirmar en la tarjeta." }) };
}

export async function runTool(name: string, raw: unknown, user: ToolUser, cfg: ToolConfig): Promise<ToolOutput> {
  const call = parseToolCall(name, raw, user.role, { allowActions: cfg.allowActions });
  if (!call.ok) return { content: call.error, isError: true };
  if (call.def.kind === "action") return isActionType(name) ? proposeAction(name, call.input as Record<string, unknown>, user, cfg) : { content: "Esa herramienta no existe.", isError: true };
  const take = cfg.maxResults;

  switch (name) {
    case "pendientes_hoy": {
      // Igual que la pantalla Hoy: el vendedor ve lo suyo y lo sin asignar; el administrador, todo el equipo.
      const t = await getTodayData(user.role === "ADMIN" ? null : user.id);
      return {
        content: asData(name, {
          enlace: "/panel/hoy",
          totalPendientes: t.total,
          seguimientosDeLeads: t.leadFollowUps.slice(0, take).map((l) => ({ id: l.id, enlace: `/panel/leads/${l.id}`, nombre: l.name ?? "(sin nombre)", interes: l.productInterest, nota: l.nextFollowUpNote, asignado: l.assignedTo?.name ?? "Sin asignar" })),
          seguimientosDePedidos: t.orderFollowUps.slice(0, take).map((o) => ({ id: o.id, enlace: `/panel/pedidos/${o.id}`, cliente: o.name, nota: o.nextFollowUpNote, asignado: o.assignedTo?.name ?? "Sin asignar" })),
          paraAtender: t.attention.slice(0, take).map((c) => ({ id: c.id, enlace: `/panel/redes?atender=1&c=${c.id}`, persona: c.participantName ?? c.participantUsername ?? "(sin nombre)", motivo: c.attentionReason, ultimoMensaje: clip(c.lastMessagePreview), loTomo: c.claimedBy?.name ?? null, tiempoParaResponder: tiempoRestante(c) })),
          mensajesSinResponder: t.unanswered.slice(0, take).map((c) => ({ id: c.id, enlace: `/panel/redes?c=${c.id}`, persona: c.participantName ?? c.participantUsername ?? "(sin nombre)", ultimoMensaje: clip(c.lastMessagePreview), tiempoParaResponder: tiempoRestante(c) })),
          mensajesSinResponderMasViejos: t.unansweredOlder,
          leadsNuevosSinContactar: t.newLeads.slice(0, take).map((l) => ({ id: l.id, enlace: `/panel/leads/${l.id}`, nombre: l.name ?? "(sin nombre)", interes: l.productInterest, asignado: l.assignedTo?.name ?? "Sin asignar" })),
          pedidosNuevosSinContactar: t.newOrders.slice(0, take).map((o) => ({ id: o.id, enlace: `/panel/pedidos/${o.id}`, cliente: o.name, asignado: o.assignedTo?.name ?? "Sin asignar" })),
          comentariosPendientes: t.pendingCommentsCount,
          cantidades: { paraAtender: t.attention.length, seguimientosDeLeads: t.leadFollowUps.length, seguimientosDePedidos: t.orderFollowUps.length, mensajesSinResponder: t.unanswered.length, leadsNuevos: t.newLeads.length, pedidosNuevos: t.newOrders.length },
        }),
      };
    }

    case "buscar_leads": {
      const i = call.input as { texto?: string; estado?: string; sinContactar?: boolean; asignado?: "mios" | "sin_asignar" | "todos"; desde?: string; hasta?: string };
      const and: Prisma.LeadWhereInput[] = [];
      if (i.texto) {
        const ids = await phoneIds("Lead", i.texto);
        and.push({
          OR: [
            { name: contains(i.texto) },
            { email: contains(i.texto) },
            { productInterest: contains(i.texto) },
            { campaign: contains(i.texto) },
            { message: contains(i.texto) },
            ...(ids.length ? [{ id: { in: ids } }] : []),
          ],
        });
      }
      if (i.estado) and.push({ status: i.estado as LeadStatus });
      if (i.sinContactar) and.push({ contactedAt: null, status: "NEW" });
      if (i.asignado === "mios") and.push({ assignedToId: user.id });
      if (i.asignado === "sin_asignar") and.push({ assignedToId: null });
      const range = dateRange(i.desde, i.hasta);
      if (range) and.push({ createdAt: range });
      const where: Prisma.LeadWhereInput = { AND: and };
      const [total, rows] = await Promise.all([db.lead.count({ where }), db.lead.findMany({ where, orderBy: { createdAt: "desc" }, take, select: LEAD_SELECT })]);
      return { content: asDataList(name, { total }, "leads", rows.map(leadRow), { keep: "first" }) };
    }

    case "ver_lead": {
      const { leadId } = call.input as { leadId: string };
      const lead = await db.lead.findUnique({
        where: { id: leadId },
        select: { ...LEAD_SELECT, campaign: true, socialConversation: { select: { id: true, messages: { orderBy: { createdAt: "desc" }, take: 10, select: MESSAGE_SELECT } } } },
      });
      if (!lead) return notFound("ese lead");
      const activities = await db.activity.findMany({ where: { leadId }, orderBy: { createdAt: "desc" }, take: 15, select: ACTIVITY_SELECT });
      return {
        // Los mensajes van antes que la actividad: si no entra todo, se recorta la actividad más vieja.
        content: asDataList(
          name,
          {
            ...leadRow(lead),
            campana: lead.campaign,
            conversacion: lead.socialConversation
              ? { id: lead.socialConversation.id, enlace: `/panel/redes?c=${lead.socialConversation.id}`, ultimosMensajes: [...lead.socialConversation.messages].reverse().map(messageRow) }
              : null,
          },
          "actividad",
          activities.map(activityRow),
          { keep: "first", maxChars: 12000 },
        ),
      };
    }

    case "buscar_conversaciones": {
      const i = call.input as { texto?: string; sinResponder?: boolean };
      const where: Prisma.SocialConversationWhereInput = i.texto
        ? { OR: [{ participantName: contains(i.texto) }, { participantUsername: contains(i.texto) }, { lastMessagePreview: contains(i.texto) }] }
        : {};
      // "Sin responder" compara dos columnas: se filtra acá, sobre una tanda acotada de las más recientes.
      const rows = await db.socialConversation.findMany({ where, orderBy: { lastMessageAt: "desc" }, take: i.sinResponder ? 200 : take, select: CONVERSATION_SELECT });
      const shaped = rows.map(conversationRow).filter((c) => !i.sinResponder || c.sinResponder);
      return { content: asDataList(name, { encontradas: shaped.length }, "conversaciones", shaped.slice(0, take), { keep: "first" }) };
    }

    case "ver_conversacion": {
      const { conversationId } = call.input as { conversationId: string };
      const c = await db.socialConversation.findUnique({
        where: { id: conversationId },
        select: { ...CONVERSATION_SELECT, messages: { orderBy: { createdAt: "desc" }, take: 30, select: MESSAGE_SELECT } },
      });
      if (!c) return notFound("esa conversación");
      // Si no entran los 30, se conservan los más nuevos.
      return { content: asDataList(name, conversationRow(c), "mensajes", [...c.messages].reverse().map(messageRow), { keep: "last", maxChars: 9000 }) };
    }

    case "comentarios_pendientes": {
      const i = call.input as { texto?: string; desde?: string; hasta?: string; incluirAtendidos?: boolean };
      const range = dateRange(i.desde, i.hasta);
      const where: Prisma.SocialCommentWhereInput = {
        isOwn: false,
        ...(i.incluirAtendidos ? {} : { handled: false }),
        ...(range ? { createdAt: range } : {}),
        ...(i.texto ? { OR: [{ text: contains(i.texto) }, { authorName: contains(i.texto) }, { mediaCaption: contains(i.texto) }] } : {}),
      };
      // Para responder de a varios se traen hasta 20 aunque las búsquedas comunes muestren menos.
      const limit = Math.max(take, 20);
      const [total, rows] = await Promise.all([
        db.socialComment.count({ where }),
        db.socialComment.findMany({
          where,
          orderBy: { createdAt: "desc" },
          take: limit,
          select: { id: true, platform: true, authorName: true, text: true, createdAt: true, privateRepliedAt: true, repliedAt: true, isOwn: true },
        }),
      ]);
      const now = new Date();
      return { content: asDataList(name, { total }, "comentarios", rows.map((r) => commentRow(r, now)), { keep: "first", maxChars: 9000 }) };
    }

    case "buscar_pedidos": {
      const i = call.input as { texto?: string; estado?: string; desde?: string; hasta?: string };
      const and: Prisma.OrderWhereInput[] = [];
      if (i.texto) {
        const ids = await phoneIds("Order", i.texto);
        const code = /^\s*(?:RC-?)?0*(\d{1,9})\s*$/i.exec(i.texto);
        and.push({
          OR: [{ name: contains(i.texto) }, { email: contains(i.texto) }, ...(code ? [{ number: Number(code[1]) }] : []), ...(ids.length ? [{ id: { in: ids } }] : [])],
        });
      }
      if (i.estado) and.push({ status: i.estado as OrderStatus });
      const range = dateRange(i.desde, i.hasta);
      if (range) and.push({ createdAt: range });
      const where: Prisma.OrderWhereInput = { AND: and };
      const [total, rows] = await Promise.all([db.order.count({ where }), db.order.findMany({ where, orderBy: { createdAt: "desc" }, take, select: ORDER_SELECT })]);
      return { content: asDataList(name, { total }, "pedidos", rows.map(orderRow), { keep: "first" }) };
    }

    case "ver_pedido": {
      const { pedidoId } = call.input as { pedidoId: string };
      const o = await db.order.findUnique({
        where: { id: pedidoId },
        select: {
          ...ORDER_SELECT,
          paymentStatus: true,
          paymentMethod: true,
          shippingMethod: true,
          province: true,
          city: true,
          subtotal: true,
          discount: true,
          shippingCost: true,
          notes: true,
          nextFollowUpNote: true,
          items: { select: { name: true, variantName: true, quantity: true, unitPrice: true, total: true } },
        },
      });
      if (!o) return notFound("ese pedido");
      const activities = await db.activity.findMany({ where: { orderId: pedidoId }, orderBy: { createdAt: "desc" }, take: 15, select: ACTIVITY_SELECT });
      return { content: asData(name, orderDetail(o, activities)) };
    }

    case "buscar_clientes": {
      const { texto } = call.input as { texto: string };
      const ids = await phoneIds("Customer", texto);
      const where: Prisma.CustomerWhereInput = { OR: [{ name: contains(texto) }, { email: contains(texto) }, ...(ids.length ? [{ id: { in: ids } }] : [])] };
      const [total, rows] = await Promise.all([
        db.customer.count({ where }),
        db.customer.findMany({ where, orderBy: { updatedAt: "desc" }, take, select: { id: true, name: true, email: true, phone: true, city: true, province: true, tags: true, _count: { select: { orders: true, leads: true } } } }),
      ]);
      return { content: asDataList(name, { total }, "clientes", rows.map(customerRow), { keep: "first" }) };
    }

    case "buscar_productos": {
      const { texto, todos } = call.input as { texto?: string; todos?: boolean };
      const rows = await db.product.findMany({
        where: { ...(todos ? {} : { status: "ACTIVE" as const }), ...(texto ? { OR: [{ name: contains(texto) }, { brand: contains(texto) }, { model: contains(texto) }, { sku: contains(texto) }] } : {}) },
        orderBy: { sortOrder: "asc" },
        take,
        select: {
          id: true,
          name: true,
          brand: true,
          sku: true,
          status: true,
          price: true,
          compareAtPrice: true,
          stock: true,
          inStock: true,
          coverageM2: true,
          variants: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true, price: true, stock: true, active: true } },
        },
      });
      return {
        content: asDataList(
          name,
          { moneda: cfg.currency },
          "productos",
          rows.map((p) => ({
            productoId: p.id,
            enlace: `/panel/productos/${p.id}`,
            nombre: p.name,
            marca: p.brand,
            sku: p.sku,
            estado: PRODUCT_STATUS_LABEL[p.status] ?? p.status,
            precio: p.price == null ? null : Number(p.price),
            precioAnterior: p.compareAtPrice == null ? null : Number(p.compareAtPrice),
            stock: p.stock,
            hayStock: p.inStock,
            coberturaM2: p.coverageM2,
            variantes: p.variants.map((v) => ({ varianteId: v.id, nombre: v.name, precio: v.price == null ? null : Number(v.price), stock: v.stock, activa: v.active })),
          })),
          { keep: "first" },
        ),
      };
    }

    case "listar_vendedores": {
      const sellers = await listSellers();
      return { content: asData(name, { vendedores: sellers.map((s) => ({ id: s.id, nombre: s.name })) }) };
    }

    case "ayuda_app": {
      const { consulta } = call.input as { consulta: string };
      const hits = searchHelp(consulta);
      return { content: asData(name, hits.length ? { resultados: hits } : { resultados: [], nota: "No hay una entrada de ayuda para eso." }) };
    }

    case "ventas_del_mes": {
      // Segundo control, además del de parseToolCall: esta consulta es solo para administradores.
      if (user.role !== "ADMIN") return { content: "No tenés permiso para eso.", isError: true };
      const since = monthStartAR();
      const [received, closed] = await Promise.all([
        db.order.count({ where: { createdAt: { gte: since } } }),
        db.order.groupBy({ by: ["currency"], where: { createdAt: { gte: since }, status: { in: CLOSED_WON as OrderStatus[] } }, _count: { _all: true }, _sum: { total: true } }),
      ]);
      return {
        content: asData(name, {
          pedidosRecibidos: received,
          ventasCerradas: closed.reduce((n, c) => n + c._count._all, 0),
          importePorMoneda: closed.map((c) => ({ moneda: c.currency, ventas: c._count._all, total: Number(c._sum.total ?? 0) })),
        }),
      };
    }
  }
  return { content: "Esa herramienta no existe.", isError: true };
}
