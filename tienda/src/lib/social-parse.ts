/**
 * Lectura de los webhooks de Meta para redes (sin acceso a la base: funciones puras, testeables).
 *
 * - object "instagram": entry[].messaging (Instagram Direct) y entry[].changes field "comments".
 * - object "page": entry[].messaging (Messenger), changes field "feed" (comentarios en la página)
 *   y field "leadgen" (Lead Ads, lo procesa el webhook existente).
 */

export type Platform = "INSTAGRAM" | "FACEBOOK";

export type ParsedAttachment = { type: string; url?: string };

export type ParsedMessage = {
  platform: Platform;
  /** ID de nuestra cuenta (IG business account o página) */
  accountId: string;
  /** IGSID / PSID de la otra persona */
  participantId: string;
  direction: "INBOUND" | "OUTBOUND";
  mid: string | null;
  text: string | null;
  attachments: ParsedAttachment[];
  deleted: boolean;
  /** Llegó por un anuncio (clic a mensaje) */
  fromAd: boolean;
  timestamp: Date;
};

export type ParsedComment = {
  platform: Platform;
  accountId: string;
  commentId: string;
  mediaId: string | null;
  parentId: string | null;
  authorId: string | null;
  authorName: string | null;
  text: string | null;
  verb: "add" | "edited" | "remove";
  createdAt: Date;
};

export type ParsedSocialWebhook = { messages: ParsedMessage[]; comments: ParsedComment[]; leadgenIds: string[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : typeof v === "number" ? String(v) : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Meta manda a veces segundos y a veces milisegundos. */
export function toDate(v: unknown, fallback = new Date()): Date {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : NaN;
  if (Number.isFinite(n) && n > 0) return new Date(n > 1e12 ? n : n * 1000);
  if (typeof v === "string") {
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return fallback;
}

function parseMessaging(platform: Platform, accountId: string, ev: unknown): ParsedMessage | null {
  if (!isObj(ev) || !isObj(ev.message)) return null; // lecturas, reacciones, etc.
  const sender = str(isObj(ev.sender) ? ev.sender.id : null);
  const recipient = str(isObj(ev.recipient) ? ev.recipient.id : null);
  if (!sender || !recipient) return null;
  const m = ev.message;
  const outbound = m.is_echo === true || sender === accountId;
  const attachments = arr(m.attachments)
    .filter(isObj)
    .map((a) => ({ type: str(a.type) ?? "file", url: str(isObj(a.payload) ? a.payload.url : null) ?? undefined }));
  const deAnuncio = (r: unknown) => isObj(r) && r.source === "ADS";
  return {
    platform,
    accountId,
    participantId: outbound ? recipient : sender,
    direction: outbound ? "OUTBOUND" : "INBOUND",
    mid: str(m.mid),
    text: str(m.text),
    attachments,
    deleted: m.is_deleted === true,
    fromAd: deAnuncio(m.referral) || deAnuncio(ev.referral),
    timestamp: toDate(ev.timestamp),
  };
}

function parseIgComment(accountId: string, value: unknown, time: unknown): ParsedComment | null {
  if (!isObj(value)) return null;
  const id = str(value.id);
  if (!id) return null;
  const from = isObj(value.from) ? value.from : {};
  return {
    platform: "INSTAGRAM",
    accountId,
    commentId: id,
    mediaId: str(isObj(value.media) ? value.media.id : null),
    parentId: str(value.parent_id),
    authorId: str(from.id),
    authorName: str(from.username) ?? str(from.name),
    text: str(value.text),
    verb: "add",
    createdAt: toDate(time),
  };
}

function parseFbFeed(accountId: string, value: unknown, time: unknown): ParsedComment | null {
  if (!isObj(value) || value.item !== "comment") return null;
  const id = str(value.comment_id);
  if (!id) return null;
  const postId = str(value.post_id);
  const parent = str(value.parent_id);
  const verb = value.verb === "remove" || value.verb === "edited" ? value.verb : value.verb === "add" ? "add" : null;
  if (!verb) return null; // hide / unhide / etc.
  const from = isObj(value.from) ? value.from : {};
  return {
    platform: "FACEBOOK",
    accountId,
    commentId: id,
    mediaId: postId,
    parentId: parent && parent !== postId ? parent : null,
    authorId: str(from.id),
    authorName: str(from.name),
    text: str(value.message),
    verb,
    createdAt: toDate(value.created_time ?? time),
  };
}

/** Separa un webhook de Meta en mensajes, comentarios e IDs de leads. Ignora lo que no conoce. */
export function parseSocialWebhook(payload: unknown): ParsedSocialWebhook {
  const out: ParsedSocialWebhook = { messages: [], comments: [], leadgenIds: [] };
  if (!isObj(payload)) return out;
  const object = payload.object;
  if (object !== "instagram" && object !== "page") return out;
  const platform: Platform = object === "instagram" ? "INSTAGRAM" : "FACEBOOK";

  for (const entry of arr(payload.entry)) {
    if (!isObj(entry)) continue;
    const accountId = str(entry.id);
    if (!accountId) continue;
    for (const ev of arr(entry.messaging)) {
      const m = parseMessaging(platform, accountId, ev);
      if (m) out.messages.push(m);
    }
    for (const ch of arr(entry.changes)) {
      if (!isObj(ch)) continue;
      if (ch.field === "leadgen") {
        const id = str(isObj(ch.value) ? ch.value.leadgen_id : null);
        if (id) out.leadgenIds.push(id);
      } else if (platform === "INSTAGRAM" && ch.field === "comments") {
        const c = parseIgComment(accountId, ch.value, entry.time);
        if (c) out.comments.push(c);
      } else if (platform === "FACEBOOK" && ch.field === "feed") {
        const c = parseFbFeed(accountId, ch.value, entry.time);
        if (c) out.comments.push(c);
      }
    }
  }
  return out;
}

/** Ventana de 24 h de Meta para responder mensajes. */
export const REPLY_WINDOW_MS = 24 * 60 * 60 * 1000;

/** A quien llega por un anuncio Meta deja responderle hasta 7 días desde ese primer mensaje. */
const AD_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** Nuevo fin del plazo cuando entra un mensaje desde un anuncio. Cuenta desde el primero, no se estira con cada mensaje. */
export function finPlazoAnuncio(actual: Date | null, recibido: Date): Date {
  return actual && actual >= recibido ? actual : new Date(recibido.getTime() + AD_WINDOW_MS);
}

export type Plazo = { lastInboundAt: Date | null; adWindowUntil: Date | null };

/** Hasta cuándo deja responder Meta: lo que venza después entre las 24 h del último mensaje y los 7 días del anuncio. */
export function plazoRespuesta(c: Plazo): Date | null {
  if (!c.lastInboundAt) return null;
  return new Date(Math.max(c.lastInboundAt.getTime() + REPLY_WINDOW_MS, c.adWindowUntil?.getTime() ?? 0));
}

export function canReply(c: Plazo, now = Date.now()): boolean {
  const hasta = plazoRespuesta(c);
  return hasta !== null && now < hasta.getTime();
}

export const PLAZO_VENCIDO = "Venció el plazo de Meta para responder desde acá (24 h desde su último mensaje, o hasta 7 días si llegó por un anuncio). Respondé desde Instagram o Business Suite.";

/** "5 h", "20 min", "3 días"; null si ya venció. */
export function tiempoRestante(c: Plazo, now = Date.now()): string | null {
  const ms = (plazoRespuesta(c)?.getTime() ?? 0) - now;
  if (ms <= 0) return null;
  const h = Math.floor(ms / 3600_000);
  if (h >= 48) return `${Math.floor(h / 24)} días`;
  return h >= 1 ? `${h} h` : `${Math.max(1, Math.round(ms / 60_000))} min`;
}

/** Texto corto para listados ("📷 Foto" si no hay texto). */
export function messagePreview(text: string | null | undefined, attachments: ParsedAttachment[] = [], deleted = false): string {
  if (deleted) return "(mensaje eliminado)";
  const t = text?.trim();
  if (t) return t.length > 140 ? `${t.slice(0, 139)}…` : t;
  const a = attachments[0]?.type;
  if (!a) return "(sin texto)";
  return a === "image" ? "📷 Foto" : a === "video" ? "🎬 Video" : a === "audio" ? "🎤 Audio" : a === "story_mention" ? "Te mencionó en una historia" : a === "share" ? "Compartió una publicación" : "📎 Adjunto";
}

/** Meta permite una respuesta privada por comentario, dentro de los 7 días. */
export const PRIVATE_REPLY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export function canPrivateReply(c: { createdAt: Date | string; isOwn: boolean; privateRepliedAt: Date | string | null }, now = Date.now()): boolean {
  if (c.isOwn || c.privateRepliedAt) return false;
  return now - new Date(c.createdAt).getTime() < PRIVATE_REPLY_WINDOW_MS;
}
