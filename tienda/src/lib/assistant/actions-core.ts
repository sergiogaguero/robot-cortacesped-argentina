/**
 * Propuestas de acción del asistente (sin acceso a la base: se puede probar solo).
 * El asistente nunca ejecuta un cambio: deja una propuesta, y la persona que la pidió la confirma o la cancela.
 */
import { LEAD_STATUS_LABEL } from "@/lib/format";

export type ActionType = "agendar_seguimiento" | "cambiar_estado_lead" | "asignar_lead" | "agregar_nota" | "marcar_comentario_atendido" | "borrar_lead";

export const ACTION_TYPES: ActionType[] = ["agendar_seguimiento", "cambiar_estado_lead", "asignar_lead", "agregar_nota", "marcar_comentario_atendido", "borrar_lead"];

export const isActionType = (v: string): v is ActionType => (ACTION_TYPES as string[]).includes(v);

/** Una propuesta sin confirmar deja de valer pasado este tiempo. */
const PROPOSAL_TTL_MS = 24 * 60 * 60 * 1000;

const str = (v: unknown): string => (typeof v === "string" ? v : "");
/** "2026-12-10" → "10/12/2026" */
const dmy = (ymd: string) => ymd.split("-").reverse().join("/");

/** Lo que la persona lee en la tarjeta antes de confirmar. Los textos que se van a guardar van enteros. */
export function actionSummary(type: ActionType, params: Record<string, unknown>, names: { target: string; seller?: string | null }): string {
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
    case "borrar_lead":
      // El borrado del listado de leads: exige ser administrador y la casilla de confirmación, y no redirige.
      return { ids: str(params.leadId), op: "delete", confirmDelete: "on" };
  }
}
