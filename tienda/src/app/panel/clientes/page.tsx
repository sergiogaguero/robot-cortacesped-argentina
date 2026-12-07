import Link from "next/link";
import type { OrderStatus, Prisma } from "@prisma/client";
import { Badge, Button, Card, EmptyState, ExternalButton, Input, LinkButton, PageHeader, Table, Td, Th } from "@/components/ui";
import { Pagination } from "@/components/panel/pagination";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { CLOSED_WON, formatDate, timeAgo } from "@/lib/format";
import { formatMoney, type Currency } from "@/lib/pricing";
import { sp } from "@/lib/panel/common";
import { phoneDigitIds } from "@/lib/panel/queries";

export const metadata = { title: "Clientes · Panel" };

const PER_PAGE = 25;

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireStaff();
  const params = await searchParams;
  const q = sp(params, "q").slice(0, 100);
  const tag = sp(params, "etiqueta").toLowerCase().slice(0, 60);
  const page = Math.max(1, Number.parseInt(sp(params, "pagina") || "1", 10) || 1);

  const and: Prisma.CustomerWhereInput[] = [];
  if (q) {
    const ids = await phoneDigitIds("Customer", q);
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q } },
        { docNumber: { contains: q } },
        { city: { contains: q, mode: "insensitive" } },
        { tags: { has: q.toLowerCase() } },
        ...(ids.length ? [{ id: { in: ids } }] : []),
      ],
    });
  }
  if (tag) and.push({ tags: { has: tag } });
  const where: Prisma.CustomerWhereInput = and.length ? { AND: and } : {};

  const [total, customers] = await Promise.all([
    db.customer.count({ where }),
    db.customer.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { _count: { select: { orders: true, leads: true } } },
    }),
  ]);
  const ids = customers.map((c) => c.id);
  const [spent, last] = await Promise.all([
    db.order.groupBy({
      by: ["customerId", "currency"],
      where: { customerId: { in: ids }, status: { in: CLOSED_WON as OrderStatus[] } },
      _sum: { total: true },
    }),
    db.order.groupBy({ by: ["customerId"], where: { customerId: { in: ids } }, _max: { createdAt: true } }),
  ]);
  const spentBy = new Map<string, string[]>();
  for (const s of spent) {
    const list = spentBy.get(s.customerId) ?? [];
    list.push(formatMoney(Number(s._sum.total ?? 0), s.currency as Currency));
    spentBy.set(s.customerId, list);
  }
  const lastBy = new Map(last.map((l) => [l.customerId, l._max.createdAt]));
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (tag) u.set("etiqueta", tag);
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return `/panel/clientes${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Compradores y contactos convertidos. El total gastado cuenta pedidos pagados, en preparación, enviados y entregados."
        actions={
          <>
            {user.role === "ADMIN" && (
              <ExternalButton href="/panel/clientes/export" variant="outline" size="sm" title="Descargar todos los clientes en una planilla">
                Exportar
              </ExternalButton>
            )}
            <LinkButton href="/panel/clientes/nuevo" size="sm">
              + Nuevo cliente
            </LinkButton>
          </>
        }
      />
      <Card>
        <form method="get" className="flex flex-wrap items-end gap-3 border-b border-line p-4">
          <div className="min-w-56 flex-1">
            <label htmlFor="q" className="mb-1 block text-xs font-medium text-muted">
              Buscar
            </label>
            <Input id="q" name="q" defaultValue={q} placeholder="Nombre, email, teléfono, documento, localidad o etiqueta" />
          </div>
          {tag && <input type="hidden" name="etiqueta" value={tag} />}
          <Button type="submit" variant="secondary">
            Buscar
          </Button>
          {(q || tag) && (
            <LinkButton href="/panel/clientes" variant="ghost">
              Limpiar
            </LinkButton>
          )}
          {tag && (
            <span className="text-sm text-muted">
              Etiqueta: <Badge tone="accent">{tag}</Badge>
            </span>
          )}
        </form>
        {customers.length === 0 ? (
          <EmptyState title="No hay clientes" description={q || tag ? "Probá con otra búsqueda." : "Los clientes se crean solos con cada pedido, o podés cargarlos a mano."} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Cliente</Th>
                <Th className="hidden md:table-cell">Contacto</Th>
                <Th className="hidden md:table-cell">Localidad</Th>
                <Th className="text-right">Pedidos</Th>
                <Th className="text-right">Total gastado</Th>
                <Th className="hidden md:table-cell">Último pedido</Th>
                <Th className="hidden md:table-cell">Etiquetas</Th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => {
                const lastAt = lastBy.get(c.id);
                return (
                  <tr key={c.id} className="hover:bg-surface-2">
                    <Td>
                      <Link href={`/panel/clientes/${c.id}`} className="font-medium text-fg hover:text-primary">
                        {c.name}
                      </Link>
                      <div className="text-xs text-muted">
                        Desde {formatDate(c.createdAt)}
                        {c._count.leads ? ` · ${c._count.leads} ${c._count.leads === 1 ? "lead" : "leads"}` : ""}
                      </div>
                    </Td>
                    <Td className="text-xs hidden md:table-cell">
                      <div className="max-w-52 truncate">{c.email ?? "—"}</div>
                      <div className="text-muted">{c.phone ?? ""}</div>
                    </Td>
                    <Td className="text-xs hidden md:table-cell">{[c.city, c.province].filter(Boolean).join(", ") || "—"}</Td>
                    <Td className="text-right tabular-nums">{c._count.orders}</Td>
                    <Td className="text-right font-medium whitespace-nowrap tabular-nums">{spentBy.get(c.id)?.join(" + ") ?? <span className="text-muted">—</span>}</Td>
                    <Td className="text-xs whitespace-nowrap hidden md:table-cell">{lastAt ? <span title={formatDate(lastAt, true)}>{timeAgo(lastAt)}</span> : <span className="text-muted">—</span>}</Td>
                    <Td className="hidden md:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {c.tags.map((t) => (
                          <Link key={t} href={`/panel/clientes?etiqueta=${encodeURIComponent(t)}`}>
                            <Badge tone="accent">{t}</Badge>
                          </Link>
                        ))}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
        <Pagination page={page} total={total} perPage={PER_PAGE} href={qs} />
      </Card>
    </>
  );
}
