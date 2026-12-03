import Link from "next/link";
import type { SocialDailyMetric } from "@prisma/client";
import { Alert, Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, Table, Td, Th, cn } from "@/components/ui";
import { ActionForm } from "@/components/admin/action-form";
import { ColumnChart } from "@/components/admin/charts";
import { KpiCard } from "@/components/admin/kpi";
import { syncSocialNow } from "@/lib/admin/social-actions";
import { fmtInt, fmtPct, longDay, shortDay } from "@/lib/admin/fmt";
import { addDays, arDay, trendPct } from "@/lib/admin/period";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { formatDate, SOCIAL_PLATFORM_LABEL, timeAgo } from "@/lib/format";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Métricas de redes" };
/** "Actualizar ahora" puede tardar (la primera vez trae 28 días). */
export const maxDuration = 60;

const RANGES = [7, 28, 90] as const;
const SORTS = { fecha: "Más nuevas", alcance: "Más alcance", interaccion: "Más interacción" } as const;
type SortKey = keyof typeof SORTS;

type Metric = "reach" | "views" | "profileViews" | "accountsEngaged" | "interactions" | "websiteClicks";
const sum = (rows: SocialDailyMetric[], k: Metric) => rows.reduce((s, r) => s + (r[k] ?? 0), 0);
const has = (rows: SocialDailyMetric[], k: Metric) => rows.some((r) => r[k] != null);
const ymdOf = (d: Date) => d.toISOString().slice(0, 10);

export default async function SocialMetricsPage({ searchParams }: { searchParams: Promise<{ dias?: string; orden?: string; red?: string }> }) {
  await requireAdmin();
  const p = await searchParams;
  const days = RANGES.find((r) => String(r) === p.dias) ?? 28;
  const sort: SortKey = p.orden && p.orden in SORTS ? (p.orden as SortKey) : "fecha";
  const red = p.red === "facebook" ? "FACEBOOK" : p.red === "instagram" ? "INSTAGRAM" : "";
  const settings = await getSettings();

  const today = arDay(new Date());
  const start = addDays(today, -(days - 1));
  const prevStart = addDays(start, -days);
  const dateCol = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
  const startAt = new Date(`${start}T00:00:00-03:00`);
  const prevStartAt = new Date(`${prevStart}T00:00:00-03:00`);

  const [rows, prevRows, posts, lastSync, socialLeads, prevSocialLeads, conversations] = await Promise.all([
    db.socialDailyMetric.findMany({ where: { date: { gte: dateCol(start), lte: dateCol(today) } }, orderBy: { date: "asc" } }),
    db.socialDailyMetric.findMany({ where: { date: { gte: dateCol(prevStart), lt: dateCol(start) } } }),
    db.socialPost.findMany({ where: red ? { platform: red } : {}, orderBy: { publishedAt: "desc" }, take: 60 }),
    db.auditLog.findFirst({ where: { action: { in: ["social_sync", "social_sync_error"] } }, orderBy: { createdAt: "desc" } }),
    db.lead.count({ where: { source: { in: ["INSTAGRAM", "FACEBOOK"] }, createdAt: { gte: startAt } } }),
    db.lead.count({ where: { source: { in: ["INSTAGRAM", "FACEBOOK"] }, createdAt: { gte: prevStartAt, lt: startAt } } }),
    db.socialConversation.count({ where: { lastMessageAt: { gte: startAt } } }),
  ]);
  const ig = rows.filter((r) => r.platform === "INSTAGRAM");
  const fb = rows.filter((r) => r.platform === "FACEBOOK");
  const igPrev = prevRows.filter((r) => r.platform === "INSTAGRAM");
  const fbPrev = prevRows.filter((r) => r.platform === "FACEBOOK");
  const latestFollowers = (list: SocialDailyMetric[]) => [...list].reverse().find((r) => r.followers != null)?.followers ?? null;
  const firstFollowers = (list: SocialDailyMetric[]) => list.find((r) => r.followers != null)?.followers ?? null;
  const igFollowers = latestFollowers(ig);
  const fbFollowers = latestFollowers(fb);
  const igGained = igFollowers != null && firstFollowers(ig) != null ? igFollowers - firstFollowers(ig)! : null;
  const t = (cur: SocialDailyMetric[], prev: SocialDailyMetric[], k: Metric) => (has(prev, k) ? trendPct(sum(cur, k), sum(prev, k)) : null);

  const series = (list: SocialDailyMetric[], k: Metric) =>
    Array.from({ length: days }, (_, i) => {
      const ymd = addDays(start, i);
      const r = list.find((x) => ymdOf(x.date) === ymd);
      return { label: shortDay(ymd), full: longDay(ymd), value: r?.[k] ?? 0 };
    });

  const engagement = (x: { likes: number; comments: number; saves: number | null; shares: number | null }) => x.likes + x.comments + (x.saves ?? 0) + (x.shares ?? 0);
  const sorted = [...posts].sort((a, b) =>
    sort === "alcance" ? (b.reach ?? -1) - (a.reach ?? -1) : sort === "interaccion" ? engagement(b) - engagement(a) : b.publishedAt.getTime() - a.publishedAt.getTime(),
  );
  const qs = (o: { dias?: number; orden?: string; red?: string }) => {
    const u = new URLSearchParams();
    const d = o.dias ?? days;
    if (d !== 28) u.set("dias", String(d));
    const s = o.orden ?? sort;
    if (s !== "fecha") u.set("orden", s);
    const r = o.red ?? red.toLowerCase();
    if (r) u.set("red", r);
    const q = u.toString();
    return `/admin/redes${q ? `?${q}` : ""}`;
  };
  const vs = `vs. ${days} días anteriores`;
  const noData = rows.length === 0 && posts.length === 0;

  return (
    <>
      <PageHeader
        title="Métricas de redes"
        description={`Instagram y Facebook · últimos ${days} días (desde el ${formatDate(startAt)}). Se actualiza solo una vez por día.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="Período" className="flex gap-1 rounded-[var(--radius-sm)] border border-line bg-surface p-1">
              {RANGES.map((r) => (
                <Link key={r} href={qs({ dias: r })} className={cn("rounded px-3 py-1 text-sm font-medium", r === days ? "bg-primary-soft text-primary" : "text-muted hover:text-fg")}>
                  {r} días
                </Link>
              ))}
            </nav>
            <ActionForm action={syncSocialNow} inline submitLabel="Actualizar ahora" pendingLabel="Actualizando…" submitVariant="outline">
              {null}
            </ActionForm>
          </div>
        }
      />
      {!settings.integrations.social.enabled && (
        <Alert tone="warning" className="mb-4">
          La integración de redes está apagada. Se activa en Admin → Configuración → Integraciones (requiere el ID de la página y los permisos de Meta, ver docs/REDES.md).
        </Alert>
      )}
      {!env.cronSecret && settings.integrations.social.enabled && (
        <Alert tone="info" className="mb-4">
          Falta la variable CRON_SECRET en Vercel: sin ella no corre la actualización automática diaria (podés usar “Actualizar ahora”).
        </Alert>
      )}
      {lastSync && (
        <p className="mb-4 text-xs text-muted">
          Última actualización: {formatDate(lastSync.createdAt, true)} ({timeAgo(lastSync.createdAt)}){lastSync.action === "social_sync_error" && " · con errores, ver Auditoría"}
        </p>
      )}

      {noData ? (
        <Card>
          <EmptyState title="Todavía no hay métricas" description="Tocá “Actualizar ahora” para traer los últimos 28 días de Instagram y Facebook." />
        </Card>
      ) : (
        <>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">Instagram</h2>
          <section aria-label="Instagram" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <KpiCard label="Seguidores" value={igFollowers == null ? "—" : fmtInt(igFollowers)} sub={igGained == null ? undefined : `${igGained >= 0 ? "+" : ""}${fmtInt(igGained)} en el período`} />
            <KpiCard label="Alcance" value={fmtInt(sum(ig, "reach"))} sub="suma de cuentas alcanzadas por día" trend={t(ig, igPrev, "reach")} trendLabel={vs} />
            <KpiCard label="Visualizaciones" value={has(ig, "views") ? fmtInt(sum(ig, "views")) : "—"} trend={t(ig, igPrev, "views")} trendLabel={vs} />
            <KpiCard label="Interacciones" value={has(ig, "interactions") ? fmtInt(sum(ig, "interactions")) : "—"} sub="likes, comentarios, guardados…" trend={t(ig, igPrev, "interactions")} trendLabel={vs} />
            <KpiCard label="Visitas al perfil" value={has(ig, "profileViews") ? fmtInt(sum(ig, "profileViews")) : "—"} trend={t(ig, igPrev, "profileViews")} trendLabel={vs} />
            <KpiCard label="Clics al sitio" value={has(ig, "websiteClicks") ? fmtInt(sum(ig, "websiteClicks")) : "—"} trend={t(ig, igPrev, "websiteClicks")} trendLabel={vs} />
          </section>

          <h2 className="mt-6 mb-2 text-sm font-semibold uppercase tracking-wider text-muted">Facebook y resultados</h2>
          <section aria-label="Facebook y resultados" className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard label="Seguidores de la página" value={fbFollowers == null ? "—" : fmtInt(fbFollowers)} />
            <KpiCard label="Interacciones en Facebook" value={has(fb, "interactions") ? fmtInt(sum(fb, "interactions")) : "—"} trend={t(fb, fbPrev, "interactions")} trendLabel={vs} />
            <KpiCard label="Conversaciones activas" value={fmtInt(conversations)} sub="Instagram Direct + Messenger" />
            <KpiCard label="Leads desde redes" value={fmtInt(socialLeads)} sub="por mensaje directo" trend={prevSocialLeads ? trendPct(socialLeads, prevSocialLeads) : null} trendLabel={vs} />
          </section>

          <div className="mt-6 grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader title="Alcance de Instagram por día" description="Cuentas únicas que vieron tu contenido cada día." />
              <CardBody>
                <ColumnChart title="Alcance de Instagram por día" data={series(ig, "reach")} valueLabel="Alcance" />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Interacciones de Instagram por día" />
              <CardBody>
                <ColumnChart title="Interacciones de Instagram por día" data={series(ig, "interactions")} valueLabel="Interacciones" />
              </CardBody>
            </Card>
          </div>

          <Card className="mt-6">
            <CardHeader
              title="Publicaciones"
              description="Las últimas 30 de Instagram y 25 de Facebook, con sus números al momento de la última actualización."
              actions={
                <div className="flex flex-wrap gap-1 text-sm">
                  {[["", "Todas"], ["instagram", "Instagram"], ["facebook", "Facebook"]].map(([k, label]) => (
                    <Link key={k} href={qs({ red: k })} className={cn("rounded px-2 py-1", red.toLowerCase() === k ? "bg-primary-soft font-semibold text-primary" : "text-muted hover:text-fg")}>
                      {label}
                    </Link>
                  ))}
                  <span className="mx-1 text-line">|</span>
                  {(Object.keys(SORTS) as SortKey[]).map((k) => (
                    <Link key={k} href={qs({ orden: k })} className={cn("rounded px-2 py-1", sort === k ? "bg-primary-soft font-semibold text-primary" : "text-muted hover:text-fg")}>
                      {SORTS[k]}
                    </Link>
                  ))}
                </div>
              }
            />
            {sorted.length === 0 ? (
              <EmptyState title="Sin publicaciones" description="Se traen al actualizar." />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Publicación</Th>
                    <Th>Fecha</Th>
                    <Th className="text-right">Alcance</Th>
                    <Th className="text-right">Reproducc.</Th>
                    <Th className="text-right">Likes</Th>
                    <Th className="text-right">Coment.</Th>
                    <Th className="text-right">Guardados</Th>
                    <Th className="text-right">Compart.</Th>
                    <Th className="text-right">Interacción</Th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((x) => {
                    const eng = engagement(x);
                    return (
                      <tr key={x.id} className="hover:bg-surface-2">
                        <Td>
                          <div className="flex items-center gap-3">
                            {x.thumbnailUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={x.thumbnailUrl} alt="" className="h-10 w-10 shrink-0 rounded object-cover" loading="lazy" />
                            ) : (
                              <span className="h-10 w-10 shrink-0 rounded bg-surface-2" aria-hidden />
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <Badge tone={x.platform === "INSTAGRAM" ? "accent" : "info"}>{SOCIAL_PLATFORM_LABEL[x.platform]}</Badge>
                                {x.type && <span className="text-[11px] text-muted">{x.type === "REEL" ? "Reel" : x.type === "CAROUSEL_ALBUM" ? "Carrusel" : x.type === "VIDEO" ? "Video" : x.type === "IMAGE" ? "Foto" : x.type === "POST" ? "Post" : x.type}</span>}
                              </div>
                              {x.permalink ? (
                                <a href={x.permalink} target="_blank" rel="noopener noreferrer" className="block max-w-64 truncate text-xs text-fg hover:text-primary">
                                  {x.caption?.split("\n")[0] || "Ver publicación"}
                                </a>
                              ) : (
                                <span className="block max-w-64 truncate text-xs text-fg">{x.caption?.split("\n")[0] || "—"}</span>
                              )}
                            </div>
                          </div>
                        </Td>
                        <Td className="whitespace-nowrap text-xs">{formatDate(x.publishedAt)}</Td>
                        <Td className="text-right tabular-nums">{x.reach == null ? "—" : fmtInt(x.reach)}</Td>
                        <Td className="text-right tabular-nums">{x.views == null ? "—" : fmtInt(x.views)}</Td>
                        <Td className="text-right tabular-nums">{fmtInt(x.likes)}</Td>
                        <Td className="text-right tabular-nums">{fmtInt(x.comments)}</Td>
                        <Td className="text-right tabular-nums">{x.saves == null ? "—" : fmtInt(x.saves)}</Td>
                        <Td className="text-right tabular-nums">{x.shares == null ? "—" : fmtInt(x.shares)}</Td>
                        <Td className="text-right tabular-nums" title="(likes + comentarios + guardados + compartidos) / alcance">
                          {x.reach ? fmtPct(eng / x.reach) : fmtInt(eng)}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      )}
    </>
  );
}
