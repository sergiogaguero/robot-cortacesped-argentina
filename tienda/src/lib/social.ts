import "server-only";
import type { Prisma } from "@prisma/client";
import { entrarPorMensaje, salirPorRespuesta } from "./attention";
import { contestaHasta, nombreContacto } from "./attention-core";
import { db } from "./db";
import { cerrarViejas, escribioUnaPersona, laAtiendeLaIa, quedoSinContestar, reconocerEco, recordar, revisarCortados, terminoLaIa } from "./filter/auto";
import { contestaSola, controlDe } from "./filter/control";
import { registrarRespuesta } from "./filter/result";
import { correrFiltro, sigueEsperando, usadasHoy } from "./filter/run";
import { upsertLead } from "./leads";
import { clavesPush, pushAlEquipo } from "./push";
import { avisoMensaje, debeAvisar, enHorario } from "./push-core";
import { getSettings, getSettingsFresh } from "./settings";
import type { Settings } from "./settings-schema";
import { getInstagramAccountId, getMediaInfo, getParticipantProfile } from "./social-graph";
import { finPlazoAnuncio, messagePreview, type ParsedComment, type ParsedMessage, type Platform } from "./social-parse";

/**
 * Guarda en la base los mensajes directos y comentarios que llegan por webhook.
 * Cada evento se procesa por separado: un error no frena a los demás (queda en Auditoría).
 */

async function logError(action: string, entityId: string | null, err: unknown) {
  console.error(action, entityId, err);
  await db.auditLog.create({ data: { action, entity: "social", entityId, data: { error: String(err) } } }).catch(() => {});
}

/** Verifica que el evento sea de nuestra página / nuestro Instagram. */
async function isOurAccount(settings: Settings, platform: Platform, accountId: string): Promise<boolean> {
  const pageId = settings.integrations.metaLeads.pageId;
  if (!pageId) return true;
  if (platform === "FACEBOOK") return accountId === pageId;
  try {
    return accountId === (await getInstagramAccountId(pageId));
  } catch {
    return true; // si no se puede consultar, no se descarta el mensaje
  }
}

type ParaLaIa = { conversationId: string; messageId: string; /** El aviso al equipo espera: se manda solo si la IA no contesta */ avisar: string | null };

/** Guarda un mensaje. Devuelve el que la IA tiene que mirar: uno nuevo, de un cliente. */
export async function handleSocialMessage(m: ParsedMessage): Promise<ParaLaIa | void> {
  const settings = await getSettings();
  const cfg = settings.integrations.social;
  if (!cfg.enabled) return;
  if (!(await isOurAccount(settings, m.platform, m.accountId))) return;
  const pageId = settings.integrations.metaLeads.pageId;

  if (m.mid) {
    const dup = await db.socialMessage.findUnique({ where: { externalId: m.mid } });
    if (dup) {
      if (m.deleted) await db.socialMessage.update({ where: { id: dup.id }, data: { text: "(mensaje eliminado)" } });
      return;
    }
  }

  let conv = await db.socialConversation.findUnique({ where: { platform_participantId: { platform: m.platform, participantId: m.participantId } } });
  if (!conv) {
    let profile: { name: string | null; username: string | null } = { name: null, username: null };
    if (pageId) profile = await getParticipantProfile(m.platform, pageId, m.participantId).catch(() => profile);
    // Meta puede mandar dos eventos de la misma persona a la vez (mensaje + respuesta automática):
    // si otro request ya creó la conversación, se reutiliza.
    try {
      conv = await db.socialConversation.create({
        data: {
          platform: m.platform,
          participantId: m.participantId,
          participantName: profile.name,
          participantUsername: profile.username,
          lastMessageAt: m.timestamp,
        },
      });
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e;
      conv = await db.socialConversation.findUniqueOrThrow({ where: { platform_participantId: { platform: m.platform, participantId: m.participantId } } });
    }
  }

  const preview = messagePreview(m.text, m.attachments, m.deleted);
  const inbound = m.direction === "INBOUND";
  if (!inbound && (await reconocerEco(conv.id, m))) return;
  // Mismo caso para el mensaje: si el mid ya se guardó en otro request, no se duplica.
  let messageId: string;
  try {
    const [guardado] = await db.$transaction([
      db.socialMessage.create({
        data: {
          conversationId: conv.id,
          direction: m.direction,
          externalId: m.mid,
          text: m.deleted ? "(mensaje eliminado)" : m.text,
          attachments: m.attachments.length ? (m.attachments as unknown as Prisma.InputJsonValue) : undefined,
          createdAt: m.timestamp,
        },
      }),
      db.socialConversation.update({
        where: { id: conv.id },
        data: {
          ...(m.timestamp >= conv.lastMessageAt ? { lastMessageAt: m.timestamp, lastMessagePreview: preview } : {}),
          ...(inbound ? { unread: { increment: 1 }, ...(m.fromAd ? { adWindowUntil: finPlazoAnuncio(conv.adWindowUntil, m.timestamp) } : {}) } : {}),
        },
      }),
      // Meta puede entregar los mensajes desordenados: la fecha del último recibido solo avanza.
      ...(inbound ? [db.socialConversation.updateMany({ where: { id: conv.id, OR: [{ lastInboundAt: null }, { lastInboundAt: { lt: m.timestamp } }] }, data: { lastInboundAt: m.timestamp } })] : []),
    ]);
    messageId = guardado.id;
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return;
    throw e;
  }

  // Escribió mientras salía una respuesta de la IA: ese mensaje es lo último de la charla y espera respuesta.
  if (inbound) await quedoSinContestar(conv.id, m.timestamp, preview).catch((e) => logError("social_message_error", conv.id, e));

  // La primera consulta de una persona entra como lead al CRM.
  if (inbound && cfg.createLeads && !conv.leadId) {
    await createLeadForConversation(conv.id, settings).catch((e) => logError("social_lead_error", conv.id, e));
  }

  // Si la va a contestar la IA, no se avisa al equipo, pero entra igual en la lista: si algo falla, nadie queda sin respuesta.
  const contestaLaIa = inbound && !m.deleted && contestaSola(controlDe(settings), conv.platform) && (await laAtiendeLaIa(conv.id, settings, await usadasHoy()).catch(() => false));

  // Para atender: entra con cada mensaje de un cliente y sale cuando alguien contesta desde la app o Business Suite.
  if (inbound && !m.deleted && (contestaLaIa || settings.notifications.push.attentionAll)) {
    await entrarPorMensaje(conv.id, m.timestamp).catch((e) => logError("social_attention_error", conv.id, e));
  } else if (!inbound) {
    await salirPorRespuesta(conv.id, contestaHasta(m.timestamp)).catch((e) => logError("social_attention_error", conv.id, e));
    await registrarRespuesta(conv.id, m.text ?? "", { hasta: contestaHasta(m.timestamp) }).catch((e) => logError("filter_result_error", conv.id, e));
    await escribioUnaPersona(conv.id, messageId, m.timestamp).catch((e) => logError("filter_result_error", conv.id, e));
  }

  if (!inbound || m.deleted) return;
  if (contestaLaIa) await db.socialConversation.update({ where: { id: conv.id }, data: { aiPendingAt: new Date() } });
  else await avisarMensajeNuevo(conv.id, preview, settings).catch((e) => logError("social_push_error", conv.id, e));
  return { conversationId: conv.id, messageId, avisar: contestaLaIa ? preview : null };
}

/** Aviso push al equipo por un mensaje entrante. */
async function avisarMensajeNuevo(conversationId: string, preview: string, settings: Settings) {
  const cfg = settings.notifications.push;
  if (!cfg.newMessage || !(await clavesPush())) return;
  const conv = await db.socialConversation.findUniqueOrThrow({ where: { id: conversationId } });
  const ahora = new Date();
  const contestado = conv.lastPushAt
    ? (await db.socialMessage.count({ where: { conversationId, direction: "OUTBOUND", createdAt: { gt: conv.lastPushAt } } })) > 0
    : false;
  if (!debeAvisar({ ultimoAvisoAt: conv.lastPushAt, contestadoDesdeUltimoAviso: contestado }, ahora, cfg.minGapMin)) return;
  // Si llegan varios mensajes a la vez, solo el primero que marca la charla manda el aviso.
  const { count } = await db.socialConversation.updateMany({ where: { id: conversationId, lastPushAt: conv.lastPushAt }, data: { lastPushAt: ahora } });
  if (!count) return;
  const instagram = conv.platform === "INSTAGRAM";
  const aviso = avisoMensaje({ id: conv.id, nombre: nombreContacto(conv), red: instagram ? "Instagram" : "Messenger", texto: preview });
  const r = await pushAlEquipo({ ...aviso, tomarId: conv.stage === "ATTENTION" && !conv.claimedById ? conv.id : undefined, silencioso: !enHorario(ahora, cfg.soundFrom, cfg.soundTo) });
  // No le llegó a nadie: se desmarca, así el próximo mensaje vuelve a intentar.
  if (!r.enviados) await db.socialConversation.updateMany({ where: { id: conversationId, lastPushAt: ahora }, data: { lastPushAt: conv.lastPushAt } });
}

/** Crea (o reutiliza) el lead de una conversación. Devuelve su ID. */
export async function createLeadForConversation(conversationId: string, settings?: Settings): Promise<string> {
  const s = settings ?? (await getSettings());
  const conv = await db.socialConversation.findUniqueOrThrow({
    where: { id: conversationId },
    include: { messages: { where: { direction: "INBOUND" }, orderBy: { createdAt: "asc" }, take: 3 } },
  });
  if (conv.leadId) return conv.leadId;
  const name = conv.participantName ?? (conv.participantUsername ? `@${conv.participantUsername}` : null);
  const firstText = conv.messages.map((x) => x.text).filter(Boolean).join("\n");
  const { lead } = await upsertLead({
    source: conv.platform === "INSTAGRAM" ? "INSTAGRAM" : "FACEBOOK",
    externalId: `social:${conv.platform.toLowerCase()}:${conv.participantId}`,
    name: name ?? (conv.platform === "INSTAGRAM" ? "Contacto de Instagram" : "Contacto de Messenger"),
    message: firstText || conv.lastMessagePreview,
    formName: conv.platform === "INSTAGRAM" ? "Mensaje directo de Instagram" : "Mensaje de Messenger",
    raw: { platform: conv.platform, participantId: conv.participantId, username: conv.participantUsername },
  });
  const assignTo = s.integrations.social.autoAssignToId;
  if (assignTo && !lead.assignedToId) {
    const u = await db.user.findFirst({ where: { id: assignTo, active: true } });
    if (u) await db.lead.update({ where: { id: lead.id }, data: { assignedToId: u.id } });
  }
  await db.socialConversation.update({ where: { id: conv.id }, data: { leadId: lead.id } });
  return lead.id;
}

export async function handleSocialComment(c: ParsedComment) {
  const settings = await getSettings();
  if (!settings.integrations.social.enabled) return;
  if (!(await isOurAccount(settings, c.platform, c.accountId))) return;
  const pageId = settings.integrations.metaLeads.pageId;

  if (c.verb === "remove") {
    await db.socialComment.updateMany({ where: { externalId: c.commentId }, data: { text: "(comentario eliminado)", handled: true } });
    return;
  }
  const existing = await db.socialComment.findUnique({ where: { externalId: c.commentId } });
  if (existing) {
    if (c.verb === "edited" || (c.text && c.text !== existing.text)) await db.socialComment.update({ where: { id: existing.id }, data: { text: c.text } });
    return;
  }
  const isOwn = Boolean(c.authorId && c.authorId === c.accountId);

  // Datos de la publicación: se reutilizan de otro comentario del mismo post si ya los tenemos.
  let permalink: string | null = null;
  let caption: string | null = null;
  if (c.mediaId) {
    const known = await db.socialComment.findFirst({ where: { mediaId: c.mediaId, mediaPermalink: { not: null } }, select: { mediaPermalink: true, mediaCaption: true } });
    if (known) ({ mediaPermalink: permalink, mediaCaption: caption } = known);
    else if (pageId) {
      const info = await getMediaInfo(c.platform, pageId, c.mediaId).catch(() => null);
      permalink = info?.permalink ?? null;
      caption = info?.caption ?? null;
    }
  }

  await db.socialComment.create({
    data: {
      platform: c.platform,
      externalId: c.commentId,
      mediaId: c.mediaId,
      mediaPermalink: permalink,
      mediaCaption: caption ? caption.slice(0, 500) : null,
      parentExternalId: c.parentId,
      authorId: c.authorId,
      authorName: c.authorName,
      text: c.text,
      isOwn,
      handled: isOwn,
      createdAt: c.createdAt,
    },
  });
  // Una respuesta nuestra (desde la app o Business Suite) da por atendido el comentario original.
  if (isOwn && c.parentId) {
    await db.socialComment.updateMany({ where: { externalId: c.parentId }, data: { handled: true, repliedAt: c.createdAt } });
  }
}

/** Procesa todos los eventos de un webhook; los errores quedan en Auditoría. */
export async function processSocialEvents(messages: ParsedMessage[], comments: ParsedComment[]) {
  const paraLaIa: ParaLaIa[] = [];
  for (const m of messages) {
    const nuevo = await handleSocialMessage(m).catch((e) => logError("social_message_error", m.mid, e));
    if (nuevo) paraLaIa.push(nuevo);
  }
  for (const c of comments) await handleSocialComment(c).catch((e) => logError("social_comment_error", c.commentId, e));
  // Al final y a la vez: cada una espera unos segundos y no puede demorar el guardado.
  await Promise.all(
    paraLaIa.map(async (x) => {
      const listo = await correrFiltro(x.conversationId, x.messageId).catch((e) => logError("filter_error", x.conversationId, e));
      if (x.avisar == null) return;
      // Si en el medio contestó alguien o llegó otro mensaje, no hay nada que avisar por este.
      if (!listo && (await sigueEsperando(x.conversationId, x.messageId).catch(() => true))) {
        await avisarMensajeNuevo(x.conversationId, x.avisar, await getSettingsFresh()).catch((e) => logError("social_push_error", x.conversationId, e));
      }
      await terminoLaIa(x.conversationId, x.messageId).catch((e) => logError("filter_error", x.conversationId, e));
    }),
  );
}

const MINUTO = 60_000;

/** Cada 5 minutos. Primero lo que espera a una persona; los recordatorios, al final. Si falla una parte, siguen las demás. */
export async function mantenerIa(ahora = new Date()): Promise<{ rescatadas: number; cerradas: number; recordatorios: number }> {
  const s = await getSettingsFresh();
  const parte = (f: Promise<number>) => f.catch(async (e) => (await logError("filter_cron_error", null, e), 0));
  const cortadas = await parte(revisarCortados(ahora));
  const colgadas = await parte(avisarColgadas(s, ahora));
  const cerradas = await parte(cerrarViejas(ahora));
  const recordatorios = await parte(recordar(s, ahora));
  return { rescatadas: cortadas + colgadas, cerradas, recordatorios };
}

/** Mensajes que iba a contestar la IA y se cortó en el medio: el equipo todavía no recibió el aviso. */
async function avisarColgadas(s: Settings, ahora: Date): Promise<number> {
  const colgadas = await db.socialConversation.findMany({ where: { aiPendingAt: { lt: new Date(ahora.getTime() - 5 * MINUTO) } }, take: 50 });
  for (const c of colgadas) {
    if (c.stage === "ATTENTION" && !c.claimedById) await avisarMensajeNuevo(c.id, c.lastMessagePreview ?? "", s).catch((e) => logError("social_push_error", c.id, e));
    await db.socialConversation.updateMany({ where: { id: c.id, aiPendingAt: c.aiPendingAt }, data: { aiPendingAt: null } });
  }
  return colgadas.length;
}
