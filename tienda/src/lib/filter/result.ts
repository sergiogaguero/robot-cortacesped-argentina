import "server-only";
import { db } from "@/lib/db";
import { awaitingReply } from "@/lib/panel/social-search";
import { getSettings } from "@/lib/settings";
import { ofertasDelCatalogo } from "./context";
import { mismoTexto } from "./metrics";
import { miles } from "./render";

/** Qué hizo el equipo con la respuesta que preparó la IA. */

/**
 * Anota que el equipo contestó. Con `runId`, partió de esa propuesta; sin él, contestó por su cuenta (desde la caja, Instagram
 * o Business Suite). `hasta`: último mensaje recibido que cubre la respuesta (el saludo automático de Meta no cuenta).
 */
export async function registrarRespuesta(conversationId: string, enviado: string, { runId, hasta }: { runId?: string; hasta?: Date } = {}): Promise<void> {
  // Solo la última: una propuesta que quedó vieja no se mide.
  const run = await db.filterRun.findFirst({
    where: { conversationId, state: { not: null }, ...(runId ? { id: runId } : {}), ...(hasta ? { conversation: { lastInboundAt: { lte: hasta } } } : {}) },
    orderBy: { createdAt: "desc" },
  });
  // El aviso de Meta puede llegar antes y anotar OTRA: con `runId` se corrige.
  if (!run || (run.result && !(runId && run.result === "OTRA"))) return;
  const result = run.proposed && mismoTexto([run.proposed], [enviado]) ? "SIN_CAMBIOS" : runId ? "EDITADA" : "OTRA";
  await db.filterRun.update({ where: { id: run.id }, data: { result, sent: enviado, resolvedAt: new Date() } });
}

export async function descartarPropuesta(conversationId: string, runId: string): Promise<void> {
  await db.filterRun.updateMany({ where: { id: runId, conversationId, result: null }, data: { result: "DESCARTADA", resolvedAt: new Date() } });
}

/** ¿La propuesta sigue contestando el último mensaje, nadie la usó y sus precios son los de hoy? */
export async function propuestaVigente(conversationId: string, runId: string | undefined): Promise<boolean> {
  if (!runId) return false;
  const [run, ultimo] = await Promise.all([
    db.filterRun.findFirst({ where: { id: runId, conversationId, result: null }, include: { conversation: true } }),
    db.socialMessage.findFirst({ where: { conversationId, direction: "INBOUND" }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true } }),
  ]);
  if (!run || run.messageId !== ultimo?.id || !awaitingReply(run.conversation)) return false;
  const importes = [...(run.proposed ?? "").matchAll(/US\$ ([\d.,]*\d)/g)].map((m) => m[1]);
  if (!importes.length) return true;
  const catalogo = await ofertasDelCatalogo(await getSettings());
  const precios = catalogo.map((o) => miles(o.precio));
  return importes.every((i) => precios.includes(i!)) && catalogo.some((o) => o.nombre === run.model && o.precio === Number(run.price));
}

/** La reserva antes de enviarla con un toque: si dos personas tocan a la vez, sale una sola. */
export async function reservarPropuesta(conversationId: string, runId: string, enviado: string): Promise<boolean> {
  const { count } = await db.filterRun.updateMany({ where: { id: runId, conversationId, result: null }, data: { result: "SIN_CAMBIOS", sent: enviado, resolvedAt: new Date() } });
  return count === 1;
}

/** Meta rechazó el mensaje: la propuesta vuelve a estar disponible. */
export async function liberarPropuesta(conversationId: string, runId: string): Promise<void> {
  await db.filterRun.updateMany({ where: { id: runId, conversationId }, data: { result: null, sent: null, resolvedAt: null } });
}
