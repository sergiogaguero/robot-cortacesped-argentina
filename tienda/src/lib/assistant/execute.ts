import "server-only";
import type { ActionState } from "@/lib/panel/common";
import { createCustomer } from "@/lib/panel/customers";
import { setFollowUp } from "@/lib/panel/follow-ups";
import { createPanelOrder } from "@/lib/panel/order-create";
import { addLeadActivity, assignLead, bulkLeads, createLead, updateLeadStatus } from "@/lib/panel/leads";
import { setCommentHandled } from "@/lib/panel/social";
import { redirectTarget, toFormEntries, type ActionType } from "./actions-core";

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
};

const CREATED_LABEL: Partial<Record<ActionType, string>> = { crear_lead: "Lead creado", crear_cliente: "Cliente creado", crear_pedido: "Pedido creado" };

/** Ejecuta una propuesta ya confirmada. Corre con la sesión de quien confirma (las acciones del panel la exigen). */
export async function executeAction(type: ActionType, params: Record<string, unknown>): Promise<ActionState> {
  const fd = new FormData();
  for (const [k, v] of Object.entries(toFormEntries(type, params))) fd.set(k, v);
  try {
    return await PANEL_ACTION[type](undefined, fd);
  } catch (e) {
    // Las altas del panel redirigen a la ficha nueva: acá eso significa que salió bien. No se navega a ningún lado.
    const href = redirectTarget(e);
    if (href) return { ok: true, message: `${CREATED_LABEL[type] ?? "Hecho"}. [Abrir la ficha](${href})` };
    throw e;
  }
}
