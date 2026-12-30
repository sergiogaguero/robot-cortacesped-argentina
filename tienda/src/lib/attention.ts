import "server-only";
import type { Prisma } from "@prisma/client";
import { accionPendiente, avisoPendientes, nombreContacto, resultadoTomar, type Prioridad } from "./attention-core";
import { audit } from "./audit";
import { db } from "./db";
import { notifyPendingAttention } from "./notify";
import { pushAlEquipo } from "./push";
import { enHorario } from "./push-core";
import { getSettings } from "./settings";

/** Lista "Para atender" de Mensajes de redes: qué charlas esperan a una persona del equipo y quién las tomó. */

export const FUERA: Prisma.SocialConversationUncheckedUpdateManyInput = {
  stage: "NONE",
  attentionPriority: null,
  attentionReason: null,
  attentionAt: null,
  attentionAuto: false,
  claimedById: null,
  claimedAt: null,
  reminders: 0,
};

/** Un mensaje nuevo pone la charla en la lista. Si ya estaba, conserva desde cuándo espera y quién la tomó. */
export async function entrarPorMensaje(convId: string, recibido: Date): Promise<void> {
  await db.socialConversation.updateMany({
    where: { id: convId, stage: { not: "ATTENTION" } },
    data: { ...FUERA, stage: "ATTENTION", attentionPriority: "MEDIUM", attentionReason: "Mensaje nuevo", attentionAt: recibido, attentionAuto: true },
  });
}

/**
 * Al contestar, sale de la lista la que entró sola por un mensaje. La que marcó una persona sigue hasta "Resuelto".
 * `contestado` = último mensaje recibido que cubre la respuesta. Si entró otro después, la charla sigue esperando.
 */
export async function salirPorRespuesta(convId: string, contestado: Date | null): Promise<void> {
  if (!contestado) return;
  await db.socialConversation.updateMany({ where: { id: convId, stage: "ATTENTION", attentionAuto: true, lastInboundAt: { lte: contestado } }, data: FUERA });
}

/** Marca una charla para que la atienda una persona y avisa al equipo (menos a quien lo pide). `auto`: sale de la lista al contestar. */
export async function pedirAtencion(convId: string, d: { prioridad: Prioridad; motivo: string }, opts?: { exceptoUserId?: string; auto?: boolean }): Promise<void> {
  const ahora = new Date();
  const marca = { attentionPriority: d.prioridad, attentionReason: d.motivo, attentionAuto: opts?.auto ?? false };
  // Si ya estaba en la lista, conserva desde cuándo espera y quién la tomó.
  const { count } = await db.socialConversation.updateMany({ where: { id: convId, stage: "ATTENTION" }, data: marca });
  if (!count) await db.socialConversation.updateMany({ where: { id: convId }, data: { ...FUERA, ...marca, stage: "ATTENTION", attentionAt: ahora } });
  const conv = await db.socialConversation.findUniqueOrThrow({ where: { id: convId } });
  const cfg = (await getSettings()).notifications.push;
  const { enviados } = await pushAlEquipo(
    {
      titulo: `Para atender: ${nombreContacto(conv)}`,
      texto: d.motivo,
      url: `/panel/redes?atender=1&c=${convId}`,
      tag: `conv-${convId}`,
      silencioso: d.prioridad !== "HIGH" || !enHorario(ahora, cfg.soundFrom, cfg.soundTo),
      tomarId: conv.claimedById ? undefined : convId,
    },
    opts,
  );
  // La pasó la IA: ya se avisó por este mensaje.
  if (opts?.auto && enviados) await db.socialConversation.update({ where: { id: convId }, data: { lastPushAt: ahora, aiPendingAt: null } });
}

/** "Lo tomo yo". La base decide quién ganó: solo marca la charla si seguía libre. */
export async function tomar(convId: string, user: { id: string; name: string }): Promise<{ ok: boolean; mensaje: string }> {
  const { count } = await db.socialConversation.updateMany({
    where: { id: convId, stage: "ATTENTION", claimedById: null },
    data: { claimedById: user.id, claimedAt: new Date() },
  });
  const conv = await db.socialConversation.findUnique({ where: { id: convId }, include: { claimedBy: { select: { id: true, name: true } } } });
  if (!conv) return { ok: false, mensaje: "La conversación no existe" };
  if (count) {
    await audit(user.id, "social.claim", "SocialConversation", convId);
    // Reemplaza el aviso en los celulares de los demás, sin sonido.
    await pushAlEquipo(
      { titulo: nombreContacto(conv), texto: `Lo tomó ${user.name}`, url: `/panel/redes?c=${convId}`, tag: `conv-${convId}`, silencioso: true },
      { exceptoUserId: user.id },
    );
  }
  return resultadoTomar(count, conv.claimedBy && { id: conv.claimedBy.id, nombre: conv.claimedBy.name }, user.id);
}

const LIBRE = { claimedById: null, claimedAt: null, reminders: 0 };

/** La vuelve a dejar libre (se tomó por error, o quien la tenía no puede). Conserva la espera y vuelve a correr el segundo aviso. */
export async function soltar(convId: string, user: { id: string; name: string }): Promise<void> {
  const { count } = await db.socialConversation.updateMany({ where: { id: convId, stage: "ATTENTION", claimedById: { not: null } }, data: LIBRE });
  if (!count) return;
  const conv = await db.socialConversation.findUniqueOrThrow({ where: { id: convId } });
  await pushAlEquipo(
    { titulo: nombreContacto(conv), texto: `${user.name} la dejó libre`, url: `/panel/redes?atender=1&c=${convId}`, tag: `conv-${convId}`, silencioso: true, tomarId: convId },
    { exceptoUserId: user.id },
  );
}

/** Al dar de baja a alguien del equipo, sus charlas quedan libres para los demás. */
export async function soltarLasDe(userId: string): Promise<void> {
  await db.socialConversation.updateMany({ where: { stage: "ATTENTION", claimedById: userId }, data: LIBRE });
}

export async function resolver(convId: string): Promise<void> {
  // Las que no están en la lista solo dejan de figurar "Sin responder".
  await db.socialConversation.updateMany({ where: { id: convId, stage: { not: "ATTENTION" } }, data: { resolvedAt: new Date(), unread: 0 } });
  await db.socialConversation.updateMany({ where: { id: convId, stage: "ATTENTION" }, data: { ...FUERA, resolvedAt: new Date(), unread: 0 } });
}

/**
 * Segundo aviso (push y email) por las charlas que nadie tomó. La llama la tarea de cada 5 minutos.
 * De noche no insiste: lo que se juntó sale en un solo aviso cuando empieza el horario con sonido.
 */
export async function insistirPendientes(ahora = new Date()): Promise<{ pendientes: number; push: number; email: boolean }> {
  const nada = { pendientes: 0, push: 0, email: false };
  const cfg = (await getSettings()).notifications.push;
  if (!cfg.escalateMin || !enHorario(ahora, cfg.soundFrom, cfg.soundTo)) return nada;
  const libres = await db.socialConversation.findMany({ where: { stage: "ATTENTION", claimedById: null, reminders: 0, attentionAt: { not: null } } });
  const ids = libres.filter((c) => accionPendiente({ desde: c.attentionAt!, tomadoPor: c.claimedById, avisosExtra: c.reminders }, ahora, cfg.escalateMin)).map((c) => c.id);
  if (!ids.length) return nada;
  // Se marcan antes de avisar y solo si siguen libres: dos corridas a la vez no repiten el aviso.
  const mias = await db.socialConversation.updateManyAndReturn({
    where: { id: { in: ids }, stage: "ATTENTION", claimedById: null, reminders: 0 },
    data: { reminders: { increment: 1 } },
  });
  if (!mias.length) return nada;
  const cs = mias
    .sort((a, b) => a.attentionAt!.getTime() - b.attentionAt!.getTime())
    .map((c) => ({ id: c.id, nombre: nombreContacto(c), motivo: c.attentionReason, desde: c.attentionAt! }));
  const [push, email] = await Promise.all([pushAlEquipo(avisoPendientes(cs)), cfg.escalateEmail ? notifyPendingAttention(cs).catch(() => false) : false]);
  if (!push.enviados && !email) {
    // No le llegó a nadie: se desmarcan, así la próxima corrida vuelve a intentar.
    await db.socialConversation.updateMany({ where: { id: { in: cs.map((c) => c.id) }, stage: "ATTENTION", reminders: 1 }, data: { reminders: 0 } });
  }
  return { pendientes: cs.length, push: push.enviados, email };
}
