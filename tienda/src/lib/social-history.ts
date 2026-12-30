import "server-only";
import type { Prisma, SocialPlatform } from "@prisma/client";
import { db } from "./db";
import { getSettings } from "./settings";
import { getInstagramAccountId, getPageToken, graphGet } from "./social-graph";
import { messagePreview, type ParsedAttachment } from "./social-parse";

/**
 * Importa por API las conversaciones anteriores de Instagram y Messenger (las que existían antes
 * de conectar el webhook). Trae los últimos mensajes de cada conversación y no duplica los que ya
 * están. No crea leads ni marca nada como sin leer: es historial.
 *
 * Como puede haber muchas conversaciones, avanza por tandas con un tope de tiempo y guarda por dónde
 * quedó (StoreSettings "social_history_import"); apretando de nuevo sigue desde ahí.
 */

const STATE_KEY = "social_history_import";
const MESSAGES_PER_CONVERSATION = 50;
const TIME_BUDGET_MS = 40_000;

type GraphAttachment = { mime_type?: string; image_data?: { url?: string }; video_data?: { url?: string }; file_url?: string };
type GraphMessage = {
  id: string;
  created_time?: string;
  message?: string;
  from?: { id?: string };
  attachments?: { data?: GraphAttachment[] };
  shares?: { data?: { link?: string }[] };
  story?: { mention?: { link?: string } };
};
type GraphConversation = {
  id: string;
  updated_time?: string;
  participants?: { data?: { id: string; name?: string; username?: string }[] };
  messages?: { data?: GraphMessage[] };
};
type Page = { data: GraphConversation[]; paging?: { next?: string; cursors?: { after?: string } } };

type PlatformState = { after?: string | null; done?: boolean };
type ImportState = { instagram?: PlatformState; messenger?: PlatformState; finishedAt?: string };

export type HistoryImportResult = { conversations: number; messages: number; done: boolean; errors: string[] };

function attachmentsOf(m: GraphMessage): ParsedAttachment[] {
  const out: ParsedAttachment[] = [];
  for (const a of m.attachments?.data ?? []) {
    const mime = a.mime_type ?? "";
    if (a.image_data?.url || mime.startsWith("image/")) out.push({ type: "image", url: a.image_data?.url ?? a.file_url });
    else if (a.video_data?.url || mime.startsWith("video/")) out.push({ type: "video", url: a.video_data?.url ?? a.file_url });
    else if (mime.startsWith("audio/")) out.push({ type: "audio", url: a.file_url });
    else out.push({ type: "file", url: a.file_url });
  }
  for (const s of m.shares?.data ?? []) out.push({ type: "share", url: s.link });
  if (m.story?.mention) out.push({ type: "story_mention", url: m.story.mention.link });
  return out;
}

async function readState(): Promise<ImportState> {
  const row = await db.storeSettings.findUnique({ where: { id: STATE_KEY } }).catch(() => null);
  return (row?.data as ImportState | null) ?? {};
}

async function writeState(state: ImportState) {
  const data = state as unknown as Prisma.InputJsonValue;
  await db.storeSettings.upsert({ where: { id: STATE_KEY }, create: { id: STATE_KEY, data }, update: { data } });
}

/** Guarda una conversación con sus mensajes. Devuelve cuántos mensajes nuevos agregó. */
async function importConversation(platform: SocialPlatform, ownId: string, c: GraphConversation): Promise<number> {
  const other = c.participants?.data?.find((p) => p.id !== ownId);
  if (!other) return 0;
  const msgs = (c.messages?.data ?? []).filter((m) => m.id && m.created_time);
  if (!msgs.length) return 0;

  let conv = await db.socialConversation.findUnique({ where: { platform_participantId: { platform, participantId: other.id } } });
  if (!conv) {
    try {
      conv = await db.socialConversation.create({
        data: {
          platform,
          participantId: other.id,
          participantName: other.name ?? null,
          participantUsername: platform === "INSTAGRAM" ? (other.username ?? null) : null,
          lastMessageAt: new Date(msgs[0]!.created_time!),
        },
      });
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e;
      conv = await db.socialConversation.findUniqueOrThrow({ where: { platform_participantId: { platform, participantId: other.id } } });
    }
  } else if ((!conv.participantUsername && other.username) || (!conv.participantName && other.name)) {
    await db.socialConversation.update({
      where: { id: conv.id },
      data: { participantUsername: conv.participantUsername ?? other.username, participantName: conv.participantName ?? other.name },
    });
  }

  const existing = new Set(
    (await db.socialMessage.findMany({ where: { externalId: { in: msgs.map((m) => m.id) } }, select: { externalId: true } })).map((x) => x.externalId),
  );
  const fresh = msgs.filter((m) => !existing.has(m.id));
  if (fresh.length) {
    await db.socialMessage.createMany({
      data: fresh.map((m) => {
        const attachments = attachmentsOf(m);
        return {
          conversationId: conv.id,
          direction: m.from?.id === ownId ? ("OUTBOUND" as const) : ("INBOUND" as const),
          externalId: m.id,
          text: m.message || null,
          attachments: attachments.length ? (attachments as unknown as Prisma.InputJsonValue) : undefined,
          createdAt: new Date(m.created_time!),
        };
      }),
      skipDuplicates: true,
    });
  }

  // Último mensaje y último recibido, con lo que ahora hay en la base
  const [last, lastIn] = await Promise.all([
    db.socialMessage.findFirst({ where: { conversationId: conv.id }, orderBy: { createdAt: "desc" } }),
    db.socialMessage.findFirst({ where: { conversationId: conv.id, direction: "INBOUND" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);
  if (last) {
    await db.socialConversation.update({
      where: { id: conv.id },
      data: {
        lastMessageAt: last.createdAt,
        lastMessagePreview: messagePreview(last.text, (last.attachments as ParsedAttachment[] | null) ?? []),
        lastInboundAt: lastIn?.createdAt ?? null,
      },
    });
  }
  return fresh.length;
}

/**
 * Sigue la importación desde donde quedó. Con restart=true empieza de nuevo (por si hubo
 * conversaciones nuevas en Business Suite que no pasaron por el webhook).
 */
export async function importSocialHistory(restart = false): Promise<HistoryImportResult> {
  const result: HistoryImportResult = { conversations: 0, messages: 0, done: false, errors: [] };
  const settings = await getSettings();
  const pageId = settings.integrations.metaLeads.pageId;
  if (!pageId) {
    result.errors.push("Falta el ID de la página de Facebook en Configuración");
    return result;
  }
  const started = Date.now();
  const state: ImportState = restart ? {} : await readState();
  if (restart || state.finishedAt) {
    state.instagram = {};
    state.messenger = {};
    delete state.finishedAt;
  }
  const token = await getPageToken(pageId);

  for (const key of ["instagram", "messenger"] as const) {
    const ps: PlatformState = state[key] ?? {};
    state[key] = ps;
    if (ps.done) continue;
    let ownId: string;
    try {
      ownId = key === "instagram" ? await getInstagramAccountId(pageId) : pageId;
    } catch (e) {
      result.errors.push(`${key === "instagram" ? "Instagram" : "Messenger"}: ${e instanceof Error ? e.message : String(e)}`);
      ps.done = true;
      continue;
    }
    const platform: SocialPlatform = key === "instagram" ? "INSTAGRAM" : "FACEBOOK";
    while (Date.now() - started < TIME_BUDGET_MS) {
      let page: Page;
      try {
        page = await graphGet<Page>(
          `${pageId}/conversations`,
          {
            platform: key,
            fields: `id,updated_time,participants,messages.limit(${MESSAGES_PER_CONVERSATION}){id,created_time,message,from,attachments,shares${key === "instagram" ? ",story" : ""}}`,
            limit: "10",
            ...(ps.after ? { after: ps.after } : {}),
          },
          token,
        );
      } catch (e) {
        result.errors.push(`${platform === "INSTAGRAM" ? "Instagram" : "Messenger"}: ${e instanceof Error ? e.message : String(e)}`);
        ps.done = true;
        break;
      }
      for (const c of page.data ?? []) {
        try {
          const added = await importConversation(platform, ownId, c);
          result.conversations++;
          result.messages += added;
        } catch (e) {
          result.errors.push(`Conversación ${c.id}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      const after = page.paging?.next ? page.paging.cursors?.after : null;
      if (!after) {
        ps.done = true;
        ps.after = null;
        break;
      }
      ps.after = after;
    }
    if (!ps.done) break; // se terminó el tiempo: sigue en la próxima tanda
  }

  result.done = Boolean(state.instagram?.done && state.messenger?.done);
  if (result.done) state.finishedAt = new Date().toISOString();
  await writeState(state).catch(() => {});
  return result;
}
