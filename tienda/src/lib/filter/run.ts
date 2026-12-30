import "server-only";
import { AI_FAILURE_MESSAGE } from "@/lib/ai/failure";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { dayBoundAR, todayYmdAR } from "@/lib/panel/common";
import { pushAlEquipo } from "@/lib/push";
import { getSettingsFresh, saveSettings } from "@/lib/settings";
import { contestar, laAtiendeLaIa } from "./auto";
import { necesitaAprobacion } from "./auto-core";
import { contextoDe } from "./context";
import { controlDe, modoEfectivo } from "./control";
import { leer } from "./read";
import { pensar } from "./think";
import { aMensajes, puedeActuar } from "./thread";

/**
 * Prepara la respuesta a un mensaje y la guarda como propuesta. Con la respuesta automática activada, además la envía (auto.ts).
 * La charla ya está en "Para atender" por el mensaje; si algo falla, queda ahí como siempre.
 */

const FALLAS_PARA_FRENAR = 3;

export const usadasHoy = () => db.filterRun.count({ where: { createdAt: { gte: dayBoundAR(todayYmdAR())! } } });

/** `true` = no hace falta avisar al equipo: contestó la IA, la charla ya se pasó con su aviso, o ese mensaje quedó viejo. */
export async function correrFiltro(conversationId: string, messageId: string): Promise<boolean> {
  const antes = await getSettingsFresh();
  const conv = await db.socialConversation.findUniqueOrThrow({ where: { id: conversationId } });
  if (modoEfectivo(controlDe(antes), conv.platform, 0, new Date()).modo === "off") return false;
  // La gente escribe en varios mensajes seguidos: se espera y contesta solo el último.
  await new Promise((r) => setTimeout(r, antes.filter.waitSec * 1000));

  // Todo de nuevo: en la espera la pudieron apagar o alguien pudo contestar.
  const [s, hoy, filas] = await Promise.all([
    getSettingsFresh(),
    usadasHoy(),
    db.socialMessage.findMany({ where: { conversationId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: antes.ai.maxMessages }),
  ]);
  filas.reverse();
  if (modoEfectivo(controlDe(s), conv.platform, hoy, new Date()).modo === "off") return false;
  if (!puedeActuar(filas, messageId)) return true;

  // Una sola propuesta por mensaje, aunque Meta lo mande dos veces.
  let id: string;
  try {
    id = (await db.filterRun.create({ data: { conversationId, messageId, reason: "Preparando la respuesta" } })).id;
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return true;
    throw e;
  }

  try {
    const r = await pensar(aMensajes(filas), await contextoDe(s, conv.participantName), leer);
    if (!r.ok) {
      await fallar(id, AI_FAILURE_MESSAGE[r.falla]);
      return false;
    }
    const despues = await getSettingsFresh();
    if (modoEfectivo(controlDe(despues), conv.platform, 0, new Date()).modo === "off") {
      // La apagaron mientras preparaba la respuesta: no se muestra.
      await db.filterRun.delete({ where: { id } });
      return false;
    }
    await db.filterRun.update({
      where: { id },
      data: { state: r.estado, reason: r.motivo, proposed: r.mensajes.join("\n\n") || null, m2: r.m2, zone: r.zona?.slice(0, 120) ?? null, model: r.modelo, price: r.precio },
    });
    if (await laAtiendeLaIa(conversationId, despues)) {
      if (!necesitaAprobacion(despues.filter.auto.approve, r.textos)) {
        const enviado = await contestar(id, conversationId, filas.find((f) => f.id === messageId)!, r);
        if (enviado === "apagada") return false;
        if (typeof enviado === "string") return true;
        await fallar(id, `No se pudo enviar: ${enviado.error}`.slice(0, 300));
        return false;
      }
      await db.socialConversation.updateMany({ where: { id: conversationId, stage: "ATTENTION", attentionAuto: true }, data: { attentionReason: "Falta aprobar la respuesta" } });
    }
    if (r.estado === "PASA") {
      // Ordena la lista por lo que leyó. No vuelve a avisar ni pisa lo que marcó una persona.
      await db.socialConversation.updateMany({
        where: { id: conversationId, stage: "ATTENTION", attentionAuto: true },
        data: { attentionPriority: r.prioridad ?? "MEDIUM", attentionReason: r.motivo },
      });
    }
    return false;
  } catch (e) {
    await fallar(id, "Hubo un error al preparar la respuesta");
    throw e;
  }
}

/** ¿El mensaje sigue sin respuesta y es el último? Si no, no hay nada que avisar. */
export async function sigueEsperando(conversationId: string, messageId: string): Promise<boolean> {
  const filas = await db.socialMessage.findMany({ where: { conversationId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 30 });
  return puedeActuar(filas.reverse(), messageId);
}

/** Tres fallas seguidas: se pausa sola y avisa a los administradores. */
async function fallar(id: string, motivo: string): Promise<void> {
  await db.filterRun.update({ where: { id }, data: { failed: true, reason: motivo } });
  const ultimas = await db.filterRun.findMany({ where: { OR: [{ failed: true }, { state: { not: null } }] }, orderBy: { createdAt: "desc" }, take: FALLAS_PARA_FRENAR, select: { failed: true } });
  if (ultimas.length < FALLAS_PARA_FRENAR || ultimas.some((u) => !u.failed)) return;
  const s = await getSettingsFresh();
  if (!s.filter.enabled || s.filter.pausedUntil === "manual") return;
  await saveSettings({ ...s, filter: { ...s.filter, pausedUntil: "manual" } });
  await audit(null, "filter.auto_pause", "settings", "filter", { motivo });
  await pushAlEquipo({ titulo: "La IA de respuestas se pausó", texto: `Falló ${FALLAS_PARA_FRENAR} veces seguidas. ${motivo}`, url: "/admin/ia", tag: "ia-respuestas", silencioso: false }, { soloAdmins: true });
}
