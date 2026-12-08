import "server-only";
import type { ActionState } from "@/lib/panel/common";
import { setFollowUp } from "@/lib/panel/follow-ups";
import { addLeadActivity, assignLead, bulkLeads, updateLeadStatus } from "@/lib/panel/leads";
import { setCommentHandled } from "@/lib/panel/social";
import { toFormEntries, type ActionType } from "./actions-core";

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
};

/** Ejecuta una propuesta ya confirmada. Corre con la sesión de quien confirma (las acciones del panel la exigen). */
export async function executeAction(type: ActionType, params: Record<string, unknown>): Promise<ActionState> {
  const fd = new FormData();
  for (const [k, v] of Object.entries(toFormEntries(type, params))) fd.set(k, v);
  return PANEL_ACTION[type](undefined, fd);
}
