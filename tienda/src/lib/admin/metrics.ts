import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { CLOSED_WON } from "@/lib/format";
import { TZ, trendPct, type Period } from "./period";

/**
 * Consultas del tablero de métricas (Admin → Métricas).
 * Las solicitudes y ventas se miden por cohorte: pedidos CREADOS en el período, y de esos cuántos
 * están hoy en un estado de venta cerrada (CLOSED_WON). Los días se agrupan en hora argentina.
 */

type Range = { start: Date; end: Date };

const closedList = Prisma.join(CLOSED_WON);
/** Día local argentino de una columna timestamp (guardada en UTC sin zona). */
const localDay = (col: Prisma.Sql) => Prisma.sql`to_char((${col} AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}, 'YYYY-MM-DD')`;
const num = (v: unknown): number => (v == null ? 0 : Number(v));

/** Importe en pesos de un pedido: totalARS si está, o el total si el pedido ya es en pesos. */
const arsExpr = Prisma.sql`coalesce(o."totalARS", CASE WHEN o.currency = 'ARS' THEN o.total END)`;

// ─────────────────────────── KPIs ───────────────────────────

type KpiRaw = {
  requests: number;
  amountBase: number;
  amountArs: number;
  won: number;
  wonBase: number;
  wonArs: number;
  avgContactHours: number | null;
  contacted: number;
  sessions: number;
  leads: number;
  leadsWon: number;
};

async function kpiRaw({ start, end }: Range, base: string): Promise<KpiRaw> {
  const [orders, sessions, leads, leadsWon] = await Promise.all([
    db.$queryRaw<Record<string, unknown>[]>`
      SELECT count(*)::int AS requests,
        coalesce(sum(o.total) FILTER (WHERE o.currency = ${base}), 0)::float8 AS amount_base,
        coalesce(sum(${arsExpr}), 0)::float8 AS amount_ars,
        count(*) FILTER (WHERE o.status::text IN (${closedList}))::int AS won,
        coalesce(sum(o.total) FILTER (WHERE o.status::text IN (${closedList}) AND o.currency = ${base}), 0)::float8 AS won_base,
        coalesce(sum(${arsExpr}) FILTER (WHERE o.status::text IN (${closedList})), 0)::float8 AS won_ars,
        (avg(extract(epoch FROM (o."contactedAt" - o."createdAt"))) FILTER (WHERE o."contactedAt" IS NOT NULL) / 3600)::float8 AS avg_contact_hours,
        count(*) FILTER (WHERE o."contactedAt" IS NOT NULL)::int AS contacted
      FROM "Order" o
      WHERE o."createdAt" >= ${start} AND o."createdAt" < ${end}`,
    db.$queryRaw<{ n: number }[]>`
      SELECT count(DISTINCT "sessionId")::int AS n FROM "AnalyticsEvent"
      WHERE "createdAt" >= ${start} AND "createdAt" < ${end} AND "sessionId" IS NOT NULL`,
    db.lead.count({ where: { createdAt: { gte: start, lt: end } } }),
    db.lead.count({ where: { createdAt: { gte: start, lt: end }, status: "WON" } }),
  ]);
  const o = orders[0] ?? {};
  return {
    requests: num(o.requests),
    amountBase: num(o.amount_base),
    amountArs: num(o.amount_ars),
    won: num(o.won),
    wonBase: num(o.won_base),
    wonArs: num(o.won_ars),
    avgContactHours: o.avg_contact_hours == null ? null : Number(o.avg_contact_hours),
    contacted: num(o.contacted),
    sessions: num(sessions[0]?.n),
    leads,
    leadsWon,
  };
}

export type Kpis = KpiRaw & {
  closeRate: number | null;
  avgTicket: number | null;
  conversionRate: number | null;
  leadConversion: number | null;
  uncontacted24h: number;
};

function derive(r: KpiRaw): Omit<Kpis, "uncontacted24h"> {
  return {
    ...r,
    closeRate: r.requests ? r.won / r.requests : null,
    avgTicket: r.won ? r.wonBase / r.won : null,
    conversionRate: r.sessions ? r.requests / r.sessions : null,
    leadConversion: r.leads ? r.leadsWon / r.leads : null,
  };
}

// ─────────────────────────── Series y desgloses ───────────────────────────

export type DailyPoint = { day: string; requests: number; won: number; sessions: number };

async function daily(period: Period): Promise<DailyPoint[]> {
  const { start, end } = period;
  const [orders, sessions] = await Promise.all([
    db.$queryRaw<{ day: string; requests: number; won: number }[]>`
      SELECT ${localDay(Prisma.sql`o."createdAt"`)} AS day, count(*)::int AS requests,
        count(*) FILTER (WHERE o.status::text IN (${closedList}))::int AS won
      FROM "Order" o WHERE o."createdAt" >= ${start} AND o."createdAt" < ${end}
      GROUP BY 1`,
    db.$queryRaw<{ day: string; sessions: number }[]>`
      SELECT ${localDay(Prisma.sql`e."createdAt"`)} AS day, count(DISTINCT e."sessionId")::int AS sessions
      FROM "AnalyticsEvent" e WHERE e."createdAt" >= ${start} AND e."createdAt" < ${end} AND e."sessionId" IS NOT NULL
      GROUP BY 1`,
  ]);
  const o = new Map(orders.map((r) => [r.day, r]));
  const s = new Map(sessions.map((r) => [r.day, r.sessions]));
  return period.days.map((day) => ({ day, requests: num(o.get(day)?.requests), won: num(o.get(day)?.won), sessions: num(s.get(day)) }));
}

export type FunnelStep = { key: string; label: string; value: number };

async function funnel({ start, end }: Range, requests: number): Promise<FunnelStep[]> {
  const rows = await db.$queryRaw<Record<string, unknown>[]>`
    SELECT count(DISTINCT "sessionId")::int AS sessions,
      count(DISTINCT "sessionId") FILTER (WHERE type = 'product_view')::int AS product_view,
      count(DISTINCT "sessionId") FILTER (WHERE type = 'add_to_cart')::int AS add_to_cart,
      count(DISTINCT "sessionId") FILTER (WHERE type = 'begin_checkout')::int AS begin_checkout
    FROM "AnalyticsEvent"
    WHERE "createdAt" >= ${start} AND "createdAt" < ${end} AND "sessionId" IS NOT NULL`;
  const r = rows[0] ?? {};
  return [
    { key: "sessions", label: "Sesiones", value: num(r.sessions) },
    { key: "product_view", label: "Vieron un producto", value: num(r.product_view) },
    { key: "add_to_cart", label: "Agregaron al carrito", value: num(r.add_to_cart) },
    { key: "begin_checkout", label: "Iniciaron el checkout", value: num(r.begin_checkout) },
    // La solicitud se toma de los pedidos reales (no depende de que el evento llegue)
    { key: "purchase_request", label: "Enviaron la solicitud", value: requests },
  ];
}

export type Breakdown = { key: string; requests: number; won: number; wonAmount: number };

async function ordersBy(column: "province" | "paymentMethod" | "status", { start, end }: Range, base: string): Promise<Breakdown[]> {
  const col = Prisma.raw(`o."${column}"::text`);
  const rows = await db.$queryRaw<Record<string, unknown>[]>`
    SELECT coalesce(nullif(${col}, ''), '') AS key, count(*)::int AS requests,
      count(*) FILTER (WHERE o.status::text IN (${closedList}))::int AS won,
      coalesce(sum(o.total) FILTER (WHERE o.status::text IN (${closedList}) AND o.currency = ${base}), 0)::float8 AS won_amount
    FROM "Order" o WHERE o."createdAt" >= ${start} AND o."createdAt" < ${end}
    GROUP BY 1 ORDER BY 2 DESC, 1`;
  return rows.map((r) => ({ key: String(r.key), requests: num(r.requests), won: num(r.won), wonAmount: num(r.won_amount) }));
}

export type SourceRow = { key: string; sessions: number; requests: number; won: number; conversion: number | null };

/** Origen del tráfico (utm_source) cruzado con pedidos. Sin UTM = "directo". */
async function bySource({ start, end }: Range): Promise<SourceRow[]> {
  const [sessions, orders] = await Promise.all([
    db.$queryRaw<{ key: string; n: number }[]>`
      SELECT coalesce(nullif(lower(src), ''), '') AS key, count(*)::int AS n FROM (
        SELECT "sessionId", max("utmSource") AS src FROM "AnalyticsEvent"
        WHERE "createdAt" >= ${start} AND "createdAt" < ${end} AND "sessionId" IS NOT NULL
        GROUP BY 1
      ) s GROUP BY 1`,
    db.$queryRaw<{ key: string; requests: number; won: number }[]>`
      SELECT coalesce(nullif(lower(o."utmSource"), ''), '') AS key, count(*)::int AS requests,
        count(*) FILTER (WHERE o.status::text IN (${closedList}))::int AS won
      FROM "Order" o WHERE o."createdAt" >= ${start} AND o."createdAt" < ${end} GROUP BY 1`,
  ]);
  const map = new Map<string, SourceRow>();
  const get = (key: string) => map.get(key) ?? map.set(key, { key, sessions: 0, requests: 0, won: 0, conversion: null }).get(key)!;
  for (const s of sessions) get(s.key).sessions = num(s.n);
  for (const o of orders) Object.assign(get(o.key), { requests: num(o.requests), won: num(o.won) });
  return [...map.values()]
    .map((r) => ({ ...r, conversion: r.sessions ? r.requests / r.sessions : null }))
    .sort((a, b) => b.requests - a.requests || b.sessions - a.sessions);
}

export type ProductRow = { id: string; name: string; views: number; carts: number; requests: number; sold: number; conversion: number | null };

async function topProducts({ start, end }: Range, limit = 10): Promise<ProductRow[]> {
  const rows = await db.$queryRaw<Record<string, unknown>[]>`
    WITH ev AS (
      SELECT "productId" AS pid,
        count(*) FILTER (WHERE type = 'product_view')::int AS views,
        count(*) FILTER (WHERE type = 'add_to_cart')::int AS carts
      FROM "AnalyticsEvent"
      WHERE "createdAt" >= ${start} AND "createdAt" < ${end} AND "productId" IS NOT NULL
      GROUP BY 1
    ), it AS (
      SELECT oi."productId" AS pid, count(DISTINCT o.id)::int AS requests,
        coalesce(sum(oi.quantity) FILTER (WHERE o.status::text IN (${closedList})), 0)::int AS sold
      FROM "OrderItem" oi JOIN "Order" o ON o.id = oi."orderId"
      WHERE o."createdAt" >= ${start} AND o."createdAt" < ${end} AND oi."productId" IS NOT NULL
      GROUP BY 1
    )
    SELECT p.id, p.name, coalesce(ev.views, 0) AS views, coalesce(ev.carts, 0) AS carts,
      coalesce(it.requests, 0) AS requests, coalesce(it.sold, 0) AS sold
    FROM "Product" p
    LEFT JOIN ev ON ev.pid = p.id
    LEFT JOIN it ON it.pid = p.id
    WHERE ev.pid IS NOT NULL OR it.pid IS NOT NULL
    ORDER BY requests DESC, views DESC
    LIMIT ${limit}`;
  return rows.map((r) => {
    const views = num(r.views);
    const requests = num(r.requests);
    return { id: String(r.id), name: String(r.name), views, carts: num(r.carts), requests, sold: num(r.sold), conversion: views ? requests / views : null };
  });
}

export type LeadSourceRow = { key: string; total: number; won: number; byStatus: Record<string, number> };

async function leadsBreakdown({ start, end }: Range) {
  const rows = await db.lead.groupBy({ by: ["source", "status"], where: { createdAt: { gte: start, lt: end } }, _count: { _all: true } });
  const bySource = new Map<string, LeadSourceRow>();
  const byStatus: Record<string, number> = {};
  for (const r of rows) {
    const n = r._count._all;
    const s = bySource.get(r.source) ?? { key: r.source, total: 0, won: 0, byStatus: {} };
    s.total += n;
    if (r.status === "WON") s.won += n;
    s.byStatus[r.status] = (s.byStatus[r.status] ?? 0) + n;
    bySource.set(r.source, s);
    byStatus[r.status] = (byStatus[r.status] ?? 0) + n;
  }
  return { bySource: [...bySource.values()].sort((a, b) => b.total - a.total), byStatus };
}

export type DeviceRow = { key: string; sessions: number };

async function byDevice({ start, end }: Range): Promise<DeviceRow[]> {
  const rows = await db.$queryRaw<{ key: string; n: number }[]>`
    SELECT coalesce(device, '') AS key, count(*)::int AS n FROM (
      SELECT "sessionId", max(device) AS device FROM "AnalyticsEvent"
      WHERE "createdAt" >= ${start} AND "createdAt" < ${end} AND "sessionId" IS NOT NULL
      GROUP BY 1
    ) s GROUP BY 1 ORDER BY 2 DESC`;
  return rows.map((r) => ({ key: r.key, sessions: num(r.n) }));
}

export type SellerRow = {
  id: string | null;
  name: string;
  active: boolean;
  assigned: number;
  contacted: number;
  won: number;
  wonAmount: number;
  avgResponseHours: number | null;
  leads: number;
  leadsWon: number;
};

async function sellers({ start, end }: Range, base: string): Promise<SellerRow[]> {
  const [orders, leads, users] = await Promise.all([
    db.$queryRaw<Record<string, unknown>[]>`
      SELECT o."assignedToId" AS uid, count(*)::int AS assigned,
        count(*) FILTER (WHERE o."contactedAt" IS NOT NULL)::int AS contacted,
        count(*) FILTER (WHERE o.status::text IN (${closedList}))::int AS won,
        coalesce(sum(o.total) FILTER (WHERE o.status::text IN (${closedList}) AND o.currency = ${base}), 0)::float8 AS won_amount,
        (avg(extract(epoch FROM (o."contactedAt" - o."createdAt"))) FILTER (WHERE o."contactedAt" IS NOT NULL) / 3600)::float8 AS avg_hours
      FROM "Order" o WHERE o."createdAt" >= ${start} AND o."createdAt" < ${end}
      GROUP BY 1`,
    db.lead.groupBy({ by: ["assignedToId", "status"], where: { createdAt: { gte: start, lt: end } }, _count: { _all: true } }),
    db.user.findMany({ where: { role: { in: ["ADMIN", "SELLER"] } }, select: { id: true, name: true, active: true, role: true } }),
  ]);
  const rows = new Map<string, SellerRow>();
  const key = (id: string | null) => id ?? "";
  const get = (id: string | null) => {
    const k = key(id);
    if (!rows.has(k)) {
      const u = users.find((x) => x.id === id);
      rows.set(k, {
        id,
        name: id ? (u?.name ?? "Usuario eliminado") : "Sin asignar",
        active: u?.active ?? false,
        assigned: 0,
        contacted: 0,
        won: 0,
        wonAmount: 0,
        avgResponseHours: null,
        leads: 0,
        leadsWon: 0,
      });
    }
    return rows.get(k)!;
  };
  // Vendedores activos siempre aparecen, aunque no tengan asignaciones
  for (const u of users) if (u.role === "SELLER" && u.active) get(u.id);
  for (const o of orders) {
    Object.assign(get((o.uid as string | null) ?? null), {
      assigned: num(o.assigned),
      contacted: num(o.contacted),
      won: num(o.won),
      wonAmount: num(o.won_amount),
      avgResponseHours: o.avg_hours == null ? null : Number(o.avg_hours),
    });
  }
  for (const l of leads) {
    const r = get(l.assignedToId);
    r.leads += l._count._all;
    if (l.status === "WON") r.leadsWon += l._count._all;
  }
  return [...rows.values()].sort((a, b) => {
    if (a.id === null) return 1;
    if (b.id === null) return -1;
    return b.won - a.won || b.assigned - a.assigned;
  });
}

// ─────────────────────────── Tablero completo ───────────────────────────

export type Trends = Partial<Record<keyof Kpis, number | null>>;

export async function getDashboard(period: Period, base: string, now = new Date()) {
  const cur: Range = { start: period.start, end: period.end };
  const prev: Range = { start: period.prevStart, end: period.prevEnd };
  const [k, p, uncontacted24h, series, status, province, payment, source, products, leads, devices, team] = await Promise.all([
    kpiRaw(cur, base),
    kpiRaw(prev, base),
    // Foto actual (no depende del período): pedidos nuevos sin contactar hace más de 24 h
    db.order.count({ where: { status: "NEW", contactedAt: null, createdAt: { lt: new Date(now.getTime() - 24 * 3600_000) } } }),
    daily(period),
    ordersBy("status", cur, base),
    ordersBy("province", cur, base),
    ordersBy("paymentMethod", cur, base),
    bySource(cur),
    topProducts(cur),
    leadsBreakdown(cur),
    byDevice(cur),
    sellers(cur, base),
  ]);
  const kpis: Kpis = { ...derive(k), uncontacted24h };
  const prevKpis = derive(p);
  const trends: Trends = {};
  for (const key of Object.keys(prevKpis) as (keyof typeof prevKpis)[]) {
    const a = kpis[key];
    const b = prevKpis[key];
    if (typeof a === "number" && typeof b === "number") trends[key] = trendPct(a, b);
  }
  const funnelSteps = await funnel(cur, kpis.requests);
  return { kpis, prevKpis, trends, series, funnel: funnelSteps, status, province, payment, source, products, leads, devices, team };
}

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;
