import "server-only";
import type { OrderStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ORDER_STATUSES } from "@/lib/format";
import { dayBoundAR, sp } from "./common";

type Params = Record<string, string | string[] | undefined>;

export type OrderFilters = { status: string; q: string; mine: boolean; from: string; to: string; page: number };

export function parseOrderFilters(params: Params): OrderFilters {
  const status = sp(params, "estado").toUpperCase();
  return {
    status: ORDER_STATUSES.includes(status) ? status : "",
    q: sp(params, "q").slice(0, 100),
    mine: sp(params, "mios") === "1",
    from: sp(params, "desde"),
    to: sp(params, "hasta"),
    page: Math.max(1, Number.parseInt(sp(params, "pagina") || "1", 10) || 1),
  };
}

/** Pasa los filtros a query string (para links de paginación, tabs y exportación). */
export function orderFiltersQuery(f: Partial<OrderFilters>, overrides: Partial<OrderFilters> = {}): string {
  const m = { ...f, ...overrides };
  const qs = new URLSearchParams();
  if (m.status) qs.set("estado", m.status);
  if (m.q) qs.set("q", m.q);
  if (m.mine) qs.set("mios", "1");
  if (m.from) qs.set("desde", m.from);
  if (m.to) qs.set("hasta", m.to);
  if (m.page && m.page > 1) qs.set("pagina", String(m.page));
  const s = qs.toString();
  return s ? `?${s}` : "";
}

/** Busca IDs por teléfono comparando solo dígitos (los teléfonos se guardan con formato). */
async function idsByPhoneDigits(table: "Order" | "Customer" | "Lead", digits: string): Promise<string[]> {
  if (digits.length < 6) return [];
  const like = `%${digits}%`;
  const rows =
    table === "Order"
      ? await db.$queryRaw<{ id: string }[]>`SELECT id FROM "Order" WHERE regexp_replace(phone, '\\D', '', 'g') LIKE ${like} LIMIT 500`
      : table === "Customer"
        ? await db.$queryRaw<{ id: string }[]>`SELECT id FROM "Customer" WHERE regexp_replace(coalesce(phone, ''), '\\D', '', 'g') LIKE ${like} LIMIT 500`
        : await db.$queryRaw<{ id: string }[]>`SELECT id FROM "Lead" WHERE regexp_replace(coalesce(phone, ''), '\\D', '', 'g') LIKE ${like} LIMIT 500`;
  return rows.map((r) => r.id);
}

export async function phoneDigitIds(table: "Order" | "Customer" | "Lead", q: string) {
  return idsByPhoneDigits(table, q.replace(/\D/g, ""));
}

/** Condiciones de búsqueda de pedidos (sin el estado, para poder contar por estado). */
export async function orderWhere(f: OrderFilters, userId: string): Promise<Prisma.OrderWhereInput> {
  const and: Prisma.OrderWhereInput[] = [];
  if (f.q) {
    const or: Prisma.OrderWhereInput[] = [
      { name: { contains: f.q, mode: "insensitive" } },
      { email: { contains: f.q, mode: "insensitive" } },
      { phone: { contains: f.q } },
    ];
    const code = f.q.match(/^(?:rc-?)?#?0*(\d{1,9})$/i);
    if (code) or.push({ number: Number(code[1]) });
    const ids = await phoneDigitIds("Order", f.q);
    if (ids.length) or.push({ id: { in: ids } });
    and.push({ OR: or });
  }
  if (f.mine) and.push({ assignedToId: userId });
  const from = dayBoundAR(f.from);
  const to = dayBoundAR(f.to, true);
  if (from || to) and.push({ createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } });
  return and.length ? { AND: and } : {};
}

export function withStatus(where: Prisma.OrderWhereInput, status: string): Prisma.OrderWhereInput {
  return status ? { AND: [where, { status: status as OrderStatus }] } : where;
}

/** Usuarios que pueden tener pedidos / leads asignados. */
export function listSellers() {
  return db.user.findMany({
    where: { active: true, role: { in: ["ADMIN", "SELLER"] } },
    select: { id: true, name: true, role: true },
    orderBy: { name: "asc" },
  });
}

/** Línea de tiempo: actividades que coinciden con alguna de las condiciones. */
export function listActivities(or: Prisma.ActivityWhereInput[], take = 100) {
  return db.activity.findMany({
    where: { OR: or },
    include: {
      user: { select: { name: true } },
      order: { select: { id: true, number: true } },
      lead: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
    take,
  });
}

export type TimelineActivity = Awaited<ReturnType<typeof listActivities>>[number];
