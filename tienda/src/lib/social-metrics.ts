import "server-only";
import type { SocialPlatform } from "@prisma/client";
import { db } from "./db";
import { getSettings } from "./settings";
import { ensurePageSubscription, getInstagramAccountId, getPageToken, graphGet } from "./social-graph";
import { syncRecentComments } from "./social-comments-sync";

/**
 * Sincroniza métricas de Instagram y de la página de Facebook:
 * - por día (hora de Argentina): alcance, visualizaciones, visitas al perfil, cuentas que interactuaron,
 *   interacciones y clics al sitio; y seguidores del día en que se sincroniza.
 * - por publicación: likes, comentarios, guardados, compartidos, alcance y reproducciones.
 * Se corre una vez por día (Vercel Cron) y desde Admin → Métricas de redes → Actualizar ahora.
 * Cada parte es independiente: si Meta rechaza una métrica, se sigue con las demás.
 */

const TZ = "America/Argentina/Buenos_Aires";

/** "YYYY-MM-DD" de una fecha en hora de Argentina. */
export function arDay(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Inicio (UTC) de un día de Argentina, en segundos Unix. */
const dayStartUnix = (ymd: string) => Math.floor(new Date(`${ymd}T00:00:00-03:00`).getTime() / 1000);
/** Fecha a guardar en una columna DATE. */
const dateCol = (ymd: string) => new Date(`${ymd}T00:00:00Z`);

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

type Totals = { data?: { name: string; total_value?: { value?: number }; values?: { value?: number }[] }[] };
const valueOf = (r: Totals, name: string): number | undefined => {
  const m = r.data?.find((x) => x.name === name);
  const v = m?.total_value?.value ?? m?.values?.reduce((s, x) => s + (typeof x.value === "number" ? x.value : 0), 0);
  return typeof v === "number" ? v : undefined;
};

async function upsertDay(platform: SocialPlatform, ymd: string, data: Partial<Record<"followers" | "reach" | "views" | "profileViews" | "accountsEngaged" | "interactions" | "websiteClicks", number | undefined>>) {
  const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => typeof v === "number")) as Record<string, number>;
  if (!Object.keys(clean).length) return;
  await db.socialDailyMetric.upsert({
    where: { platform_date: { platform, date: dateCol(ymd) } },
    create: { platform, date: dateCol(ymd), ...clean },
    update: clean,
  });
}

const IG_DAY_METRICS = ["reach", "views", "profile_views", "accounts_engaged", "total_interactions", "website_clicks"];

async function igDay(igId: string, ymd: string): Promise<Totals> {
  const params = (metrics: string[]) => ({
    metric: metrics.join(","),
    metric_type: "total_value",
    period: "day",
    since: String(dayStartUnix(ymd)),
    until: String(dayStartUnix(addDays(ymd, 1))),
  });
  try {
    return await graphGet<Totals>(`${igId}/insights`, params(IG_DAY_METRICS));
  } catch {
    // Si alguna métrica no está disponible para la cuenta, se piden una por una.
    const out: Totals = { data: [] };
    for (const m of IG_DAY_METRICS) {
      const r = await graphGet<Totals>(`${igId}/insights`, params([m])).catch(() => null);
      if (r?.data) out.data!.push(...r.data);
    }
    return out;
  }
}

type IgMedia = {
  id: string;
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  permalink?: string;
  thumbnail_url?: string;
  media_url?: string;
  timestamp: string;
  like_count?: number;
  comments_count?: number;
};

async function igMediaInsights(mediaId: string): Promise<{ reach?: number; saves?: number; shares?: number; views?: number }> {
  for (const set of [["reach", "saved", "shares", "views"], ["reach", "saved"], ["reach"]]) {
    const r = await graphGet<Totals>(`${mediaId}/insights`, { metric: set.join(",") }).catch(() => null);
    if (r?.data) return { reach: valueOf(r, "reach"), saves: valueOf(r, "saved"), shares: valueOf(r, "shares"), views: valueOf(r, "views") };
  }
  return {};
}

type FbPost = {
  id: string;
  message?: string;
  permalink_url?: string;
  created_time: string;
  full_picture?: string;
  shares?: { count?: number };
  reactions?: { summary?: { total_count?: number } };
  comments?: { summary?: { total_count?: number } };
};

/** Ejecuta en lotes de `size` en paralelo (para no tardar ni saturar la API). */
async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

export type SyncResult = { ok: boolean; days: number; igPosts: number; fbPosts: number; errors: string[] };

export async function syncSocialMetrics(opts: { days?: number } = {}): Promise<SyncResult> {
  const settings = await getSettings();
  const pageId = settings.integrations.metaLeads.pageId;
  const result: SyncResult = { ok: false, days: 0, igPosts: 0, fbPosts: 0, errors: [] };
  if (!settings.integrations.social.enabled) {
    result.errors.push("La integración de redes está apagada (Admin → Configuración → Integraciones).");
    return result;
  }
  if (!pageId) {
    result.errors.push("Falta el ID de la página de Facebook (Admin → Configuración → Integraciones).");
    return result;
  }
  const today = arDay(new Date());
  const err = (what: string) => (e: unknown) => {
    result.errors.push(`${what}: ${e instanceof Error ? e.message : String(e)}`);
  };

  // La página tiene que estar suscripta a la app para recibir leads, mensajes y comentarios.
  await ensurePageSubscription(pageId).catch(err("Suscripción de la página a la app"));

  // Días a sincronizar: ayer y hoy; si todavía no hay historia, los últimos 28.
  const hasHistory = (await db.socialDailyMetric.count()) > 0;
  const days = Math.min(opts.days ?? (hasHistory ? 2 : 28), 90);
  const ymds = Array.from({ length: days }, (_, i) => addDays(today, -i));

  // ───────── Instagram ─────────
  let igId: string | null = null;
  try {
    igId = await getInstagramAccountId(pageId);
  } catch (e) {
    err("Instagram")(e);
  }
  if (igId) {
    await graphGet<{ followers_count?: number }>(igId, { fields: "followers_count" })
      .then((r) => upsertDay("INSTAGRAM", today, { followers: r.followers_count }))
      .catch(err("Instagram seguidores"));
    const igAccount = igId;
    await inBatches(ymds, 7, async (ymd) => {
      try {
        const r = await igDay(igAccount, ymd);
        await upsertDay("INSTAGRAM", ymd, {
          reach: valueOf(r, "reach"),
          views: valueOf(r, "views"),
          profileViews: valueOf(r, "profile_views"),
          accountsEngaged: valueOf(r, "accounts_engaged"),
          interactions: valueOf(r, "total_interactions"),
          websiteClicks: valueOf(r, "website_clicks"),
        });
        result.days++;
      } catch (e) {
        err(`Instagram ${ymd}`)(e);
      }
    });
    try {
      const media = await graphGet<{ data: IgMedia[] }>(`${igId}/media`, {
        fields: "id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count",
        limit: "30",
      });
      await inBatches(media.data, 6, async (m) => {
        const ins = await igMediaInsights(m.id);
        const data = {
          type: m.media_product_type === "REELS" ? "REEL" : m.media_product_type === "STORY" ? "STORY" : (m.media_type ?? null),
          caption: m.caption?.slice(0, 1000) ?? null,
          permalink: m.permalink ?? null,
          thumbnailUrl: m.thumbnail_url ?? (m.media_type === "VIDEO" ? null : (m.media_url ?? null)),
          publishedAt: new Date(m.timestamp),
          likes: m.like_count ?? 0,
          comments: m.comments_count ?? 0,
          saves: ins.saves ?? null,
          shares: ins.shares ?? null,
          reach: ins.reach ?? null,
          views: ins.views ?? null,
        };
        await db.socialPost.upsert({ where: { externalId: `ig:${m.id}` }, create: { platform: "INSTAGRAM", externalId: `ig:${m.id}`, ...data }, update: data });
        result.igPosts++;
      });
    } catch (e) {
      err("Instagram publicaciones")(e);
    }
  }

  // ───────── Facebook ─────────
  let pageToken: string | null = null;
  try {
    pageToken = await getPageToken(pageId);
  } catch (e) {
    err("Facebook")(e);
  }
  if (pageToken) {
    await graphGet<{ followers_count?: number; fan_count?: number }>(pageId, { fields: "followers_count,fan_count" }, pageToken)
      .then((r) => upsertDay("FACEBOOK", today, { followers: r.followers_count ?? r.fan_count }))
      .catch(err("Facebook seguidores"));
    // Métricas diarias de la página: Meta las fue cambiando; se piden de a una y se ignora la que falle.
    const since = String(dayStartUnix(ymds[ymds.length - 1]!));
    const until = String(dayStartUnix(addDays(today, 1)));
    const fbDaily: Record<string, Record<string, number>> = {};
    for (const [metric, field] of [
      ["page_post_engagements", "interactions"],
      ["page_views_total", "profileViews"],
      ["page_impressions_unique", "reach"],
      ["page_media_view", "views"],
    ] as const) {
      const r = await graphGet<{ data?: { values?: { value?: number; end_time?: string }[] }[] }>(`${pageId}/insights`, { metric, period: "day", since, until }, pageToken).catch(() => null);
      for (const v of r?.data?.[0]?.values ?? []) {
        if (typeof v.value !== "number" || !v.end_time) continue;
        // end_time es el fin del día (hora del Pacífico); se toma el día anterior a end_time.
        const ymd = addDays(v.end_time.slice(0, 10), -1);
        (fbDaily[ymd] ??= {})[field] = v.value;
      }
    }
    for (const [ymd, data] of Object.entries(fbDaily)) await upsertDay("FACEBOOK", ymd, data);
    try {
      const posts = await graphGet<{ data: FbPost[] }>(
        `${pageId}/posts`,
        { fields: "id,message,permalink_url,created_time,full_picture,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)", limit: "25" },
        pageToken,
      );
      for (const p of posts.data) {
        const data = {
          type: "POST",
          caption: p.message?.slice(0, 1000) ?? null,
          permalink: p.permalink_url ?? null,
          thumbnailUrl: p.full_picture ?? null,
          publishedAt: new Date(p.created_time),
          likes: p.reactions?.summary?.total_count ?? 0,
          comments: p.comments?.summary?.total_count ?? 0,
          shares: p.shares?.count ?? 0,
        };
        await db.socialPost.upsert({ where: { externalId: `fb:${p.id}` }, create: { platform: "FACEBOOK", externalId: `fb:${p.id}`, ...data }, update: data });
        result.fbPosts++;
      }
    } catch (e) {
      err("Facebook publicaciones")(e);
    }
  }

  // Comentarios (Meta no manda el webhook de Instagram sin acceso avanzado).
  await syncRecentComments()
    .then((r) => r.errors.forEach((e) => result.errors.push(`Comentarios: ${e}`)))
    .catch(err("Comentarios"));

  result.ok = result.days > 0 || result.igPosts > 0 || result.fbPosts > 0;
  await db.auditLog
    .create({ data: { action: result.ok ? "social_sync" : "social_sync_error", entity: "social", data: { ...result, errors: result.errors.slice(0, 20) } } })
    .catch(() => {});
  return result;
}
