"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { pedirAtencion, resolver, salirPorRespuesta, soltar, tomar } from "@/lib/attention";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { enviandoAhora, ponerIa } from "@/lib/filter/auto";
import { descartarPropuesta, liberarPropuesta, propuestaVigente, registrarRespuesta, reservarPropuesta } from "@/lib/filter/result";
import { getSettings } from "@/lib/settings";
import { createLeadForConversation } from "@/lib/social";
import { importSocialHistory } from "@/lib/social-history";
import { syncRecentComments } from "@/lib/social-comments-sync";
import { replyToComment, sendDirectMessage, sendPrivateReply } from "@/lib/social-graph";
import { canPrivateReply, canReply, messagePreview, PLAZO_VENCIDO } from "@/lib/social-parse";
import { formObject, zodState, type ActionState } from "./common";

const id = z.string().min(1).max(40);
const text = z.string().trim().min(1, "Escribí un mensaje").max(1000, "Máximo 1000 caracteres");

function refresh(conversationId?: string) {
  revalidatePath("/panel/redes");
  if (conversationId) revalidatePath(`/panel/redes?c=${conversationId}`);
}

async function pageIdOrError(): Promise<string | { error: string }> {
  const s = await getSettings();
  const pageId = s.integrations.metaLeads.pageId;
  if (!s.integrations.social.enabled) return { error: "La integración de redes está apagada (Admin → Configuración → Integraciones)." };
  if (!pageId) return { error: "Falta el ID de la página de Facebook (Admin → Configuración → Integraciones)." };
  return pageId;
}

const replySchema = z.object({
  conversationId: id,
  text,
  /** Propuesta de la IA que se está enviando */
  runId: id.optional(),
  /** "1" = se envía tal cual, con un toque */
  directo: z.literal("1").optional(),
});

/** Responde un mensaje directo desde el panel (dentro del plazo de Meta: ver plazoRespuesta). */
export async function sendSocialReply(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = replySchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { conversationId, text: body, runId, directo } = parsed.data;
  const conv = await db.socialConversation.findUnique({ where: { id: conversationId } });
  if (!conv) return { error: "La conversación no existe" };
  if (!canReply(conv)) return { error: PLAZO_VENCIDO };
  if (directo && !(await propuestaVigente(conversationId, runId))) return { error: "La charla cambió desde que se preparó esta respuesta. Actualizá la página y revisala." };
  const pageId = await pageIdOrError();
  if (typeof pageId !== "string") return pageId;

  // Mientras sale este mensaje la IA no contesta. Después, si la persona escribió por su cuenta, la charla queda para el equipo.
  await db.socialConversation.update({ where: { id: conversationId }, data: { aiOff: true } });
  const volverIa = async () => void (!conv.aiOff && (await db.socialConversation.update({ where: { id: conversationId }, data: { aiOff: false } })));
  if (await enviandoAhora(conversationId)) {
    await volverIa();
    return { error: "La IA está contestando en este momento. Esperá unos segundos y revisá la charla." };
  }

  const reservada = directo && runId ? runId : null;
  if (reservada && !(await reservarPropuesta(conversationId, reservada, body))) {
    await volverIa();
    return { error: "Esta propuesta ya se usó. Actualizá la página." };
  }
  let mid: string | null;
  try {
    mid = await sendDirectMessage(pageId, conv.participantId, body);
  } catch (e) {
    if (reservada) await liberarPropuesta(conversationId, reservada);
    await volverIa();
    return { error: `Meta rechazó el mensaje: ${e instanceof Error ? e.message.replace(/^Graph API: /, "") : String(e)}` };
  }
  const now = new Date();
  // El eco del webhook trae el mismo mid: si llegó antes, no se duplica.
  const echoed = mid ? await db.socialMessage.findUnique({ where: { externalId: mid } }) : null;
  if (echoed) {
    await db.socialMessage.update({ where: { id: echoed.id }, data: { sentById: user.id, sentByName: user.name } });
  } else {
    await db.socialMessage.create({ data: { conversationId, direction: "OUTBOUND", externalId: mid, text: body, sentById: user.id, sentByName: user.name, createdAt: now } });
  }
  // Si la persona volvió a escribir mientras se enviaba, ese mensaje sigue sin leer y sin contestar.
  await db.socialConversation.updateMany({ where: { id: conversationId, lastInboundAt: conv.lastInboundAt }, data: { lastMessageAt: now, lastMessagePreview: messagePreview(body), unread: 0 } });
  // Si entró a "Para atender" por un mensaje, ya está contestada. Si la marcó una persona, la toma quien responde.
  await salirPorRespuesta(conversationId, conv.lastInboundAt);
  await db.socialConversation.updateMany({ where: { id: conversationId, stage: "ATTENTION", claimedById: null }, data: { claimedById: user.id, claimedAt: now } });

  // Si mandó la propuesta de la IA, la IA puede seguir la charla. Si escribió por su cuenta, deja de figurar en "IA atendiendo".
  if (runId) await volverIa();
  else await db.socialConversation.updateMany({ where: { id: conversationId, stage: "BOT" }, data: { stage: "NONE" } });

  // Para medir la IA de respuestas. El mensaje ya salió: si esto falla, no se lo cuenta como error.
  await registrarRespuesta(conversationId, body, { runId }).catch((e) => console.error("filter_result_error", e));

  if (conv.leadId) {
    const lead = await db.lead.findUnique({ where: { id: conv.leadId }, select: { status: true, contactedAt: true } });
    if (lead) {
      await db.$transaction([
        db.activity.create({
          data: { type: "NOTE", leadId: conv.leadId, userId: user.id, message: `Respuesta por ${conv.platform === "INSTAGRAM" ? "Instagram" : "Messenger"}: ${body}` },
        }),
        ...(lead.status === "NEW"
          ? [
              db.lead.update({ where: { id: conv.leadId }, data: { status: "CONTACTED", contactedAt: lead.contactedAt ?? now } }),
              db.activity.create({ data: { type: "STATUS_CHANGE", leadId: conv.leadId, userId: user.id, message: "Estado: Nuevo → Contactado", data: { from: "NEW", to: "CONTACTED" } } }),
            ]
          : []),
      ]);
      revalidatePath(`/panel/leads/${conv.leadId}`);
    }
  }
  await audit(user.id, "social.reply", "SocialConversation", conversationId, { platform: conv.platform });
  refresh(conversationId);
  return { ok: true, message: "Mensaje enviado" };
}

const convSchema = z.object({ conversationId: id });

/** "Lo tomo yo", "Soltar" y "Resuelto" en una charla de la lista "Para atender". */
export async function attentionAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = convSchema.extend({ accion: z.enum(["tomar", "soltar", "resolver"]) }).safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { conversationId, accion } = parsed.data;
  if (accion === "tomar") {
    const r = await tomar(conversationId, user);
    refresh(conversationId);
    return r.ok ? { ok: true, message: r.mensaje } : { error: r.mensaje };
  }
  await (accion === "soltar" ? soltar(conversationId, user) : resolver(conversationId));
  await audit(user.id, accion === "soltar" ? "social.release" : "social.resolve", "SocialConversation", conversationId);
  refresh(conversationId);
  return { ok: true, message: accion === "soltar" ? "Quedó libre" : "Resuelto" };
}

/** Marca como leídas todas las charlas. Lo que entró después de abrir la página sigue sin leer. */
export async function marcarTodosLeidos(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = z.object({ hasta: z.coerce.number().int().positive().max(8.64e15) }).safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { count } = await db.socialConversation.updateMany({
    where: { unread: { gt: 0 }, OR: [{ lastInboundAt: null }, { lastInboundAt: { lte: new Date(parsed.data.hasta) } }] },
    data: { unread: 0 },
  });
  await audit(user.id, "social.read_all", "SocialConversation", undefined, { count });
  revalidatePath("/panel", "layout");
  return { ok: true, message: count === 1 ? "1 charla marcada como leída" : `${count} charlas marcadas como leídas` };
}

/** "Que no conteste la IA" y "Devolver a la IA" en una charla. */
export async function iaEnCharla(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = convSchema.extend({ contesta: z.enum(["1", "0"]) }).safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { conversationId } = parsed.data;
  const contesta = parsed.data.contesta === "1";
  await ponerIa(conversationId, contesta);
  await audit(user.id, contesta ? "social.ai_on" : "social.ai_off", "SocialConversation", conversationId);
  refresh(conversationId);
  return { ok: true, message: contesta ? "La IA contesta desde el próximo mensaje" : "La IA no contesta más en esta charla" };
}

/** Descarta la respuesta que preparó la IA. */
export async function discardProposal(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireStaff();
  const parsed = convSchema.extend({ runId: id }).safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  await descartarPropuesta(parsed.data.conversationId, parsed.data.runId);
  refresh(parsed.data.conversationId);
  return { ok: true, message: "Propuesta descartada" };
}

/** Marca una charla a mano para que la atienda alguien del equipo. */
export async function requestAttention(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = convSchema.extend({ prioridad: z.enum(["HIGH", "MEDIUM"]), motivo: z.string().trim().max(120, "Máximo 120 caracteres") }).safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { conversationId, prioridad, motivo } = parsed.data;
  if (!(await db.socialConversation.findUnique({ where: { id: conversationId }, select: { id: true } }))) return { error: "La conversación no existe" };
  await pedirAtencion(conversationId, { prioridad, motivo: motivo || `Lo pidió ${user.name}` }, { exceptoUserId: user.id });
  await audit(user.id, "social.attention", "SocialConversation", conversationId, { prioridad });
  refresh(conversationId);
  return { ok: true, message: "Quedó en Para atender" };
}

/** Crea el lead de una conversación (si no se creó solo). */
export async function createSocialLead(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = convSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const leadId = await createLeadForConversation(parsed.data.conversationId);
  await audit(user.id, "social.lead", "SocialConversation", parsed.data.conversationId, { leadId });
  refresh(parsed.data.conversationId);
  revalidatePath("/panel/leads");
  return { ok: true, message: "Lead creado", data: { leadId } };
}

const commentReplySchema = z.object({ commentId: id, text });

/** Responde un comentario desde el panel. */
export async function replySocialComment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = commentReplySchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const comment = await db.socialComment.findUnique({ where: { id: parsed.data.commentId } });
  if (!comment) return { error: "El comentario no existe" };
  const pageId = await pageIdOrError();
  if (typeof pageId !== "string") return pageId;
  // En Facebook las respuestas a respuestas van al comentario principal.
  const target = comment.platform === "FACEBOOK" && comment.parentExternalId ? comment.parentExternalId : comment.externalId;
  let replyId: string | null;
  try {
    replyId = await replyToComment(comment.platform, pageId, target, parsed.data.text);
  } catch (e) {
    return { error: `Meta rechazó la respuesta: ${e instanceof Error ? e.message.replace(/^Graph API: /, "") : String(e)}` };
  }
  const now = new Date();
  if (replyId && !(await db.socialComment.findUnique({ where: { externalId: replyId } }))) {
    await db.socialComment.create({
      data: {
        platform: comment.platform,
        externalId: replyId,
        mediaId: comment.mediaId,
        mediaPermalink: comment.mediaPermalink,
        mediaCaption: comment.mediaCaption,
        parentExternalId: comment.externalId,
        authorName: user.name,
        text: parsed.data.text,
        isOwn: true,
        handled: true,
        createdAt: now,
      },
    });
  }
  await db.socialComment.update({ where: { id: comment.id }, data: { handled: true, repliedAt: now } });
  await audit(user.id, "social.comment_reply", "SocialComment", comment.id, { platform: comment.platform });
  revalidatePath("/panel/comentarios");
  return { ok: true, message: "Respuesta publicada" };
}

const handledSchema = z.object({ commentId: id, handled: z.enum(["1", "0"]) });

export async function setCommentHandled(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireStaff();
  const parsed = handledSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  await db.socialComment.update({ where: { id: parsed.data.commentId }, data: { handled: parsed.data.handled === "1" } });
  revalidatePath("/panel/comentarios");
  return { ok: true, message: parsed.data.handled === "1" ? "Marcado como atendido" : "Marcado como pendiente" };
}

/** Panel → Comentarios → Buscar comentarios nuevos. */
export async function pollCommentsNow(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  await requireStaff();
  const pageId = await pageIdOrError();
  if (typeof pageId !== "string") return pageId;
  const r = await syncRecentComments();
  revalidatePath("/panel/comentarios");
  if (r.errors.length && !r.added) return { error: `No se pudieron traer comentarios: ${r.errors[0]}` };
  return { ok: true, message: r.added ? `${r.added} comentario${r.added === 1 ? "" : "s"} nuevo${r.added === 1 ? "" : "s"}` : "No hay comentarios nuevos" };
}

/** Respuesta por mensaje directo a quien comentó (ej. "Precio?"). Una por comentario, dentro de los 7 días. */
export async function privateReplyComment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = commentReplySchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const comment = await db.socialComment.findUnique({ where: { id: parsed.data.commentId } });
  if (!comment) return { error: "El comentario no existe" };
  if (!canPrivateReply(comment)) {
    return { error: comment.privateRepliedAt ? "Ya se le respondió por privado a este comentario" : "Pasaron más de 7 días: Meta ya no permite responderle por privado" };
  }
  const pageId = await pageIdOrError();
  if (typeof pageId !== "string") return pageId;
  try {
    await sendPrivateReply(pageId, comment.externalId, parsed.data.text);
  } catch (e) {
    return { error: `Meta rechazó el mensaje: ${e instanceof Error ? e.message.replace(/^Graph API: /, "") : String(e)}` };
  }
  await db.socialComment.update({ where: { id: comment.id }, data: { privateRepliedAt: new Date(), handled: true } });
  await audit(user.id, "social.private_reply", "SocialComment", comment.id, { platform: comment.platform });
  revalidatePath("/panel/comentarios");
  revalidatePath("/panel/redes");
  return { ok: true, message: "Mensaje privado enviado. Si responde, la conversación aparece en Mensajes de redes." };
}

/** Panel → Mensajes de redes → Traer conversaciones anteriores (por tandas). */
export async function importHistoryNow(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireStaff();
  const pageId = await pageIdOrError();
  if (typeof pageId !== "string") return pageId;
  const r = await importSocialHistory(fd.get("restart") === "1");
  revalidatePath("/panel/redes");
  if (r.errors.length && !r.conversations) return { error: `No se pudieron traer las conversaciones: ${r.errors[0]}` };
  const summary = `${r.conversations} conversación${r.conversations === 1 ? "" : "es"} revisada${r.conversations === 1 ? "" : "s"}, ${r.messages} mensaje${r.messages === 1 ? "" : "s"} nuevo${r.messages === 1 ? "" : "s"}`;
  return {
    ok: true,
    message: r.done ? `Listo: ${summary}.` : `${summary}. Quedan más: tocá el botón otra vez para seguir.`,
    data: { done: r.done },
  };
}
