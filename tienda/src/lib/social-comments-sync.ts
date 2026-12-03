import "server-only";
import type { SocialPlatform } from "@prisma/client";
import { db } from "./db";
import { getSettings } from "./settings";
import { getInstagramAccountId, getPageToken, graphGet } from "./social-graph";

/**
 * Trae por API los comentarios de las publicaciones recientes de Instagram y Facebook.
 *
 * Meta solo manda el webhook de comentarios de Instagram a apps con acceso avanzado (revisión de la app),
 * así que, además del webhook, la tienda los busca: al abrir Panel → Comentarios (como máximo cada
 * 10 minutos), con "Buscar comentarios nuevos" y en la sincronización diaria.
 * Solo agrega los que faltan: no toca el estado (atendido / pendiente) de los existentes.
 */

const POLL_KEY = "social_comments_poll";
const MIN_INTERVAL_MS = 10 * 60 * 1000;

type IgComment = { id: string; text?: string; username?: string; timestamp?: string; from?: { id?: string; username?: string } };
type IgCommentWithReplies = IgComment & { replies?: { data?: IgComment[] } };
type IgMedia = { id: string; permalink?: string; caption?: string; comments_count?: number };
type FbComment = { id: string; message?: string; created_time?: string; from?: { id?: string; name?: string } };
type FbCommentWithReplies = FbComment & { comments?: { data?: FbComment[] } };
type FbPost = { id: string; permalink_url?: string; message?: string; comments?: { summary?: { total_count?: number } } };

export type CommentSyncResult = { added: number; errors: string[] };

async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

async function addComment(data: {
  platform: SocialPlatform;
  externalId: string;
  mediaId: string;
  mediaPermalink: string | null;
  mediaCaption: string | null;
  parentExternalId: string | null;
  authorId: string | null;
  authorName: string | null;
  text: string | null;
  isOwn: boolean;
  createdAt: Date;
}): Promise<boolean> {
  const exists = await db.socialComment.findUnique({ where: { externalId: data.externalId }, select: { id: true } });
  if (exists) return false;
  try {
    await db.socialComment.create({ data: { ...data, mediaCaption: data.mediaCaption?.slice(0, 500) ?? null, handled: data.isOwn } });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return false; // lo guardó el webhook al mismo tiempo
    throw e;
  }
  if (data.isOwn && data.parentExternalId) {
    await db.socialComment.updateMany({ where: { externalId: data.parentExternalId, repliedAt: null }, data: { handled: true, repliedAt: data.createdAt } });
  }
  return true;
}

export async function syncRecentComments(): Promise<CommentSyncResult> {
  const result: CommentSyncResult = { added: 0, errors: [] };
  const settings = await getSettings();
  const pageId = settings.integrations.metaLeads.pageId;
  if (!settings.integrations.social.enabled || !pageId) return result;
  const err = (what: string) => (e: unknown) => {
    result.errors.push(`${what}: ${e instanceof Error ? e.message : String(e)}`);
  };

  // ───────── Instagram ─────────
  try {
    const igId = await getInstagramAccountId(pageId);
    const me = await graphGet<{ username?: string }>(igId, { fields: "username" }).catch(() => ({ username: undefined }));
    const media = await graphGet<{ data: IgMedia[] }>(`${igId}/media`, { fields: "id,permalink,caption,comments_count", limit: "25" });
    await inBatches(
      media.data.filter((m) => (m.comments_count ?? 1) > 0),
      5,
      async (m) => {
        const r = await graphGet<{ data: IgCommentWithReplies[] }>(`${m.id}/comments`, {
          fields: "id,text,username,timestamp,from{id,username},replies{id,text,username,timestamp,from{id,username}}",
          limit: "50",
        }).catch((e) => {
          err(`Instagram comentarios ${m.id}`)(e);
          return { data: [] as IgCommentWithReplies[] };
        });
        const base = { platform: "INSTAGRAM" as const, mediaId: m.id, mediaPermalink: m.permalink ?? null, mediaCaption: m.caption ?? null };
        const toRow = (c: IgComment, parent: string | null) => {
          const username = c.username ?? c.from?.username ?? null;
          return {
            ...base,
            externalId: c.id,
            parentExternalId: parent,
            authorId: c.from?.id ?? null,
            authorName: username,
            text: c.text ?? null,
            isOwn: Boolean((me.username && username === me.username) || c.from?.id === igId),
            createdAt: c.timestamp ? new Date(c.timestamp) : new Date(),
          };
        };
        for (const c of r.data) {
          if (await addComment(toRow(c, null))) result.added++;
          for (const reply of c.replies?.data ?? []) if (await addComment(toRow(reply, c.id))) result.added++;
        }
      },
    );
  } catch (e) {
    err("Instagram")(e);
  }

  // ───────── Facebook ─────────
  try {
    const token = await getPageToken(pageId);
    const posts = await graphGet<{ data: FbPost[] }>(`${pageId}/posts`, { fields: "id,permalink_url,message,comments.summary(total_count).limit(0)", limit: "25" }, token);
    await inBatches(
      posts.data.filter((p) => (p.comments?.summary?.total_count ?? 1) > 0),
      5,
      async (p) => {
        const r = await graphGet<{ data: FbCommentWithReplies[] }>(
          `${p.id}/comments`,
          { fields: "id,message,created_time,from,comments{id,message,created_time,from}", limit: "50" },
          token,
        ).catch((e) => {
          err(`Facebook comentarios ${p.id}`)(e);
          return { data: [] as FbCommentWithReplies[] };
        });
        const base = { platform: "FACEBOOK" as const, mediaId: p.id, mediaPermalink: p.permalink_url ?? null, mediaCaption: p.message ?? null };
        const toRow = (c: FbComment, parent: string | null) => ({
          ...base,
          externalId: c.id,
          parentExternalId: parent,
          authorId: c.from?.id ?? null,
          authorName: c.from?.name ?? null,
          text: c.message ?? null,
          isOwn: c.from?.id === pageId,
          createdAt: c.created_time ? new Date(c.created_time) : new Date(),
        });
        for (const c of r.data) {
          if (await addComment(toRow(c, null))) result.added++;
          for (const reply of c.comments?.data ?? []) if (await addComment(toRow(reply, c.id))) result.added++;
        }
      },
    );
  } catch (e) {
    err("Facebook")(e);
  }

  await db.storeSettings
    .upsert({ where: { id: POLL_KEY }, create: { id: POLL_KEY, data: { at: new Date().toISOString() } }, update: { data: { at: new Date().toISOString() } } })
    .catch(() => {});
  return result;
}

/** Busca comentarios si pasaron más de 10 minutos desde la última vez (para llamar al abrir la página). */
export async function syncRecentCommentsIfStale(): Promise<CommentSyncResult | null> {
  const row = await db.storeSettings.findUnique({ where: { id: POLL_KEY } }).catch(() => null);
  const at = (row?.data as { at?: string } | null)?.at;
  if (at && Date.now() - new Date(at).getTime() < MIN_INTERVAL_MS) return null;
  return syncRecentComments();
}
