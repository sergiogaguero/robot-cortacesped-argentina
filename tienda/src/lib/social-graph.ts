import "server-only";
import { env } from "./env";
import { datosDeCharla, type GraphThread, type ThreadInfo } from "./messenger-thread";
import type { Platform } from "./social-parse";

/**
 * Llamadas a la Graph API para redes. Se usa el token del usuario del sistema (META_ACCESS_TOKEN)
 * y, para lo que Meta exige con token de página (Messenger, comentarios de Facebook), se obtiene
 * el token de la página a partir de él (GET /{page-id}?fields=access_token) y se cachea.
 */

const graphUrl = (path: string) => `https://graph.facebook.com/${env.metaGraphVersion}/${path}`;

export class GraphError extends Error {
  constructor(
    message: string,
    public code?: number,
  ) {
    super(message);
  }
}

async function call<T>(method: "GET" | "POST", path: string, params: Record<string, string> = {}, token = env.metaAccessToken, body?: unknown): Promise<T> {
  if (!token) throw new GraphError("Falta META_ACCESS_TOKEN");
  const url = new URL(graphUrl(path));
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("access_token", token);
  const res = await fetch(url, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    ...(body !== undefined ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message: string; code?: number } };
  if (!res.ok || json.error) throw new GraphError(`Graph API: ${json.error?.message ?? res.status}`, json.error?.code);
  return json;
}

export const graphGet = <T>(path: string, params: Record<string, string> = {}, token?: string) => call<T>("GET", path, params, token);

const cache = new Map<string, { value: string; at: number }>();
const HOUR = 60 * 60 * 1000;

async function cached(key: string, load: () => Promise<string>): Promise<string> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < HOUR) return hit.value;
  const value = await load();
  cache.set(key, { value, at: Date.now() });
  return value;
}

/** Token de la página (a partir del token del usuario del sistema). */
export function getPageToken(pageId: string): Promise<string> {
  return cached(`pt:${pageId}`, async () => {
    const r = await graphGet<{ access_token?: string }>(pageId, { fields: "access_token" });
    if (!r.access_token) throw new GraphError("El usuario del sistema no tiene acceso a la página (no se obtuvo su token)");
    return r.access_token;
  });
}

/** ID de la cuenta profesional de Instagram vinculada a la página. */
export function getInstagramAccountId(pageId: string): Promise<string> {
  return cached(`ig:${pageId}`, async () => {
    const r = await graphGet<{ instagram_business_account?: { id: string } }>(pageId, { fields: "instagram_business_account" });
    if (!r.instagram_business_account?.id) throw new GraphError("La página no tiene una cuenta de Instagram profesional vinculada");
    return r.instagram_business_account.id;
  });
}

/**
 * Asegura que la página esté suscripta a la app para los campos de webhook que usa la tienda
 * (leadgen, messages, feed). Devuelve true si tuvo que suscribirla.
 */
export async function ensurePageSubscription(pageId: string): Promise<boolean> {
  const token = await getPageToken(pageId);
  const want = ["leadgen", "messages", "feed"];
  const r = await graphGet<{ data?: { id: string; subscribed_fields?: string[] }[] }>(`${pageId}/subscribed_apps`, {}, token);
  const have = new Set((r.data ?? []).flatMap((a) => a.subscribed_fields ?? []));
  if (want.every((f) => have.has(f))) return false;
  const fields = [...new Set([...have, ...want])];
  await call<{ success?: boolean }>("POST", `${pageId}/subscribed_apps`, { subscribed_fields: fields.join(",") }, token);
  return true;
}

/** Responde un mensaje directo (Instagram o Messenger). El plazo que da Meta está en plazoRespuesta (social-parse.ts). */
export async function sendDirectMessage(pageId: string, recipientId: string, text: string): Promise<string | null> {
  const token = await getPageToken(pageId);
  const r = await call<{ message_id?: string }>("POST", `${pageId}/messages`, {}, token, {
    recipient: { id: recipientId },
    messaging_type: "RESPONSE",
    message: { text },
  });
  return r.message_id ?? null;
}

/**
 * Respuesta privada: manda un mensaje directo a quien dejó un comentario (Instagram o Facebook).
 * Meta permite una sola por comentario y dentro de los 7 días.
 */
export async function sendPrivateReply(pageId: string, commentId: string, text: string): Promise<string | null> {
  const token = await getPageToken(pageId);
  const r = await call<{ message_id?: string }>("POST", `${pageId}/messages`, {}, token, { recipient: { comment_id: commentId }, message: { text } });
  return r.message_id ?? null;
}

/** Responde un comentario. Devuelve el ID de la respuesta. */
export async function replyToComment(platform: Platform, pageId: string, commentId: string, message: string): Promise<string | null> {
  if (platform === "INSTAGRAM") {
    const r = await call<{ id?: string }>("POST", `${commentId}/replies`, { message });
    return r.id ?? null;
  }
  const token = await getPageToken(pageId);
  const r = await call<{ id?: string }>("POST", `${commentId}/comments`, { message }, token);
  return r.id ?? null;
}

/** Nombre / usuario de quien escribe por mensaje directo (si Meta lo permite). */
export async function getParticipantProfile(platform: Platform, pageId: string, participantId: string): Promise<{ name: string | null; username: string | null }> {
  const token = await getPageToken(pageId);
  if (platform === "INSTAGRAM") {
    const r = await graphGet<{ name?: string; username?: string }>(participantId, { fields: "name,username" }, token);
    return { name: r.name ?? null, username: r.username ?? null };
  }
  const r = await graphGet<{ name?: string; first_name?: string; last_name?: string }>(participantId, { fields: "first_name,last_name,name" }, token);
  return { name: r.name ?? ([r.first_name, r.last_name].filter(Boolean).join(" ") || null), username: null };
}

/** Nombre y enlace de una charla de Messenger, por la bandeja de la página: a la persona directamente, Meta no siempre la muestra. */
export async function getMessengerThread(pageId: string, participantId: string): Promise<ThreadInfo> {
  const token = await getPageToken(pageId);
  const pedir = (fields: string) => graphGet<{ data?: GraphThread[] }>(`${pageId}/conversations`, { platform: "messenger", user_id: participantId, fields }, token);
  // "link" no está documentado: si Meta no lo acepta (código 100), alcanza con el nombre.
  const r = await pedir("participants,link").catch((e) => {
    if (e instanceof GraphError && e.code === 100) return pedir("participants");
    throw e;
  });
  return datosDeCharla(r.data, participantId);
}

/** Link y texto de la publicación comentada. */
export async function getMediaInfo(platform: Platform, pageId: string, mediaId: string): Promise<{ permalink: string | null; caption: string | null }> {
  if (platform === "INSTAGRAM") {
    const r = await graphGet<{ permalink?: string; caption?: string }>(mediaId, { fields: "permalink,caption" });
    return { permalink: r.permalink ?? null, caption: r.caption ?? null };
  }
  const token = await getPageToken(pageId);
  const r = await graphGet<{ permalink_url?: string; message?: string }>(mediaId, { fields: "permalink_url,message" }, token);
  return { permalink: r.permalink_url ?? null, caption: r.message ?? null };
}
