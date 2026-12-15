import "server-only";
import type { ActionState } from "@/lib/panel/common";
import { createCustomer } from "@/lib/panel/customers";
import { setFollowUp } from "@/lib/panel/follow-ups";
import { createPanelOrder } from "@/lib/panel/order-create";
import { addOrderActivity, assignOrder, updateOrderStatus } from "@/lib/panel/orders";
import { saveProduct } from "@/lib/panel/products";
import { addLeadActivity, assignLead, bulkLeads, createLead, updateLeadStatus } from "@/lib/panel/leads";
import { privateReplyComment, replySocialComment, sendSocialReply, setCommentHandled } from "@/lib/panel/social";
import { bulkReplyResult, redirectTarget, toFormEntries, type ActionType } from "./actions-core";
import { db } from "@/lib/db";
import { productFormEntries, type ProductChanges } from "./product-core";
import { loadProductSnapshot } from "./product-snapshot";

type PanelAction = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** Cada acción del asistente es la misma server action que usa el panel: mismas validaciones, permisos e historial. */
const PANEL_ACTION: Record<ActionType, PanelAction> = {
  agendar_seguimiento: setFollowUp,
  cambiar_estado_lead: updateLeadStatus,
  asignar_lead: assignLead,
  agregar_nota: addLeadActivity,
  marcar_comentario_atendido: setCommentHandled,
  // bulkLeads vuelve a exigir que quien confirma sea administrador.
  borrar_lead: bulkLeads,
  crear_lead: createLead,
  crear_cliente: createCustomer,
  // Usa los precios del catálogo y descuenta stock, igual que "Nuevo pedido". No avisa al comprador.
  crear_pedido: createPanelOrder,
  // Mismo guardado que el formulario de producto del panel.
  crear_producto: saveProduct,
  editar_producto: saveProduct,
  cambiar_estado_pedido: updateOrderStatus,
  asignar_pedido: assignOrder,
  agregar_nota_pedido: addOrderActivity,
  // Mismo envío que el panel: respeta la ventana de 24 h de Meta y deja el mensaje en la conversación.
  responder_mensaje: sendSocialReply,
  // Varias respuestas: se envían una por una más abajo.
  responder_comentarios: async () => ({ error: "Sin respuestas" }),
};

const CREATED_LABEL: Partial<Record<ActionType, string>> = { crear_lead: "Lead creado", crear_cliente: "Cliente creado", crear_pedido: "Pedido creado", crear_producto: "Producto creado" };

/** Ejecuta una propuesta ya confirmada. Corre con la sesión de quien confirma (las acciones del panel la exigen). */
export async function executeAction(type: ActionType, params: Record<string, unknown>): Promise<ActionState> {
  if (type === "responder_comentarios") {
    const items = (params.respuestas ?? []) as { comentarioId: string; texto: string; modo: "PUBLICO" | "PRIVADO" }[];
    const authors = new Map(
      (await db.socialComment.findMany({ where: { id: { in: items.map((i) => i.comentarioId) } }, select: { id: true, authorName: true } })).map((c) => [c.id, c.authorName ?? "sin nombre"]),
    );
    const results: { autor: string; ok: boolean; error?: string }[] = [];
    // De a una, con las mismas acciones (y los mismos controles de Meta) que los botones de Comentarios.
    for (const it of items) {
      const fd = new FormData();
      fd.set("commentId", it.comentarioId);
      fd.set("text", it.texto);
      let r: ActionState;
      try {
        r = await (it.modo === "PRIVADO" ? privateReplyComment : replySocialComment)(undefined, fd);
      } catch {
        r = { error: "error inesperado" };
      }
      results.push({ autor: authors.get(it.comentarioId) ?? "comentario borrado", ok: !r?.error, error: r?.error });
    }
    return bulkReplyResult(results);
  }
  let entries = toFormEntries(type, params);
  if (type === "editar_producto") {
    // Se parte del producto como está en este momento y se cambian solo los campos pedidos.
    const productId = String(params.productoId);
    const before = await loadProductSnapshot(productId);
    if (!before) return { error: "El producto ya no existe." };
    const { productoId: _id, ...changes } = params;
    entries = productFormEntries(productId, before, changes as ProductChanges);
  }
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  try {
    return await PANEL_ACTION[type](undefined, fd);
  } catch (e) {
    // Las altas del panel redirigen a la ficha nueva: acá eso significa que salió bien. No se navega a ningún lado.
    const href = redirectTarget(e);
    if (href) return { ok: true, message: `${CREATED_LABEL[type] ?? "Hecho"}. [Abrir la ficha](${href})` };
    throw e;
  }
}
