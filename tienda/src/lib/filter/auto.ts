import "server-only";
import type { SocialConversation } from "@prisma/client";
import { FUERA, pedirAtencion } from "@/lib/attention";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { getSettingsFresh } from "@/lib/settings";
import type { Settings } from "@/lib/settings-schema";
import { GraphError, sendDirectMessage } from "@/lib/social-graph";
import { messagePreview } from "@/lib/social-parse";
import { contestaSola as canalSolo, controlDe, modoEfectivo } from "./control";
import { esEcoDeLaIa, PLAZO_RECORDATORIO_MS, puedeContestarSola, tocaRecordar, trasContestar } from "./auto-core";
import { contextoDe } from "./context";
import { armar, controlar, saludoPorHora, type DatosTexto } from "./render";
import type { Propuesta } from "./think";

/** Respuesta automática: lo único de la IA de respuestas que le escribe al cliente. */

const inicioDe = (s: Settings, canal: SocialConversation["platform"]) => {
  const desde = s.filter.auto.since[canal];
  return desde ? new Date(desde) : null;
};

/** ¿La IA contesta sola el próximo mensaje de esta charla? */
export async function laAtiendeLaIa(conversationId: string, s: Settings, usadasHoy = 0, ahora = new Date()): Promise<boolean> {
  const control = controlDe(s);
  const conv = await db.socialConversation.findUniqueOrThrow({ where: { id: conversationId } });
  if (!canalSolo(control, conv.platform)) return false;
  const [primero, enCharla] = await Promise.all([
    db.socialMessage.findFirst({ where: { conversationId }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    db.filterRun.count({ where: { conversationId, result: "AUTOMATICA", ...(conv.aiFrom ? { createdAt: { gte: conv.aiFrom } } : {}) } }),
  ]);
  return (
    modoEfectivo(control, conv.platform, usadasHoy, ahora, enCharla).modo === "auto" &&
    puedeContestarSola({ ...conv, primerMensaje: primero?.createdAt ?? null }, inicioDe(s, conv.platform))
  );
}

/** Meta no devolvió el número del mensaje: se marca igual como enviado. */
const sinNumero = (id: string) => `ai:${id}`;

type Freno = "superado" | "apagada";
export type Envio = "enviado" | Freno | /** Se cortó: no se sabe si salió */ "dudoso" | { error: string };

const SIN_CONFIRMAR = "IA (sin confirmar)";

/**
 * Manda un mensaje de la IA. Lo guarda antes de enviarlo, para reconocer la copia que devuelve Meta y para que
 * nadie del equipo conteste a la vez. `freno` se consulta con el mensaje ya guardado: es el último control.
 */
async function enviar(conv: SocialConversation, hasta: Date | null, texto: string, s: Settings, freno: () => Promise<Freno | null>): Promise<Envio> {
  const pageId = s.integrations.metaLeads.pageId;
  if (!s.integrations.social.enabled || !pageId) return { error: "La integración de redes está apagada o le falta la página" };
  const { id } = await db.socialMessage.create({ data: { conversationId: conv.id, direction: "OUTBOUND", text: texto, byAi: true, sentByName: "IA", answersUntil: hasta } });
  const borrar = () => db.socialMessage.deleteMany({ where: { id, externalId: null } });
  try {
    const f = await freno();
    if (f) {
      await borrar();
      return f;
    }
  } catch (e) {
    await borrar();
    throw e;
  }
  try {
    await confirmar(id, await sendDirectMessage(pageId, conv.participantId, texto), conv);
  } catch (e) {
    // Meta lo rechazó: seguro que no salió. Con cualquier otro corte puede haber salido, y lo tiene que mirar una persona.
    if (e instanceof GraphError && e.code !== undefined) {
      await borrar();
      return { error: e.message.replace(/^Graph API: /, "") };
    }
    console.error("filter_send_unknown", conv.id, e);
    const { count } = await db.socialMessage.updateMany({ where: { id, externalId: null }, data: { externalId: sinNumero(id), sentByName: SIN_CONFIRMAR } });
    if (count) return "dudoso";
    // Si Meta ya devolvió la copia, salió.
  }
  await db.socialConversation.updateMany({ where: { id: conv.id, lastInboundAt: conv.lastInboundAt }, data: { lastMessageAt: new Date(), lastMessagePreview: messagePreview(texto) } });
  if (conv.leadId) {
    await db.activity
      .create({ data: { type: "NOTE", leadId: conv.leadId, message: `Respuesta automática por ${conv.platform === "INSTAGRAM" ? "Instagram" : "Messenger"}: ${texto}` } })
      .catch((e) => console.error("filter_activity_error", e));
  }
  return "enviado";
}

/** No se sabe si salió el mensaje: la charla queda para una persona. */
async function queLoMireAlguien(conversationId: string): Promise<void> {
  await db.socialConversation.update({ where: { id: conversationId }, data: { aiOff: true } });
  await pedirAtencion(conversationId, { prioridad: "HIGH", motivo: "Revisá si le llegó el último mensaje de la IA" }, { auto: true });
}

async function confirmar(id: string, mid: string | null, conv: SocialConversation): Promise<void> {
  try {
    await db.socialMessage.updateMany({ where: { id, externalId: null }, data: { externalId: mid ?? sinNumero(id) } });
  } catch (e) {
    if ((e as { code?: string }).code !== "P2002") throw e;
    // La copia de Meta llegó antes con otro texto y se guardó aparte, como si fuera de una persona: queda una sola, de la IA.
    await db.$transaction([
      db.socialMessage.delete({ where: { id } }),
      db.socialMessage.update({ where: { externalId: mid! }, data: { byAi: true, sentByName: "IA" } }),
      db.socialConversation.update({ where: { id: conv.id }, data: { aiOff: conv.aiOff } }),
    ]);
  }
}

/** La copia que devuelve Meta de un mensaje de la IA: completa el que ya está guardado. */
export async function reconocerEco(conversationId: string, m: { mid: string | null; text: string | null; timestamp: Date }): Promise<boolean> {
  const pendientes = await db.socialMessage.findMany({
    where: { conversationId, byAi: true, OR: [{ externalId: null }, { externalId: { startsWith: "ai:" } }] },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
  const mio = pendientes.find((p) => esEcoDeLaIa(p, m));
  if (!mio) return false;
  await db.socialMessage.update({ where: { id: mio.id }, data: { externalId: m.mid ?? sinNumero(mio.id), sentByName: "IA" } });
  return true;
}

const ENVIANDO_MS = 60_000;

/** ¿La IA está mandando un mensaje en este momento? */
export const enviandoAhora = async (conversationId: string) =>
  (await db.socialMessage.count({ where: { conversationId, byAi: true, externalId: null, createdAt: { gte: new Date(Date.now() - ENVIANDO_MS) } } })) > 0;

/** El saludo automático de Meta sale enseguida. Más tarde que esto, escribió una persona. */
const SALUDO_MS = 5_000;

/** Escribió una persona desde Instagram o Business Suite: la charla es suya. */
export async function escribioUnaPersona(conversationId: string, messageId: string, enviado: Date): Promise<void> {
  // La copia de un mensaje del panel puede llegar antes de que el panel lo guarde a nombre de quien lo mandó.
  const m = await db.socialMessage.findUnique({ where: { id: messageId }, select: { sentById: true, byAi: true } });
  if (!m || m.sentById || m.byAi) return;
  await db.socialConversation.updateMany({
    where: { id: conversationId, OR: [{ lastInboundAt: null }, { lastInboundAt: { lte: new Date(enviado.getTime() - SALUDO_MS) } }] },
    data: { aiOff: true },
  });
  await db.socialConversation.updateMany({ where: { id: conversationId, aiOff: true, stage: "BOT" }, data: { stage: "NONE" } });
}

/** Si lo último que salió es de la IA y contesta algo anterior a este mensaje, la charla sigue esperando respuesta. */
export async function quedoSinContestar(conversationId: string, recibido: Date, preview: string): Promise<void> {
  const ultimo = await db.socialMessage.findFirst({ where: { conversationId, direction: "OUTBOUND" }, orderBy: { createdAt: "desc" }, select: { byAi: true, answersUntil: true, createdAt: true } });
  if (!ultimo?.byAi || !ultimo.answersUntil || ultimo.answersUntil >= recibido || ultimo.createdAt < recibido) return;
  await db.socialConversation.updateMany({ where: { id: conversationId, lastInboundAt: recibido }, data: { lastMessageAt: recibido, lastMessagePreview: preview } });
}

const ultimoRecibido = (conversationId: string) =>
  db.socialMessage.findFirst({ where: { conversationId, direction: "INBOUND" }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true, text: true } });

/** La IA terminó con este mensaje (contestó, lo pasó o se avisó): ya no hay nada que rescatar, salvo que haya entrado otro. */
export async function terminoLaIa(conversationId: string, messageId: string): Promise<void> {
  if ((await ultimoRecibido(conversationId))?.id !== messageId) return;
  await db.socialConversation.update({ where: { id: conversationId }, data: { aiPendingAt: null } });
}

/** Envía la propuesta y mueve la charla: sigue la IA, cierra en el precio o pasa a una persona. */
export async function contestar(runId: string, conversationId: string, disparador: { id: string; createdAt: Date }, r: Propuesta): Promise<"enviado" | Freno | { error: string }> {
  const conv = await db.socialConversation.findUniqueOrThrow({ where: { id: conversationId } });
  const texto = r.mensajes.join("\n\n");
  const frenar = async (): Promise<Freno | null> => {
    const [ultimo, ahora] = await Promise.all([ultimoRecibido(conversationId), db.socialConversation.findUniqueOrThrow({ where: { id: conversationId }, select: { aiOff: true, claimedById: true } })]);
    if (ultimo?.id !== disparador.id || ultimo.text === "(mensaje eliminado)" || ahora.aiOff || ahora.claimedById) return "superado";
    if (!(await laAtiendeLaIa(conversationId, await getSettingsFresh()))) return "apagada";
    if (!texto) return null;
    // Si alguien tocó "Enviar así" al mismo tiempo, sale una sola.
    const { count } = await db.filterRun.updateMany({ where: { id: runId, result: null }, data: { result: "AUTOMATICA", sent: texto, resolvedAt: new Date() } });
    return count === 1 ? null : "superado";
  };
  const e = texto ? await enviar(conv, disparador.createdAt, texto, await getSettingsFresh(), frenar) : ((await frenar()) ?? "enviado");
  if (e === "superado" || e === "apagada") return e;
  if (e === "dudoso") {
    await queLoMireAlguien(conversationId);
    return "enviado";
  }
  if (e !== "enviado") {
    await db.filterRun.updateMany({ where: { id: runId, result: "AUTOMATICA" }, data: { result: null, sent: null, resolvedAt: null } });
    if (r.estado !== "PASA") return e;
  }
  if (r.estado === "PASA") {
    // Desde acá la sigue una persona. Sale de la lista cuando alguien le contesta.
    await db.socialConversation.update({ where: { id: conversationId }, data: { aiOff: true } });
    await pedirAtencion(conversationId, { prioridad: r.prioridad ?? "MEDIUM", motivo: r.motivo }, { auto: true });
    return "enviado";
  }
  if (r.textos.includes("precio")) await db.socialConversation.update({ where: { id: conversationId }, data: { quotedAt: new Date() } });
  // Si en el medio volvió a escribir o alguien la tomó, queda en "Para atender".
  await db.socialConversation.updateMany({
    where: { id: conversationId, lastInboundAt: disparador.createdAt, claimedById: null, OR: [{ stage: { not: "ATTENTION" } }, { attentionAuto: true }] },
    data: { ...FUERA, stage: trasContestar(r.estado), unread: 0 },
  });
  return "enviado";
}

/** Los recordatorios paran a los 20 segundos: la tarea tiene un minuto, y lo que falta sale en la próxima. */
const TIEMPO_RECORDATORIOS_MS = 20_000;

/** Un solo recordatorio a quien recibió el precio y no contestó. La llama la tarea de cada 5 minutos. */
export async function recordar(s: Settings, ahora: Date): Promise<number> {
  const { auto } = s.filter;
  const control = controlDe(s);
  if (!auto.reminder) return 0;
  const cfg = { horas: auto.reminderHours, desde: control.desde, hasta: control.hasta };
  const charlas = await db.socialConversation.findMany({
    where: { stage: "BOT", aiOff: false, remindedAt: null, quotedAt: { not: null }, lastInboundAt: { gt: new Date(ahora.getTime() - PLAZO_RECORDATORIO_MS) } },
    orderBy: { lastInboundAt: "asc" },
    take: 200,
  });
  const empezo = Date.now();
  let enviados = 0;
  for (const conv of charlas.filter((c) => tocaRecordar(c, ahora, cfg) && modoEfectivo(control, c.platform, 0, ahora).modo === "auto").slice(0, 10)) {
    if (Date.now() - empezo > TIEMPO_RECORDATORIOS_MS) break;
    try {
      const texto = await textoRecordatorio(conv, s);
      const frenar = async (): Promise<Freno | null> => {
        if (modoEfectivo(controlDe(await getSettingsFresh()), conv.platform, 0, new Date()).modo !== "auto") return "apagada";
        const { count } = await db.socialConversation.updateMany({
          where: { id: conv.id, stage: "BOT", aiOff: false, claimedById: null, remindedAt: null, lastInboundAt: conv.lastInboundAt },
          data: { remindedAt: ahora },
        });
        return count === 1 ? null : "superado";
      };
      if (!texto) {
        // No se pudo armar: no se vuelve a intentar.
        await db.socialConversation.updateMany({ where: { id: conv.id, remindedAt: null }, data: { remindedAt: ahora } });
        continue;
      }
      const r = await enviar(conv, conv.lastInboundAt, texto, s, frenar);
      if (r === "enviado") enviados++;
      else if (r === "dudoso" || typeof r === "object") await audit(null, "filter.reminder_error", "SocialConversation", conv.id, { error: r === "dudoso" ? "No se sabe si salió" : r.error });
    } catch (e) {
      console.error("filter_reminder_error", conv.id, e);
    }
  }
  return enviados;
}

async function textoRecordatorio(conv: SocialConversation, s: Settings): Promise<string | null> {
  const [run, ultimo, ctx] = await Promise.all([
    db.filterRun.findFirst({ where: { conversationId: conv.id, result: "AUTOMATICA", model: { not: null } }, orderBy: { createdAt: "desc" } }),
    db.socialMessage.findFirst({ where: { conversationId: conv.id, direction: "OUTBOUND" }, orderBy: { createdAt: "desc" }, select: { text: true } }),
    contextoDe(s, conv.participantName),
  ]);
  const o = ctx.catalogo.find((x) => x.nombre === run?.model);
  const fila = o && ctx.filas.find((f) => f.slug === o.slug && f.version === o.version);
  const oferta = o ? { ...o, hastaM2: fila?.hastaM2 ?? run?.m2 ?? 0, detalle: fila?.detalle ?? "" } : null;
  const datos: DatosTexto = { nombre: ctx.nombre, saludo: saludoPorHora(ctx.ahora), m2: run?.m2 ?? null, oferta, chico: null, pesos: { oferta: oferta && ctx.pesos(oferta.precio), chico: null }, respuesta: null, whatsapp: ctx.whatsapp, sitios: ctx.sitios, anterior: ultimo?.text ?? null };
  const mensajes = armar(["recordatorio"], datos, ctx.plantillas);
  return controlar(mensajes, datos).ok ? mensajes.join("\n\n") : null;
}

const DIA = 24 * 60 * 60_000;

/** A las 24 horas sin respuesta la charla sale de "IA atendiendo": a "Solo precio" si se lo pasó. */
export async function cerrarViejas(ahora: Date): Promise<number> {
  const viejas = { stage: "BOT" as const, lastInboundAt: { lte: new Date(ahora.getTime() - DIA) } };
  const [a, b] = await db.$transaction([
    db.socialConversation.updateMany({ where: { ...viejas, quotedAt: { not: null } }, data: { stage: "PRICE_ONLY" } }),
    db.socialConversation.updateMany({ where: { ...viejas, quotedAt: null }, data: { stage: "NONE" } }),
  ]);
  return a.count + b.count;
}

/** Envíos que quedaron a medias (se cortó el servidor): no se sabe si salieron, así que lo mira una persona. */
export async function revisarCortados(ahora: Date): Promise<number> {
  const cortados = await db.socialMessage.findMany({ where: { byAi: true, externalId: null, createdAt: { lt: new Date(ahora.getTime() - 5 * 60_000) } }, take: 20 });
  for (const m of cortados) {
    await db.socialMessage.updateMany({ where: { id: m.id, externalId: null }, data: { externalId: sinNumero(m.id), sentByName: SIN_CONFIRMAR } });
    await queLoMireAlguien(m.conversationId);
  }
  return cortados.length;
}

/** "Que no conteste la IA" y "Devolver a la IA". */
export async function ponerIa(conversationId: string, contesta: boolean): Promise<void> {
  if (!contesta) {
    await db.socialConversation.update({ where: { id: conversationId }, data: { aiOff: true } });
    await db.socialConversation.updateMany({ where: { id: conversationId, stage: "BOT" }, data: { stage: "NONE" } });
    return;
  }
  await db.socialConversation.update({ where: { id: conversationId }, data: { aiOff: false, aiFrom: new Date(), claimedById: null, claimedAt: null } });
  // Sigue en la lista hasta que alguien conteste lo que está pendiente; lo próximo lo contesta la IA.
  await db.socialConversation.updateMany({ where: { id: conversationId, stage: "ATTENTION" }, data: { attentionAuto: true } });
}
